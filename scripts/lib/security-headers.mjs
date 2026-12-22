/**
 * Cloudflare Pages 보안 헤더 파일(`_headers`) 생성·해석 — 순수 함수만 둔다(파일·환경 변수 접근 없음).
 *
 * 쓰는 곳
 * - scripts/write-headers.mjs: `npm run build`의 vite build 뒤에 dist/_headers를 쓴다.
 * - vite.config.ts: `vite preview`가 빌드 결과의 _headers를 Cloudflare Pages처럼 응답에 붙인다(CSP 스모크 테스트).
 * - scripts/check-dist.mjs: 빌드 결과 점검. scripts/security-headers.test.ts: 단위 테스트.
 *
 * 정책 근거는 docs/SECURITY.md §7. 항목을 바꾸면 문서와 테스트를 함께 고친다.
 */

export const HEADERS_FILE_NAME = '_headers';

/** Cloudflare Pages `_headers`의 한 줄 최대 길이(공식 문서 기준 2,000자) */
export const MAX_HEADERS_LINE_LENGTH = 2000;

/**
 * SUIT 글꼴(index.html의 jsDelivr 링크)이 있는 경로. CSS와 글꼴 파일이 모두 이 아래에 있다.
 * 호스트 전체(cdn.jsdelivr.net)가 아니라 SUIT 저장소 경로만 허용한다. 끝의 `/`는 "이 경로 아래 전부"라는 뜻이다.
 * 버전 표기(`SUIT@2` → `SUIT@2.x.y`)를 바꿔도 맞도록 저장소 경로까지만 적는다.
 */
export const FONT_CDN_SOURCE = 'https://cdn.jsdelivr.net/gh/sun-typeface/';

/*
 * 카카오맵 JavaScript SDK 출처(VITE_KAKAO_MAP_JS_KEY가 있는 빌드에만 넣는다 — 키가 없으면 정책은 그대로).
 * 근거(docs/SECURITY.md §7.1): 2026-12-02 등록된 실제 JavaScript 키로 받은 로더 설정 + 그 로더가 고른 파일.
 * - 로더 https://dapi.kakao.com/v2/maps/sdk.js의 RESOURCE_DOMAIN = { STATIC: t1.kakaocdn.net, STATIC_MAP: spi.map.kakao.com,
 *   TUNNELING: ssl.kakaocdn.net }. 본 스크립트·services 라이브러리는 t1.kakaocdn.net(mapjsapi/js/main/4.5.31/kakao.js,
 *   mapjsapi/js/libs/services/1.1.5/services.js). 이전(daumcdn.net) 호스트는 더 이상 쓰지 않는다.
 * - 이미지: 마커·컨트롤·로고·범위 밖 타일(white.png)은 STATIC의 mapjsapi/images/(t1.kakaocdn.net).
 *   타일(로더 URI_FUNC): 기본 지도 ROADMAP·ROADMAP_HD와 오버레이 mts.kakaocdn.net, 스카이뷰 map.kakaocdn.net,
 *   하이브리드(실시간 도로) image.kakaocdn.net.
 * - services.js(1.1.5)는 XMLHttpRequest로 https://dapi.kakao.com/v2/local/geo/·/v2/local/search/만 부른다 → connect-src.
 * - 넣지 않는 것: ssl.kakaocdn.net(kakao.maps.TUNNELING 옵션을 켤 때만 — 앱은 켜지 않음), spi.map.kakao.com(정적 지도
 *   StaticMap 이미지만 — 앱은 쓰지 않음), rv.map.kakao.com·로드뷰 스크립트(로드뷰 — 쓰지 않음).
 * - 와일드카드(*.kakaocdn.net)는 쓰지 않는다. 필요한 호스트만 적는다. 카카오가 호스트를 바꾸면 지도가 막힌다
 *   (docs/DEPLOYMENT.md §5.1 운영 주의) — 그때 이 목록과 문서·테스트를 함께 고친다.
 */
