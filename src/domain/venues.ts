import { z } from 'zod';
import type { RegionCode, Venue, VenueInput, VenueType } from '../data/types';
import { getKstParts, isValidDateKey, kstDateTimeToIso, toKstDateKey } from '../lib/date';
import {
  EXTERNAL_URL_MAX_LENGTH,
  KAKAO_PLACE_URL_PREFIXES,
  NAVER_PLACE_URL_PREFIXES,
  safeExternalUrl,
  safeKakaoPlaceUrl,
  safeNaverPlaceUrl,
} from '../lib/externalUrl';
import { charLength } from './limits';
import { isRegionCode } from './regions';

/**
 * 공간(venues) 기준값·검증. 한도는 DB check 제약(docs/DB_SCHEMA.md §2.3)과 같다.
 * 실시간 영업 상태·좌석·가격·예약 가능 시간은 다루지 않는다.
 * 대표 전화·좌표·지도 서비스 장소 링크(마이그레이션 11)는 운영자가 확인한 사실 정보만 담는다 — 지도 서비스의 사진·리뷰·별점·
 * 메뉴·영업시간 원문은 담지 않는다.
 */

export const VENUE_LIMITS = {
  nameMax: 60,
  addressMax: 200,
  descriptionMax: 1000,
  urlMax: EXTERNAL_URL_MAX_LENGTH,
  /** 대표 전화의 숫자 개수(하이픈 제외) — DB venues_phone_format */
  phoneDigitsMin: 9,
  phoneDigitsMax: 12,
  /** 좌표 범위(대한민국) — DB venues_latitude_range·venues_longitude_range */
  latitudeMin: 33,
  latitudeMax: 39,
  longitudeMin: 124,
  longitudeMax: 132,
} as const;

/* ------------------------------------------------------------------ */
/* 대표 전화·좌표·지도 링크 (마이그레이션 11)                              */
/* ------------------------------------------------------------------ */

/** 숫자로 시작·끝, 하이픈은 숫자 사이에 하나씩(DB venues_phone_format과 같은 식) */
const PHONE_PATTERN = /^[0-9]+(-[0-9]+)*$/;

/**
 * 대표 전화 정리·검사: 앞뒤 공백 제거 → 숫자·하이픈(숫자 사이 하나씩)만, 숫자 9~12자리면 정리한 값, 아니면 null.
 * 빈 값도 null(호출하는 쪽에서 '없음'과 '형식 오류'를 구분한다).
 */
export function normalizeVenuePhone(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!PHONE_PATTERN.test(trimmed)) return null;
  const digits = trimmed.replace(/-/g, '').length;
  return digits >= VENUE_LIMITS.phoneDigitsMin && digits <= VENUE_LIMITS.phoneDigitsMax ? trimmed : null;
}

/** 전화 링크: 'tel:' + 숫자만. 형식이 맞지 않으면 null(링크를 만들지 않는다) */
export function venuePhoneHref(phone: string | null | undefined): string | null {
  const normalized = normalizeVenuePhone(phone);
  return normalized ? `tel:${normalized.replace(/-/g, '')}` : null;
}

export function isValidLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= VENUE_LIMITS.latitudeMin && value <= VENUE_LIMITS.latitudeMax;
}

export function isValidLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= VENUE_LIMITS.longitudeMin && value <= VENUE_LIMITS.longitudeMax;
}

export interface VenueCoordinates {
  latitude: number;
  longitude: number;
}

/** 위도·경도가 둘 다 있고 대한민국 범위 안이면 좌표, 아니면 null(한쪽만 있거나 범위 밖이면 지도·길찾기를 만들지 않는다) */
export function venueCoordinates(venue: { latitude: number | null; longitude: number | null }): VenueCoordinates | null {
  const { latitude, longitude } = venue;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  return isValidLatitude(latitude) && isValidLongitude(longitude) ? { latitude, longitude } : null;
}

/** 링크에 넣을 좌표 글자(소수 6자리까지 — 약 0.1m, 뒤의 0은 뺀다) */
function formatCoordinate(value: number): string {
  return String(Number(value.toFixed(6)));
}

/**
 * 카카오맵 공개 링크(API 키 불필요). 이름은 URL 인코딩한다(쉼표·공백·한글 포함).
 * - 길찾기: https://map.kakao.com/link/to/{이름},{위도},{경도}
 * - 지도 보기: https://map.kakao.com/link/map/{이름},{위도},{경도}
 */
