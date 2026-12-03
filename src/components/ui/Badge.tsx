import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

/**
 * genre: 장르 라벨(#F1F3F5/#4F5964), status: 중립 상태(#ECEFF1/#555E68)
 * point: 포인트(#FDF1EC/#B4441F) — '사람이 더 필요해요 / 곧 마감' 신호 전용(예: 모집 중인 모임의 '최소 인원 모집 중').
 *        장식에 쓰지 않는다. 장르·마감·종료 같은 다른 상태는 genre·status(무채색)를 쓴다.
 * danger/success/warning: 의미 색 — 반드시 문구로 상태를 함께 전달한다.
 */
export type BadgeTone = 'genre' | 'status' | 'point' | 'danger' | 'success' | 'warning';

const TONE_CLASS: Record<BadgeTone, string> = {
  genre: 'bg-genre-bg text-genre-text',
  status: 'bg-status-bg text-status-text',
  point: 'bg-point-soft text-point',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ tone = 'status', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-sm px-2 py-1.25 text-xs leading-tight font-semibold tracking-normal text-wrap-ko',
        TONE_CLASS[tone],
        className,
      )}
      {...rest}
    />
  );
}
