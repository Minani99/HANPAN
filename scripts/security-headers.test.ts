import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSET_FILE_NAMES, ASSET_NAME_PREFIX, hasAssetNamePrefix, isBuiltAssetOf } from './lib/asset-names.mjs';
import {
  ASSET_CACHE_CONTROL,
  ASSET_LINKS_URL_PATH,
  FONT_CDN_SOURCE,
  MAX_PUBLIC_FILE_MAX_AGE,
  PUBLIC_FILE_CACHE_CONTROL,
  cacheControlProblem,
  HeadersConfigError,
  KAKAO_MAP_CONNECT_SOURCES,
  KAKAO_MAP_IMG_SOURCES,
  KAKAO_MAP_SCRIPT_SOURCES,
  MAX_HEADERS_LINE_LENGTH,
  buildCsp,
  buildHeaderRules,
  cspDirectives,
  headersForPath,
  parseCsp,
  parseHeadersFile,
  parseKakaoMapKey,
  parseSupabaseOrigin,
  pathMatches,
  renderHeadersFile,
} from './lib/security-headers.mjs';

/** 보안 헤더 생성(scripts/write-headers.mjs가 쓰는 순수 함수). 정책 근거: docs/SECURITY.md §7 */

function reasonOf(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    expect(error).toBeInstanceOf(HeadersConfigError);
    return (error as HeadersConfigError).reason;
  }
}

