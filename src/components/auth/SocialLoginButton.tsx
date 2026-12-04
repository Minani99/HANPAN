import type { ReactElement } from 'react';
import type { OAuthProvider } from '../../data/types';
import { cn } from '../../lib/cn';
import { Button, type ButtonProps } from '../ui/Button';

/** 버튼 글자 = 접근 가능한 이름(아이콘은 aria-hidden이라 이름에 섞이지 않는다) */
export const SOCIAL_LOGIN_LABEL: Record<OAuthProvider, string> = {
  kakao: '카카오로 계속하기',
  google: 'Google로 계속하기',
};

/**
 * 카카오 말풍선 심볼(검정). 카카오 공식 심볼 파일이 아니라 같은 모양으로 그린 인라인 SVG다
 * (외부 이미지는 CSP img-src에 막힌다) — 출시 전 카카오 공식 리소스·디자인 가이드로 최종 확인(UI_SPEC §4.6).
 */
function KakaoSymbol() {
  return (
    <svg viewBox="0 0 18 18" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="#000000"
        d="M9 1.5C4.58 1.5 1 4.3 1 7.75c0 2.2 1.47 4.14 3.68 5.25l-.94 3.44c-.08.3.26.54.52.37l4.1-2.72c.21.02.42.03.64.03 4.42 0 8-2.8 8-6.25S13.42 1.5 9 1.5z"
      />
    </svg>
  );
}

/** Google 4색 G 로고 — 모양·색을 바꾸지 않는다(Google 로그인 브랜드 가이드) */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

const LOGO: Record<OAuthProvider, () => ReactElement> = { kakao: KakaoSymbol, google: GoogleLogo };

export interface SocialLoginButtonProps
  extends Omit<ButtonProps, 'variant' | 'size' | 'fullWidth' | 'leadingIcon' | 'trailingIcon' | 'children'> {
  provider: OAuthProvider;
}

/**
 * 소셜 로그인 버튼 — 제공자의 브랜드 버튼 모양(카카오 노란 바탕·검정 심볼, Google 흰 바탕·테두리·4색 G).
 * 동작은 Button 그대로(Promise 중복 방지·loading·focusableWhenDisabled → aria-disabled). lg(52px)·전체 폭.
 * 아이콘은 왼쪽에 고정하고 글자는 가운데. 비활성이면 Button의 회색 모양에 아이콘만 흐리게 한다.
 */
export function SocialLoginButton({ provider, disabled = false, className, ...rest }: SocialLoginButtonProps) {
  const Logo = LOGO[provider];
  return (
    <Button
      variant={provider}
      size="lg"
      fullWidth
      disabled={disabled}
      className={cn('relative', className)}
      leadingIcon={
        <span
          aria-hidden="true"
          data-testid={`social-login-icon-${provider}`}
          className={cn('absolute top-1/2 left-5 flex -translate-y-1/2', disabled ? 'opacity-40 grayscale' : null)}
        >
          <Logo />
        </span>
      }
      {...rest}
    >
      {/* 왼쪽 아이콘과 겹치지 않게 글자 양옆에 아이콘 폭만큼 여백(글자를 키워 줄이 바뀌어도) */}
      <span className="px-6">{SOCIAL_LOGIN_LABEL[provider]}</span>
    </Button>
  );
}
