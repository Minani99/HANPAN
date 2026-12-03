import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  HERO_IMAGE_HEIGHT,
  HERO_IMAGE_SIZES,
  HERO_IMAGE_SOURCES,
  HERO_IMAGE_SRCSET,
  HERO_IMAGE_WIDTH,
  HeroArt,
} from './HeroArt';

describe('HeroArt', () => {
  it('히어로 사진을 장식 이미지(alt="")로, 1x·2x srcset·지연 로딩·object-cover·채도 62%·대비 96%로 보여 준다', () => {
    render(<HeroArt />);
    const img = screen.getByTestId('hero-photo');
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('src', HERO_IMAGE_SOURCES.w640);
    expect(HERO_IMAGE_SOURCES.w640).toMatch(/hero-640(-[\w-]+)?\.webp/);
    expect(HERO_IMAGE_SOURCES.w1280).toMatch(/hero-1280(-[\w-]+)?\.webp/);
    expect(img).toHaveAttribute('srcset', HERO_IMAGE_SRCSET);
    expect(HERO_IMAGE_SRCSET).toBe(`${HERO_IMAGE_SOURCES.w640} 640w, ${HERO_IMAGE_SOURCES.w1280} 1280w`);
    expect(img).toHaveAttribute('sizes', HERO_IMAGE_SIZES);
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('width', String(HERO_IMAGE_WIDTH));
    expect(img).toHaveAttribute('height', String(HERO_IMAGE_HEIGHT));
    // md 미만에서는 부모가 숨겨져(display: none) 내려받지 않는다
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
    expect(img).toHaveClass('absolute', 'inset-0', 'h-full', 'w-full', 'object-cover', 'saturate-62', 'contrast-96');
    expect(screen.queryByTestId('hero-illustration')).not.toBeInTheDocument();
  });

  it('사진을 불러오지 못하면 회색조 SVG 그림으로 바꾼다', () => {
    render(<HeroArt />);
    fireEvent.error(screen.getByTestId('hero-photo'));
    expect(screen.queryByTestId('hero-photo')).not.toBeInTheDocument();
    const svg = screen.getByTestId('hero-illustration');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });
});
