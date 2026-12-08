/**
 * 앱 버전 표시(마이 화면 아래 "앱 정보", 전역 오류 화면). 테스터가 문제를 알릴 때 어느 빌드였는지 적게 한다(docs/BETA_TEST.md).
 * 값은 vite.config.ts의 define이 빌드 때 넣는다.
 * - 버전: package.json의 version
 * - 빌드: 커밋 앞 7자리 — Cloudflare Pages(CF_PAGES_COMMIT_SHA) → GitHub Actions(GITHUB_SHA) → 로컬 git → 'local'. 단위 테스트는 'local'.
 * define이 없는 환경(다른 설정으로 돌린 테스트 등)에서도 깨지지 않게 기본값을 둔다.
 */
export const APP_VERSION: string = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
export const APP_COMMIT: string = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'local';

/** 'HANPAN 베타 0.9.0 · 빌드 abc1234' — 정식 출시(1.0.0) 전인 0.x 버전에는 '베타'를 붙인다 */
export function formatAppVersion(version: string, commit: string): string {
  const stage = version.startsWith('0.') ? '베타 ' : '';
  return `HANPAN ${stage}${version} · 빌드 ${commit}`;
}

export const APP_VERSION_LABEL = formatAppVersion(APP_VERSION, APP_COMMIT);
