import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { routes } from '../App';
import { __setMockFailure, createMockAdapter } from '../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../data/mock/seed';
import { renderRoutes } from '../test/renderWithProviders';

afterEach(() => __setMockFailure(null));

function renderApp(path: string, sessionUserId: string | null = DEV_ACCOUNT_IDS.hostA) {
  const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId });
  return { ...renderRoutes(routes, { initialEntries: [path], adapter }), adapter };
}

const bell = () => screen.findByTestId('notification-bell');

describe('알림 화면과 헤더', () => {
  it('읽지 않은 수를 헤더에 보여 주고, 알림을 누르면 읽음 처리하고 모임으로 간다', async () => {
    const user = userEvent.setup();
    const { router } = renderApp('/notifications');
    await waitFor(async () => expect(await bell()).toHaveAccessibleName('알림, 읽지 않음 2개'));
    const items = await screen.findAllByTestId('notification-item');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('일정이 바뀌었어요.');
    expect(items[0]).toHaveTextContent('[예시] 전략게임 진득하게 한 판');
    await user.click(within(items[0]!).getByRole('link'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/meetings/seed-meeting-03'));
    await waitFor(async () => expect(await bell()).toHaveAccessibleName('알림, 읽지 않음 1개'));
  });

  it('모두 읽음으로 표시하면 숫자와 버튼이 사라진다', async () => {
    const user = userEvent.setup();
    renderApp('/notifications');
    await user.click(await screen.findByRole('button', { name: '모두 읽음으로 표시' }));
    await waitFor(async () => expect(await bell()).toHaveAccessibleName('알림'));
    expect(screen.queryByRole('button', { name: '모두 읽음으로 표시' })).not.toBeInTheDocument();
    expect(screen.queryByText('읽지 않음:')).not.toBeInTheDocument();
  });

  it('알림 화면의 설정에서 끄면 꺼짐 안내가 보이고 저장된다', async () => {
    const user = userEvent.setup();
    const { adapter } = renderApp('/notifications');
    await user.click(await screen.findByRole('button', { name: '알림 설정' }));
    const dialog = screen.getByRole('dialog', { name: '알림 설정' });
    await user.click(await within(dialog).findByRole('switch', { name: '알림 받기' }));
    expect(await screen.findByText(/^알림이 꺼져 있어요/)).toBeInTheDocument();
    expect(await adapter.getNotificationSettings()).toMatchObject({ enabled: false, applications: true });
  });

  it('비로그인에는 종이 없고, 알림이 없으면 빈 상태를 보여 준다', async () => {
    const guest = renderApp('/policies/terms', null);
    await screen.findByRole('link', { name: '로그인' });
    expect(screen.queryByTestId('notification-bell')).not.toBeInTheDocument();
    guest.unmount();
    renderApp('/notifications', DEV_ACCOUNT_IDS.userB);
    expect(await screen.findByText('아직 알림이 없어요.')).toBeInTheDocument();
  });
});

describe('마이 화면의 알림 설정', () => {
  it('종류별로 끄고 켤 수 있고, 전체를 끄면 종류 스위치는 잠기지만 값은 남는다', async () => {
    const user = userEvent.setup();
    const { adapter } = renderApp('/profile');
    const decisions = await screen.findByRole('switch', { name: '신청 승인·거절' });
    const all = screen.getByRole('switch', { name: '알림 받기' });
    expect(all).toBeChecked();
    await user.click(decisions);
    await user.click(all);
    expect(decisions).toBeDisabled();
    await waitFor(async () =>
      expect(await adapter.getNotificationSettings()).toEqual({ enabled: false, applications: true, decisions: false, changes: true }),
    );
    await user.click(all);
    expect(decisions).toBeEnabled();
    expect(decisions).not.toBeChecked();
  });

  it('저장에 실패하면 이전 값으로 돌아가고 알려 준다', async () => {
    const user = userEvent.setup();
    const { adapter } = renderApp('/profile');
    const all = await screen.findByRole('switch', { name: '알림 받기' });
    __setMockFailure({ methods: ['updateNotificationSettings'], times: 1 });
    await user.click(all);
    await waitFor(() => expect(all).toBeChecked());
    expect(await adapter.getNotificationSettings()).toMatchObject({ enabled: true });
    expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('오류'))).toBe(true);
  });
});
