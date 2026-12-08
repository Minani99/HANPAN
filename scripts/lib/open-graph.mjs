/**
 * 링크 미리보기(Open Graph) 주소 처리 — 순수 함수만 둔다(파일·환경 변수 접근 없음).
 *
 * 쓰는 곳
 * - vite.config.ts: 운영 빌드의 index.html에서 og:image를 절대 주소로 바꾸고 og:url을 넣는다(VITE_SITE_URL이 https origin일 때만).
 * - scripts/check-dist.mjs: 빌드 결과 점검. scripts/app-release.test.ts: 단위 테스트.
 *
 * 왜: 카카오톡·페이스북 같은 미리보기 수집기는 og:image가 절대 주소(https://…)여야 그림을 가져온다. 사이트 주소는 배포마다 다르고
 * 공개 저장소에 적지 않으므로 index.html에는 상대 주소(/og-image.png?v=N)를 두고, 빌드 때 VITE_SITE_URL로 바꾼다.
 * 값이 없거나 https origin이 아니면(개발용 http://localhost:5173 등) 상대 주소를 그대로 두고 빌드 로그에 한 줄 알린다.
 */

/**
 * VITE_SITE_URL → og:image·og:url에 쓸 origin.
 * - 앞뒤 공백만 정리한다(src/lib/env.ts와 같은 처리). 가운데 공백·제어 문자·따옴표·꺾쇠·역슬래시가 있으면 쓰지 않는다.
 * - https만, 경로·쿼리·해시·사용자 정보 없이 `https://호스트[:포트]`(끝의 `/` 하나는 허용). 앱이 사이트 루트에 배포되므로 경로는 받지 않는다.
 * - 쓸 수 없는 값이어도 빌드를 멈추지 않는다(공유 링크용 VITE_SITE_URL은 개발에서 http 주소를 쓰기도 한다) — reason으로 알린다.
 * @param {string | undefined | null} raw
 * @returns {{ origin: string, reason: null } | { origin: null, reason: 'unset' | 'not_https' | 'has_path' | 'format' }}
 */
export function parseSiteOrigin(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '') return { origin: null, reason: 'unset' };
  // eslint-disable-next-line no-control-regex
  if (/[\s\u0000-\u001f\u007f"'<>`\\]/.test(value)) return { origin: null, reason: 'format' };
  let url;
  try {
    url = new URL(value);
  } catch {
    return { origin: null, reason: 'format' };
  }
  if (url.protocol !== 'https:') return { origin: null, reason: 'not_https' };
  if (url.hostname === '' || url.username !== '' || url.password !== '') return { origin: null, reason: 'format' };
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || /[?#]/.test(value)) return { origin: null, reason: 'has_path' };
  return { origin: url.origin, reason: null };
}

/** parseSiteOrigin이 origin을 못 만든 이유 → 빌드 로그 한 줄(입력값은 넣지 않는다) */
export function describeSiteOriginSkip(reason) {
  const tail = 'og:image를 상대 주소로 두고 og:url은 넣지 않습니다(미리보기에 그림이 안 나올 수 있음 — docs/DEPLOYMENT.md §2).';
  switch (reason) {
    case 'unset':
      return `[og] VITE_SITE_URL이 없어 ${tail}`;
    case 'not_https':
      return `[og] VITE_SITE_URL이 https 주소가 아니어서 ${tail}`;
    case 'has_path':
      return `[og] VITE_SITE_URL에 경로·쿼리가 있어(origin만 씀) ${tail}`;
    default:
      return `[og] VITE_SITE_URL 형식이 올바르지 않아 ${tail}`;
  }
}

/** HTML 속성 값 이스케이프(& < > " ') */
export function escapeHtmlAttribute(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const OG_IMAGE_TAG = /^([ \t]*)<meta property="og:image" content="([^"]*)"\s*\/?>/m;

/**
 * index.html의 og:image(상대 주소)를 origin 기준 절대 주소로 바꾸고, 바로 위에 og:url(origin + '/')을 넣는다.
 * og:image 태그가 없거나 상대 경로(`/…`)가 아니거나 og:url이 이미 있으면 예외 — index.html을 고치다 조용히 빠지지 않게 한다.
 * @param {string} html
 * @param {string} origin parseSiteOrigin이 돌려준 origin
 * @returns {string}
 */
export function applyOpenGraphOrigin(html, origin) {
  const match = OG_IMAGE_TAG.exec(html);
  if (!match) throw new Error('index.html에 <meta property="og:image" content="…" />가 없습니다.');
  const [tag, indent, content] = match;
  if (!content.startsWith('/') || content.startsWith('//')) {
    throw new Error('index.html의 og:image는 /로 시작하는 상대 주소여야 합니다(빌드가 VITE_SITE_URL로 절대 주소를 만든다).');
  }
  if (/<meta property="og:url"/.test(html)) throw new Error('index.html에 og:url이 이미 있습니다(빌드가 VITE_SITE_URL로 넣는다).');
  const base = `${origin}/`;
  const image = new URL(content, base).href;
  const replacement =
    `${indent}<meta property="og:url" content="${escapeHtmlAttribute(base)}" />\n` +
    `${indent}<meta property="og:image" content="${escapeHtmlAttribute(image)}" />`;
  return html.slice(0, match.index) + replacement + html.slice(match.index + tag.length);
}
