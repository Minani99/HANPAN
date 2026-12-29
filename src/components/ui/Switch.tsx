import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface SwitchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'role' | 'className'> {
  label: ReactNode;
  hint?: ReactNode;
}

/** 켜기/끄기 스위치. 네이티브 체크박스(role="switch")라 키보드·스크린리더가 그대로 동작한다. 줄 전체가 누르는 영역 */
export function Switch({ label, hint, id, ...rest }: SwitchProps) {
  const autoId = useId();
  const controlId = id ?? autoId;
  const hintId = `${controlId}-hint`;
  return (
    <label
      htmlFor={controlId}
      className="group flex min-h-touch cursor-pointer items-center justify-between gap-4 py-2 has-disabled:cursor-not-allowed"
    >
      <span className="min-w-0">
        <span id={`${controlId}-label`} className="block text-base font-strong text-ink text-wrap-ko group-has-disabled:text-disabled-text">{label}</span>
        {hint ? (
          <span id={hintId} className="mt-0.5 block text-sm leading-normal text-muted text-wrap-ko">
            {hint}
          </span>
        ) : null}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          id={controlId}
          type="checkbox"
          role="switch"
          aria-labelledby={`${controlId}-label`}
          aria-describedby={hint ? hintId : undefined}
          className="peer h-7 w-12 cursor-pointer appearance-none rounded-full border border-muted bg-surface transition-colors duration-150 checked:border-ink checked:bg-ink disabled:cursor-not-allowed disabled:border-border-strong disabled:bg-disabled-bg"
          {...rest}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 size-5 rounded-full bg-muted transition-transform duration-150 peer-checked:translate-x-5 peer-checked:bg-white peer-disabled:bg-border-strong"
        />
      </span>
    </label>
  );
}
