import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeKakaoMaps, kakaoSdkScripts, removeFakeKakao } from '../test/fakeKakaoMaps';
import { KakaoMapSdkError, geocodeAddress, kakaoMapSdkUrl, loadKakaoMapSdk, resetKakaoMapSdkForTests } from './kakaoMapSdk';

/** 카카오맵 SDK 지연 로더: 네트워크 없이 <script> 이벤트를 직접 일으켜 확인한다(jsdom은 외부 스크립트를 받지 않는다) */

afterEach(() => {
  resetKakaoMapSdkForTests();
  removeFakeKakao();
  vi.useRealTimers();
});

describe('lib/kakaoMapSdk', () => {
  it('SDK 주소: dapi.kakao.com, autoload=false(document.write 없이), services 라이브러리, 키는 URL 인코딩', () => {
    expect(kakaoMapSdkUrl('kakao-js-key-dummy')).toBe(
      'https://dapi.kakao.com/v2/maps/sdk.js?appkey=kakao-js-key-dummy&autoload=false&libraries=services',
    );
    expect(kakaoMapSdkUrl('a&b=c')).toBe('https://dapi.kakao.com/v2/maps/sdk.js?appkey=a%26b%3Dc&autoload=false&libraries=services');
  });

  it('한 번만 불러온다: <script> 1개, 같은 Promise, load 후 kakao.maps.load(cb)까지 기다린다', async () => {
    const fake = createFakeKakaoMaps();
    const first = loadKakaoMapSdk('key-1');
    const second = loadKakaoMapSdk('key-1');
    expect(second).toBe(first);
    const scripts = kakaoSdkScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.src).toBe(kakaoMapSdkUrl('key-1'));
    expect(scripts[0]!.async).toBe(true);

    fake.installLoaderOnly();
    scripts[0]!.dispatchEvent(new Event('load'));
    const maps = await first;
    expect(typeof maps.Map).toBe('function');
    // 준비된 뒤에는 바로 같은 이름공간(새 <script> 없음)
    expect(await loadKakaoMapSdk('key-1')).toBe(maps);
    expect(kakaoSdkScripts()).toHaveLength(1);
  });

  it('이미 준비된 window.kakao.maps가 있으면 <script>를 만들지 않는다', async () => {
    createFakeKakaoMaps().installReady();
    await loadKakaoMapSdk('key-1');
    expect(kakaoSdkScripts()).toHaveLength(0);
  });

  it('실패(키 오류·도메인 미등록·네트워크·CSP → error 이벤트)하면 <script>를 지우고, 다음 호출에서 다시 불러온다', async () => {
    const attempt = loadKakaoMapSdk('key-1');
    kakaoSdkScripts()[0]!.dispatchEvent(new Event('error'));
    await expect(attempt).rejects.toMatchObject({ name: 'KakaoMapSdkError', reason: 'network' });
    expect(kakaoSdkScripts()).toHaveLength(0);

    const retry = loadKakaoMapSdk('key-1');
    expect(retry).not.toBe(attempt);
    expect(kakaoSdkScripts()).toHaveLength(1);
    createFakeKakaoMaps().installLoaderOnly();
    kakaoSdkScripts()[0]!.dispatchEvent(new Event('load'));
    await expect(retry).resolves.toBeDefined();
  });

  it('로더가 실행됐는데 kakao.maps.load가 없으면 invalid, 끝나지 않으면 시간 초과(timeout) — 오류에 키 값은 없다', async () => {
    const invalid = loadKakaoMapSdk('secret-looking-key');
    kakaoSdkScripts()[0]!.dispatchEvent(new Event('load'));
    const error = await invalid.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(KakaoMapSdkError);
    expect((error as KakaoMapSdkError).reason).toBe('invalid');
    expect((error as Error).message).not.toContain('secret-looking-key');

    vi.useFakeTimers();
    const slow = loadKakaoMapSdk('key-1');
    vi.advanceTimersByTime(15_000);
    await expect(slow).rejects.toMatchObject({ reason: 'timeout' });
    expect(kakaoSdkScripts()).toHaveLength(0);
  });

  it('주소 검색: 첫 결과 좌표(x=경도, y=위도)와 결과 개수, 결과 없음, 오류', async () => {
    const results = (address: string) =>
      address === '여럿'
        ? [
            [
              { x: '127.1', y: '36.1' },
              { x: '127.2', y: '36.2' },
            ],
            'OK',
          ]
        : address === '없음'
          ? [[], 'ZERO_RESULT']
          : address === '오류'
            ? ['ERROR', null]
            : [[{ x: '127.3845', y: '36.3504' }], 'OK'];
    const fake = createFakeKakaoMaps({ geocode: (address) => results(address) as never });
    fake.installReady();
    expect(await geocodeAddress('key-1', '대전 서구 예시로 1')).toEqual({ status: 'ok', latitude: 36.3504, longitude: 127.3845, count: 1 });
    expect(await geocodeAddress('key-1', '여럿')).toEqual({ status: 'ok', latitude: 36.1, longitude: 127.1, count: 2 });
    expect(await geocodeAddress('key-1', '없음')).toEqual({ status: 'zero' });
    expect(await geocodeAddress('key-1', '오류')).toEqual({ status: 'error' });
    expect(fake.calls.geocode).toEqual(['대전 서구 예시로 1', '여럿', '없음', '오류']);
  });

  it('주소 검색: SDK를 불러오지 못하면 KakaoMapSdkError를 던진다', async () => {
    const attempt = geocodeAddress('key-1', '대전');
    await vi.waitFor(() => expect(kakaoSdkScripts()).toHaveLength(1));
    kakaoSdkScripts()[0]!.dispatchEvent(new Event('error'));
    await expect(attempt).rejects.toBeInstanceOf(KakaoMapSdkError);
  });
});
