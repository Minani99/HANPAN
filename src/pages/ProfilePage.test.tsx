import { screen, within } from '@testing-library/react';
import type { RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createMockAdapter } from '../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../data/mock/seed';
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
  it('마이 화면 맨 아래에 "앱 정보"(버전·빌드). VITE_FEEDBACK_URL이 없으면 의견 보내기 링크 없음', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', '');
    renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    expect(within(section).getByTestId('app-version')).toHaveTextContent(APP_VERSION_LABEL);
    expect(APP_VERSION_LABEL).toMatch(/^HANPAN 베타 \d+\.\d+\.\d+ · 빌드 local$/);
    expect(within(section).queryByRole('link')).toBeNull();
    // 계정 섹션(로그아웃·탈퇴 요청) 뒤 — 화면 맨 아래
    const sections = screen.getAllByRole('region');
    expect(sections.at(-1)).toBe(section);
  });

  it('VITE_FEEDBACK_URL(https)이 있으면 "의견 보내기(외부)" 링크(새 창·noopener noreferrer)', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    const link = within(section).getByRole('link', { name: /의견 보내기\(외부\)/ });
    expect(link).toHaveAttribute('href', 'https://forms.example/hanpan-beta');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('VITE_FEEDBACK_URL이 https가 아니면(javascript:) 링크를 만들지 않는다', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'javascript:alert(1)');
    renderProfile(DEV_ACCOUNT_IDS.hostA);
    const section = await screen.findByRole('region', { name: '앱 정보' });
    expect(within(section).queryByRole('link')).toBeNull();
  });

  it('최초 설정 화면에는 앱 정보를 보이지 않는다', async () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    renderProfile(DEV_ACCOUNT_IDS.newcomer);
    expect(await screen.findByRole('heading', { level: 1, name: '처음 설정' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '앱 정보' })).toBeNull();
    expect(screen.queryByTestId('app-version')).toBeNull();
  });
});
