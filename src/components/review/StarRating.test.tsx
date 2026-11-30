import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { StarDisplay, StarRating } from './StarRating';

function Harness({ initial = 0 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <StarRating legend="재미 별점" name="rating" value={value} onChange={setValue} fieldName="gameRating" />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('StarRating', () => {
  it('라디오 그룹(legend) + 항목 이름 "별점 N점" 5개, 처음엔 선택 없음', () => {
    render(<Harness />);
    const group = screen.getByRole('group', { name: '재미 별점' });
    expect(group).toHaveAttribute('data-field', 'gameRating');
    const radios = screen.getAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual(['별점 1점', '별점 2점', '별점 3점', '별점 4점', '별점 5점']);
    expect(radios.every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByTestId('star-rating-value')).toHaveTextContent('선택 안 함');
    // 선택이 없으면 첫 별이 첫 오류 포커스 대상
    expect(screen.getByRole('radio', { name: '별점 1점' })).toHaveAttribute('data-focus-target');
  });

  it('클릭으로 고르고, 화살표 키로 움직이며 고른다(→ 올림, ← 내림), 별점 지우기', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('radio', { name: '별점 3점' }));
    expect(screen.getByTestId('value')).toHaveTextContent('3');
    expect(screen.getByRole('radio', { name: '별점 3점' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '별점 3점' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '별점 4점' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '별점 4점' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByTestId('value')).toHaveTextContent('2');
    expect(screen.getByTestId('star-rating-value')).toHaveTextContent('2점');
    await user.click(screen.getByRole('button', { name: '별점 지우기' }));
    expect(screen.getByTestId('value')).toHaveTextContent('0');
    expect(screen.queryByRole('button', { name: '별점 지우기' })).not.toBeInTheDocument();
  });

  it('Tab으로 들어오면 고른 별에 포커스가 간다(라디오 그룹 하나 = 탭 정지점 하나)', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">앞</button>
        <Harness initial={4} />
      </>,
    );
    await user.click(screen.getByRole('button', { name: '앞' }));
    await user.tab();
    expect(screen.getByRole('radio', { name: '별점 4점' })).toHaveFocus();
  });

  it('StarDisplay: 읽기 전용 별 5개를 이름 하나로 읽는다', () => {
    render(<StarDisplay value={4.3} label="평균 별점 4.3점" />);
    expect(screen.getByRole('img', { name: '평균 별점 4.3점' })).toBeInTheDocument();
  });
});

describe('StarDisplay 채움(반 칸 별)', () => {
  function fills(value: number) {
    const { container, unmount } = render(<StarDisplay value={value} label={`평균 별점 ${value}점`} />);
    const icons = Array.from(container.querySelectorAll('svg'));
    // 별 아이콘은 장식이다(이름은 role=img의 label 하나)
    expect(icons.every((icon) => icon.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(screen.getByRole('img', { name: `평균 별점 ${value}점` })).toBeInTheDocument();
    const kinds = icons.map((icon) => icon.getAttribute('data-star'));
    unmount();
    return {
      kinds,
      full: kinds.filter((kind) => kind === 'full').length,
      half: kinds.filter((kind) => kind === 'half').length,
      empty: kinds.filter((kind) => kind === 'empty').length,
    };
  }

  it.each([
    { value: 4.5, full: 4, half: 1, empty: 0 },
    { value: 4.2, full: 4, half: 0, empty: 1 },
    { value: 4.8, full: 5, half: 0, empty: 0 },
    { value: 4.25, full: 4, half: 1, empty: 0 },
  ])('$value → 꽉 찬 별 $full, 반 칸 $half, 빈 별 $empty', ({ value, full, half, empty }) => {
    const result = fills(value);
    expect({ full: result.full, half: result.half, empty: result.empty }).toEqual({ full, half, empty });
    // 채운 별이 앞, 반 칸, 빈 별 순서
    expect(result.kinds).toEqual([...Array(full).fill('full'), ...Array(half).fill('half'), ...Array(empty).fill('empty')]);
  });

  it('경계와 정수 별점: 0.25 미만은 빈 별, 0.75 이상은 꽉 찬 별, 정수는 그 수만큼', () => {
    expect(fills(3.24).kinds).toEqual(['full', 'full', 'full', 'empty', 'empty']);
    expect(fills(3.74).kinds).toEqual(['full', 'full', 'full', 'half', 'empty']);
    expect(fills(3.75).kinds).toEqual(['full', 'full', 'full', 'full', 'empty']);
    expect(fills(3).kinds).toEqual(['full', 'full', 'full', 'empty', 'empty']);
    expect(fills(0).kinds).toEqual(['empty', 'empty', 'empty', 'empty', 'empty']);
    expect(fills(5).kinds).toEqual(['full', 'full', 'full', 'full', 'full']);
  });
});
