import { useState } from 'react';
import deductionImage from '../../assets/categories/deduction.webp';
import holdemSocialImage from '../../assets/categories/holdem_social.webp';
import mahjongEtcImage from '../../assets/categories/mahjong_etc.webp';
import murderMysteryImage from '../../assets/categories/murder_mystery.webp';
import partyImage from '../../assets/categories/party.webp';
import strategyImage from '../../assets/categories/strategy.webp';
import type { CategoryId } from '../../data/types';
import { cn } from '../../lib/cn';
import { CategoryPlaceholder } from './CategoryPlaceholder';

/**
 * 사진이 없는 모임의 장르별 예시 사진(목록 행·상세 썸네일).
 * 2026-12-03 운영자가 이미지 생성(AI)으로 만든 장르별 사진의 축소본이다 — 실제 모임·장소 사진이 아니다(운영정책 §9).
 * 원본은 저장소 밖에 두고 `scripts/make-category-thumbs.mjs`로 480×320 WebP를 만든다(README "장르 썸네일 이미지").
 * Vite가 해시 파일명으로 `/assets/`에 내보낸다(장기 캐시, CSP img-src 'self' — data: 인라인 아님, `check:dist`가 확인).
 * 파티=주사위·말·간식, 추리=돋보기·카드·메모지, 전략=격자 보드·큐브, 머더미스터리=촛불·봉인 편지·열쇠·회중시계,
 * 마작=원 무늬 패, 홀덤=칩·뒷면 카드
 */
export const CATEGORY_THUMBNAIL_SOURCES: Readonly<Record<CategoryId, string>> = {
  party: partyImage,
  deduction: deductionImage,
  strategy: strategyImage,
  murder_mystery: murderMysteryImage,
  mahjong_etc: mahjongEtcImage,
  holdem_social: holdemSocialImage,
};

/** 축소본의 실제 픽셀 크기(scripts/make-category-thumbs.mjs 기본값). 비율을 미리 알려 주는 width/height 속성용 */
export const CATEGORY_THUMBNAIL_WIDTH = 480;
export const CATEGORY_THUMBNAIL_HEIGHT = 320;

export interface CategoryThumbnailProps {
  categoryId: CategoryId;
  className?: string;
  /**
   * 이미지 로딩 시점. 기본 'lazy'(목록 행 — 화면 밖 행은 스크롤할 때 받는다).
   * 첫 화면에 바로 보이는 상세 썸네일은 'eager'(지연 없이 바로 받는다).
   */
  loading?: 'lazy' | 'eager';
}

/**
 * 컨테이너(목록 행·상세의 썸네일 상자)를 꽉 채우는 장르 사진. 장르가 글로 함께 보이므로 장식(`alt=""`)이다.
 * 시안의 `.thumb { filter: saturate(.70) }`처럼 채도를 낮춘다(모임 사진과 같은 `saturate-70`).
 * 이미지를 불러오지 못하면 회색 장르 플레이스홀더(`CategoryPlaceholder`)로 바꾼다.
 */
export function CategoryThumbnail({ categoryId, className, loading = 'lazy' }: CategoryThumbnailProps) {
  const src = CATEGORY_THUMBNAIL_SOURCES[categoryId];
  // 실패한 주소를 기억한다 — 같은 컴포넌트가 다른 장르로 바뀌면 새 사진을 다시 시도한다.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return <CategoryPlaceholder categoryId={categoryId} decorative className={className} />;
  }
  return (
    <img
      src={src}
      alt=""
      width={CATEGORY_THUMBNAIL_WIDTH}
      height={CATEGORY_THUMBNAIL_HEIGHT}
      loading={loading}
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={cn('h-full w-full object-cover saturate-70', className)}
      data-category={categoryId}
      data-testid="category-thumbnail"
    />
  );
}
