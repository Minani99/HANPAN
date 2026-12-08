import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderInRouter } from '../../test/renderWithProviders';
import { SiteFooter } from './SiteFooter';

describe('SiteFooter', () => {
  it('VITE_FEEDBACK_URL이 없으면 약관·정책 링크 3개만', () => {
    vi.stubEnv('VITE_FEEDBACK_URL', '');
    renderInRouter(<SiteFooter />);
    const nav = screen.getByRole('navigation', { name: '약관 및 정책' });
    expect(nav.querySelectorAll('a')).toHaveLength(3);
    expect(screen.queryByTestId('footer-feedback-link')).toBeNull();
  });

  it('VITE_FEEDBACK_URL(https)이 있으면 링크 줄 끝에 "의견 보내기(외부)" — 새 창·noopener noreferrer', () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    renderInRouter(<SiteFooter />);
    const nav = screen.getByRole('navigation', { name: '약관·정책과 의견 보내기' });
    const links = nav.querySelectorAll('a');
    expect(links).toHaveLength(4);
    const feedback = screen.getByRole('link', { name: /의견 보내기\(외부\)/ });
    expect(links[3]).toBe(feedback);
    expect(feedback).toHaveAttribute('href', 'https://forms.example/hanpan-beta');
    expect(feedback).toHaveAttribute('target', '_blank');
    expect(feedback).toHaveAttribute('rel', 'noopener noreferrer');
    // 푸터 링크 모양(감싸는 글자색, hover 때만 밑줄) — 본문 외부 링크의 굵은 밑줄 모양이 아니다
    expect(feedback).not.toHaveClass('font-bold');
    expect(feedback).not.toHaveClass('underline');
  });

  it('VITE_FEEDBACK_URL이 https가 아니면(javascript:·http:) 링크를 만들지 않는다', () => {
    for (const bad of ['javascript:alert(1)', 'http://forms.example/hanpan-beta']) {
      vi.stubEnv('VITE_FEEDBACK_URL', bad);
      const { unmount } = renderInRouter(<SiteFooter />);
      expect(screen.queryByTestId('footer-feedback-link'), bad).toBeNull();
      expect(screen.getByRole('navigation', { name: '약관 및 정책' }).querySelectorAll('a'), bad).toHaveLength(3);
      unmount();
    }
  });
});
