/**
 * 카카오맵 JavaScript SDK 지연 로더 (docs/ARCHITECTURE.md §4.2, docs/SECURITY.md §7).
 *
 * - npm 패키지 없이 런타임에 <script>로 불러온다. 쓰는 부분만 최소 타입으로 선언한다.
 * - 부르는 곳: 공간 상세의 지도(키와 좌표가 모두 있을 때), 관리자 공간 탭의 '주소로 좌표 찾기'(버튼을 누를 때). 다른 화면에서는 부르지 않는다.
 * - 주소: https://dapi.kakao.com/v2/maps/sdk.js?appkey={키}&autoload=false&libraries=services
 *   autoload=false: 로더가 document.write로 본 스크립트를 넣지 않게 하고(CSP·지연 로드), kakao.maps.load(cb)로 준비를 기다린다.
 * - 한 번만 불러오고 Promise로 캐시한다. 실패(네트워크·키 오류·도메인 미등록·CSP 차단·시간 초과)하면 캐시와 <script>를 지워
 *   다음 시도에서 다시 불러온다.
 * - 키는 공개용 JavaScript 키다(등록한 사이트 도메인에서만 동작). 키 값을 로그·오류 메시지에 넣지 않는다.
 */

export const KAKAO_MAP_SDK_ORIGIN = 'https://dapi.kakao.com';

/** 로더·본 스크립트·kakao.maps.load가 끝날 때까지 기다리는 최대 시간 */
const LOAD_TIMEOUT_MS = 15_000;
/** 주소 검색 응답을 기다리는 최대 시간 */
const GEOCODE_TIMEOUT_MS = 10_000;

export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

export interface KakaoMapOptions {
  center: KakaoLatLng;
  /** 확대 수준(작을수록 가까이). 3 ≈ 동네 골목 */
  level?: number;
  /** 마우스 휠 확대·축소 */
  scrollwheel?: boolean;
  disableDoubleClickZoom?: boolean;
}

export interface KakaoMap {
  setZoomable(zoomable: boolean): void;
  setCenter(latlng: KakaoLatLng): void;
  relayout(): void;
}

export interface KakaoMarkerOptions {
  position: KakaoLatLng;
  map?: KakaoMap;
  title?: string;
  clickable?: boolean;
}

export interface KakaoMarker {
  setMap(map: KakaoMap | null): void;
}

/** services.Geocoder().addressSearch 결과 한 건(쓰는 키만). x = 경도, y = 위도(문자열) */
export interface KakaoAddressResult {
  x: string;
  y: string;
  address_name?: string;
}

/** SDK services.Status 값('OK' | 'ZERO_RESULT' | 'ERROR'). 오류일 때 SDK는 (result='ERROR', status=null)로 부르기도 한다 */
export type KakaoServicesStatus = string | null;

export interface KakaoGeocoder {
  addressSearch(address: string, callback: (result: KakaoAddressResult[] | string, status: KakaoServicesStatus) => void): void;
}

export interface KakaoMapsNamespace {
  load(callback: () => void): void;
  LatLng: new (latitude: number, longitude: number) => KakaoLatLng;
  Map: new (container: HTMLElement, options: KakaoMapOptions) => KakaoMap;
  Marker: new (options: KakaoMarkerOptions) => KakaoMarker;
  services?: {
    Geocoder: new () => KakaoGeocoder;
  };
}

declare global {
  interface Window {
    kakao?: { maps?: Partial<KakaoMapsNamespace> };
  }
}

export type KakaoMapSdkErrorReason = 'network' | 'invalid' | 'timeout';

/** SDK를 쓸 수 없음(키 오류·도메인 미등록·네트워크·CSP 차단은 브라우저에서 모두 network로 보인다) */
export class KakaoMapSdkError extends Error {
  readonly reason: KakaoMapSdkErrorReason;

  constructor(reason: KakaoMapSdkErrorReason) {
    super(`kakao_map_sdk_${reason}`);
    this.name = 'KakaoMapSdkError';
    this.reason = reason;
  }
}

export function kakaoMapSdkUrl(appKey: string): string {
  const query = new URLSearchParams({ appkey: appKey, autoload: 'false', libraries: 'services' });
  return `${KAKAO_MAP_SDK_ORIGIN}/v2/maps/sdk.js?${query.toString()}`;
}

