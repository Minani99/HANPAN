import type { KakaoAddressResult, KakaoMapOptions, KakaoMapsNamespace, KakaoMarkerOptions, KakaoServicesStatus } from '../lib/kakaoMapSdk';

/**
 * 단위 테스트용 가짜 카카오맵 SDK(window.kakao.maps). 네트워크·실제 SDK 없이 지도 생성·마커·확대 설정·주소 검색 호출을 기록한다.
 * - installReady(): kakao.maps.load가 끝난 상태(생성자 있음)를 바로 넣는다 → 로더가 <script>를 만들지 않는다.
 * - loaderOnly(): <script> load 직후 상태(load 함수만 있음). load(cb)를 부르면 생성자를 채우고 cb를 부른다.
 */
export interface FakeKakaoCalls {
  maps: Array<{ container: HTMLElement; options: KakaoMapOptions }>;
  markers: KakaoMarkerOptions[];
  zoomable: boolean[];
  relayout: number;
  markerRemoved: number;
  geocode: string[];
}

export interface FakeKakaoOptions {
  /** 주소 검색 응답(기본: 결과 1개) */
  geocode?: (address: string) => [KakaoAddressResult[] | string, KakaoServicesStatus];
}

export function createFakeKakaoMaps(options: FakeKakaoOptions = {}) {
  const calls: FakeKakaoCalls = { maps: [], markers: [], zoomable: [], relayout: 0, markerRemoved: 0, geocode: [] };

  class LatLng {
    private readonly lat: number;
    private readonly lng: number;
    constructor(lat: number, lng: number) {
      this.lat = lat;
      this.lng = lng;
    }
    getLat() {
      return this.lat;
    }
    getLng() {
      return this.lng;
    }
  }
  class FakeMap {
    constructor(container: HTMLElement, mapOptions: KakaoMapOptions) {
      calls.maps.push({ container, options: mapOptions });
    }
    setZoomable(zoomable: boolean) {
      calls.zoomable.push(zoomable);
    }
    setCenter() {}
    relayout() {
      calls.relayout += 1;
    }
  }
  class Marker {
    constructor(markerOptions: KakaoMarkerOptions) {
      calls.markers.push(markerOptions);
    }
    setMap(map: unknown) {
      if (map === null) calls.markerRemoved += 1;
    }
  }
  class Geocoder {
    addressSearch(address: string, callback: (result: KakaoAddressResult[] | string, status: KakaoServicesStatus) => void) {
      calls.geocode.push(address);
      const [result, status] = options.geocode?.(address) ?? [[{ x: '127.3845', y: '36.3504', address_name: address }], 'OK'];
      callback(result, status);
    }
  }

  const full: Omit<KakaoMapsNamespace, 'load'> = {
    LatLng: LatLng as unknown as KakaoMapsNamespace['LatLng'],
    Map: FakeMap as unknown as KakaoMapsNamespace['Map'],
    Marker: Marker as unknown as KakaoMapsNamespace['Marker'],
    services: { Geocoder },
  };

  return {
    calls,
    /** load가 끝난 상태로 window.kakao를 넣는다 */
    installReady() {
      window.kakao = { maps: { load: (callback: () => void) => callback(), ...full } };
    },
    /** 로더 스크립트만 실행된 상태(autoload=false): load(cb)가 생성자를 채운 뒤 cb */
    installLoaderOnly() {
      const maps: Partial<KakaoMapsNamespace> = {
        load: (callback: () => void) => {
          Object.assign(maps, full);
          callback();
        },
      };
      window.kakao = { maps };
    },
  };
}

/** 로더가 head에 넣은 카카오 SDK <script>들 */
export function kakaoSdkScripts(): HTMLScriptElement[] {
  return [...document.head.querySelectorAll<HTMLScriptElement>('script[data-hanpan-sdk="kakao-maps"]')];
}

/** 테스트 사이 정리: window.kakao·SDK <script> 제거 */
export function removeFakeKakao() {
  delete window.kakao;
  for (const script of kakaoSdkScripts()) script.remove();
}
