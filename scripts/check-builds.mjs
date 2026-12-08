#!/usr/bin/env node
/**
 * 운영 빌드 변형 검증(배포 전 1회 또는 빌드 설정을 바꿨을 때). `npm run check:builds`
 *
 * 임시 폴더(node_modules/.tmp/hanpan-builds/)에 운영 모드(production)로 빌드하고 끝나면 지운다. 로컬 .env.local 값과 무관하게
 * VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY·VITE_KAKAO_MAP_JS_KEY를 매번 명시한다(빈 문자열 = 설정 없음). 베타·앱 출시용 값
 * (VITE_SITE_URL·VITE_FEEDBACK_URL·TWA_PACKAGE_NAME·TWA_SHA256_FINGERPRINTS)은 변형이 따로 정하지 않으면 비운다.
 * 실제 Supabase·카카오에는 접속하지 않는다.
 *
 * 1. env 없음        → 빌드 성공, check:seed 통과, check:dist 통과(connect-src 'self'만), 앱은 unconfigured(빈 상태)
 * 2. 가짜 Supabase env(https://example-ref.supabase.co + 가짜 anon JWT)
 *                    → 빌드 성공, check:seed·check:dist 통과(connect-src에 그 origin), 번들에 그 URL이 들어감
 * 3. 가짜 Supabase env + 가짜 카카오맵 키(kakao-js-key-dummy)
 *                    → 빌드 성공, check:seed·check:dist 통과(CSP에 카카오맵 출처), 번들에 키가 들어감(공개 키), 키 없는 빌드에는 없음
 * 4. 베타·앱 출시용 env(가짜 사이트 주소·의견 보내기 주소·안드로이드 패키지 이름·지문 — 모두 예시 값)
 *                    → 빌드 성공, check:seed·check:dist 통과, og:image·og:url이 그 사이트의 절대 주소, 번들에 의견 보내기 주소,
 *                      .well-known/assetlinks.json(패키지·지문)과 _headers 규칙. env 없는 빌드에는 그 파일·주소가 없음
 * 5. 막혀야 하는 env  → 빌드 실패: service_role 형태 JWT, sb_secret_ 키, SERVICE_ROLE이 들어간 VITE_ 변수 이름(키 가드),
 *                      카카오 REST API 키로 보이는 VITE_ 이름(키 가드), http:// URL·경로가 있는 URL·형식이 틀린 카카오 키(보안 헤더 생성),
 *                      https가 아닌 의견 보내기 주소, TWA 값 하나만 있음·형식이 틀린 지문
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  FAKE_KAKAO_MAP_JS_KEY,
  FAKE_SUPABASE_URL,
  PROJECT_ROOT,
  TMP_ROOT,
  buildVariant,
  fakeSupabaseJwt,
  removeDir,
} from './lib/build-variant.mjs';

const WORK_DIR = join(TMP_ROOT, 'hanpan-builds');
const NO_SUPABASE = { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_KAKAO_MAP_JS_KEY: '' };
/** 베타·앱 출시용 값 — 변형이 정하지 않으면 비운다(로컬 .env.local 값에 흔들리지 않게) */
const NO_RELEASE = { VITE_SITE_URL: '', VITE_FEEDBACK_URL: '', TWA_PACKAGE_NAME: '', TWA_SHA256_FINGERPRINTS: '' };
/** 예시 값(실제 주소·앱이 아니다). 지문은 00:01:…:1F — 실제 서명 키 지문이 아니다 */
const FAKE_SITE_URL = 'https://hanpan-site.example';
const FAKE_FEEDBACK_URL = 'https://forms.example/hanpan-beta';
const FAKE_TWA_PACKAGE = 'com.example.hanpan';
const FAKE_TWA_FINGERPRINT = Array.from({ length: 32 }, (_, index) => index.toString(16).padStart(2, '0').toUpperCase()).join(':');
const results = [];

