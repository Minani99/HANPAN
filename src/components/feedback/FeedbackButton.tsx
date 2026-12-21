import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { LOGIN_PATH, ONBOARDING_PATH } from '../../auth/RequireAuth';
import { cn } from '../../lib/cn';
import { saveReturnTo } from '../../lib/returnTo';
import { Button } from '../ui/Button';
import { FeedbackDialog } from './FeedbackDialog';

export interface FeedbackButtonProps {
  /** footer: 푸터 링크 줄 모양(감싸는 글자색, hover 때만 밑줄). secondary: 보조 버튼(마이 화면) */
  appearance?: 'footer' | 'secondary';
  className?: string;
  'data-testid'?: string;
}

export const FEEDBACK_BUTTON_LABEL = '의견 보내기';

/** 푸터 정책 링크와 같은 모양(SiteFooter) */
const FOOTER_CLASS = 'inline-flex min-h-touch items-center px-1.5 hover:text-ink hover:underline hover:underline-offset-4';

/**
 * "의견 보내기" 버튼 + 대화상자. 신고 버튼과 같은 흐름:
 * - 비로그인 → 지금 화면(쿼리 포함)을 returnTo로 저장하고 로그인 화면으로
 * - 최초 설정 전 → returnTo 저장 후 설정 화면으로(이미 설정 화면이면 그대로 둔다 — 원래 returnTo를 덮지 않게)
 * - 그 밖 → 대화상자를 연다(이용 제한 계정도 보낼 수 있다. 탈퇴 요청 계정은 서버가 거절)
 */
export function FeedbackButton({ appearance = 'secondary', className, 'data-testid': testId }: FeedbackButtonProps) {
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const canOpen = Boolean(user?.onboarded);

  const handleClick = () => {
    // 처음 세션을 확인하는 동안은 로그인 여부를 모르므로 아무것도 하지 않는다(보통 아주 짧다)
    if (status === 'loading') return;
    const here = `${location.pathname}${location.search}`;
    if (!user) {
      saveReturnTo(here);
      navigate(LOGIN_PATH);
      return;
    }
    if (!user.onboarded) {
      if (location.pathname === '/profile') return;
      saveReturnTo(here);
      navigate(ONBOARDING_PATH);
      return;
    }
    setOpen(true);
  };

  return (
    <>
      {appearance === 'footer' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-haspopup={canOpen ? 'dialog' : undefined}
          className={cn(FOOTER_CLASS, className)}
          data-testid={testId}
        >
          {FEEDBACK_BUTTON_LABEL}
        </button>
      ) : (
        <Button
          variant="secondary"
          onClick={handleClick}
          aria-haspopup={canOpen ? 'dialog' : undefined}
          className={className}
          data-testid={testId}
        >
          {FEEDBACK_BUTTON_LABEL}
        </Button>
      )}
      <FeedbackDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