export function kakaoMapLink(kind: 'to' | 'map', name: string, coordinates: VenueCoordinates): string {
  return `https://map.kakao.com/link/${kind}/${encodeURIComponent(name)},${formatCoordinate(coordinates.latitude)},${formatCoordinate(coordinates.longitude)}`;
}

export interface VenueMapLink {
  href: string;
  label: string;
}

/**
 * 공간 상세·모임 상세의 외부 지도 버튼(ExternalLink가 https를 한 번 더 확인한다).
 * - 네이버: 저장된 장소 링크가 허용 접두사일 때만 "네이버 지도에서 보기(외부)"
 * - 카카오: 좌표가 있으면 "카카오맵 길찾기(외부)"(link/to), 좌표가 없고 장소 링크가 있으면 "카카오맵에서 보기(외부)",
 *   둘 다 없으면 버튼 없음
 */
export function venueMapLinks(
  venue: Pick<Venue, 'name' | 'latitude' | 'longitude' | 'naverPlaceUrl' | 'kakaoPlaceUrl'>,
): { naver: VenueMapLink | null; kakao: VenueMapLink | null } {
  const naverUrl = safeNaverPlaceUrl(venue.naverPlaceUrl);
  const coordinates = venueCoordinates(venue);
  const kakaoPlace = safeKakaoPlaceUrl(venue.kakaoPlaceUrl);
  let kakao: VenueMapLink | null = null;
  if (coordinates) kakao = { href: kakaoMapLink('to', venue.name, coordinates), label: '카카오맵 길찾기(외부)' };
  else if (kakaoPlace) kakao = { href: kakaoPlace, label: '카카오맵에서 보기(외부)' };
  return { naver: naverUrl ? { href: naverUrl, label: '네이버 지도에서 보기(외부)' } : null, kakao };
}

/** 공간에 운영자가 확인한 연락처·위치 정보가 하나라도 있는지(상세 안내 문구에 '확인일 기준' 문장을 붙일지) */
export function hasVenueContactInfo(
  venue: Pick<Venue, 'phone' | 'latitude' | 'longitude' | 'naverPlaceUrl' | 'kakaoPlaceUrl'>,
): boolean {
  return Boolean(
    normalizeVenuePhone(venue.phone) ||
      venueCoordinates(venue) ||
      safeNaverPlaceUrl(venue.naverPlaceUrl) ||
      safeKakaoPlaceUrl(venue.kakaoPlaceUrl),
  );
}

export const VENUE_TYPES: readonly VenueType[] = ['board_game_cafe', 'party_room', 'other'];

export const VENUE_TYPE_LABEL: Readonly<Record<VenueType, string>> = {
  board_game_cafe: '보드게임 카페',
  party_room: '파티룸',
  other: '기타 공간',
};

export function isVenueType(value: unknown): value is VenueType {
  return typeof value === 'string' && (VENUE_TYPES as readonly string[]).includes(value);
}

export function venuePath(id: string): string {
  return `/venues/${encodeURIComponent(id)}`;
}

/** 공간 목록·상세의 고정 안내(실시간 정보·예약 대행 없음) */
export const VENUE_NOTICE = '영업시간·좌석·가격은 공간에 직접 확인해 주세요. HANPAN은 예약·결제를 대행하지 않아요.';

/** 공간 상세: 전화·좌표·지도 링크가 있을 때 고정 안내에 덧붙이는 문장 */
export const VENUE_CONTACT_NOTICE = '지도·연락처 정보는 운영자가 확인한 날 기준이에요.';

/** '2026.11.20' (KST 날짜) */
export function formatVerifiedDay(iso: string): string {
  const p = getKstParts(iso);
  return `${p.year}.${String(p.month).padStart(2, '0')}.${String(p.day).padStart(2, '0')}`;
}

/** '정보 확인일 2026.11.20' (KST) / 없으면 '확인일 없음' */
export function formatVerifiedDate(iso: string | null): string {
  return iso ? `정보 확인일 ${formatVerifiedDay(iso)}` : '확인일 없음';
}

/* ------------------------------------------------------------------ */
/* 공간 탐색 필터 <-> URL 쿼리 (region, type)                             */
/* ------------------------------------------------------------------ */

export interface VenueQuery {
  region?: RegionCode;
  type?: VenueType;
}

export function parseVenueQuery(params: URLSearchParams): VenueQuery {
  const query: VenueQuery = {};
  const region = params.get('region');
  if (isRegionCode(region)) query.region = region;
  const type = params.get('type');
  if (isVenueType(type)) query.type = type;
  return query;
}

