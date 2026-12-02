import type { Venue } from '../../data/types';
import { venueMapLinks } from '../../domain/venues';
import { ExternalLink } from '../ui/ExternalLink';

export interface VenueMapLinksProps {
  venue: Pick<Venue, 'name' | 'latitude' | 'longitude' | 'naverPlaceUrl' | 'kakaoPlaceUrl'>;
  /** 링크마다 붙일 클래스(글자 크기 등) */
  linkClassName?: string;
  /** data-testid 앞부분: `${prefix}-naver-map`, `${prefix}-kakao-map` */
  testIdPrefix?: string;
}

/**
 * 외부 지도 버튼 두 개(네이버 지도에서 보기 / 카카오맵 길찾기 또는 카카오맵에서 보기). 감싸는 줄(flex-wrap)은 부르는 쪽이 정한다 —
 * 공식 홈페이지·예약 링크와 같은 줄에 둔다. 링크 규칙은 src/domain/venues.ts venueMapLinks, 렌더 규칙은 ExternalLink(https·새 창·noopener noreferrer).
 */
export function VenueMapLinks({ venue, linkClassName, testIdPrefix = 'venue' }: VenueMapLinksProps) {
  const { naver, kakao } = venueMapLinks(venue);
  return (
    <>
      {naver ? (
        <ExternalLink href={naver.href} className={linkClassName} data-testid={`${testIdPrefix}-naver-map`}>
          {naver.label}
        </ExternalLink>
      ) : null}
      {kakao ? (
        <ExternalLink href={kakao.href} className={linkClassName} data-testid={`${testIdPrefix}-kakao-map`}>
          {kakao.label}
        </ExternalLink>
      ) : null}
    </>
  );
}
