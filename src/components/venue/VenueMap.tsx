import { useEffect, useRef, useState } from 'react';
import { venueCoordinates } from '../../domain/venues';
import { cn } from '../../lib/cn';
import { loadKakaoMapSdk, type KakaoMap, type KakaoMarker } from '../../lib/kakaoMapSdk';

export interface VenueMapProps {
  /** 카카오맵 JavaScript 키(readPublicEnv().kakaoMapJsKey). 없으면 아무것도 그리지 않는다 */
  appKey: string | null;
  name: string;
  latitude: number | null;
  longitude: number | null;
  className?: string;
}

/**
 * 공간 위치 지도(카카오맵). 키와 좌표가 모두 있을 때만 SDK를 불러와 마커 1개를 보여 준다.
 * - 확대 수준 3, 확대·축소는 끈다(휠 scrollwheel:false + setZoomable(false) — 페이지 스크롤을 방해하지 않게). 끌어서 이동은 된다.
 * - 접근성: 지도 영역에 "{이름} 위치 지도". 지도는 보조 수단이고, 텍스트 주소와 외부 지도 링크가 항상 함께 보인다(VenueDetailPage).
 * - 불러오지 못하면(키 오류·도메인 미등록·네트워크·CSP) 작은 안내만 남긴다. 화면의 나머지는 그대로다.
 */
export function VenueMap({ appKey, name, latitude, longitude, className }: VenueMapProps) {
  const coordinates = venueCoordinates({ latitude, longitude });
  if (!appKey || !coordinates) return null;
  // 좌표·키가 바뀌면 새로 그린다(상태 초기화 — effect 안에서 setState로 되돌리지 않게)
  return (
    <VenueMapCanvas
      key={`${appKey}:${coordinates.latitude}:${coordinates.longitude}`}
      appKey={appKey}
      name={name}
      latitude={coordinates.latitude}
      longitude={coordinates.longitude}
      className={className}
    />
  );
}

/** 지도 확대 수준(카카오: 1이 가장 가까움). 3 ≈ 골목·건물 단위 */
export const VENUE_MAP_LEVEL = 3;

function VenueMapCanvas({
  appKey,
  name,
  latitude,
  longitude,
  className,
}: {
  appKey: string;
  name: string;
  latitude: number;
  longitude: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    let marker: KakaoMarker | null = null;
    let map: KakaoMap | null = null;
    let observer: ResizeObserver | null = null;
    loadKakaoMapSdk(appKey).then(
      (maps) => {
        const container = containerRef.current;
        if (cancelled || !container) return;
        try {
          const center = new maps.LatLng(latitude, longitude);
          map = new maps.Map(container, { center, level: VENUE_MAP_LEVEL, scrollwheel: false, disableDoubleClickZoom: true });
          map.setZoomable(false);
          // clickable: true — SDK가 마커 클릭 영역(<area href="javascript:void(0)">) 클릭을 preventDefault한다(CSP에 막힐 이동이 없게)
          marker = new maps.Marker({ position: center, map, title: name, clickable: true });
          if (typeof ResizeObserver !== 'undefined') {
            // 화면 폭이 바뀌어 지도 높이(220 ↔ 300px)가 달라지면 타일을 다시 맞추고 가운데를 유지한다
            observer = new ResizeObserver(() => {
              map?.relayout();
              map?.setCenter(center);
            });
            observer.observe(container);
          }
          setStatus('ready');
        } catch {
          setStatus('error');
        }
      },
      () => {
        if (!cancelled) setStatus('error');
      },
    );
    return () => {
      cancelled = true;
      observer?.disconnect();
      marker?.setMap(null);
    };
  }, [appKey, latitude, longitude, name]);

  if (status === 'error') {
    return (
      <p className={cn('text-sm leading-relaxed text-muted text-wrap-ko', className)} data-testid="venue-map-error">
        지도를 불러오지 못했어요. 주소와 아래 지도 링크로 위치를 확인해 주세요.
      </p>
    );
  }

  return (
    <div className={cn('overflow-hidden rounded-lg border border-border bg-skeleton', className)}>
      <div
        ref={containerRef}
        role="region"
        aria-label={`${name} 위치 지도`}
        aria-busy={status === 'loading' ? true : undefined}
        className="h-[220px] w-full md:h-[300px]"
        data-testid="venue-map"
        data-status={status}
      />
      {status === 'loading' ? (
        <p role="status" className="sr-only">
          지도를 불러오는 중이에요.
        </p>
      ) : null}
    </div>
  );
}