function runNode(script, scriptArgs, env) {
  const child = spawnSync(process.execPath, [join(PROJECT_ROOT, 'scripts', script), ...scriptArgs], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
  return { ok: child.status === 0, output: `${child.stdout ?? ''}${child.stderr ?? ''}`.trim() };
}

function record(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? '통과' : '실패'}  ${name}${detail ? `\n      ${detail.split('\n').join('\n      ')}` : ''}`);
}

/** @param {string | RegExp} needle */
function bundleContains(dir, needle) {
  return readdirSync(join(dir, 'assets')).some((file) => {
    if (!file.endsWith('.js')) return false;
    const content = readFileSync(join(dir, 'assets', file), 'utf8');
    return typeof needle === 'string' ? content.includes(needle) : needle.test(content);
  });
}

function expectBuildOk(name, variantEnv) {
  const env = { ...NO_RELEASE, ...variantEnv };
  const outDir = join(WORK_DIR, name);
  const build = buildVariant({ mode: 'production', outDir, env });
  if (!build.ok) {
    record(`${name}: 빌드`, false, `${build.step} 실패\n${build.output}`);
    return null;
  }
  record(`${name}: 빌드(vite build + write-headers)`, true, build.output.split('\n').filter((l) => l.startsWith('[headers]')).join('\n'));
  const seed = runNode('check-no-seed.mjs', [outDir], env);
  record(`${name}: check:seed`, seed.ok, seed.output);
  const dist = runNode('check-dist.mjs', [outDir, '--mode', 'production'], env);
  record(`${name}: check:dist`, dist.ok, dist.output);
  return outDir;
}

function expectBuildFails(name, variantEnv, step, pattern) {
  const build = buildVariant({ mode: 'production', outDir: join(WORK_DIR, name), env: { ...NO_RELEASE, ...variantEnv } });
  const ok = !build.ok && build.step === step && pattern.test(build.output);
  record(`${name}: ${step}에서 실패해야 함`, ok, ok ? (build.output.match(pattern)?.[0] ?? '') : `결과: ${build.ok ? '성공' : `${build.step} 실패`}\n${build.output}`);
}

removeDir(WORK_DIR);
try {
  // 1. env 없음
  const plain = expectBuildOk('no-env', NO_SUPABASE);
  if (plain) {
    const headers = readFileSync(join(plain, '_headers'), 'utf8');
    record("no-env: _headers connect-src가 'self'만", /connect-src 'self'; /.test(headers));
    // supabase-js 자체에 '*.supabase.co' 문자열이 있으므로 https://<ref>.supabase.co 형태만 본다
    record('no-env: 번들에 Supabase 프로젝트 URL 없음', !bundleContains(plain, /https:\/\/[a-z0-9-]+\.supabase\.co/));
    record('no-env: _headers에 카카오 출처 없음(키 없으면 정책 그대로)', !/kakao/.test(headers));
    const html = readFileSync(join(plain, 'index.html'), 'utf8');
    record(
      'no-env: og:image는 상대 주소, og:url 없음, assetlinks.json 없음',
      html.includes('<meta property="og:image" content="/og-image.png?v=') && !html.includes('<meta property="og:url"') && !existsSync(join(plain, '.well-known')),
    );
  }

  // 2. 가짜 Supabase env
  const fakeEnv = { VITE_SUPABASE_URL: FAKE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: fakeSupabaseJwt('anon'), VITE_KAKAO_MAP_JS_KEY: '' };
  const configured = expectBuildOk('fake-supabase', fakeEnv);
  if (configured) {
    const headers = readFileSync(join(configured, '_headers'), 'utf8');
    record(`fake-supabase: _headers connect-src에 ${FAKE_SUPABASE_URL}`, headers.includes(`connect-src 'self' ${FAKE_SUPABASE_URL};`));
    record('fake-supabase: 번들에 Supabase URL이 들어감(supabase 모드)', bundleContains(configured, FAKE_SUPABASE_URL));
  }

  // 3. 가짜 Supabase env + 가짜 카카오맵 키
  const kakaoEnv = { ...fakeEnv, VITE_KAKAO_MAP_JS_KEY: FAKE_KAKAO_MAP_JS_KEY };
  const withKakao = expectBuildOk('fake-kakao-map', kakaoEnv);
  if (withKakao) {
    const headers = readFileSync(join(withKakao, '_headers'), 'utf8');
    record(
      'fake-kakao-map: _headers CSP에 카카오맵 출처(script dapi·t1.kakaocdn, img t1·mts·map·image.kakaocdn, connect dapi)',
      headers.includes("script-src 'self' https://dapi.kakao.com https://t1.kakaocdn.net;") &&
        headers.includes(
          "img-src 'self' https://t1.kakaocdn.net https://mts.kakaocdn.net https://map.kakaocdn.net https://image.kakaocdn.net;",
        ) &&
        headers.includes(`connect-src 'self' ${FAKE_SUPABASE_URL} https://dapi.kakao.com;`) &&
        !/unsafe-|\*\.|daumcdn/.test(headers),
    );
    record('fake-kakao-map: 번들에 카카오맵 키가 들어감(공개 JavaScript 키 — SDK 주소에 씀)', bundleContains(withKakao, FAKE_KAKAO_MAP_JS_KEY));
  }
  if (configured) record('fake-supabase: 키 없는 빌드 번들에는 카카오맵 키 없음', !bundleContains(configured, FAKE_KAKAO_MAP_JS_KEY));

  // 4. 베타·앱 출시용 env
  const releaseEnv = {
    ...NO_SUPABASE,
    VITE_SITE_URL: `${FAKE_SITE_URL}/`,
    VITE_FEEDBACK_URL: FAKE_FEEDBACK_URL,
    TWA_PACKAGE_NAME: FAKE_TWA_PACKAGE,
    TWA_SHA256_FINGERPRINTS: ` ${FAKE_TWA_FINGERPRINT.toLowerCase()} `,
  };
  const release = expectBuildOk('release-env', releaseEnv);
  if (release) {
    const html = readFileSync(join(release, 'index.html'), 'utf8');
    record(
      `release-env: og:image·og:url이 ${FAKE_SITE_URL} 절대 주소`,
      html.includes(`<meta property="og:image" content="${FAKE_SITE_URL}/og-image.png?v=`) &&
        html.includes(`<meta property="og:url" content="${FAKE_SITE_URL}/" />`),
    );
    record('release-env: 번들에 의견 보내기 주소가 들어감', bundleContains(release, FAKE_FEEDBACK_URL));
    const linksFile = join(release, '.well-known', 'assetlinks.json');
    let links = null;
    try {
      links = JSON.parse(readFileSync(linksFile, 'utf8'));
    } catch {
      links = null;
    }
    record(
      'release-env: .well-known/assetlinks.json(handle_all_urls, 패키지 이름, 대문자로 맞춘 지문 1개)',
      Array.isArray(links) &&
        links.length === 1 &&
        links[0].relation?.[0] === 'delegate_permission/common.handle_all_urls' &&
        links[0].target?.package_name === FAKE_TWA_PACKAGE &&
        JSON.stringify(links[0].target?.sha256_cert_fingerprints) === JSON.stringify([FAKE_TWA_FINGERPRINT]),
    );
    const headers = readFileSync(join(release, '_headers'), 'utf8');
    record('release-env: _headers에 /.well-known/assetlinks.json 규칙(JSON 형식)', headers.includes('/.well-known/assetlinks.json\n  Content-Type: application/json\n'));
    record('release-env: 번들에 TWA 값(패키지 이름·지문)이 들어가지 않음(빌드 전용 env)', !bundleContains(release, FAKE_TWA_PACKAGE) && !bundleContains(release, FAKE_TWA_FINGERPRINT));
  }
  if (plain) record('no-env: 번들에 의견 보내기 주소 없음', !bundleContains(plain, FAKE_FEEDBACK_URL));

  // 5. 막혀야 하는 설정
  expectBuildFails(
    'service-role-jwt',
    { VITE_SUPABASE_URL: FAKE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: fakeSupabaseJwt('service_role') },
    'vite build',
    /service_role 키로 보입니다[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'secret-key',
    { VITE_SUPABASE_URL: FAKE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY: 'sb_secret_FAKEFAKEFAKEFAKE' },
    'vite build',
    /secret 키\(sb_secret_\)로 보입니다[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'service-role-env-name',
    { ...NO_SUPABASE, VITE_SUPABASE_SERVICE_ROLE_KEY: 'fake-value' },
    'vite build',
    /VITE_SUPABASE_SERVICE_ROLE_KEY[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'kakao-rest-env-name',
    { ...NO_SUPABASE, VITE_KAKAO_REST_API_KEY: 'fake-value' },
    'vite build',
    /VITE_KAKAO_REST_API_KEY[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'kakao-key-format',
    { ...NO_SUPABASE, VITE_KAKAO_MAP_JS_KEY: 'bad key;script-src *' },
    'write-headers',
    /VITE_KAKAO_MAP_JS_KEY 형식이 올바르지 않습니다/,
  );
  expectBuildFails(
    'http-url',
    { VITE_SUPABASE_URL: 'http://example-ref.supabase.co', VITE_SUPABASE_ANON_KEY: fakeSupabaseJwt('anon') },
    'write-headers',
    /https:\/\/ 주소여야 합니다/,
  );
  expectBuildFails(
    'url-with-path',
    { VITE_SUPABASE_URL: `${FAKE_SUPABASE_URL}/rest/v1`, VITE_SUPABASE_ANON_KEY: fakeSupabaseJwt('anon') },
    'write-headers',
    /경로·쿼리 없이 origin만/,
  );
  expectBuildFails(
    'feedback-url-javascript',
    { ...NO_SUPABASE, VITE_FEEDBACK_URL: 'javascript:alert(1)' },
    'vite build',
    /VITE_FEEDBACK_URL 형식이 올바르지 않습니다[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'feedback-url-http',
    { ...NO_SUPABASE, VITE_FEEDBACK_URL: 'http://forms.example/hanpan-beta' },
    'vite build',
    /VITE_FEEDBACK_URL 형식이 올바르지 않습니다[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'twa-partial',
    { ...NO_SUPABASE, TWA_PACKAGE_NAME: FAKE_TWA_PACKAGE },
    'vite build',
    /TWA_PACKAGE_NAME과 TWA_SHA256_FINGERPRINTS는 함께 넣어야 합니다[^\n]*빌드를 중단합니다/,
  );
  expectBuildFails(
    'twa-bad-fingerprint',
    { ...NO_SUPABASE, TWA_PACKAGE_NAME: FAKE_TWA_PACKAGE, TWA_SHA256_FINGERPRINTS: FAKE_TWA_FINGERPRINT.slice(0, -3) },
    'vite build',
    /TWA_SHA256_FINGERPRINTS 형식이 올바르지 않습니다[^\n]*빌드를 중단합니다/,
  );
} finally {
  removeDir(WORK_DIR);
}

const failed = results.filter((result) => !result.ok);
console.log(`\n[check:builds] ${results.length - failed.length}/${results.length} 통과${failed.length ? ` — 실패 ${failed.length}건` : ''} (임시 폴더 삭제함)`);
process.exit(failed.length ? 1 : 0);
