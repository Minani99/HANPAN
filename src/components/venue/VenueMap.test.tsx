import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { resetKakaoMapSdkForTests } from '../../lib/kakaoMapSdk';
import { createFakeKakaoMaps, kakaoSdkScripts, removeFakeKakao } from '../../test/fakeKakaoMaps';
import { VENUE_MAP_LEVEL, VenueMap } from './VenueMap';

/** 공간 위치 지도: 가짜 window.kakao를 넣어 지도 생성·마커·확대 끔을 확인한다(실제 SDK·네트워크 없음) */

afterEach(() => {
  resetKakaoMapSdkForTests();
  removeFakeKakao();
});

const PROPS = { name: '보드게임 카페 A', latitude: 36.3518, longitude: 127.3786 };

describe('VenueMap', () => {
  it('지도 1개 + 마커 1개, 확대 수준 3, 휠 확대 끔(scrollwheel:false) + setZoomable(false), 지도 영역 이름', async () => {
    const fake = createFakeKakaoMaps();
    fake.installReady();
    render(<VenueMap appKey="test-key" {...PROPS} />);
    const region = screen.getByRole('region', { name: '보드게임 카페 A 위치 지도' });
    await waitFor(() => expect(region).toHaveAttribute('data-status', 'ready'));
    expect(region).not.toHaveAttribute('aria-busy');

    expect(fake.calls.maps).toHaveLength(1);
    const { container, options } = fake.calls.maps[0]!;
    expect(container).toBe(region);
    expect(options.level).toBe(VENUE_MAP_LEVEL);
    expect(VENUE_MAP_LEVEL).toBeGreaterThanOrEqual(3);
    expect(VENUE_MAP_LEVEL).toBeLessThanOrEqual(4);
    expect(options.scrollwheel).toBe(false);
    expect(options.center.getLat()).toBe(36.3518);
    expect(options.center.getLng()).toBe(127.3786);
    expect(fake.calls.zoomable).toEqual([false]);

    expect(fake.calls.markers).toHaveLength(1);
    expect(fake.calls.markers[0]).toMatchObject({ title: '보드게임 카페 A', clickable: true });
    expect(fake.calls.markers[0]!.position.getLat()).toBe(36.3518);
    expect(kakaoSdkScripts()).toHaveLength(0);
  });

  it('키가 없거나 좌표가 없으면(한쪽만·범위 밖 포함) 아무것도 그리지 않고 SDK도 부르지 않는다', () => {
    const fake = createFakeKakaoMaps();
    const { container, rerender } = render(<VenueMap appKey={null} {...PROPS} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<VenueMap appKey="test-key" name="공간" latitude={null} longitude={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<VenueMap appKey="test-key" name="공간" latitude={36.35} longitude={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<VenueMap appKey="test-key" name="공간" latitude={36.35} longitude={140} />);
    expect(container).toBeEmptyDOMElement();
    expect(kakaoSdkScripts()).toHaveLength(0);
    expect(fake.calls.maps).toHaveLength(0);
  });

  it('불러오는 동안은 빈 지도 영역(aria-busy) + 스크린리더 안내, 실패하면 작은 안내만(화면은 그대로)', async () => {
    render(
      <div>
        <VenueMap appKey="test-key" {...PROPS} />
        <p>주소: 대전 서구 예시로 12</p>
      </div>,
    );
    const region = screen.getByRole('region', { name: '보드게임 카페 A 위치 지도' });
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('지도를 불러오는 중이에요.');
    expect(kakaoSdkScripts()).toHaveLength(1);

    kakaoSdkScripts()[0]!.dispatchEvent(new Event('error'));
    expect(await screen.findByTestId('venue-map-error')).toHaveTextContent('지도를 불러오지 못했어요.');
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.getByText('주소: 대전 서구 예시로 12')).toBeInTheDocument();
  });

  it('로더 스크립트가 load된 뒤 kakao.maps.load(cb)를 거쳐 그린다, 화면을 떠나면 마커를 지운다', async () => {
    const fake = createFakeKakaoMaps();
    const { unmount } = render(<VenueMap appKey="test-key" {...PROPS} />);
    fake.installLoaderOnly();
    kakaoSdkScripts()[0]!.dispatchEvent(new Event('load'));
    await waitFor(() => expect(screen.getByTestId('venue-map')).toHaveAttribute('data-status', 'ready'));
    expect(fake.calls.maps).toHaveLength(1);
    unmount();
    expect(fake.calls.markerRemoved).toBe(1);
  });
});