export const KAKAO_MAP_SCRIPT_SOURCES = Object.freeze(['https://dapi.kakao.com', 'https://t1.kakaocdn.net']);
export const KAKAO_MAP_IMG_SOURCES = Object.freeze([
  'https://t1.kakaocdn.net',
  'https://mts.kakaocdn.net',
  'https://map.kakaocdn.net',
  'https://image.kakaocdn.net',
]);
export const KAKAO_MAP_CONNECT_SOURCES = Object.freeze(['https://dapi.kakao.com']);

/** 앱(src/lib/env.ts KAKAO_MAP_JS_KEY_PATTERN)과 같은 규칙: 영문·숫자·_·- 1~128자 */
const KAKAO_MAP_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export class HeadersConfigError extends Error {
  /**
   * @param {string} message 사람이 읽을 안내(입력값은 넣지 않는다 — 제어 문자 등이 로그에 섞이지 않게)
   * @param {'not_https' | 'has_path' | 'format' | 'kakao_key_format'} reason
   */
  constructor(message, reason) {
    super(message);
    this.name = 'HeadersConfigError';
    this.reason = reason;
  }
}

// 호스트 이름: 영문·숫자·하이픈 레이블을 점으로 잇는다(레이블 앞뒤 하이픈 금지). 포트는 선택.
const HOST_LABEL = '(?!-)[A-Za-z0-9-]{1,63}(?<!-)';
const STRICT_ORIGIN = new RegExp(`^https://${HOST_LABEL}(?:\\.${HOST_LABEL})*(?::(\\d{1,5}))?/?$`);

/**
 * VITE_SUPABASE_URL → CSP connect-src에 넣을 origin.
 * - 값이 없거나 공백뿐이면 null(설정 없음 → connect-src는 'self'만).
 * - 앞뒤 공백만 정리한다(앱의 src/lib/env.ts와 같은 처리). 가운데의 줄바꿈·공백·세미콜론·따옴표 등은 모두 거부한다.
 * - https만, 경로·쿼리·해시·사용자 정보 없이 `https://호스트[:포트]` (끝의 `/` 하나는 허용).
 * - 결과는 다시 조립한 origin이라 입력 문자열이 헤더에 그대로 들어가지 않는다.
 * @param {string | undefined | null} raw
 * @returns {string | null}
 * @throws {HeadersConfigError}
 */
export function parseSupabaseOrigin(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw new HeadersConfigError('VITE_SUPABASE_URL 형식이 올바르지 않습니다.', 'format');
  const value = raw.trim();
  if (value === '') return null;

  if (!/^https:\/\//i.test(value)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
      throw new HeadersConfigError('VITE_SUPABASE_URL은 https:// 주소여야 합니다(http 등은 허용하지 않음).', 'not_https');
    }
    throw new HeadersConfigError('VITE_SUPABASE_URL 형식이 올바르지 않습니다. 예: https://<project-ref>.supabase.co', 'format');
  }
  // 가운데의 공백·제어 문자(줄바꿈·탭 포함)와 헤더 구분 문자는 URL 해석 전에 거부한다(URL 파서는 탭·줄바꿈을 조용히 지운다).
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f;,'"`<>\\]/.test(value)) {
    throw new HeadersConfigError('VITE_SUPABASE_URL에 허용되지 않는 문자(공백·줄바꿈·세미콜론·따옴표 등)가 있습니다.', 'format');
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HeadersConfigError('VITE_SUPABASE_URL 형식이 올바르지 않습니다. 예: https://<project-ref>.supabase.co', 'format');
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || /[?#]/.test(value)) {
    throw new HeadersConfigError('VITE_SUPABASE_URL에는 경로·쿼리 없이 origin만 넣어 주세요. 예: https://<project-ref>.supabase.co', 'has_path');
  }
  const match = STRICT_ORIGIN.exec(value);
  if (!match || url.username !== '' || url.password !== '') {
    throw new HeadersConfigError('VITE_SUPABASE_URL 형식이 올바르지 않습니다. 예: https://<project-ref>.supabase.co', 'format');
  }
  const port = match[1] === undefined ? null : Number(match[1]);
  if (port !== null && (port < 1 || port > 65535)) {
    throw new HeadersConfigError('VITE_SUPABASE_URL의 포트 번호가 올바르지 않습니다.', 'format');
  }
  return url.origin;
}

