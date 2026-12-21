/**
 * 테스터끼리 이야기하는 외부 공간 주소(VITE_FEEDBACK_URL — 단체 대화방·게시판 등, 선택). docs/BETA_TEST.md
 * 있으면 앱 안 의견 보내기 대화상자 아래에 "다른 테스터와 이야기하기(외부)" 링크를 둔다(의견 자체는 앱 안에서 저장 — 마이그레이션 13).
 * - 비우면 링크를 보여 주지 않는다.
 * - 앞뒤 공백만 정리하고, https만·호스트 있음·사용자 정보(user:pass@) 없음·500자 이하(외부 링크 safeExternalUrl과 같은 규칙 —
 *   externalUrl.ts, docs/SECURITY.md §6). 가운데 공백·제어 문자도 거부한다(URL 파서가 조용히 지우거나 바꾸기 전에).
 *   `javascript:`·`data:`·`http:`·`//` 주소는 링크가 되지 않는다. 화면에서는 ExternalLink가 safeExternalUrl로 한 번 더 확인한다.
 * - 값이 있는데 형식이 틀리면 운영 빌드가 멈춘다(vite.config.ts — 개발 서버는 경고만 하고 앱은 링크를 숨긴다).
 *   이 파일은 vite.config.ts도 불러 쓰므로 다른 파일을 import하지 않고(설정 로더가 확장자 없는 import를 경고한다)
 *   import.meta.env 같은 브라우저 전용 값도 쓰지 않는다. safeExternalUrl과 결과가 같은지는 feedbackUrl.test.ts가 확인한다.
 */
export type FeedbackUrlResult = { status: 'unset' } | { status: 'ok'; url: string } | { status: 'invalid' };

/** externalUrl.ts의 EXTERNAL_URL_MAX_LENGTH와 같은 값 */
export const FEEDBACK_URL_MAX_LENGTH = 500;

// eslint-disable-next-line no-control-regex
const SPACE_OR_CONTROL = /[\s\u0000-\u001f\u007f]/;

export function parseFeedbackUrl(raw: string | null | undefined): FeedbackUrlResult {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '') return { status: 'unset' };
  if (value.length > FEEDBACK_URL_MAX_LENGTH || SPACE_OR_CONTROL.test(value) || !/^https:\/\//i.test(value)) return { status: 'invalid' };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { status: 'invalid' };
  }
  if (url.protocol !== 'https:' || url.hostname === '' || url.username !== '' || url.password !== '') return { status: 'invalid' };
  return { status: 'ok', url: url.href };
}

/** 빌드 실패·개발 서버 경고 문구(입력값은 넣지 않는다) */
export const FEEDBACK_URL_INVALID_MESSAGE =
  'VITE_FEEDBACK_URL 형식이 올바르지 않습니다(https:// 주소만, 공백·사용자 정보 없이 500자 이하). 비우면 "다른 테스터와 이야기하기" 링크를 숨깁니다.';