describe('parseSupabaseOrigin (VITE_SUPABASE_URL → connect-src origin)', () => {
  it('값이 없거나 공백뿐이면 null(설정 없음)', () => {
    expect(parseSupabaseOrigin(undefined)).toBeNull();
    expect(parseSupabaseOrigin(null)).toBeNull();
    expect(parseSupabaseOrigin('')).toBeNull();
    expect(parseSupabaseOrigin('   ')).toBeNull();
  });

  it('https origin만 받고 정리된 origin을 돌려준다(대문자 호스트·끝의 / 하나·앞뒤 공백·기본 포트)', () => {
    expect(parseSupabaseOrigin('https://example-ref.supabase.co')).toBe('https://example-ref.supabase.co');
    expect(parseSupabaseOrigin('https://Example-Ref.Supabase.co/')).toBe('https://example-ref.supabase.co');
    expect(parseSupabaseOrigin('  https://example-ref.supabase.co \n')).toBe('https://example-ref.supabase.co');
    expect(parseSupabaseOrigin('https://example-ref.supabase.co:443')).toBe('https://example-ref.supabase.co');
    expect(parseSupabaseOrigin('https://db.example.test:8443')).toBe('https://db.example.test:8443');
  });

  it('https가 아니면 거부(not_https)', () => {
    expect(reasonOf(() => parseSupabaseOrigin('http://example-ref.supabase.co'))).toBe('not_https');
    expect(reasonOf(() => parseSupabaseOrigin('http://127.0.0.1:54321'))).toBe('not_https');
    expect(reasonOf(() => parseSupabaseOrigin('ftp://example-ref.supabase.co'))).toBe('not_https');
    expect(reasonOf(() => parseSupabaseOrigin('javascript:alert(1)'))).toBe('not_https');
  });

  it('경로·쿼리·해시가 있으면 거부(has_path)', () => {
    expect(reasonOf(() => parseSupabaseOrigin('https://example-ref.supabase.co/rest/v1'))).toBe('has_path');
    expect(reasonOf(() => parseSupabaseOrigin('https://example-ref.supabase.co//'))).toBe('has_path');
    expect(reasonOf(() => parseSupabaseOrigin('https://example-ref.supabase.co?x=1'))).toBe('has_path');
    expect(reasonOf(() => parseSupabaseOrigin('https://example-ref.supabase.co?'))).toBe('has_path');
    expect(reasonOf(() => parseSupabaseOrigin('https://example-ref.supabase.co#frag'))).toBe('has_path');
  });

  it('형식 오류는 거부(format): 스킴 없음·사용자 정보·잘못된 호스트·포트', () => {
    for (const value of [
      'example-ref.supabase.co',
      'https//example-ref.supabase.co',
      'https://',
      'https://user:pass@example-ref.supabase.co',
      'https://exa_mple.supabase.co',
      'https://-bad.supabase.co',
      'https://한글.supabase.co',
      'https://example-ref.supabase.co:0',
      'https://example-ref.supabase.co:99999',
    ]) {
      expect(reasonOf(() => parseSupabaseOrigin(value)), value).toBe('format');
    }
  });

  it('줄바꿈·세미콜론·공백·따옴표로 헤더·CSP를 조작하려는 입력은 거부(URL 파서가 지우기 전에 막는다)', () => {
    for (const value of [
      'https://example-ref.supabase.co\nX-Injected: 1',
      'https://example-ref.supabase.co\r\n  Content-Security-Policy: default-src *',
      'https://exa\nmple-ref.supabase.co',
      'https://exa\tmple-ref.supabase.co',
      "https://example-ref.supabase.co; script-src 'unsafe-inline'",
      'https://example-ref.supabase.co;',
      'https://example-ref.supabase.co https://evil.example',
      "https://example-ref.supabase.co'",
      'https://example-ref.supabase.co,https://evil.example',
      'https://example-ref.supabase.co\\evil',
      'https://example-ref.supabase.co\u0000',
    ]) {
      expect(reasonOf(() => parseSupabaseOrigin(value)), JSON.stringify(value)).toBe('format');
    }
  });

  it('오류 메시지에 입력값을 넣지 않는다', () => {
    let caught: unknown = null;
    try {
      parseSupabaseOrigin('https://example-ref.supabase.co\nX-Secret: zzz');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(HeadersConfigError);
    expect((caught as Error).message).not.toContain('zzz');
    expect((caught as Error).message).not.toContain('example-ref');
  });
});

describe('CSP와 _headers 생성', () => {
  it('Supabase 설정이 있으면 connect-src에 그 origin만 더하고, 없으면 self만', () => {
    const withSupabase = parseCsp(buildCsp('https://example-ref.supabase.co'));
    const without = parseCsp(buildCsp(null));
    expect(withSupabase['connect-src']).toEqual(["'self'", 'https://example-ref.supabase.co']);
    expect(without['connect-src']).toEqual(["'self'"]);
    // connect-src 말고는 같다
    expect({ ...withSupabase, 'connect-src': [] }).toEqual({ ...without, 'connect-src': [] });
  });

  it('정책 전체(바꾸면 docs/SECURITY.md §7과 함께 고친다)', () => {
    expect(buildCsp(null)).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self' https://cdn.jsdelivr.net/gh/sun-typeface/; " +
        "font-src https://cdn.jsdelivr.net/gh/sun-typeface/; img-src 'self'; connect-src 'self'; manifest-src 'self'; " +
        "worker-src 'self'; frame-ancestors 'none'; " +
        "base-uri 'self'; form-action 'self'; object-src 'none'",
    );
    const csp = parseCsp(buildCsp('https://example-ref.supabase.co'));
    // 인라인·eval·와일드카드를 허용하지 않는다
    for (const values of Object.values(csp)) {
      for (const value of values) {
        expect(value).not.toMatch(/unsafe-|^\*$|^https:$|^data:$|^blob:$|^wss?:/);
      }
    }
    expect(FONT_CDN_SOURCE.endsWith('/')).toBe(true);
    expect(cspDirectives(null).every(([, , reason]) => reason.length > 0)).toBe(true);
  });

  it('_headers 파일: 경로 규칙 6개(/*, /assets/*, /sw.js, /manifest.webmanifest, /icons/*, /og-image.png)와 보안 헤더, 되읽으면 같은 규칙', () => {
    const rules = buildHeaderRules({ supabaseOrigin: 'https://example-ref.supabase.co' });
    expect(rules.map((rule) => rule.path)).toEqual(['/*', '/assets/*', '/sw.js', '/manifest.webmanifest', '/icons/*', '/og-image.png']);
    const text = renderHeadersFile(rules, ['생성 파일']);
    expect(text.startsWith('# 생성 파일\n/*\n  Content-Security-Policy: ')).toBe(true);
    expect(parseHeadersFile(text)).toEqual(rules);
    for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(MAX_HEADERS_LINE_LENGTH);

    const page = headersForPath(rules, '/meetings/abc');
    expect(Object.keys(page)).toEqual([
      'Content-Security-Policy',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
      'X-Frame-Options',
      'Cross-Origin-Opener-Policy',
      'Strict-Transport-Security',
    ]);
    expect(page['X-Frame-Options']).toBe('DENY');
    expect(page['Strict-Transport-Security']).toBe('max-age=31536000');
    expect(page['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    expect(page['Cache-Control']).toBeUndefined();
    const asset = headersForPath(rules, `/assets/${ASSET_NAME_PREFIX}-index-abc123.js`);
    // 배포 직후 SPA 폴백 HTML이 자산 주소로 오래 캐시되지 않게 매번 재검증(2026-12-22 — 예전 값은 1년·immutable)
    expect(asset['Cache-Control']).toBe('public, max-age=0, must-revalidate');
    expect(asset['Content-Security-Policy']).toBeDefined();
  });

  it('캐시 규칙 회귀 방지: 어느 경로에도 immutable이 없고, /assets/*는 매번 재검증, 해시 없는 공개 파일은 1시간 이하', () => {
    for (const options of [{ supabaseOrigin: null }, { supabaseOrigin: null, assetLinks: true }]) {
      const rules = buildHeaderRules(options);
      for (const rule of rules) {
        const cacheControl = rule.headers.find(([name]) => name === 'Cache-Control')?.[1];
        if (cacheControl === undefined) continue;
        const limit = rule.path === '/assets/*' ? 0 : MAX_PUBLIC_FILE_MAX_AGE;
        expect(cacheControlProblem(cacheControl, { maxAge: limit }), rule.path).toBeNull();
      }
    }
    expect(ASSET_CACHE_CONTROL).toBe('public, max-age=0, must-revalidate');
    expect(PUBLIC_FILE_CACHE_CONTROL).toBe('public, max-age=3600');
    expect(MAX_PUBLIC_FILE_MAX_AGE).toBe(3600);
    // 점검 함수가 잡아야 하는 값
    expect(cacheControlProblem('public, max-age=31536000, immutable', { maxAge: 0 })).toMatch(/immutable/);
    expect(cacheControlProblem('public, max-age=0, immutable', { maxAge: 0 })).toMatch(/immutable/);
    expect(cacheControlProblem('public, max-age=60, must-revalidate', { maxAge: 0 })).toMatch(/max-age=60/);
    expect(cacheControlProblem('public, s-maxage=86400, max-age=0, must-revalidate', { maxAge: 0 })).toMatch(/s-maxage=86400/);
    expect(cacheControlProblem('public, max-age=0', { maxAge: 0 })).toMatch(/must-revalidate/);
    expect(cacheControlProblem('public, max-age=604800', { maxAge: MAX_PUBLIC_FILE_MAX_AGE })).toMatch(/604800/);
    expect(cacheControlProblem('public', { maxAge: MAX_PUBLIC_FILE_MAX_AGE })).toMatch(/max-age가 없습니다/);
    expect(cacheControlProblem(undefined, { maxAge: 0 })).toMatch(/없습니다/);
    expect(cacheControlProblem('', { maxAge: 0 })).toMatch(/없습니다/);
    // 통과해야 하는 값
    expect(cacheControlProblem('public, max-age=3600', { maxAge: MAX_PUBLIC_FILE_MAX_AGE })).toBeNull();
    expect(cacheControlProblem('no-cache', { maxAge: 0 })).toBeNull();
    expect(cacheControlProblem('Public, Max-Age=0, Must-Revalidate', { maxAge: 0 })).toBeNull();
  });

  it('빌드 자산 이름: JS 진입점·청크·CSS·이미지 모두 같은 세대 접두어, /assets/ 경로는 그대로', () => {
    expect(ASSET_NAME_PREFIX).toMatch(/^g\d+$/);
    expect(ASSET_FILE_NAMES).toEqual({
      entryFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash].js`,
      chunkFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash].js`,
      assetFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash][extname]`,
    });
    expect(hasAssetNamePrefix(`${ASSET_NAME_PREFIX}-index-AbC123.css`)).toBe(true);
    expect(hasAssetNamePrefix('index-AbC123.css')).toBe(false);
    expect(isBuiltAssetOf(`${ASSET_NAME_PREFIX}-party-DiQRIUKa.webp`, 'party', 'webp')).toBe(true);
    expect(isBuiltAssetOf('party-DiQRIUKa.webp', 'party', 'webp')).toBe(false);
    expect(isBuiltAssetOf(`${ASSET_NAME_PREFIX}-party-DiQRIUKa.png`, 'party', 'webp')).toBe(false);
    expect(isBuiltAssetOf(`${ASSET_NAME_PREFIX}-party-.webp`, 'party', 'webp')).toBe(false);
    expect(isBuiltAssetOf(`${ASSET_NAME_PREFIX}-holdem_social-CdAuIsT0.webp`, 'holdem', 'webp')).toBe(false);
  });

  it('PWA 파일: sw.js는 no-cache, 매니페스트는 형식·짧은 캐시, 아이콘은 1시간, 오프라인 화면은 다른 페이지와 같은 보안 헤더', () => {
    const rules = buildHeaderRules({ supabaseOrigin: null });
    const page = headersForPath(rules, '/meetings/abc');
    const sw = headersForPath(rules, '/sw.js');
    expect(sw['Cache-Control']).toBe('no-cache');
    expect(sw['Content-Security-Policy']).toBe(page['Content-Security-Policy']);
    const manifest = headersForPath(rules, '/manifest.webmanifest');
    expect(manifest['Content-Type']).toBe('application/manifest+json');
    expect(manifest['Cache-Control']).toBe('public, max-age=3600');
    expect(headersForPath(rules, '/icons/icon-512.png')['Cache-Control']).toBe('public, max-age=3600');
    // 매니페스트의 아이콘 주소는 ?v=N(갱신용)이 붙는다 — 경로 규칙은 경로만 보므로 같은 1시간 캐시를 받는다
    const manifestPath = join(import.meta.dirname, '..', 'public', 'manifest.webmanifest');
    const { icons: manifestIcons } = JSON.parse(readFileSync(manifestPath, 'utf8')) as { icons: Array<{ src: string }> };
    expect(manifestIcons).toHaveLength(3);
    for (const { src } of manifestIcons) {
      const { pathname, search } = new URL(src, 'https://example.test');
      expect(search, src).toMatch(/^\?v=\d+$/);
      expect(headersForPath(rules, pathname)['Cache-Control'], src).toBe('public, max-age=3600');
    }
    // 오프라인 화면(public/offline.html — 서비스 워커가 미리 받아 둔다)
    expect(headersForPath(rules, '/offline.html')).toEqual(page);
    const csp = parseCsp(page['Content-Security-Policy'] ?? '');
    expect(csp['manifest-src']).toEqual(["'self'"]);
    expect(csp['worker-src']).toEqual(["'self'"]);
    // 매니페스트·아이콘 규칙이 다른 경로에 붙지 않는다
    expect(page['Content-Type']).toBeUndefined();
    expect(headersForPath(rules, '/sw.json')['Cache-Control']).toBeUndefined();
  });

  it('링크 미리보기 그림(/og-image.png): 아이콘과 같은 1시간 캐시, 보안 헤더는 다른 파일과 같다', () => {
    const rules = buildHeaderRules({ supabaseOrigin: null });
    const page = headersForPath(rules, '/meetings/abc');
    const og = headersForPath(rules, '/og-image.png');
    expect(og['Cache-Control']).toBe('public, max-age=3600');
    expect(og['Content-Security-Policy']).toBe(page['Content-Security-Policy']);
    // index.html의 og:image 주소는 ?v=N이 붙는다 — 경로 규칙은 경로만 본다
    const indexHtml = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');
    const ogImage = /<meta property="og:image" content="([^"]*)"/.exec(indexHtml)?.[1] ?? '';
    const { pathname, search } = new URL(ogImage, 'https://example.test');
    expect(pathname).toBe('/og-image.png');
    expect(search).toMatch(/^\?v=\d+$/);
    expect(headersForPath(rules, '/og-image.png.map')['Cache-Control']).toBeUndefined();
  });

  it('안드로이드 앱 연결 파일(/.well-known/assetlinks.json): 파일이 있는 빌드에만 JSON 형식·1시간 캐시 규칙', () => {
    const without = buildHeaderRules({ supabaseOrigin: null });
    expect(without.map((rule) => rule.path)).not.toContain(ASSET_LINKS_URL_PATH);
    // 파일이 없으면 그 주소는 SPA 폴백(index.html)이라 JSON 형식 헤더를 붙이지 않는다
    expect(headersForPath(without, ASSET_LINKS_URL_PATH)['Content-Type']).toBeUndefined();

    const rules = buildHeaderRules({ supabaseOrigin: null, assetLinks: true });
    expect(rules.map((rule) => rule.path).at(-1)).toBe(ASSET_LINKS_URL_PATH);
    const links = headersForPath(rules, ASSET_LINKS_URL_PATH);
    expect(links['Content-Type']).toBe('application/json');
    expect(links['Cache-Control']).toBe('public, max-age=3600');
    expect(links['Content-Security-Policy']).toBe(headersForPath(rules, '/')['Content-Security-Policy']);
    const text = renderHeadersFile(rules);
    expect(text).toContain(`${ASSET_LINKS_URL_PATH}\n  Content-Type: application/json\n  Cache-Control: public, max-age=3600\n`);
    expect(parseHeadersFile(text)).toEqual(rules);
    expect(headersForPath(rules, '/.well-known/other.json')['Content-Type']).toBeUndefined();
  });

  it('헤더 값에 줄바꿈이 있거나 줄이 너무 길면 파일을 만들지 않는다', () => {
    expect(() => renderHeadersFile([{ path: '/*', headers: [['X-Test', 'a\nb']] }])).toThrow(/줄바꿈/);
    expect(() => renderHeadersFile([{ path: '/*', headers: [['X-Test', 'a\rb']] }])).toThrow(/줄바꿈/);
    expect(() => renderHeadersFile([{ path: '/*', headers: [['X Bad', 'v']] }])).toThrow(/이름/);
    expect(() => renderHeadersFile([{ path: '/*\n/x', headers: [] }])).toThrow(/경로/);
    expect(() => renderHeadersFile([{ path: '/*', headers: [['X-Long', 'a'.repeat(MAX_HEADERS_LINE_LENGTH)]] }])).toThrow(/2000/);
  });

  it('_headers 파일: 카카오맵 키가 있는 빌드도 한 줄 2000자 안, 되읽으면 같은 규칙', () => {
    const rules = buildHeaderRules({ supabaseOrigin: 'https://example-ref.supabase.co', kakaoMap: true });
    const text = renderHeadersFile(rules);
    expect(parseHeadersFile(text)).toEqual(rules);
    for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(MAX_HEADERS_LINE_LENGTH);
    expect(headersForPath(rules, '/venues/abc')['Content-Security-Policy']).toBe(
      buildCsp('https://example-ref.supabase.co', { kakaoMap: true }),
    );
    // 기본값(kakaoMap 생략)은 키 없는 빌드와 같다
    expect(buildHeaderRules({ supabaseOrigin: null })).toEqual(buildHeaderRules({ supabaseOrigin: null, kakaoMap: false }));
  });

  it('경로 패턴: *는 아무 글자나(0개 이상), 나머지는 글자 그대로', () => {
    expect(pathMatches('/*', '/')).toBe(true);
    expect(pathMatches('/*', '/admin')).toBe(true);
    expect(pathMatches('/assets/*', '/assets/a.js')).toBe(true);
    expect(pathMatches('/assets/*', '/assetsx/a.js')).toBe(false);
    expect(pathMatches('/assets/*', '/meetings/assets/a.js')).toBe(false);
    expect(pathMatches('/a.b', '/axb')).toBe(false);
  });

  it('parseHeadersFile: 주석·빈 줄 무시, 경로 없이 시작하는 헤더 줄·콜론 없는 줄은 오류', () => {
    expect(parseHeadersFile('# c\n\n/x\n  A: 1\n  B: a: b\n')).toEqual([{ path: '/x', headers: [['A', '1'], ['B', 'a: b']] }]);
    expect(() => parseHeadersFile('  A: 1\n')).toThrow();
    expect(() => parseHeadersFile('/x\n  broken\n')).toThrow();
  });
});

describe('카카오맵 키가 있는 빌드의 CSP (VITE_KAKAO_MAP_JS_KEY — docs/SECURITY.md §7.1)', () => {
  it('키가 없으면 기존 정책 그대로(옵션 생략·false 같음)', () => {
    expect(buildCsp(null, { kakaoMap: false })).toBe(buildCsp(null));
    expect(buildCsp('https://example-ref.supabase.co', {})).toBe(buildCsp('https://example-ref.supabase.co'));
    const csp = parseCsp(buildCsp('https://example-ref.supabase.co'));
    for (const values of Object.values(csp)) for (const value of values) expect(value).not.toMatch(/kakao/);
  });

  it('키가 있으면 script·img·connect에만 카카오 호스트를 더한다(나머지 지시어는 같다)', () => {
    const withKakao = parseCsp(buildCsp('https://example-ref.supabase.co', { kakaoMap: true }));
    const without = parseCsp(buildCsp('https://example-ref.supabase.co'));
    // 2026-12-02 실제 키로 받은 로더 설정(RESOURCE_DOMAIN·URI_FUNC) 기준 — docs/SECURITY.md §7.1
    expect(withKakao['script-src']).toEqual(["'self'", 'https://dapi.kakao.com', 'https://t1.kakaocdn.net']);
    expect(withKakao['img-src']).toEqual([
      "'self'",
      'https://t1.kakaocdn.net',
      'https://mts.kakaocdn.net',
      'https://map.kakaocdn.net',
      'https://image.kakaocdn.net',
    ]);
    expect(withKakao['connect-src']).toEqual(["'self'", 'https://example-ref.supabase.co', 'https://dapi.kakao.com']);
    expect(parseCsp(buildCsp(null, { kakaoMap: true }))['connect-src']).toEqual(["'self'", 'https://dapi.kakao.com']);
    const others = (csp: Record<string, string[]>) => ({ ...csp, 'script-src': [], 'img-src': [], 'connect-src': [] });
    expect(others(withKakao)).toEqual(others(without));
    // 상수와 생성 결과가 같다
    expect(withKakao['script-src']?.slice(1)).toEqual([...KAKAO_MAP_SCRIPT_SOURCES]);
    expect(withKakao['img-src']?.slice(1)).toEqual([...KAKAO_MAP_IMG_SOURCES]);
    expect(withKakao['connect-src']?.slice(2)).toEqual([...KAKAO_MAP_CONNECT_SOURCES]);
  });

  it('카카오 출처도 인라인·eval·와일드카드·스킴 전체·http를 허용하지 않는다(style-src는 그대로 self + 글꼴 경로)', () => {
    const csp = parseCsp(buildCsp('https://example-ref.supabase.co', { kakaoMap: true }));
    for (const values of Object.values(csp)) {
      for (const value of values) {
        expect(value).not.toMatch(/unsafe-|\*|^https:$|^http:|^data:$|^blob:$|^wss?:/);
      }
    }
    expect(csp['style-src']).toEqual(["'self'", FONT_CDN_SOURCE]);
    expect(csp['style-src-attr']).toBeUndefined();
    expect(cspDirectives(null, { kakaoMap: true }).every(([, , reason]) => reason.length > 0)).toBe(true);
  });

  it('예전 호스트(daumcdn.net)·쓰지 않는 기능의 호스트(TUNNELING ssl·정적 지도 spi·로드뷰 rv)는 넣지 않는다', () => {
    const text = buildCsp('https://example-ref.supabase.co', { kakaoMap: true });
    expect(text).not.toContain('daumcdn.net');
    for (const host of ['ssl.kakaocdn.net', 'spi.map.kakao.com', 'rv.map.kakao.com']) expect(text).not.toContain(host);
  });

  it('parseKakaoMapKey: 없음·공백 → false, 영문·숫자·_·- 128자 이하 → true, 그 밖은 빌드 실패(입력값은 메시지에 없음)', () => {
    expect(parseKakaoMapKey(undefined)).toBe(false);
    expect(parseKakaoMapKey(null)).toBe(false);
    expect(parseKakaoMapKey('')).toBe(false);
    expect(parseKakaoMapKey('   ')).toBe(false);
    expect(parseKakaoMapKey('kakao-js-key-dummy')).toBe(true);
    expect(parseKakaoMapKey(' 0123456789abcdef0123456789abcdef ')).toBe(true);
    for (const bad of ['key with space', 'key;script-src *', 'key\nX-Injected: 1', 'a'.repeat(129), '한글키값']) {
      let caught: unknown = null;
      try {
        parseKakaoMapKey(bad);
      } catch (error) {
        caught = error;
      }
      expect(caught, JSON.stringify(bad)).toBeInstanceOf(HeadersConfigError);
      expect((caught as HeadersConfigError).reason).toBe('kakao_key_format');
      expect((caught as Error).message).not.toContain(bad.trim());
    }
  });
});