/**
 * VITE_KAKAO_MAP_JS_KEY → 카카오맵 출처를 CSP에 넣을지.
 * - 값이 없거나 공백뿐이면 false(지도 없음 → 정책 그대로).
 * - 앞뒤 공백만 정리하고 영문·숫자·`_`·`-` 1~128자가 아니면 빌드 실패(키 값은 출력하지 않는다). 키는 헤더에 들어가지 않는다.
 * @param {string | undefined | null} raw
 * @returns {boolean}
 * @throws {HeadersConfigError}
 */
export function parseKakaoMapKey(raw) {
  if (raw === undefined || raw === null) return false;
  if (typeof raw !== 'string') throw new HeadersConfigError('VITE_KAKAO_MAP_JS_KEY 형식이 올바르지 않습니다.', 'kakao_key_format');
  const value = raw.trim();
  if (value === '') return false;
  if (!KAKAO_MAP_KEY_PATTERN.test(value)) {
    throw new HeadersConfigError(
      'VITE_KAKAO_MAP_JS_KEY 형식이 올바르지 않습니다(영문·숫자·_·-만, 128자 이하). 카카오 JavaScript 키를 그대로 넣어 주세요.',
      'kakao_key_format',
    );
  }
  return true;
}

/**
 * CSP 지시어 목록. [지시어, 값 목록, 이유] — 이유는 문서·주석용(헤더에는 넣지 않는다).
 * @param {string | null} supabaseOrigin
 * @param {{ kakaoMap?: boolean }} [options] kakaoMap: VITE_KAKAO_MAP_JS_KEY가 있는 빌드(카카오맵 SDK 출처 추가)
 * @returns {Array<[string, string[], string]>}
 */
export function cspDirectives(supabaseOrigin, options = {}) {
  const kakao = options.kakaoMap === true;
  const connect = ["'self'"];
  if (supabaseOrigin) connect.push(supabaseOrigin);
  if (kakao) connect.push(...KAKAO_MAP_CONNECT_SOURCES);
  return [
    ['default-src', ["'none'"], '아래에 적지 않은 종류(frame·media·object 등)는 모두 막는다. 앱이 쓰지 않는다.'],
    [
      'script-src',
      kakao ? ["'self'", ...KAKAO_MAP_SCRIPT_SOURCES] : ["'self'"],
      "번들 JS만(+ 카카오맵 키가 있으면 SDK 로더·본 스크립트 호스트). 인라인 스크립트·eval 허용 없음(Zod JIT는 꺼 둠, SDK의 eval 시험은 막혀도 SDK가 삼킨다).",
    ],
    ['style-src', ["'self'", FONT_CDN_SOURCE], "번들 CSS + SUIT 글꼴 CSS. 인라인 <style>·style 속성 없음(React style prop·SDK의 element.style은 CSSOM이라 해당 없음)."],
    ['font-src', [FONT_CDN_SOURCE], 'SUIT 글꼴 파일만. 자체 호스팅으로 바꾸면 이 줄을 \'self\'로 바꾼다.'],
    [
      'img-src',
      kakao ? ["'self'", ...KAKAO_MAP_IMG_SOURCES] : ["'self'"],
      '번들 이미지(/assets/ 히어로 사진·장르 썸네일)·파비콘만(+ 카카오맵 키가 있으면 타일·마커 이미지 호스트). data: 이미지 사용처 없음(히어로·장르 사진도 파일 — check:dist), 모임 사진(외부 저장소)은 아직 없다.',
    ],
    [
      'connect-src',
      connect,
      'Supabase REST·Auth(https)만(+ 카카오맵 키가 있으면 주소 검색 dapi.kakao.com). Realtime(wss)은 쓰지 않는다. 설정이 없으면 self만.',
    ],
    ['manifest-src', ["'self'"], '홈 화면 앱(PWA) 매니페스트 /manifest.webmanifest만(default-src \'none\'이라 따로 연다).'],
    ['worker-src', ["'self'"], '서비스 워커 /sw.js만(운영 빌드에서 src/lib/pwa.ts가 등록). 다른 워커·blob: 워커는 없다.'],
    ['frame-ancestors', ["'none'"], '다른 사이트의 iframe 안에 넣지 못하게(클릭재킹).'],
    ['base-uri', ["'self'"], '<base> 주입으로 상대 경로를 바꾸지 못하게.'],
    ['form-action', ["'self'"], '폼 전송은 같은 출처만(앱 폼은 전송하지 않고 JS로 처리).'],
    ['object-src', ["'none'"], '플러그인 콘텐츠 금지(default-src와 별개로 명시).'],
  ];
}

