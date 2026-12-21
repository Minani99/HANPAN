import { parseFeedbackUrl } from './feedbackUrl';

/**
 * 공개 환경 변수(VITE_*) 읽기.
 * VITE_ 값은 빌드 결과에 포함되어 누구나 볼 수 있다. service_role 키 같은 비밀 값은 절대 넣지 않는다.
 */

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

export interface PublicEnv {
  /** URL과 anon 키가 모두 유효할 때만 값이 있다. */
  supabase: SupabasePublicConfig | null;
  kakaoAuthEnabled: boolean;
  siteUrl: string | null;
  /**
   * 카카오맵 JavaScript 키(공개용 — Kakao Developers에 등록한 사이트 도메인에서만 동작). 없거나 형식이 틀리면 null → 지도·좌표 찾기 없음.
   * REST API 키·Admin 키는 넣지 않는다(이름에 KAKAO와 REST/ADMIN/SECRET이 함께 든 VITE_ 변수가 있으면 빌드가 멈춘다 — keyGuard).
   */
  kakaoMapJsKey: string | null;
  /**
   * 테스터끼리 이야기하는 외부 공간 주소(의견 보내기 대화상자 아래 링크). https만(src/lib/feedbackUrl.ts). 없거나 형식이 틀리면 null → 링크 없음
   * (형식이 틀리면 운영 빌드는 멈춘다 — vite.config.ts).
   */
  feedbackUrl: string | null;
}

type RawEnv = Partial<Record<keyof ImportMetaEnv, string | undefined>>;

function readHttpUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.origin + url.pathname.replace(/\/$/, '');
  } catch {
    return null;
  }
}

/**
 * 카카오맵 JavaScript 키: 앞뒤 공백 제거 후 영문·숫자·`_`·`-`만, 128자 이하. 아니면 null.
 * 빌드는 같은 규칙으로 CSP에 카카오 출처를 넣거나(키 있음) 빌드를 멈춘다(형식 오류) — scripts/lib/security-headers.mjs parseKakaoMapKey.
 */
export const KAKAO_MAP_JS_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function readKakaoMapJsKey(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return KAKAO_MAP_JS_KEY_PATTERN.test(trimmed) ? trimmed : null;
}

function readFeedbackUrl(value: string | undefined): string | null {
  const result = parseFeedbackUrl(value);
  return result.status === 'ok' ? result.url : null;
}

export function parsePublicEnv(raw: RawEnv): PublicEnv {
  const supabaseUrl = readHttpUrl(raw.VITE_SUPABASE_URL);
  const anonKey = raw.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  return {
    supabase: supabaseUrl && anonKey ? { url: supabaseUrl, anonKey } : null,
    kakaoAuthEnabled: raw.VITE_AUTH_KAKAO_ENABLED?.trim().toLowerCase() === 'true',
    siteUrl: readHttpUrl(raw.VITE_SITE_URL),
    kakaoMapJsKey: readKakaoMapJsKey(raw.VITE_KAKAO_MAP_JS_KEY),
    feedbackUrl: readFeedbackUrl(raw.VITE_FEEDBACK_URL),
  };
}

export function readPublicEnv(): PublicEnv {
  return parsePublicEnv({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
    VITE_AUTH_KAKAO_ENABLED: import.meta.env.VITE_AUTH_KAKAO_ENABLED,
    VITE_SITE_URL: import.meta.env.VITE_SITE_URL,
    VITE_KAKAO_MAP_JS_KEY: import.meta.env.VITE_KAKAO_MAP_JS_KEY,
    VITE_FEEDBACK_URL: import.meta.env.VITE_FEEDBACK_URL,
  });
}