export function serializeVenueQuery(query: VenueQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.region && isRegionCode(query.region)) params.set('region', query.region);
  if (query.type && isVenueType(query.type)) params.set('type', query.type);
  return params;
}

/* ------------------------------------------------------------------ */
/* 모임 폼의 공간 선택 검증 (서버 _meeting_input과 같은 규칙)               */
/* ------------------------------------------------------------------ */

export interface VenueSelectionContext {
  /** 공개 공간 목록(listVenues) */
  venues: readonly Pick<Venue, 'id' | 'regionCode'>[];
  /** 수정: 원래 연결된 공간 id와 그때의 권역(비공개로 바뀐 공간도 그대로 두는 것은 허용) */
  original?: { venueId: string | null; regionCode: RegionCode };
}

export const VENUE_SELECTION_MESSAGES = {
  unavailable: '선택한 공간을 지금은 고를 수 없어요. 다른 공간을 고르거나 장소 미정으로 두세요.',
  regionMismatch: '선택한 공간이 모임 권역과 달라요. 권역에 맞는 공간을 골라 주세요.',
} as const;

/**
 * 공간 선택 검사. 통과하면 null, 아니면 오류 문구.
 * - 새로 고르거나 바꾼 공간: 공개 공간 목록에 있어야 하고 권역이 같아야 한다
 * - 수정에서 원래 공간을 그대로 두면 공개 여부는 보지 않는다(서버도 같다). 권역은 항상 같아야 한다
 */
export function validateVenueSelection(
  venueId: string | null,
  regionCode: RegionCode | '',
  context: VenueSelectionContext,
): string | null {
  if (!venueId) return null;
  const venue = context.venues.find((item) => item.id === venueId);
  if (venue) return venue.regionCode === regionCode ? null : VENUE_SELECTION_MESSAGES.regionMismatch;
  const original = context.original;
  if (original && original.venueId === venueId) {
    return original.regionCode === regionCode ? null : VENUE_SELECTION_MESSAGES.regionMismatch;
  }
  return VENUE_SELECTION_MESSAGES.unavailable;
}

/* ------------------------------------------------------------------ */
/* 관리자 공간 등록·수정 폼                                               */
/* ------------------------------------------------------------------ */

/** 키 순서 = 화면 순서(첫 오류 포커스가 이 순서를 따른다) */
export interface VenueFormValues {
  name: string;
  regionCode: RegionCode | '';
  address: string;
  /** 위도·경도 입력 글자(예: '36.3504'). 둘 다 비우거나 둘 다 적는다 */
  latitude: string;
  longitude: string;
  venueType: VenueType | '';
  /** 대표 전화(예: '042-000-0000') 또는 '' */
  phone: string;
  websiteUrl: string;
  bookingUrl: string;
  naverPlaceUrl: string;
  kakaoPlaceUrl: string;
  description: string;
  isPublic: boolean;
  /** KST 날짜 'YYYY-MM-DD' 또는 '' */
  infoVerifiedOn: string;
}

export type VenueFormField = keyof VenueFormValues;
export type VenueFormErrors = Partial<Record<VenueFormField, string>>;

export const VENUE_FIELD_MESSAGES = {
  name: `공간 이름은 1자 이상 ${VENUE_LIMITS.nameMax}자 이하로 써 주세요.`,
  regionCode: '권역을 골라 주세요.',
  address: `주소는 1자 이상 ${VENUE_LIMITS.addressMax}자 이하로 써 주세요.`,
  venueType: '공간 유형을 골라 주세요.',
  url: `https://로 시작하는 주소만 쓸 수 있어요(${VENUE_LIMITS.urlMax}자 이하).`,
  phone: `대표 전화는 숫자와 하이픈(-)으로 숫자 ${VENUE_LIMITS.phoneDigitsMin}~${VENUE_LIMITS.phoneDigitsMax}자리를 적어 주세요. 예: 042-000-0000`,
  latitude: `위도는 ${VENUE_LIMITS.latitudeMin}~${VENUE_LIMITS.latitudeMax} 사이 숫자로 적어 주세요(대한민국 범위).`,
  longitude: `경도는 ${VENUE_LIMITS.longitudeMin}~${VENUE_LIMITS.longitudeMax} 사이 숫자로 적어 주세요(대한민국 범위).`,
  coordinatesPair: '위도와 경도는 함께 적거나 함께 비워 주세요.',
  naverPlaceUrl: `네이버 지도 장소 링크만 쓸 수 있어요(${NAVER_PLACE_URL_PREFIXES.join(', ')}로 시작, ${VENUE_LIMITS.urlMax}자 이하).`,
  kakaoPlaceUrl: `카카오맵 장소 링크만 쓸 수 있어요(${KAKAO_PLACE_URL_PREFIXES.join(', ')}로 시작, ${VENUE_LIMITS.urlMax}자 이하).`,
  description: `소개는 ${VENUE_LIMITS.descriptionMax}자까지 쓸 수 있어요.`,
  infoVerifiedOn: '정보 확인일은 오늘이거나 그 이전 날짜여야 해요.',
} as const;

