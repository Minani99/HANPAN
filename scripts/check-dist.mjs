#!/usr/bin/env node
/**
 * 배포 산출물 점검(Cloudflare Pages 기준). `npm run verify`가 build·check:seed 뒤에 실행한다.
 *
 *   node scripts/check-dist.mjs [검사할 폴더=dist] [--mode production]
 *
 * 실패(exit 1)
 * 1. 최상위 404.html 있음 — Pages가 SPA 폴백을 끈다(딥링크·새로고침이 404).
 * 2. _redirects 있음 — `/* /index.html 200`은 Pages가 무한 루프 규칙으로 보고 무시한다(SPA 폴백은 404.html이 없을 때 기본 동작).
 * 3. _headers 없음·형식 오류·보안 헤더 누락, CSP가 현재 env(VITE_SUPABASE_URL·VITE_KAKAO_MAP_JS_KEY)로 만든 값과 다름.
 *    캐시 규칙: 어느 경로든 immutable 금지, /assets/*는 매번 재검증(max-age=0 + must-revalidate), 그 밖의 Cache-Control은 1시간 이하
 *    (배포 직후 SPA 폴백 HTML이 자산 주소로 오래 캐시되지 않게 — scripts/lib/security-headers.mjs ASSET_CACHE_CONTROL, docs/SECURITY.md §7).
 * 4. index.html·offline.html에 인라인 <script>·<style>·style 속성·on* 이벤트 속성(CSP script-src/style-src 'self'와 충돌).
 * 5. 실제 비밀 키처럼 보이는 값: `sb_secret_` 키, payload role이 anon이 아닌 JWT. (키 가드 코드의 문자열 자체는 허용)
 * 6. robots.txt 없음.
 * 7. 장르 썸네일(src/assets/categories/*.webp)·히어로 사진(src/assets/hero/*.webp)이 assets/에 해시 파일로 나오지 않음,
 *    또는 JS·CSS에 data:image/webp가 있음 — data: 인라인이면 CSP img-src('self'만, data: 없음)에 막힌다.
 *    assets/의 파일 이름이 세대 접두어(scripts/lib/asset-names.mjs ASSET_NAME_PREFIX)로 시작하지 않음 — vite.config.ts의 파일 이름 틀이 빠짐.
 * 8. 홈 화면 앱(PWA): manifest.webmanifest·sw.js·offline.html·offline.css·아이콘 4개가 없음, 매니페스트 JSON의 필수 값이 틀림
 *    (description·theme_color는 index.html과 같아야 함), index.html에 매니페스트·apple-touch-icon 링크가 없음,
 *    _headers의 CSP에 manifest-src·worker-src 'self'가 없거나 /sw.js no-cache·매니페스트 Content-Type이 없음,
 *    아이콘 주소(매니페스트 icons·shortcuts·index.html apple-touch-icon·sw.js PRECACHE_URLS)에 ?v=N이 없거나 세 곳의 주소·버전이 다름,
 *    매니페스트 shortcuts의 url이 앱 안 경로가 아님.
 * 9. 링크 미리보기(Open Graph): index.html에 og:type·og:site_name·og:title(= <title>)·og:description(= description)·og:image(?v=N)·
 *    og:image:width 1200·og:image:height 630·og:image:alt·og:locale ko_KR·twitter:card summary_large_image가 없음,
 *    그림 파일이 없거나 1200×630 PNG가 아님, VITE_SITE_URL이 https origin인데 og:image가 그 origin의 절대 주소가 아니거나 og:url이 다름
 *    (아니면 상대 주소·og:url 없음이어야 함), _headers에 /og-image.png 캐시 규칙이 없음.
 * 10. 안드로이드 앱 연결(.well-known/assetlinks.json): TWA_* env가 있는데 파일이 없거나 env로 만든 내용과 다름, env가 없는데 파일이 있음,
 *    JSON 구조가 틀림, _headers에 Content-Type application/json이 없음. env 형식 오류도 실패.
 * 정보로만 출력: 'service_role' 문자열이 들어 있는 파일(키 가드 코드여야 한다 — docs/SECURITY.md §4).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { ASSET_NAME_PREFIX, hasAssetNamePrefix, isBuiltAssetOf } from './lib/asset-names.mjs';
import { parseSiteOrigin } from './lib/open-graph.mjs';
import {
  ASSET_LINKS_URL_PATH,
  HEADERS_FILE_NAME,
  MAX_PUBLIC_FILE_MAX_AGE,
  buildCsp,
  cacheControlProblem,
  headersForPath,
  parseCsp,
  parseHeadersFile,
  parseKakaoMapKey,
  parseSupabaseOrigin,
} from './lib/security-headers.mjs';
import { ASSET_LINKS_PATH, buildAssetLinks, parseTwaConfig, validateAssetLinks } from './lib/twa.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const modeIndex = args.indexOf('--mode');
const mode = modeIndex === -1 ? 'production' : args[modeIndex + 1];
if (!mode || mode.startsWith('--')) {
  console.error('[check:dist] --mode 값이 없습니다.');
  process.exit(1);
}
const positional = args.filter((arg, index) => !arg.startsWith('--') && (modeIndex === -1 || index !== modeIndex + 1));
const targetDir = resolve(projectRoot, positional[0] ?? 'dist');
const label = relative(projectRoot, targetDir) || '.';

const failures = [];
const notes = [];

if (!existsSync(targetDir) || !statSync(targetDir).isDirectory()) {
  console.error(`[check:dist] 검사할 폴더가 없습니다: ${label} — 먼저 npm run build를 실행하세요.`);
  process.exit(1);
}

// 1·2. Cloudflare Pages SPA 조건
if (existsSync(join(targetDir, '404.html'))) failures.push('404.html이 있습니다(Pages SPA 폴백이 꺼짐).');
if (existsSync(join(targetDir, '_redirects'))) failures.push('_redirects가 있습니다(SPA 폴백은 404.html이 없을 때 Pages 기본 동작 — 규칙이 필요 없다).');

// 3. 보안 헤더
const REQUIRED_PAGE_HEADERS = [
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'X-Frame-Options',
  'Cross-Origin-Opener-Policy',
  'Strict-Transport-Security',
];
const headersFile = join(targetDir, HEADERS_FILE_NAME);
if (!existsSync(headersFile)) {
  failures.push(`${HEADERS_FILE_NAME}가 없습니다(npm run build가 scripts/write-headers.mjs로 만든다).`);
} else {
  try {
    const rules = parseHeadersFile(readFileSync(headersFile, 'utf8'));
    const page = headersForPath(rules, '/meetings/00000000-0000-4000-8000-000000000000');
    for (const name of REQUIRED_PAGE_HEADERS) if (!page[name]) failures.push(`${HEADERS_FILE_NAME}: 페이지 응답에 ${name}가 없습니다.`);
    const env = loadEnv(mode, projectRoot, 'VITE_');
    const kakaoMap = parseKakaoMapKey(env.VITE_KAKAO_MAP_JS_KEY);
    const expected = buildCsp(parseSupabaseOrigin(env.VITE_SUPABASE_URL), { kakaoMap });
    if (page['Content-Security-Policy'] && page['Content-Security-Policy'] !== expected) {
      failures.push(`${HEADERS_FILE_NAME}: CSP가 현재 env(mode=${mode})로 만든 값과 다릅니다. 같은 env로 다시 빌드하세요.`);
    }
    // 캐시 규칙: 배포 직후 없는 파일에 오는 SPA 폴백 HTML(200)에도 경로 규칙 헤더가 붙는다 → 오래 캐시하면 풀 방법이 없다
    const asset = headersForPath(rules, `/assets/${ASSET_NAME_PREFIX}-x.js`);
    const assetProblem = cacheControlProblem(asset['Cache-Control'], { maxAge: 0 });
    if (assetProblem) failures.push(`${HEADERS_FILE_NAME}: /assets/*는 매번 재검증해야 합니다 — ${assetProblem}.`);
    for (const rule of rules) {
      if (rule.path === '/assets/*') continue;
      const cacheControl = rule.headers.find(([name]) => name.toLowerCase() === 'cache-control')?.[1];
      if (cacheControl === undefined) continue;
      const problem = cacheControlProblem(cacheControl, { maxAge: MAX_PUBLIC_FILE_MAX_AGE });
      if (problem) failures.push(`${HEADERS_FILE_NAME}: ${rule.path} 캐시 규칙 — ${problem}.`);
    }
    notes.push(`connect-src: ${expected.split('; ').find((part) => part.startsWith('connect-src'))}`);
    notes.push(`카카오맵 출처: ${kakaoMap ? '있음(VITE_KAKAO_MAP_JS_KEY)' : '없음'}`);
  } catch (error) {
    failures.push(`${HEADERS_FILE_NAME}를 해석하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// 4. index.html·offline.html 인라인 코드(오프라인 화면도 같은 CSP를 받는다)
for (const htmlName of ['index.html', 'offline.html']) {
  const htmlFile = join(targetDir, htmlName);
  if (!existsSync(htmlFile)) {
    failures.push(`${htmlName}이 없습니다.`);
    continue;
  }
  const html = readFileSync(htmlFile, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(
    ([, attrs, body]) => !/\bsrc\s*=/.test(attrs) || body.trim() !== '',
  );
  if (inlineScripts.length > 0) failures.push(`${htmlName}에 인라인 <script> ${inlineScripts.length}개(CSP script-src 'self'에 막힘).`);
  if (/<style\b/i.test(html)) failures.push(`${htmlName}에 <style> 블록이 있습니다(CSP style-src에 'unsafe-inline' 없음).`);
  if (/\sstyle\s*=/i.test(html)) failures.push(`${htmlName}에 style 속성이 있습니다.`);
  if (/\son[a-z]+\s*=/i.test(html)) failures.push(`${htmlName}에 on* 이벤트 속성이 있습니다.`);
}

// 5. 비밀 값
const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.html', '.json', '.map', '.txt', '.svg', '.xml', '']);
function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) yield* walk(fullPath);
    else yield fullPath;
  }
}
function decodeJwtRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return typeof payload?.role === 'string' ? payload.role : '(role 없음)';
  } catch {
    return null;
  }
}
const serviceRoleFiles = [];
let scanned = 0;
let anonJwts = 0;
for (const file of walk(targetDir)) {
  const base = file.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const ext = dot <= 0 ? '' : base.slice(dot).toLowerCase();
  if (!TEXT_EXTENSIONS.has(ext)) continue;
  scanned += 1;
  const rel = relative(projectRoot, file).replace(/\\/g, '/');
  const content = readFileSync(file, 'utf8');
  if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(content)) failures.push(`${rel}: sb_secret_ 키 값으로 보이는 문자열이 있습니다.`);
  for (const [token] of content.matchAll(/eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g)) {
    const role = decodeJwtRole(token);
    if (role === 'anon') anonJwts += 1;
    else if (role !== null) failures.push(`${rel}: role=${role}인 JWT가 있습니다(anon 키만 허용).`);
  }
  if (content.includes('service_role')) serviceRoleFiles.push(rel);
  if ((ext === '.js' || ext === '.css') && content.includes('data:image/webp')) {
    failures.push(`${rel}: data:image/webp가 있습니다(장르 썸네일·히어로 사진이 인라인됨 — CSP img-src에 data: 없음).`);
  }
}
notes.push(`검사한 텍스트 파일 ${scanned}개, anon JWT ${anonJwts}개`);
notes.push(`'service_role' 문자열이 있는 파일(키 가드 코드여야 함): ${serviceRoleFiles.length > 0 ? serviceRoleFiles.join(', ') : '없음'}`);

// 6. robots.txt
if (!existsSync(join(targetDir, 'robots.txt'))) failures.push('robots.txt가 없습니다(public/robots.txt).');

// 7. 장르 썸네일·히어로 사진은 data: 인라인이 아니라 /assets/의 해시 파일이어야 한다. 모든 자산 이름은 세대 접두어로 시작한다
const distAssets = existsSync(join(targetDir, 'assets')) ? readdirSync(join(targetDir, 'assets')) : [];
if (distAssets.length === 0) failures.push('assets/ 폴더가 없거나 비어 있습니다.');
const unprefixedAssets = distAssets.filter((name) => !hasAssetNamePrefix(name));
if (unprefixedAssets.length > 0) {
  failures.push(
    `assets/에 세대 접두어(${ASSET_NAME_PREFIX}-)가 없는 파일 ${unprefixedAssets.length}개(예: ${unprefixedAssets[0]}) — vite.config.ts build.rolldownOptions.output 확인.`,
  );
} else if (distAssets.length > 0) {
  notes.push(`빌드 자산: ${distAssets.length}개, 모두 ${ASSET_NAME_PREFIX}- 접두어`);
}
const BUNDLED_IMAGE_GROUPS = [
  { label: '장르 썸네일', dir: join(projectRoot, 'src', 'assets', 'categories') },
  { label: '히어로 사진', dir: join(projectRoot, 'src', 'assets', 'hero') },
];
for (const group of BUNDLED_IMAGE_GROUPS) {
  const images = existsSync(group.dir) ? readdirSync(group.dir).filter((name) => name.endsWith('.webp')) : [];
  for (const image of images) {
    const stem = image.slice(0, -'.webp'.length);
    if (!distAssets.some((name) => isBuiltAssetOf(name, stem, 'webp'))) {
      failures.push(`${group.label} ${image}가 assets/에 파일로 없습니다(data: 인라인이면 CSP에 막힌다 — vite build.assetsInlineLimit 확인).`);
    }
  }
  notes.push(`${group.label} 파일: ${images.length}개 확인`);
}

// 8. 홈 화면 앱(PWA) 파일·매니페스트·헤더 — README "PWA(홈 화면 설치)", public/sw.js
const PWA_FILES = [
  'manifest.webmanifest',
  'sw.js',
  'offline.html',
  'offline.css',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];
for (const name of PWA_FILES) if (!existsSync(join(targetDir, name))) failures.push(`PWA 파일 ${name}이 없습니다(public/).`);
const indexHtml = existsSync(join(targetDir, 'index.html')) ? readFileSync(join(targetDir, 'index.html'), 'utf8') : '';
if (!/<link rel="manifest" href="\/manifest\.webmanifest"/.test(indexHtml)) failures.push('index.html에 <link rel="manifest" href="/manifest.webmanifest">가 없습니다.');
const appleTouchIcon = /<link rel="apple-touch-icon" href="(\/icons\/apple-touch-icon\.png[^"]*)"/.exec(indexHtml)?.[1];
if (!appleTouchIcon) failures.push('index.html에 apple-touch-icon 링크가 없습니다.');
/** 아이콘 주소 → dist 안 파일 경로(?v=N은 캐시 갱신용이라 파일 이름과 상관없다) */
const iconFilePath = (src) => src.split('?')[0].slice(1);
/** 화면에 쓰는 아이콘 주소(매니페스트 icons + apple-touch-icon) — 아래에서 sw.js PRECACHE_URLS·버전과 비교한다 */
const iconUrls = appleTouchIcon ? [appleTouchIcon] : [];
const manifestFile = join(targetDir, 'manifest.webmanifest');
if (existsSync(manifestFile)) {
  try {
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const required = { id: '/', start_url: '/', scope: '/', display: 'standalone', lang: 'ko', dir: 'ltr', short_name: 'HANPAN' };
    for (const [key, value] of Object.entries(required)) {
      if (manifest[key] !== value) failures.push(`manifest.webmanifest: ${key}가 ${JSON.stringify(value)}가 아닙니다.`);
    }
    if (typeof manifest.name !== 'string' || manifest.name.trim() === '') failures.push('manifest.webmanifest: name이 없습니다.');
    if ('orientation' in manifest) failures.push('manifest.webmanifest: orientation을 고정하지 않는다(가로·세로 모두).');
    const metaDescription = /<meta name="description" content="([^"]*)"/.exec(indexHtml)?.[1];
    if (manifest.description !== metaDescription) failures.push('manifest.webmanifest: description이 index.html의 description과 다릅니다.');
    const themeColor = /<meta name="theme-color" content="([^"]*)"/.exec(indexHtml)?.[1];
    if (manifest.theme_color !== themeColor || manifest.background_color !== themeColor) {
      failures.push('manifest.webmanifest: theme_color·background_color가 index.html의 theme-color와 다릅니다.');
    }
    const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
    for (const [sizes, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
      const icon = icons.find((item) => item.sizes === sizes && item.purpose === purpose && item.type === 'image/png');
      if (!icon) failures.push(`manifest.webmanifest: ${sizes} ${purpose} PNG 아이콘이 없습니다.`);
      else if (typeof icon.src !== 'string' || !icon.src.startsWith('/') || !existsSync(join(targetDir, iconFilePath(icon.src)))) {
        failures.push(`manifest.webmanifest: 아이콘 파일 ${icon.src}이 dist에 없습니다.`);
      }
    }
    for (const icon of icons) if (typeof icon.src === 'string') iconUrls.push(icon.src);
    // 바로가기(앱 아이콘을 길게 눌렀을 때 메뉴): 앱 안 경로만, 아이콘은 위 아이콘 파일을 같은 주소·버전으로 다시 쓴다
    const shortcuts = manifest.shortcuts === undefined ? [] : manifest.shortcuts;
    if (!Array.isArray(shortcuts)) failures.push('manifest.webmanifest: shortcuts가 배열이 아닙니다.');
    else {
      for (const shortcut of shortcuts) {
        const name = typeof shortcut?.name === 'string' ? shortcut.name : '';
        if (name.trim() === '') failures.push('manifest.webmanifest: 이름 없는 shortcuts 항목이 있습니다.');
        if (typeof shortcut?.url !== 'string' || !/^\/(?!\/)/.test(shortcut.url)) failures.push(`manifest.webmanifest: shortcuts "${name}"의 url이 앱 안 경로(/…)가 아닙니다.`);
        for (const icon of Array.isArray(shortcut?.icons) ? shortcut.icons : []) {
          if (typeof icon?.src !== 'string' || !icon.src.startsWith('/') || !existsSync(join(targetDir, iconFilePath(icon.src)))) {
            failures.push(`manifest.webmanifest: shortcuts "${name}"의 아이콘 파일이 dist에 없습니다.`);
          } else iconUrls.push(icon.src);
        }
      }
      notes.push(`매니페스트 바로가기: ${shortcuts.length}개`);
    }
  } catch (error) {
    failures.push(`manifest.webmanifest JSON을 해석하지 못했습니다: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (existsSync(headersFile)) {
  try {
    const rules = parseHeadersFile(readFileSync(headersFile, 'utf8'));
    const csp = parseCsp(headersForPath(rules, '/offline.html')['Content-Security-Policy'] ?? '');
    if (csp['manifest-src']?.join(' ') !== "'self'") failures.push(`${HEADERS_FILE_NAME}: CSP manifest-src가 'self'가 아닙니다.`);
    if (csp['worker-src']?.join(' ') !== "'self'") failures.push(`${HEADERS_FILE_NAME}: CSP worker-src가 'self'가 아닙니다.`);
    if (headersForPath(rules, '/sw.js')['Cache-Control'] !== 'no-cache') failures.push(`${HEADERS_FILE_NAME}: /sw.js에 Cache-Control no-cache가 없습니다.`);
    if (headersForPath(rules, '/manifest.webmanifest')['Content-Type'] !== 'application/manifest+json') {
      failures.push(`${HEADERS_FILE_NAME}: /manifest.webmanifest에 Content-Type application/manifest+json이 없습니다.`);
    }
  } catch {
    // 해석 실패는 3번에서 이미 실패로 적었다
  }
}
// 아이콘 주소의 ?v=N: /icons/*는 1시간 캐시이고 서비스 워커가 미리 받아 두므로(주소 단위) 파일 이름이 같으면 기기에 예전 아이콘이 남는다.
// 아이콘을 바꾸면 세 곳을 함께 올린다
const swFile = join(targetDir, 'sw.js');
const swSource = existsSync(swFile) ? readFileSync(swFile, 'utf8') : '';
const iconVersions = new Set(iconUrls.map((url) => /\?v=(\d+)$/.exec(url)?.[1] ?? ''));
for (const url of iconUrls) {
  if (!/\?v=\d+$/.test(url)) failures.push(`아이콘 주소 ${url}에 ?v=N(캐시 갱신용 버전)이 없습니다.`);
  if (swSource && !swSource.includes(`'${url}'`)) failures.push(`sw.js PRECACHE_URLS에 ${url}이 없습니다(주소·버전이 manifest·index.html과 같아야 한다).`);
}
const swIconUrls = [...swSource.matchAll(/'(\/icons\/[^']*)'/g)].map((match) => match[1]);
for (const url of swIconUrls) if (!iconUrls.includes(url)) failures.push(`sw.js PRECACHE_URLS의 ${url}이 manifest·index.html의 아이콘 주소와 다릅니다.`);
if (iconVersions.size > 1) failures.push(`아이콘 주소의 버전이 서로 다릅니다(${[...iconVersions].map((v) => `?v=${v}`).join(', ')}).`);
notes.push(`PWA 파일: ${PWA_FILES.filter((name) => existsSync(join(targetDir, name))).length}/${PWA_FILES.length}개 확인`);
notes.push(`PWA 아이콘 주소: ${new Set(iconUrls).size}개, 버전 ${[...iconVersions].map((v) => `?v=${v}`).join(', ') || '없음'}`);

// 9. 링크 미리보기(Open Graph) — index.html, public/og-image.png, vite.config.ts(VITE_SITE_URL로 절대 주소)
const metaContent = (attribute, key) =>
  new RegExp(`<meta ${attribute}="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" content="([^"]*)"`).exec(indexHtml)?.[1];
