import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../../auth/AuthProvider';
import { ONBOARDING_PATH } from '../../auth/RequireAuth';
import { createMockAdapter } from '../../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../../data/mock/seed';
import { FEEDBACK_SUCCESS_MESSAGE } from '../../domain/feedback';
import { RETURN_TO_STORAGE_KEY } from '../../lib/returnTo';
import { renderRoutes } from '../../test/renderWithProviders';
import { SiteFooter } from './SiteFooter';

afterEach(() => {
  window.sessionStorage.clear();
});

/** 세션 확인이 끝났는지 보여 준다(로그인 상태를 알아야 버튼이 어디로 보낼지 정한다) */
function AuthStatusProbe() {
  return <p data-testid="auth-status">{useAuth().status}</p>;
}

const routes: RouteObject[] = [
  { path: '/login', element: <p>로그인 화면</p> },
  { path: '/profile', element: <p>설정 화면</p> },
  {
    path: '*',
    element: (
      <>
        <AuthStatusProbe />
        <SiteFooter />
      </>
    ),
  },
];

function renderFooter(sessionUserId: string | null, path = '/meetings/seed-meeting-01?from=share') {
  const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId });
  return renderRoutes(routes, { initialEntries: [path], adapter });
}

describe('SiteFooter', () => {
  it('약관·정책 링크 3개 + 링크 줄 끝 "의견 보내기"(앱 안 버튼 — 외부 링크 아님, 푸터 링크 모양)', async () => {
    renderFooter(DEV_ACCOUNT_IDS.userB);
    const nav = screen.getByRole('navigation', { name: '약관·정책과 의견 보내기' });
    expect(nav.querySelectorAll('a')).toHaveLength(3);
    const items = within(nav).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    const button = within(items[3]!).getByRole('button', { name: '의견 보내기' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveClass('min-h-touch');
    expect(button).not.toHaveClass('font-bold');
    expect(button).not.toHaveClass('underline');
    await waitFor(() => expect(button).toHaveAttribute('aria-haspopup', 'dialog'));
  });

  it('VITE_FEEDBACK_URL이 있어도 푸터에는 외부 링크를 두지 않는다(대화상자 안에만)', () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    renderFooter(DEV_ACCOUNT_IDS.userB);
    const nav = screen.getByRole('navigation', { name: '약관·정책과 의견 보내기' });
    expect(nav.querySelectorAll('a')).toHaveLength(3);
    expect(within(nav).queryByRole('link', { name: /외부/ })).toBeNull();
  });

  it('비로그인: 지금 화면(쿼리 포함)을 returnTo로 저장하고 로그인 화면으로(대화상자 없음)', async () => {
    const user = userEvent.setup();
    const { router, adapter } = renderFooter(null);
    const submit = vi.spyOn(adapter, 'submitFeedback');
    const button = screen.getByRole('button', { name: '의견 보내기' });
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('ready'));
    expect(button).not.toHaveAttribute('aria-haspopup');
    await user.click(button);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY)).toBe('/meetings/seed-meeting-01?from=share');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submit).not.toHaveBeenCalled();
  });

  it('최초 설정 전: returnTo 저장 후 설정 화면으로', async () => {
    const user = userEvent.setup();
    const { router } = renderFooter(DEV_ACCOUNT_IDS.newcomer, '/games/seed-game-01');
    const button = screen.getByRole('button', { name: '의견 보내기' });
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('ready'));
    expect(button).not.toHaveAttribute('aria-haspopup');
    await user.click(button);
    await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(ONBOARDING_PATH));
    expect(window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY)).toBe('/games/seed-game-01');
  });

  it('최초 설정 화면(/profile)에서 누르면 그대로 둔다 — 설정 뒤 돌아갈 원래 returnTo를 덮지 않는다', async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(RETURN_TO_STORAGE_KEY, '/meetings/seed-meeting-01');
    const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId: DEV_ACCOUNT_IDS.newcomer });
    const { router } = renderRoutes([{ path: '*', element: <><AuthStatusProbe /><SiteFooter /></> }], {
      initialEntries: ['/profile?onboarding=1'],
      adapter,
    });
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('ready'));
    await user.click(screen.getByRole('button', { name: '의견 보내기' }));
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/profile?onboarding=1');
    expect(window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY)).toBe('/meetings/seed-meeting-01');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('로그인·설정 완료: 대화상자를 열고, 연 화면의 경로(쿼리 없이)로 보낸다 → 토스트, 포커스는 버튼으로', async () => {
    const user = userEvent.setup();
    const { adapter } = renderFooter(DEV_ACCOUNT_IDS.userB);
    const submit = vi.spyOn(adapter, 'submitFeedback');
    const button = screen.getByRole('button', { name: '의견 보내기' });
    await waitFor(() => expect(button).toHaveAttribute('aria-haspopup', 'dialog'));
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: '의견 보내기' });
    await user.click(within(dialog).getByRole('radio', { name: '바라는 기능' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '모임 알림이 있으면 좋겠어요');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(await screen.findByText(FEEDBACK_SUCCESS_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ category: 'idea', pagePath: '/meetings/seed-meeting-01' }));
    expect(button).toHaveFocus();
  });
});