/** kakao.maps.load가 끝나 생성자를 쓸 수 있는 상태면 그 이름공간 */
function readyNamespace(): KakaoMapsNamespace | null {
  const maps = window.kakao?.maps;
  if (!maps || typeof maps.LatLng !== 'function' || typeof maps.Map !== 'function' || typeof maps.Marker !== 'function') {
    return null;
  }
  return maps as KakaoMapsNamespace;
}

let pending: Promise<KakaoMapsNamespace> | null = null;

/**
 * SDK를 한 번만 불러온다(같은 페이지에서 다시 부르면 같은 Promise). 실패하면 다음 호출에서 다시 시도한다.
 * 이미 준비된 window.kakao.maps가 있으면(다른 경로로 불러왔거나 테스트가 넣은 가짜) 그대로 쓴다.
 */
export function loadKakaoMapSdk(appKey: string): Promise<KakaoMapsNamespace> {
  const ready = readyNamespace();
  if (ready) return Promise.resolve(ready);
  if (pending) return pending;

  const attempt = new Promise<KakaoMapsNamespace>((resolve, reject) => {
    const script = document.createElement('script');
    let settled = false;
    const finish = (error: KakaoMapSdkError | null, maps?: KakaoMapsNamespace) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (error || !maps) {
        script.remove();
        reject(error ?? new KakaoMapSdkError('invalid'));
      } else {
        resolve(maps);
      }
    };
    const timer = window.setTimeout(() => finish(new KakaoMapSdkError('timeout')), LOAD_TIMEOUT_MS);

    script.src = kakaoMapSdkUrl(appKey);
    script.async = true;
    script.dataset.hanpanSdk = 'kakao-maps';
    script.addEventListener('load', () => {
      const maps = window.kakao?.maps;
      if (!maps || typeof maps.load !== 'function') {
        finish(new KakaoMapSdkError('invalid'));
        return;
      }
      try {
        maps.load(() => {
          const full = readyNamespace();
          finish(full ? null : new KakaoMapSdkError('invalid'), full ?? undefined);
        });
      } catch {
        finish(new KakaoMapSdkError('invalid'));
      }
    });
    // 키 오류·도메인 미등록(401 응답)·네트워크 오류·CSP 차단
    script.addEventListener('error', () => finish(new KakaoMapSdkError('network')));
    document.head.append(script);
  });

  pending = attempt;
  attempt.catch(() => {
    if (pending === attempt) pending = null;
  });
  return attempt;
}

/** 테스트 전용: 캐시한 Promise를 지운다 */
export function resetKakaoMapSdkForTests(): void {
  pending = null;
}

/* ------------------------------------------------------------------ */
/* 주소 → 좌표 (관리자 공간 탭)                                          */
/* ------------------------------------------------------------------ */

export type GeocodeResult =
  | { status: 'ok'; latitude: number; longitude: number; /** 첫 페이지 결과 개수(2 이상이면 '확인해 주세요') */ count: number }
  | { status: 'zero' }
  | { status: 'error' };

/**
 * 카카오 주소 검색(services.Geocoder().addressSearch)의 첫 결과 좌표. 네트워크 요청은 SDK가 dapi.kakao.com으로 보낸다.
 * SDK를 불러오지 못하면 KakaoMapSdkError를 던진다(호출하는 쪽이 '직접 입력' 안내).
 */
export async function geocodeAddress(appKey: string, address: string): Promise<GeocodeResult> {
  const maps = await loadKakaoMapSdk(appKey);
  const Geocoder = maps.services?.Geocoder;
  if (typeof Geocoder !== 'function') return { status: 'error' };
  return new Promise<GeocodeResult>((resolve) => {
    let settled = false;
    const done = (result: GeocodeResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => done({ status: 'error' }), GEOCODE_TIMEOUT_MS);
    try {
      new Geocoder().addressSearch(address, (result, status) => {
        if (status === 'OK' && Array.isArray(result) && result.length > 0) {
          const first = result[0]!;
          const latitude = Number(first.y);
          const longitude = Number(first.x);
          done(
            Number.isFinite(latitude) && Number.isFinite(longitude)
              ? { status: 'ok', latitude, longitude, count: result.length }
              : { status: 'error' },
          );
        } else if (status === 'ZERO_RESULT') {
          done({ status: 'zero' });
        } else {
          done({ status: 'error' });
        }
      });
    } catch {
      done({ status: 'error' });
    }
  });
}