const M = VENUE_FIELD_MESSAGES;

const optionalUrl = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value === '' || safeExternalUrl(value) !== null, { message: M.url });

const optionalPlaceUrl = (safe: (value: string) => string | null, message: string) =>
  z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value === '' || safe(value) !== null, { message });

const optionalPhone = z
  .string()
  .transform((value) => value.trim())
  .refine((value) => value === '' || normalizeVenuePhone(value) !== null, { message: M.phone });

/** 좌표 입력 글자: 부호·정수·소수만(지수·16진수·Infinity 거부) */
const COORDINATE_INPUT = /^[+-]?\d+(\.\d+)?$/;

/** 좌표 입력 글자 → 숫자. 형식이 틀리면 null(범위는 따로 검사) */
export function parseCoordinateInput(value: string): number | null {
  const trimmed = value.trim();
  return COORDINATE_INPUT.test(trimmed) ? Number(trimmed) : null;
}

const optionalCoordinate = (isValid: (value: number) => boolean, message: string) =>
  z
    .string()
    .transform((value) => value.trim())
    .refine(
      (value) => {
        if (value === '') return true;
        const parsed = parseCoordinateInput(value);
        return parsed !== null && isValid(parsed);
      },
      { message },
    );

/** 서버 오류 detail(snake_case 컬럼 또는 제약 이름에서 뽑은 값) → 폼 필드 */
export const VENUE_SERVER_FIELD_MAP: Readonly<Record<string, VenueFormField>> = {
  name: 'name',
  region_code: 'regionCode',
  address: 'address',
  venue_type: 'venueType',
  website_url: 'websiteUrl',
  booking_url: 'bookingUrl',
  phone: 'phone',
  latitude: 'latitude',
  longitude: 'longitude',
  // venues_coordinates_pair(한쪽만 있음) — 위도 칸에 '함께 적어 주세요'
  coordinates: 'latitude',
  naver_place_url: 'naverPlaceUrl',
  kakao_place_url: 'kakaoPlaceUrl',
  description: 'description',
  info_verified_at: 'infoVerifiedOn',
};

/** 서버 오류 detail → 그 칸에 보여 줄 문구 */
export function venueServerFieldMessage(detail: string): string {
  switch (VENUE_SERVER_FIELD_MAP[detail]) {
    case 'name':
      return M.name;
    case 'address':
      return M.address;
    case 'regionCode':
      return M.regionCode;
    case 'venueType':
      return M.venueType;
    case 'websiteUrl':
    case 'bookingUrl':
      return M.url;
    case 'phone':
      return M.phone;
    case 'latitude':
      return detail === 'coordinates' ? M.coordinatesPair : M.latitude;
    case 'longitude':
      return M.longitude;
    case 'naverPlaceUrl':
      return M.naverPlaceUrl;
    case 'kakaoPlaceUrl':
      return M.kakaoPlaceUrl;
    case 'description':
      return M.description;
    case 'infoVerifiedOn':
      return M.infoVerifiedOn;
    default:
      return '입력한 내용을 다시 확인해 주세요.';
  }
}

