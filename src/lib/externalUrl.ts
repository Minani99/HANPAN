/**
 * 외부 링크(공간 홈페이지·예약 페이지·지도 서비스 장소 링크) 안전 확인 (docs/SECURITY.md §6).
 * DB check가 이미 `https://`만 저장하지만, 화면에 링크를 만들기 전에 한 번 더 확인한다.
 * - https: 프로토콜만(javascript:, data:, http: 등은 링크로 만들지 않는다)
 * - 호스트가 있어야 하고, 사용자 정보(user:pass@)가 들어간 주소는 거부한다(피싱용 위장 방지)
 * - 길이 500자 이하(DB와 같은 한도)
 * 통과하면 URL 파서가 정규화한 주소를, 아니면 null을 돌려준다.
 */
export const EXTERNAL_URL_MAX_LENGTH = 500;

export function safeExternalUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > EXTERNAL_URL_MAX_LENGTH) return null;
  if (!/^https:\/\//i.test(trimmed)) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname === '' || url.username !== '' || url.password !== '') return null;
  return url.href;
}

/** 링크에 보여줄 짧은 호스트 이름(예: 'example.com'). 안전하지 않으면 null */
export function externalUrlHost(value: string | null | undefined): string | null {
  const safe = safeExternalUrl(value);
  return safe ? new URL(safe).hostname.replace(/^www\./, '') : null;
}

/* ------------------------------------------------------------------ */
/* 지도 서비스 장소 링크 (마이그레이션 11)                                 */
/* ------------------------------------------------------------------ */

/**
 * 네이버 지도·카카오맵 장소 링크의 허용 접두사(docs/SECURITY.md §6).
 * 지도 링크처럼 보이는 피싱 주소를 막으려고 도메인을 고정한다. DB check 제약(venues_naver_place_url_format·
 * venues_kakao_place_url_format)과 같은 목록이다 — 바꾸면 새 마이그레이션·문서·테스트를 함께 바꾼다.
 */
export const NAVER_PLACE_URL_PREFIXES = [
  'https://map.naver.com/',
  'https://m.place.naver.com/',
  'https://pcmap.place.naver.com/',
  'https://naver.me/',
] as const;

export const KAKAO_PLACE_URL_PREFIXES = ['https://place.map.kakao.com/', 'https://map.kakao.com/', 'https://kko.to/'] as const;

// 공백·제어 문자(DB check의 [[:space:][:cntrl:]]와 같은 의도 — URL 파서가 조용히 지우기 전에 거부)
// eslint-disable-next-line no-control-regex
const SPACE_OR_CONTROL = /[\s\u0000-\u001f\u007f]/;

/**
 * 허용 접두사로 시작하는 https 주소만 통과시킨다(앞뒤 공백 제거 후).
 * - 원문이 접두사로 시작해야 한다(대소문자 그대로 — DB check와 같다). 포트·사용자 정보가 끼면 접두사가 맞지 않아 거부된다.
 * - safeExternalUrl(https·호스트·사용자 정보 없음·500자)을 통과하고, 정규화한 주소도 같은 접두사로 시작하고 500자 이하여야 한다.
 * 통과하면 정규화한 주소를, 아니면 null.
 */
export function safePrefixedUrl(value: string | null | undefined, prefixes: readonly string[]): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (SPACE_OR_CONTROL.test(trimmed)) return null;
  if (!prefixes.some((prefix) => trimmed.startsWith(prefix))) return null;
  const safe = safeExternalUrl(trimmed);
  if (!safe || safe.length > EXTERNAL_URL_MAX_LENGTH) return null;
  return prefixes.some((prefix) => safe.startsWith(prefix)) ? safe : null;
}

/** 네이버 지도 장소 링크(map.naver.com·m.place.naver.com·pcmap.place.naver.com·naver.me) */
export function safeNaverPlaceUrl(value: string | null | undefined): string | null {
  return safePrefixedUrl(value, NAVER_PLACE_URL_PREFIXES);
}

/** 카카오맵 장소 링크(place.map.kakao.com·map.kakao.com·kko.to) */
export function safeKakaoPlaceUrl(value: string | null | undefined): string | null {
  return safePrefixedUrl(value, KAKAO_PLACE_URL_PREFIXES);
}
