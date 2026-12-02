import { describe, expect, it } from 'vitest';
import { validateReportForm, REPORT_FIELD_MESSAGES } from './reports';
import {
  VENUE_FIELD_MESSAGES,
  VENUE_SERVER_FIELD_MAP,
  emptyVenueFormValues,
  formatCoordinateInput,
  formatVerifiedDate,
  hasVenueContactInfo,
  kakaoMapLink,
  normalizeVenuePhone,
  parseCoordinateInput,
  parseVenueQuery,
  serializeVenueQuery,
  validateVenueForm,
  venueCoordinates,
  venueMapLinks,
  venuePhoneHref,
  venueServerFieldMessage,
  venueToFormValues,
  type VenueFormValues,
} from './venues';
import type { Venue } from '../data/types';

const NOW = new Date('2026-11-23T03:00:00Z'); // KST 11-23 12:00

function values(overrides: Partial<VenueFormValues> = {}): VenueFormValues {
  return {
    ...emptyVenueFormValues(),
    name: ' 보드게임 카페 ',
    regionCode: 'dunsan_tanbang',
    address: ' 대전 서구 예시로 1 ',
    venueType: 'board_game_cafe',
    ...overrides,
  };
}

describe('domain/venues', () => {
  it('정보 확인일: KST 날짜 YYYY.MM.DD, 없으면 "확인일 없음"', () => {
    expect(formatVerifiedDate('2026-11-19T15:00:00.000Z')).toBe('정보 확인일 2026.11.20');
    expect(formatVerifiedDate(null)).toBe('확인일 없음');
  });

  it('URL 쿼리: region·type만, 잘못된 값은 무시', () => {
    expect(parseVenueQuery(new URLSearchParams('region=noeun_jijok&type=party_room&x=1'))).toEqual({
      region: 'noeun_jijok',
      type: 'party_room',
    });
    expect(parseVenueQuery(new URLSearchParams('region=seoul&type=casino'))).toEqual({});
    expect(serializeVenueQuery({ type: 'other' }).toString()).toBe('type=other');
  });

  it('공간 폼: 공백 제거·https만·정보 확인일은 오늘 이전(KST 00:00으로 저장)', () => {
    const ok = validateVenueForm(values({ websiteUrl: ' https://example.com/a ', infoVerifiedOn: '2026-11-23' }), NOW);
    expect(ok).toEqual({
      ok: true,
      input: {
        name: '보드게임 카페',
        regionCode: 'dunsan_tanbang',
        address: '대전 서구 예시로 1',
        venueType: 'board_game_cafe',
        websiteUrl: 'https://example.com/a',
        bookingUrl: null,
        phone: null,
        latitude: null,
        longitude: null,
        naverPlaceUrl: null,
        kakaoPlaceUrl: null,
        description: '',
        isPublic: false,
        infoVerifiedAt: '2026-11-22T15:00:00.000Z',
      },
    });
    const bad = validateVenueForm(
      values({
        name: '  ',
        websiteUrl: 'http://example.com',
        bookingUrl: 'javascript:alert(1)',
        infoVerifiedOn: '2026-11-24',
        regionCode: '',
        venueType: '',
        address: '가'.repeat(201),
      }),
      NOW,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors).toEqual({
        name: VENUE_FIELD_MESSAGES.name,
        regionCode: VENUE_FIELD_MESSAGES.regionCode,
        address: VENUE_FIELD_MESSAGES.address,
        venueType: VENUE_FIELD_MESSAGES.venueType,
        websiteUrl: VENUE_FIELD_MESSAGES.url,
        bookingUrl: VENUE_FIELD_MESSAGES.url,
        infoVerifiedOn: VENUE_FIELD_MESSAGES.infoVerifiedOn,
      });
    }
  });
});