const ogRequired = {
  'og:type': 'website',
  'og:locale': 'ko_KR',
  'og:image:width': '1200',
  'og:image:height': '630',
};
for (const [key, value] of Object.entries(ogRequired)) {
  if (metaContent('property', key) !== value) failures.push(`index.html: ${key}가 ${value}가 아닙니다.`);
}
for (const key of ['og:site_name', 'og:image:alt']) if (!metaContent('property', key)?.trim()) failures.push(`index.html: ${key}가 없습니다.`);
if (metaContent('name', 'twitter:card') !== 'summary_large_image') failures.push('index.html: twitter:card가 summary_large_image가 아닙니다.');
const pageTitle = /<title>([^<]*)<\/title>/.exec(indexHtml)?.[1];
if (!metaContent('property', 'og:title') || metaContent('property', 'og:title') !== pageTitle) failures.push('index.html: og:title이 없거나 <title>과 다릅니다.');
if (!metaContent('property', 'og:description') || metaContent('property', 'og:description') !== metaContent('name', 'description')) {
  failures.push('index.html: og:description이 없거나 description과 다릅니다.');
}
const ogImage = metaContent('property', 'og:image');
const ogUrl = metaContent('property', 'og:url');
const siteForOg = parseSiteOrigin(loadEnv(mode, projectRoot, 'VITE_').VITE_SITE_URL);
if (!ogImage) {
  failures.push('index.html: og:image가 없습니다.');
} else {
  if (siteForOg.origin) {
    // VITE_SITE_URL이 https origin → 그 origin의 절대 주소 + og:url
    if (!ogImage.startsWith(`${siteForOg.origin}/`)) failures.push('index.html: og:image가 VITE_SITE_URL 기준 절대 주소가 아닙니다(같은 env로 다시 빌드하세요).');
    if (ogUrl !== `${siteForOg.origin}/`) failures.push('index.html: og:url이 없거나 VITE_SITE_URL origin과 다릅니다.');
  } else {
    if (!/^\/(?!\/)/.test(ogImage)) failures.push('index.html: VITE_SITE_URL이 https origin이 아닌데 og:image가 상대 주소(/…)가 아닙니다.');
    if (ogUrl !== undefined) failures.push('index.html: VITE_SITE_URL이 https origin이 아닌데 og:url이 있습니다.');
  }
  const { pathname, search } = new URL(ogImage, 'https://check-dist.invalid');
  if (!/^\?v=\d+$/.test(search)) failures.push(`index.html: og:image 주소에 ?v=N(캐시 갱신용 버전)이 없습니다.`);
  const ogFile = join(targetDir, ...pathname.slice(1).split('/'));
  if (!existsSync(ogFile)) failures.push(`링크 미리보기 그림 ${pathname}이 dist에 없습니다(public/og-image.png).`);
  else {
    const png = readFileSync(ogFile);
    const isPng = png.length > 24 && png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const size = isPng ? { width: png.readUInt32BE(16), height: png.readUInt32BE(20) } : null;
    if (!size || size.width !== 1200 || size.height !== 630) failures.push(`링크 미리보기 그림 ${pathname}이 1200×630 PNG가 아닙니다.`);
    else notes.push(`링크 미리보기: ${pathname} 1200×630 ${png.length}B, og:image ${siteForOg.origin ? '절대 주소(VITE_SITE_URL) + og:url' : '상대 주소(VITE_SITE_URL이 https origin 아님)'}`);
  }
  if (existsSync(headersFile)) {
    try {
      const rules = parseHeadersFile(readFileSync(headersFile, 'utf8'));
      if (!/max-age=\d+/.test(headersForPath(rules, pathname)['Cache-Control'] ?? '')) failures.push(`${HEADERS_FILE_NAME}: ${pathname}에 Cache-Control 캐시 규칙이 없습니다.`);
    } catch {
      // 해석 실패는 3번에서 이미 실패로 적었다
    }
  }
}

