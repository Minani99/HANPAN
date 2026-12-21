import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createMockAdapter } from '../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../data/mock/seed';
import { FEEDBACK_SUCCESS_MESSAGE } from '../domain/feedback';
import { APP_VERSION_LABEL } from '../lib/appInfo';
import { renderRoutes } from '../test/renderWithProviders';
import { ProfilePage } from './ProfilePage';

const routes: RouteObject[] = [
  { path: '/profile', Component: ProfilePage },
  { path: '*', element: <p>다른 화면</p> },
];

function renderProfile(sessionUserId: string) {
  return renderRoutes(routes, {
    initialEntries: ['/profile'],
    adapter: createMockAdapter({ delayMs: 0, persist: false, sessionUserId }),
  });
}

describe('ProfilePage — 앱 정보', () => {
  it('마이 화면 맨 아래에 "앱 정보"(버전·빌드) + "의견 보내기" 버튼(외부 링크 아님)', async () => {
    renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    expect(within(section).getByTestId('app-version')).toHaveTextContent(APP_VERSION_LABEL);
    expect(APP_VERSION_LABEL).toMatch(/^HANPAN 베타 \d+\.\d+\.\d+ · 빌드 local$/);
    expect(within(section).getByRole('button', { name: '의견 보내기' })).toBeInTheDocument();
    expect(within(section).queryByRole('link')).toBeNull();
    // 계정 섹션(로그아웃·탈퇴 요청) 뒤 — 화면 맨 아래
    const sections = screen.getAllByRole('region');
    expect(sections.at(-1)).toBe(section);
  });

  it('"의견 보내기" → 대화상자에서 보내면 마이 화면 경로(/profile)와 함께 저장, 토스트', async () => {
    const user = userEvent.setup();
    const { adapter } = renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    const button = within(section).getByRole('button', { name: '의견 보내기' });
    await waitFor(() => expect(button).toHaveAttribute('aria-haspopup', 'dialog'));
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: '의견 보내기' });
    await user.click(within(dialog).getByRole('radio', { name: '그 밖' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '잘 쓰고 있어요');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(await screen.findByText(FEEDBACK_SUCCESS_MESSAGE)).toBeInTheDocument();
    const mock = adapter as ReturnType<typeof createMockAdapter>;
    expect(mock.snapshot().feedback.find((item) => item.userId === DEV_ACCOUNT_IDS.hostA)).toMatchObject({
      category: 'other',
      body: '잘 쓰고 있어요',
      pagePath: '/profile',
    });
  });

  it('VITE_FEEDBACK_URL(https)이 있어도 앱 정보에는 외부 링크가 없고, 대화상자 안에 "다른 테스터와 이야기하기(외부)"', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    const user = userEvent.setup();
    renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    expect(within(section).queryByRole('link')).toBeNull();
    const button = within(section).getByRole('button', { name: '의견 보내기' });
    await waitFor(() => expect(button).toHaveAttribute('aria-haspopup', 'dialog'));
    await user.click(button);
    const link = within(screen.getByRole('dialog', { name: '의견 보내기' })).getByRole('link', {
      name: /다른 테스터와 이야기하기\(외부\)/,
    });
    expect(link).toHaveAttribute('href', 'https://forms.example/hanpan-beta');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('최초 설정 화면에는 앱 정보를 보이지 않는다', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    renderProfile(DEV_ACCOUNT_IDS.newcomer);
    expect(await screen.findByRole('heading', { level: 1, name: '처음 설정' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '앱 정보' })).toBeNull();
    expect(screen.queryByTestId('app-version')).toBeNull();
  });
});
