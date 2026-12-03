import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from './Badge';

describe('Badge', () => {
  it('기본은 중립 status(회색), point는 포인트 색(옅은 테라코타 배경 + 테라코타 글자)', () => {
    render(
      <>
        <Badge>모집 마감</Badge>
        <Badge tone="point">최소 인원 모집 중</Badge>
      </>,
    );
    const status = screen.getByText('모집 마감');
    expect(status).toHaveClass('bg-status-bg', 'text-status-text', 'text-xs');
    const point = screen.getByText('최소 인원 모집 중');
    expect(point).toHaveClass('bg-point-soft', 'text-point', 'text-xs');
    expect(point).not.toHaveClass('bg-status-bg', 'text-status-text');
  });
});
