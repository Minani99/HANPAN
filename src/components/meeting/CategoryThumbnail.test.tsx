import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CATEGORY_IDS } from '../../domain/categories';
import {
  CATEGORY_THUMBNAIL_HEIGHT,
  CATEGORY_THUMBNAIL_SOURCES,
  CATEGORY_THUMBNAIL_WIDTH,
  CategoryThumbnail,
} from './CategoryThumbnail';

const ASSET_DIR = join(import.meta.dirname, '..', '..', 'assets', 'categories');
/** 축소본만 저장소에 둔다(원본 1536×1024는 저장소 밖). 장당 약 40KB 목표 — 여유를 두고 48KB를 넘으면 실패 */
const MAX_ASSET_BYTES = 48 * 1024;

/** WebP 헤더에서 픽셀 크기를 읽는다(VP8 손실·VP8L 무손실·VP8X 확장 형식). */
function readWebpSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null;
  const chunk = bytes.toString('latin1', 12, 16);
  if (chunk === 'VP8 ') {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') {
    return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  }
  return null;
}

describe('CategoryThumbnail', () => {
  it('장르마다 그 장르의 사진을 장식 이미지(alt="")로, 컨테이너를 채우는 object-cover·채도 70%로 보여 준다', () => {
    for (const categoryId of CATEGORY_IDS) {
      const { container, unmount } = render(<CategoryThumbnail categoryId={categoryId} />);
      const img = container.querySelector('img');
      expect(img, categoryId).not.toBeNull();
      expect(img).toHaveAttribute('src', CATEGORY_THUMBNAIL_SOURCES[categoryId]);
      expect(img!.getAttribute('src')).toMatch(new RegExp(`${categoryId}(-[\\w-]+)?\\.webp`));
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('width', String(CATEGORY_THUMBNAIL_WIDTH));
      expect(img).toHaveAttribute('height', String(CATEGORY_THUMBNAIL_HEIGHT));
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('decoding', 'async');
      expect(img).toHaveClass('h-full', 'w-full', 'object-cover', 'saturate-70');
      expect(img).toHaveAttribute('data-category', categoryId);
      unmount();
    }
  });

  it('6개 장르가 모두 서로 다른 사진을 가진다', () => {
    expect(CATEGORY_IDS).toHaveLength(6);
    const sources = CATEGORY_IDS.map((id) => CATEGORY_THUMBNAIL_SOURCES[id]);
    for (const source of sources) expect(source).toBeTruthy();
    expect(new Set(sources).size).toBe(CATEGORY_IDS.length);
    expect(Object.keys(CATEGORY_THUMBNAIL_SOURCES).sort()).toEqual([...CATEGORY_IDS].sort());
  });

  it('저장소의 사진 파일은 480×320 WebP 축소본이다', () => {
    for (const categoryId of CATEGORY_IDS) {
      const bytes = readFileSync(join(ASSET_DIR, `${categoryId}.webp`));
      expect(readWebpSize(bytes), categoryId).toEqual({ width: CATEGORY_THUMBNAIL_WIDTH, height: CATEGORY_THUMBNAIL_HEIGHT });
      expect(bytes.length, categoryId).toBeLessThanOrEqual(MAX_ASSET_BYTES);
    }
  });

  it('사진을 불러오지 못하면 회색 장르 플레이스홀더(장식)로 바꾼다', () => {
    const { container } = render(<CategoryThumbnail categoryId="strategy" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    const placeholder = container.querySelector('[data-category="strategy"]');
    expect(placeholder).not.toBeNull();
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    expect(placeholder).not.toHaveAttribute('role');
  });

  it('loading은 기본 lazy(목록 행), eager를 넘기면 바로 받는다(상세 썸네일)', () => {
    const { container, rerender } = render(<CategoryThumbnail categoryId="party" />);
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
    rerender(<CategoryThumbnail categoryId="party" loading="eager" />);
    expect(container.querySelector('img')).toHaveAttribute('loading', 'eager');
    expect(container.querySelector('img')).toHaveAttribute('decoding', 'async');
  });

  it('실패한 뒤 다른 장르로 바뀌면 그 장르의 사진을 다시 시도한다', () => {
    const { container, rerender } = render(<CategoryThumbnail categoryId="party" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    rerender(<CategoryThumbnail categoryId="deduction" />);
    expect(container.querySelector('img')).toHaveAttribute('src', CATEGORY_THUMBNAIL_SOURCES.deduction);
  });
});
