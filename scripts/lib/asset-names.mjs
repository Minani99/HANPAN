/**
 * 빌드 자산 파일 이름(dist/assets/) — 순수 값·함수만 둔다(파일·환경 변수 접근 없음).
 *
 * 쓰는 곳
 * - vite.config.ts: build.rolldownOptions.output의 파일 이름 틀(JS 진입점·청크·CSS·이미지 모두 같은 접두어).
 * - scripts/check-dist.mjs: dist/assets/의 모든 파일이 이 접두어로 시작하는지, 장르·히어로 사진이 파일로 나왔는지.
 *
 * 왜 접두어를 두나(2026-12-22, docs/SECURITY.md §7.2·docs/DEPLOYMENT.md §7.2):
 * 배포가 엣지에 퍼지는 몇 초 동안 새 HTML이 아직 없는 자산을 부르면 Cloudflare Pages는 SPA 폴백(index.html, 200)을 준다.
 * 그때 /assets/*의 `immutable`·1년 캐시가 그 HTML에도 붙어 브라우저가 CSS·JS 자리에 HTML을 1년 동안 썼다(스타일 전부 빠짐).
 * 캐시 규칙은 고쳤지만(security-headers.mjs — 매번 재검증) 이미 오염된 브라우저는 같은 주소를 계속 캐시에서 읽으므로,
 * 내용이 같아 해시가 그대로인 파일까지 **주소를 한 번 모두 바꾼다**. 같은 일이 다시 생겨 오염된 주소를 버려야 할 때만 세대를 올린다
 * (지금 캐시 규칙에서는 재검증으로 저절로 풀리므로 보통은 올릴 일이 없다). `/assets/` 경로 자체는 그대로 둔다
 * (public/sw.js·_headers·점검 스크립트가 이 경로에 의존).
 */

/** 자산 이름 세대. 1(접두어 없음, ~2026-12-22) → 2 */
export const ASSET_NAME_PREFIX = 'g2';

/** build.rolldownOptions.output에 넣는 파일 이름 틀 */
export const ASSET_FILE_NAMES = Object.freeze({
  entryFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash].js`,
  chunkFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash].js`,
  assetFileNames: `assets/${ASSET_NAME_PREFIX}-[name]-[hash][extname]`,
});

/**
 * dist/assets/의 파일 이름이 이 빌드 틀로 만든 이름인지(접두어 + `-`).
 * @param {string} fileName 폴더 없는 파일 이름
 */
export function hasAssetNamePrefix(fileName) {
  return fileName.startsWith(`${ASSET_NAME_PREFIX}-`);
}

/**
 * 원본 파일(src/assets/…/party.webp 등)이 빌드 뒤 dist/assets/에서 가질 이름인지: `<접두어>-<원본 이름>-<해시>.<확장자>`.
 * @param {string} fileName dist/assets/의 파일 이름
 * @param {string} stem 원본 파일 이름(확장자 없이)
 * @param {string} extension 점을 뺀 확장자(예: webp)
 */
export function isBuiltAssetOf(fileName, stem, extension) {
  const prefix = `${ASSET_NAME_PREFIX}-${stem}-`;
  return fileName.startsWith(prefix) && fileName.endsWith(`.${extension}`) && fileName.length > prefix.length + extension.length + 1;
}
