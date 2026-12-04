import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SocialLoginButton } from './SocialLoginButton';

describe('SocialLoginButton', () => {
  it.each([
    ['kakao', '카카오로 계속하기', 'bg-kakao'],
    ['google', 'Google로 계속하기', 'border-google-border'],
  ] as const)('%s: 이름은 글자 그대로, 아이콘은 aria-hidden SVG, 브랜드 모양(lg·전체 폭)', (provider, name, brandClass) => {
    render(<SocialLoginButton provider={provider} />);
    const button = screen.getByRole('button', { name });
    expect(button).toHaveClass(brandClass, 'rounded-social', 'min-h-cta', 'w-full');
    const icon = screen.getByTestId(`social-login-icon-${provider}`);
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button).toContainElement(icon);
    expect(icon).not.toHaveClass('grayscale');
  });

  it('클릭하면 onClick, Promise가 끝날 때까지 중복 실행하지 않는다(Button 동작 그대로)', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn(() => new Promise<void>(() => {}));
    render(<SocialLoginButton provider="kakao" onClick={onClick} />);
    const button = screen.getByRole('button', { name: '카카오로 계속하기' });
    await user.dblClick(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('비활성(focusableWhenDisabled): aria-disabled·포커스 유지, 브랜드 색 대신 회색 모양, 아이콘은 흐리게, 클릭 무시', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<SocialLoginButton provider="kakao" disabled focusableWhenDisabled onClick={onClick} />);
    const button = screen.getByRole('button', { name: '카카오로 계속하기' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button).toHaveClass('bg-disabled-bg');
    expect(button).not.toHaveClass('bg-kakao');
    expect(screen.getByTestId('social-login-icon-kakao')).toHaveClass('opacity-40', 'grayscale');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
    button.focus();
    expect(button).toHaveFocus();
  });
});
