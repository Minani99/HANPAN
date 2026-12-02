import { describe, expect, it } from 'vitest';
import {
  KAKAO_PLACE_URL_PREFIXES,
  NAVER_PLACE_URL_PREFIXES,
  externalUrlHost,
  safeExternalUrl,
  safeKakaoPlaceUrl,
  safeNaverPlaceUrl,
} from './externalUrl';

describe('lib/externalUrl', () => {
  it('https 주소만 통과한다(정규화된 주소를 돌려준다)', () => {
    expect(safeExternalUrl('https://example.com/venues/a')).toBe('https://example.com/venues/a');
    expect(safeExternalUrl('  https://Example.com  ')).toBe('https://example.com/');
    expect(externalUrlHost('https://www.example.com/a')).toBe('example.com');
  });

  it('javascript:·data:·http:·프로토콜 상대·사용자 정보·빈 값·긴 주소는 거부한다', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://example.com',
      '//example.com/a',
      'https://user:pass@example.com',
      'https://',
      'ftp://example.com',
      'example.com',
      '',
      `https://example.com/${'a'.repeat(500)}`,
    ]) {
      expect(safeExternalUrl(bad), bad).toBeNull();
    }
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});

describe('lib/externalUrl 지도 서비스 장소 링크(마이그레이션 11)', () => {
  it('허용 접두사 목록(DB check와 같아야 한다 — 바꾸면 마이그레이션·SECURITY §6도)', () => {
    expect(NAVER_PLACE_URL_PREFIXES).toEqual([
      'https://map.naver.com/',
      'https://m.place.naver.com/',
      'https://pcmap.place.naver.com/',
      'https://naver.me/',
    ]);
    expect(KAKAO_PLACE_URL_PREFIXES).toEqual(['https://place.map.kakao.com/', 'https://map.kakao.com/', 'https://kko.to/']);
  });

  it('허용 접두사로 시작하는 https 주소만(앞뒤 공백 제거, 정규화한 주소)', () => {
    expect(safeNaverPlaceUrl(' https://map.naver.com/p/entry/place/123?c=15.00,0,0,0,dh ')).toBe(
      'https://map.naver.com/p/entry/place/123?c=15.00,0,0,0,dh',
    );
    expect(safeNaverPlaceUrl('https://m.place.naver.com/place/123/home')).toBe('https://m.place.naver.com/place/123/home');
    expect(safeNaverPlaceUrl('https://pcmap.place.naver.com/place/123')).toBe('https://pcmap.place.naver.com/place/123');
    expect(safeNaverPlaceUrl('https://naver.me/AbCd')).toBe('https://naver.me/AbCd');
    expect(safeKakaoPlaceUrl('https://place.map.kakao.com/123')).toBe('https://place.map.kakao.com/123');
    expect(safeKakaoPlaceUrl('https://map.kakao.com/link/to/a,36.3,127.3')).toBe('https://map.kakao.com/link/to/a,36.3,127.3');
    expect(safeKakaoPlaceUrl('https://kko.to/AbCd')).toBe('https://kko.to/AbCd');
  });

  it('피싱·우회 주소는 거부: 다른 도메인·하위 도메인 위장·http·사용자 정보·포트·대문자 호스트·공백·제어 문자·긴 주소', () => {
    for (const bad of [
      'https://map.naver.com.evil.example/place/1',
      'https://evil.example/https://map.naver.com/',
      'https://naver.me.evil.example/',
      'https://evilnaver.me/x',
      'http://map.naver.com/p/entry/place/1',
      'https://user@map.naver.com/p/1',
      'https://map.naver.com:8443/p/1',
      'https://MAP.NAVER.COM/p/1',
      'https://map.naver.com',
      'https://map.naver.com/p/ 1',
      'https://map.naver.com/p/\t1',
      'https://map.naver.com/p\n/1',
      'javascript:alert(1)//https://map.naver.com/',
      'https://place.map.kakao.com/1',
      `https://map.naver.com/${'a'.repeat(490)}`,
      '',
    ]) {
      expect(safeNaverPlaceUrl(bad), JSON.stringify(bad)).toBeNull();
    }
    for (const bad of ['https://place.map.kakao.com.evil.example/1', 'https://kko.to.evil.example/', 'https://map.naver.com/1', 'http://kko.to/a']) {
      expect(safeKakaoPlaceUrl(bad), bad).toBeNull();
    }
    expect(safeNaverPlaceUrl(null)).toBeNull();
    expect(safeKakaoPlaceUrl(undefined)).toBeNull();
  });
});