export function createVenueFormSchema(now: Date) {
  const today = toKstDateKey(now);
  return z
    .object({
      name: z
        .string()
        .transform((value) => value.trim())
        .refine((value) => charLength(value) >= 1 && charLength(value) <= VENUE_LIMITS.nameMax, { message: M.name }),
      regionCode: z.custom<RegionCode>((value) => isRegionCode(value), { message: M.regionCode }),
      address: z
        .string()
        .transform((value) => value.trim())
        .refine((value) => charLength(value) >= 1 && charLength(value) <= VENUE_LIMITS.addressMax, {
          message: M.address,
        }),
      latitude: optionalCoordinate(isValidLatitude, M.latitude),
      longitude: optionalCoordinate(isValidLongitude, M.longitude),
      venueType: z.custom<VenueType>((value) => isVenueType(value), { message: M.venueType }),
      phone: optionalPhone,
      websiteUrl: optionalUrl,
      bookingUrl: optionalUrl,
      naverPlaceUrl: optionalPlaceUrl(safeNaverPlaceUrl, M.naverPlaceUrl),
      kakaoPlaceUrl: optionalPlaceUrl(safeKakaoPlaceUrl, M.kakaoPlaceUrl),
      description: z
        .string()
        .transform((value) => value.trim())
        .refine((value) => charLength(value) <= VENUE_LIMITS.descriptionMax, { message: M.description }),
      isPublic: z.boolean(),
      infoVerifiedOn: z
        .string()
        .refine((value) => value === '' || (isValidDateKey(value) && value <= today), { message: M.infoVerifiedOn }),
    })
    .superRefine((value, ctx) => {
      // 위도·경도는 함께(DB venues_coordinates_pair). 비어 있는 쪽에 안내한다
      if ((value.latitude === '') !== (value.longitude === '')) {
        ctx.addIssue({ code: 'custom', path: [value.latitude === '' ? 'latitude' : 'longitude'], message: M.coordinatesPair });
      }
    })
    .transform(
      (value): VenueInput => ({
        name: value.name,
        regionCode: value.regionCode,
        address: value.address,
        venueType: value.venueType,
        websiteUrl: value.websiteUrl === '' ? null : safeExternalUrl(value.websiteUrl),
        bookingUrl: value.bookingUrl === '' ? null : safeExternalUrl(value.bookingUrl),
        phone: value.phone === '' ? null : normalizeVenuePhone(value.phone),
        latitude: value.latitude === '' ? null : parseCoordinateInput(value.latitude),
        longitude: value.longitude === '' ? null : parseCoordinateInput(value.longitude),
        naverPlaceUrl: value.naverPlaceUrl === '' ? null : safeNaverPlaceUrl(value.naverPlaceUrl),
        kakaoPlaceUrl: value.kakaoPlaceUrl === '' ? null : safeKakaoPlaceUrl(value.kakaoPlaceUrl),
        description: value.description,
        isPublic: value.isPublic,
        // 날짜만 받으므로 KST 00:00으로 저장한다(표시도 KST 날짜)
        infoVerifiedAt: value.infoVerifiedOn === '' ? null : kstDateTimeToIso(value.infoVerifiedOn, '00:00'),
      }),
    );
}

export type VenueFormResult = { ok: true; input: VenueInput } | { ok: false; errors: VenueFormErrors };

export function validateVenueForm(values: VenueFormValues, now: Date): VenueFormResult {
  const result = createVenueFormSchema(now).safeParse(values);
  if (result.success) return { ok: true, input: result.data };
  const errors: VenueFormErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && field in values && !errors[field as VenueFormField]) {
      errors[field as VenueFormField] = issue.message;
    }
  }
  return { ok: false, errors };
}

export function emptyVenueFormValues(): VenueFormValues {
  return {
    name: '',
    regionCode: '',
    address: '',
    latitude: '',
    longitude: '',
    venueType: '',
    phone: '',
    websiteUrl: '',
    bookingUrl: '',
    naverPlaceUrl: '',
    kakaoPlaceUrl: '',
    description: '',
    isPublic: false,
    infoVerifiedOn: '',
  };
}

export function venueToFormValues(venue: Venue): VenueFormValues {
  return {
    name: venue.name,
    regionCode: venue.regionCode,
    address: venue.address,
    latitude: venue.latitude === null ? '' : String(venue.latitude),
    longitude: venue.longitude === null ? '' : String(venue.longitude),
    venueType: venue.venueType,
    phone: venue.phone ?? '',
    websiteUrl: venue.websiteUrl ?? '',
    bookingUrl: venue.bookingUrl ?? '',
    naverPlaceUrl: venue.naverPlaceUrl ?? '',
    kakaoPlaceUrl: venue.kakaoPlaceUrl ?? '',
    description: venue.description,
    isPublic: venue.isPublic,
    infoVerifiedOn: venue.infoVerifiedAt ? toKstDateKey(venue.infoVerifiedAt) : '',
  };
}

/** 좌표 찾기 결과를 입력 칸에 넣을 글자(소수 7자리까지, 뒤의 0은 뺀다) */
export function formatCoordinateInput(value: number): string {
  return String(Number(value.toFixed(7)));
}