const VENUE: Venue = {
  id: 'v-1',
  name: '보드게임 카페, 둔산점',
  regionCode: 'dunsan_tanbang',
  address: '대전 서구 예시로 1',
  venueType: 'board_game_cafe',
  websiteUrl: null,
  bookingUrl: null,
  phone: null,
  latitude: null,
  longitude: null,
  naverPlaceUrl: null,
  kakaoPlaceUrl: null,
  description: '',
  isPublic: true,
  infoVerifiedAt: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

describe('domain/venues 대표 전화·좌표·지도 링크 (마이그레이션 11)', () => {
  it('대표 전화: 앞뒤 공백 제거, 숫자로 시작·끝, 하이픈은 숫자 사이 하나씩, 숫자 9~12자리 — tel:은 숫자만', () => {
    expect(normalizeVenuePhone(' 042-000-0000 ')).toBe('042-000-0000');
    expect(normalizeVenuePhone('0420000000')).toBe('0420000000');
    expect(normalizeVenuePhone('02-000-0000')).toBe('02-000-0000'); // 9자리
    expect(normalizeVenuePhone('0507-0000-0000')).toBe('0507-0000-0000'); // 12자리
    for (const bad of ['1588-0000', '0507-0000-00000', '042 000 0000', '042--000-0000', '-042-000-0000', '042-000-0000-', '(042)000-0000', '+82-42-000-0000', '042-000-000O', '', '   ']) {
      expect(normalizeVenuePhone(bad), bad).toBeNull();
    }
    expect(normalizeVenuePhone(null)).toBeNull();
    expect(venuePhoneHref('042-000-0000')).toBe('tel:0420000000');
    expect(venuePhoneHref('javascript:alert(1)')).toBeNull();
    expect(venuePhoneHref(null)).toBeNull();
  });

  it('좌표: 둘 다 있고 대한민국 범위(위도 33~39, 경도 124~132)일 때만', () => {
    expect(venueCoordinates({ latitude: 36.35, longitude: 127.38 })).toEqual({ latitude: 36.35, longitude: 127.38 });
    expect(venueCoordinates({ latitude: 33, longitude: 132 })).not.toBeNull();
    expect(venueCoordinates({ latitude: 39, longitude: 124 })).not.toBeNull();
    for (const [latitude, longitude] of [
      [36.35, null],
      [null, 127.38],
      [32.99, 127],
      [39.01, 127],
      [36, 123.99],
      [36, 132.01],
      [Number.NaN, 127],
      [36, Number.POSITIVE_INFINITY],
    ] as const) {
      expect(venueCoordinates({ latitude, longitude }), `${latitude},${longitude}`).toBeNull();
    }
    expect(parseCoordinateInput(' 36.3504 ')).toBe(36.3504);
    expect(parseCoordinateInput('+36')).toBe(36);
    for (const bad of ['', '36.', '.5', '3.6e1', '0x24', 'Infinity', '36,35', '36.35.1']) expect(parseCoordinateInput(bad), bad).toBeNull();
    expect(formatCoordinateInput(36.350412345678)).toBe('36.3504123');
    expect(formatCoordinateInput(127.38)).toBe('127.38');
  });

  it('카카오맵 공개 링크: 이름 URL 인코딩(쉼표 포함), 좌표 소수 6자리까지', () => {
    expect(kakaoMapLink('to', '보드게임 카페, 둔산점', { latitude: 36.35041234, longitude: 127.38 })).toBe(
      'https://map.kakao.com/link/to/%EB%B3%B4%EB%93%9C%EA%B2%8C%EC%9E%84%20%EC%B9%B4%ED%8E%98%2C%20%EB%91%94%EC%82%B0%EC%A0%90,36.350412,127.38',
    );
    expect(kakaoMapLink('map', 'A&B/C', { latitude: 36.5, longitude: 127.5 })).toBe('https://map.kakao.com/link/map/A%26B%2FC,36.5,127.5');
  });

  it('외부 지도 버튼: 네이버는 허용 접두사 링크만, 카카오는 좌표 → 길찾기 / 좌표 없고 장소 링크 → 보기 / 둘 다 없으면 없음', () => {
    expect(venueMapLinks(VENUE)).toEqual({ naver: null, kakao: null });
    expect(hasVenueContactInfo(VENUE)).toBe(false);

    const full = venueMapLinks({
      ...VENUE,
      latitude: 36.35,
      longitude: 127.38,
      naverPlaceUrl: 'https://naver.me/abc',
      kakaoPlaceUrl: 'https://place.map.kakao.com/1',
    });
    expect(full.naver).toEqual({ href: 'https://naver.me/abc', label: '네이버 지도에서 보기(외부)' });
    expect(full.kakao?.label).toBe('카카오맵 길찾기(외부)');
    expect(full.kakao?.href).toMatch(/^https:\/\/map\.kakao\.com\/link\/to\/.+,36\.35,127\.38$/);

    expect(venueMapLinks({ ...VENUE, kakaoPlaceUrl: 'https://kko.to/abc' }).kakao).toEqual({
      href: 'https://kko.to/abc',
      label: '카카오맵에서 보기(외부)',
    });
    // 저장된 값이 허용 접두사가 아니면(데이터가 잘못 들어와도) 버튼을 만들지 않는다
    expect(
      venueMapLinks({ ...VENUE, naverPlaceUrl: 'https://map.naver.com.evil.example/1', kakaoPlaceUrl: 'javascript:alert(1)' }),
    ).toEqual({ naver: null, kakao: null });
    // 좌표 한쪽만 있으면 길찾기 없음
    expect(venueMapLinks({ ...VENUE, latitude: 36.35 }).kakao).toBeNull();
    expect(hasVenueContactInfo({ ...VENUE, phone: '042-000-0000' })).toBe(true);
    expect(hasVenueContactInfo({ ...VENUE, phone: '전화 없음' })).toBe(false);
  });

  it('공간 폼: 전화·좌표·지도 링크 — 정리한 값으로 저장, 빈 값은 null', () => {
    const ok = validateVenueForm(
      values({
        phone: ' 042-000-0000 ',
        latitude: ' 36.3504 ',
        longitude: '127.3845',
        naverPlaceUrl: ' https://map.naver.com/p/entry/place/1 ',
        kakaoPlaceUrl: 'https://kko.to/abc',
      }),
      NOW,
    );
    expect(ok).toMatchObject({
      ok: true,
      input: {
        phone: '042-000-0000',
        latitude: 36.3504,
        longitude: 127.3845,
        naverPlaceUrl: 'https://map.naver.com/p/entry/place/1',
        kakaoPlaceUrl: 'https://kko.to/abc',
      },
    });
  });

  it('공간 폼: 전화·좌표·지도 링크 오류 문구(좌표는 한쪽만이면 빈 칸에 "함께")', () => {
    const bad = validateVenueForm(
      values({
        phone: '1588-0000',
        latitude: '40',
        longitude: '127',
        naverPlaceUrl: 'https://map.kakao.com/1',
        kakaoPlaceUrl: 'https://map.naver.com/1',
      }),
      NOW,
    );
    expect(bad).toEqual({
      ok: false,
      errors: {
        phone: VENUE_FIELD_MESSAGES.phone,
        latitude: VENUE_FIELD_MESSAGES.latitude,
        naverPlaceUrl: VENUE_FIELD_MESSAGES.naverPlaceUrl,
        kakaoPlaceUrl: VENUE_FIELD_MESSAGES.kakaoPlaceUrl,
      },
    });
    expect(validateVenueForm(values({ latitude: '36.35' }), NOW)).toEqual({
      ok: false,
      errors: { longitude: VENUE_FIELD_MESSAGES.coordinatesPair },
    });
    expect(validateVenueForm(values({ longitude: '127.38' }), NOW)).toEqual({
      ok: false,
      errors: { latitude: VENUE_FIELD_MESSAGES.coordinatesPair },
    });
    expect(validateVenueForm(values({ latitude: '36.35', longitude: '1e2' }), NOW)).toEqual({
      ok: false,
      errors: { longitude: VENUE_FIELD_MESSAGES.longitude },
    });
    // 허용 접두사 목록이 안내 문구에 들어 있다
    expect(VENUE_FIELD_MESSAGES.naverPlaceUrl).toContain('https://naver.me/');
    expect(VENUE_FIELD_MESSAGES.kakaoPlaceUrl).toContain('https://kko.to/');
  });

  it('서버 오류 detail → 칸·문구(좌표 한쪽만은 위도 칸에 "함께"), 폼 값 왕복', () => {
    expect(VENUE_SERVER_FIELD_MAP.coordinates).toBe('latitude');
    expect(venueServerFieldMessage('coordinates')).toBe(VENUE_FIELD_MESSAGES.coordinatesPair);
    expect(venueServerFieldMessage('latitude')).toBe(VENUE_FIELD_MESSAGES.latitude);
    expect(venueServerFieldMessage('phone')).toBe(VENUE_FIELD_MESSAGES.phone);
    expect(venueServerFieldMessage('naver_place_url')).toBe(VENUE_FIELD_MESSAGES.naverPlaceUrl);
    expect(venueServerFieldMessage('kakao_place_url')).toBe(VENUE_FIELD_MESSAGES.kakaoPlaceUrl);
    expect(venueServerFieldMessage('website_url')).toBe(VENUE_FIELD_MESSAGES.url);
    expect(venueServerFieldMessage('nope')).toBe('입력한 내용을 다시 확인해 주세요.');

    const venue: Venue = { ...VENUE, phone: '042-000-0000', latitude: 36.3504, longitude: 127.3845, naverPlaceUrl: 'https://naver.me/a' };
    const form = venueToFormValues(venue);
    expect(form).toMatchObject({ phone: '042-000-0000', latitude: '36.3504', longitude: '127.3845', naverPlaceUrl: 'https://naver.me/a', kakaoPlaceUrl: '' });
    expect(validateVenueForm(form, NOW)).toMatchObject({ ok: true, input: { latitude: 36.3504, longitude: 127.3845 } });
  });
});

describe('domain/reports 신고 폼', () => {
  it('사유 필수, 기타면 본문 필수, 본문 1000자(앞뒤 공백 제거 후)', () => {
    expect(validateReportForm({ reason: '', body: '' })).toEqual({ ok: false, errors: { reason: REPORT_FIELD_MESSAGES.reason } });
    expect(validateReportForm({ reason: 'other', body: '  ' })).toEqual({ ok: false, errors: { body: REPORT_FIELD_MESSAGES.bodyRequired } });
    expect(validateReportForm({ reason: 'spam', body: '가'.repeat(1001) })).toEqual({
      ok: false,
      errors: { body: REPORT_FIELD_MESSAGES.bodyTooLong },
    });
    expect(validateReportForm({ reason: 'spam', body: `  ${'가'.repeat(1000)}  ` })).toMatchObject({ ok: true });
    expect(validateReportForm({ reason: 'no_show', body: '  ' })).toEqual({ ok: true, reason: 'no_show', body: null });
    expect(validateReportForm({ reason: 'other', body: ' 설명 ' })).toEqual({ ok: true, reason: 'other', body: '설명' });
  });
});
