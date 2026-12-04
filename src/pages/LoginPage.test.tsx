import { screen } from '@testing-library/react';
import type { RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createMockAdapter } from '../data/mock/adapter';
import { createUnconfiguredAdapter } from '../data/unconfigured';
import { renderRoutes } from '../test/renderWithProviders';
import { LoginPage } from './LoginPage';

const routes: RouteObject[] = [
  { path: '/', element: <p>홈 화면</p> },
  { path: '/login', Component: LoginPage },
];

describe('LoginPage 소셜 버튼', () => {
  it('카카오가 켜져 있으면 카카오 버튼이 Google보다 위에 있고, 이름은 글자 그대로다', async () => {
    vi.stubEnv('VITE_AUTH_KAKAO_ENABLED', 'true');
    renderRoutes(routes, { initialEntries: ['/login'], adapter: createMockAdapter({ delayMs: 0, persist: false }) });
    const kakao = await screen.findByRole('button', { name: '카카오로 계속하기' });
    const google = screen.getByRole('button', { name: 'Google로 계속하기' });
    expect(kakao.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId('social-login-icon-kakao')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('social-login-icon-google')).toHaveAttribute('aria-hidden', 'true');
  });

  it('카카오가 꺼져 있으면 Google 버튼만', async () => {
    vi.stubEnv('VITE_AUTH_KAKAO_ENABLED', 'false');
    renderRoutes(routes, { initialEntries: ['/login'], adapter: createMockAdapter({ delayMs: 0, persist: false }) });
    expect(await screen.findByRole('button', { name: 'Google로 계속하기' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '카카오로 계속하기' })).not.toBeInTheDocument();
  });

  it('서비스 설정 전(unconfigured): 두 버튼 모두 aria-disabled(포커스 가능), 아이콘은 흐리게', async () => {
    vi.stubEnv('VITE_AUTH_KAKAO_ENABLED', 'true');
    renderRoutes(routes, { initialEntries: ['/login'], adapter: createUnconfiguredAdapter() });
    for (const name of ['카카오로 계속하기', 'Google로 계속하기']) {
      const button = await screen.findByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toBeDisabled();
    }
    expect(screen.getByTestId('social-login-icon-kakao')).toHaveClass('grayscale');
    expect(screen.getByTestId('social-login-icon-google')).toHaveClass('grayscale');
  });
});