// 10. 안드로이드 앱(TWA) 연결 파일 — 빌드 전용 env TWA_PACKAGE_NAME·TWA_SHA256_FINGERPRINTS(docs/APP_RELEASE.md). 값은 출력하지 않는다
const assetLinksFile = join(targetDir, ...ASSET_LINKS_PATH.split('/'));
let twa = null;
try {
  twa = parseTwaConfig(loadEnv(mode, projectRoot, 'TWA_'));
} catch (error) {
  failures.push(`TWA_* 환경 변수: ${error instanceof Error ? error.message : String(error)}`);
}
if (existsSync(assetLinksFile)) {
  let statements;
  try {
    statements = JSON.parse(readFileSync(assetLinksFile, 'utf8'));
  } catch {
    failures.push(`${ASSET_LINKS_PATH}이 올바른 JSON이 아닙니다.`);
  }
  if (statements !== undefined) {
    for (const problem of validateAssetLinks(statements)) failures.push(`${ASSET_LINKS_PATH}: ${problem}`);
    if (!twa) failures.push(`${ASSET_LINKS_PATH}이 있는데 TWA_* 환경 변수가 없습니다(예전 빌드 결과가 남았는지 확인 — 같은 env로 다시 빌드하세요).`);
    else if (JSON.stringify(statements) !== JSON.stringify(buildAssetLinks(twa))) {
      failures.push(`${ASSET_LINKS_PATH}이 현재 TWA_* 환경 변수로 만든 내용과 다릅니다(같은 env로 다시 빌드하세요).`);
    }
  }
  if (existsSync(headersFile)) {
    try {
      const rules = parseHeadersFile(readFileSync(headersFile, 'utf8'));
      if (headersForPath(rules, ASSET_LINKS_URL_PATH)['Content-Type'] !== 'application/json') {
        failures.push(`${HEADERS_FILE_NAME}: ${ASSET_LINKS_URL_PATH}에 Content-Type application/json이 없습니다.`);
      }
    } catch {
      // 해석 실패는 3번에서 이미 실패로 적었다
    }
  }
  notes.push(`안드로이드 앱 연결: ${ASSET_LINKS_PATH} 있음(지문 ${twa ? twa.fingerprints.length : '?'}개)`);
} else if (twa) {
  failures.push(`TWA_* 환경 변수가 있는데 ${ASSET_LINKS_PATH}이 없습니다(vite.config.ts가 만든다 — 같은 env로 다시 빌드하세요).`);
} else {
  notes.push('안드로이드 앱 연결: 없음(TWA_* 환경 변수 없음)');
}

if (failures.length > 0) {
  console.error(`[check:dist] 실패(${label}, mode=${mode}): ${failures.length}건`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`[check:dist] 통과: ${label} (mode=${mode})`);
for (const note of notes) console.log(`  - ${note}`);
