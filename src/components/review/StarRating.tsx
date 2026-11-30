import { useId, type ReactNode } from 'react';
import { REVIEW_LIMITS } from '../../domain/reviews';
import { cn } from '../../lib/cn';
import { Button } from '../ui/Button';
import { FieldMessages } from '../ui/field';
import { Icon, type IconName } from '../ui/Icon';

const VALUES = Array.from({ length: REVIEW_LIMITS.ratingMax }, (_, index) => index + 1);

export interface StarRatingProps {
  legend: string;
  name: string;
  /** 0이면 선택 안 함 */
  value: number;
  onChange: (value: number) => void;
  hint?: ReactNode;
  error?: ReactNode;
  /** 폼 필드 이름(첫 오류 포커스: 선택된 별, 없으면 첫 별에 data-focus-target) */
  fieldName?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * 별점 입력: 네이티브 라디오 그룹(fieldset + legend). 항목 이름은 '별점 N점', ←/→·↑/↓로 움직이며 고른다(브라우저 기본 동작).
 * 별은 ink 단색(선택한 점수까지 채운 별). 고른 별점은 '별점 지우기'로 비울 수 있다(칭찬 태그만 남길 때).
 */
export function StarRating({ legend, name, value, onChange, hint, error, fieldName, disabled, className }: StarRatingProps) {
  const baseId = useId();
  const hintId = hint ? `${baseId}-hint` : undefined;
  const errorId = error ? `${baseId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const focusValue = value > 0 ? value : 1;

  return (
    <fieldset className={cn('min-w-0', className)} aria-describedby={describedBy} data-field={fieldName} data-testid="star-rating">
      <legend className="mb-2 text-sm font-bold text-ink">{legend}</legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex items-center gap-0.5">
          {VALUES.map((score) => (
            <label
              key={score}
              className={cn(
                'inline-flex size-touch cursor-pointer items-center justify-center rounded-lg text-ink transition-colors duration-150 hover:bg-soft',
                'has-focus-visible:outline-3 has-focus-visible:outline-offset-1',
                disabled ? 'cursor-not-allowed text-disabled-text' : null,
              )}
            >
              <input
                type="radio"
                name={name}
                value={score}
                checked={value === score}
                onChange={() => onChange(score)}
                aria-label={`별점 ${score}점`}
                aria-invalid={error ? true : undefined}
                data-focus-target={score === focusValue ? true : undefined}
                disabled={disabled}
                className="sr-only"
              />
              <Icon name={score <= value ? 'star-filled' : 'star'} size="1.75rem" />
            </label>
          ))}
        </div>
        <p className="text-md font-bold text-ink" aria-hidden="true" data-testid="star-rating-value">
          {value > 0 ? `${value}점` : '선택 안 함'}
        </p>
        {value > 0 && !disabled ? (
          <Button variant="text" size="sm" onClick={() => onChange(0)}>
            별점 지우기
          </Button>
        ) : null}
      </div>
      <FieldMessages hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </fieldset>
  );
}

export type StarFill = 'full' | 'half' | 'empty';

const STAR_FILL_ICON: Record<StarFill, IconName> = { full: 'star-filled', half: 'star-half', empty: 'star' };

/**
 * 읽기 전용 별 한 칸(score = 1~5)의 채움. 칸의 몫(value - (score - 1))이 0.75 이상이면 꽉 찬 별, 0.25 이상이면 반 칸, 그 밖은 빈 별.
 * 예: 4.5 → 4개 + 반 칸, 4.2 → 4개, 4.8 → 5개, 4.25 → 4개 + 반 칸. 정수 별점은 그 수만큼 꽉 찬 별.
 */
export function starFill(value: number, score: number): StarFill {
  const portion = value - (score - 1);
  if (portion >= 0.75) return 'full';
  if (portion >= 0.25) return 'half';
  return 'empty';
}

/** 읽기 전용 별 5개(평균은 반 칸 별까지). 별 아이콘은 장식이고, 스크린리더에는 label 하나(숫자 문구)로 읽힌다 */
export function StarDisplay({ value, size = '1em', label, className }: { value: number; size?: string; label?: string; className?: string }) {
  return (
    <span role="img" aria-label={label ?? `별점 ${value}점`} className={cn('inline-flex items-center gap-px text-ink', className)}>
      {VALUES.map((score) => {
        const fill = starFill(value, score);
        return <Icon key={score} name={STAR_FILL_ICON[fill]} size={size} data-star={fill} />;
      })}
    </span>
  );
}