/**
 * @param {string | null} supabaseOrigin
 * @param {{ kakaoMap?: boolean }} [options]
 */
export function buildCsp(supabaseOrigin, options = {}) {
  return cspDirectives(supabaseOrigin, options)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/**
 * /assets/*(Vite 해시 파일) 캐시: 쓸 때마다 서버에 재검증한다(ETag가 같으면 304 — 본문을 다시 받지 않는다).
 * 예전에는 `public, max-age=31536000, immutable`이었다. 그런데 Cloudflare Pages는 없는 파일에 SPA 폴백(index.html, 200)을 주고
 * 경로 규칙 헤더를 그 응답에도 붙인다. 배포가 엣지에 퍼지는 몇 초 동안 새 HTML이 아직 없는 자산을 부르면 그 HTML이 CSS·JS 주소로
 * 1년 캐시돼 새로고침으로도 풀리지 않았다(2026-12-22 공유 사이트에서 확인 — docs/SECURITY.md §7.2). 재검증이면 잘못 받은 응답도
 * 다음 요청에서 바로잡힌다. 다시 찾아올 때의 속도는 서비스 워커(public/sw.js)의 자산 캐시 우선이 맡는다.
 * **immutable이나 0보다 큰 max-age를 다시 넣지 않는다**(check:dist·security-headers.test.ts가 막는다).
 */
export const ASSET_CACHE_CONTROL = 'public, max-age=0, must-revalidate';

/**
 * 해시 없는 이름의 공개 파일(/icons/*, /og-image.png, 앞으로 더할 /screenshots/* 등) 캐시 상한: 1시간.
 * 이 파일들도 아직 배포가 덜 퍼진 엣지에서는 SPA 폴백 HTML을 받을 수 있다(특히 새로 더한 파일). 잘못 받은 응답이 남는 시간을
 * 1시간 이하로 묶는다. 내용을 바꿀 때 주소의 ?v=N을 올리는 규칙(아이콘·링크 미리보기)은 그대로다.
 */
export const PUBLIC_FILE_CACHE_CONTROL = 'public, max-age=3600';

/** 해시 없는 공개 파일에 허용하는 최대 캐시 시간(초) — PUBLIC_FILE_CACHE_CONTROL과 같은 값 */
export const MAX_PUBLIC_FILE_MAX_AGE = 3600;

/**
 * Cache-Control 값 점검: 문제가 있으면 이유(한국어 한 줄), 괜찮으면 null.
 * - immutable 금지(어느 경로든 — SPA 폴백 HTML이 붙으면 풀 방법이 없다).
 * - max-age·s-maxage가 maxAge(초)보다 크면 안 된다. /assets/*는 0(매번 재검증), 해시 없는 공개 파일은 MAX_PUBLIC_FILE_MAX_AGE.
 * @param {string | undefined} value
 * @param {{ maxAge: number }} limit
 * @returns {string | null}
 */
export function cacheControlProblem(value, { maxAge }) {
  if (typeof value !== 'string' || value.trim() === '') return 'Cache-Control이 없습니다';
  const directives = value
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (directives.includes('immutable')) return 'immutable이 있습니다(SPA 폴백 HTML이 붙으면 브라우저가 다시 확인하지 않는다)';
  for (const directive of directives) {
    const match = /^(max-age|s-maxage)\s*=\s*"?(\d+)"?$/.exec(directive);
    if (match && Number(match[2]) > maxAge) return `${match[1]}=${match[2]}가 상한 ${maxAge}초보다 깁니다`;
  }
  if (maxAge === 0 && !directives.includes('must-revalidate') && !directives.includes('no-cache')) {
    return 'max-age=0이면 must-revalidate(또는 no-cache)도 있어야 합니다';
  }
  if (!directives.some((directive) => /^(max-age|s-maxage)\s*=/.test(directive)) && !directives.includes('no-cache')) {
    return 'max-age가 없습니다(브라우저가 캐시 시간을 추측한다)';
  }
  return null;
}

/** 안드로이드 앱(TWA) 연결 파일 경로(scripts/lib/twa.mjs ASSET_LINKS_PATH와 같은 파일) */
export const ASSET_LINKS_URL_PATH = '/.well-known/assetlinks.json';

/**
 * `_headers` 규칙. 순서대로 쓰며, Cloudflare Pages는 경로에 맞는 규칙의 헤더를 모두 합쳐서 붙인다.
 * assetLinks: 빌드 결과에 /.well-known/assetlinks.json이 있을 때만 그 규칙을 더한다(없으면 그 주소는 SPA 폴백 index.html이라
 * JSON 형식 헤더를 붙이면 안 된다).
 * @param {{ supabaseOrigin: string | null, kakaoMap?: boolean, assetLinks?: boolean }} options
 * @returns {Array<{ path: string, headers: Array<[string, string]> }>}
 */
export function buildHeaderRules({ supabaseOrigin, kakaoMap = false, assetLinks = false }) {
  return [
    {
      path: '/*',
      headers: [
        ['Content-Security-Policy', buildCsp(supabaseOrigin, { kakaoMap })],
        // MIME 추측 금지(업로드 기능은 없지만 기본값으로 둔다)
        ['X-Content-Type-Options', 'nosniff'],
        // 다른 사이트로는 origin만 보낸다(외부 링크는 noreferrer도 붙인다)
        ['Referrer-Policy', 'strict-origin-when-cross-origin'],
        // 쓰지 않는 기기 권한은 모두 끈다(권한 요청 팝업이 뜰 일이 없게)
        ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'],
        // frame-ancestors를 모르는 오래된 브라우저용
        ['X-Frame-Options', 'DENY'],
        // 다른 출처 창과 window 참조를 끊는다. OAuth는 팝업이 아니라 전체 페이지 이동이라 영향 없음
        ['Cross-Origin-Opener-Policy', 'same-origin'],
        // HTTPS만. includeSubDomains·preload는 운영 도메인이 정해진 뒤 결정(docs/SECURITY.md §7)
        ['Strict-Transport-Security', 'max-age=31536000'],
      ],
    },
    {
      // Vite가 내용 해시를 붙인 파일만 있는 폴더. 해시가 있어도 오래 캐시하지 않는다 — 배포 직후 SPA 폴백 HTML이
      // 이 주소로 캐시되는 일을 막으려고 매번 재검증한다(ASSET_CACHE_CONTROL 설명)
      path: '/assets/*',
      headers: [['Cache-Control', ASSET_CACHE_CONTROL]],
    },
    {
      // 서비스 워커(public/sw.js): 매번 서버에 확인해 배포하면 바로 새 워커를 받게 한다(브라우저 기본 최대 24시간 지연 방지)
      path: '/sw.js',
      headers: [['Cache-Control', 'no-cache']],
    },
    {
      // 웹 앱 매니페스트: 올바른 형식으로 알리고 짧게만 캐시한다(이름·아이콘을 바꾸면 곧 반영)
      path: '/manifest.webmanifest',
      headers: [
        ['Content-Type', 'application/manifest+json'],
        ['Cache-Control', 'public, max-age=3600'],
      ],
    },
    {
      // 홈 화면 아이콘(해시 없는 파일 이름): 1시간 캐시(PUBLIC_FILE_CACHE_CONTROL — 2026-12-22 일주일에서 줄임).
      // 서비스 워커가 미리 받아 두므로 홈 화면 앱은 캐시 시간과 관계없이 빨리 뜬다
      path: '/icons/*',
      headers: [['Cache-Control', PUBLIC_FILE_CACHE_CONTROL]],
    },
    {
      // 링크 미리보기 그림(index.html og:image — 해시 없는 이름, 바꾸면 주소의 ?v=N을 올린다): 아이콘과 같이 1시간 캐시
      path: '/og-image.png',
      headers: [['Cache-Control', PUBLIC_FILE_CACHE_CONTROL]],
    },
    ...(assetLinks
      ? [
          {
            // 안드로이드 앱(TWA) 연결 파일: JSON으로 알리고 짧게만 캐시한다(지문을 바꾸면 곧 반영 — docs/APP_RELEASE.md)
            path: ASSET_LINKS_URL_PATH,
            headers: /** @type {Array<[string, string]>} */ ([
              ['Content-Type', 'application/json'],
              ['Cache-Control', 'public, max-age=3600'],
            ]),
          },
        ]
      : []),
  ];
}

/**
 * 규칙 → `_headers` 파일 내용. 헤더 이름·값에 줄바꿈이 있거나 줄이 너무 길면 예외(헤더 조작 방지).
 * @param {Array<{ path: string, headers: Array<[string, string]> }>} rules
 * @param {string[]} [comments] 파일 맨 위 주석 줄
 */
export function renderHeadersFile(rules, comments = []) {
  const lines = comments.map((comment) => `# ${comment}`);
  for (const rule of rules) {
    if (!/^\/[A-Za-z0-9/*._-]*$/.test(rule.path)) throw new Error(`_headers 경로 형식이 올바르지 않습니다: ${rule.path}`);
    lines.push(rule.path);
    for (const [name, value] of rule.headers) {
      if (!/^[A-Za-z0-9-]+$/.test(name)) throw new Error(`헤더 이름 형식이 올바르지 않습니다: ${name}`);
      // eslint-disable-next-line no-control-regex
      if (/[\r\n\u0000]/.test(value)) throw new Error(`헤더 값에 줄바꿈이 있습니다: ${name}`);
      const line = `  ${name}: ${value}`;
      if (line.length > MAX_HEADERS_LINE_LENGTH) throw new Error(`헤더 줄이 ${MAX_HEADERS_LINE_LENGTH}자를 넘습니다: ${name}`);
      lines.push(line);
    }
  }
  return `${lines.join('\n')}\n`;
}

/**
 * `_headers` 파일 해석(Cloudflare Pages 형식의 부분집합: 경로 줄 + 들여쓴 `이름: 값` 줄, `#` 주석).
 * @param {string} text
 * @returns {Array<{ path: string, headers: Array<[string, string]> }>}
 */
export function parseHeadersFile(text) {
  /** @type {Array<{ path: string, headers: Array<[string, string]> }>} */
  const rules = [];
  /** @type {{ path: string, headers: Array<[string, string]> } | null} */
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    if (rawLine.trim() === '' || rawLine.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(rawLine)) {
      current = { path: rawLine.trim(), headers: [] };
      rules.push(current);
      continue;
    }
    if (!current) throw new Error('_headers: 경로 줄보다 헤더 줄이 먼저 나왔습니다.');
    const line = rawLine.trim();
    const colon = line.indexOf(':');
    if (colon <= 0) throw new Error(`_headers: "이름: 값" 형식이 아닌 줄이 있습니다: ${line.slice(0, 40)}`);
    current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

/** `/assets/*`처럼 `*`를 쓰는 경로 규칙이 pathname과 맞는지(`*`는 아무 글자나 0개 이상) */
export function pathMatches(pattern, pathname) {
  const regex = new RegExp(`^${pattern.split('*').map(escapeRegex).join('.*')}$`);
  return regex.test(pathname);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 경로에 붙을 헤더(맞는 규칙을 순서대로 합침, 같은 이름은 뒤 규칙이 덮어씀 — 우리 규칙에는 겹치는 이름이 없다).
 * @param {Array<{ path: string, headers: Array<[string, string]> }>} rules
 * @param {string} pathname
 * @returns {Record<string, string>}
 */
export function headersForPath(rules, pathname) {
  /** @type {Record<string, string>} */
  const result = {};
  for (const rule of rules) {
    if (!pathMatches(rule.path, pathname)) continue;
    for (const [name, value] of rule.headers) result[name] = value;
  }
  return result;
}

/**
 * CSP 문자열 → { 지시어: 값 목록 }
 * @param {string} csp
 * @returns {Record<string, string[]>}
 */
export function parseCsp(csp) {
  /** @type {Record<string, string[]>} */
  const result = {};
  for (const part of csp.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    const [name, ...values] = tokens;
    if (name) result[name.toLowerCase()] = values;
  }
  return result;
}
