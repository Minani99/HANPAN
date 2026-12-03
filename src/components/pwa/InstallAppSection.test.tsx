import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { captureInstallPrompt, resetInstallStateForTest } from '../../lib/pwa';
import { IOS_INSTALL_GUIDE, InstallAppSection } from './InstallAppSection';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

function stubUserAgent(ua: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
}

function stubStandalone(standalone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: standalone && query === '(display-mode: standalone)',
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

/** Chromium의 beforeinstallprompt 흉내: prompt()와 사용자의 선택 */
function fireBeforeInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

let release: () => void = () => {};
beforeEach(() => {
  resetInstallStateForTest();
  release = captureInstallPrompt(window);
  stubStandalone(false);
});
afterEach(() => {
  release();
  resetInstallStateForTest();
});

describe('InstallAppSection (마이 — 홈 화면에 앱 추가)', () => {
  it('설치 창을 띄울 수 있는 브라우저: 시작 때 받아 둔 이벤트로 "앱 설치" 보조 버튼 → prompt(), 설치하면 숨긴다', async () => {
    stubUserAgent(ANDROID_CHROME);
    render(<InstallAppSection />);
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();

    const event = fireBeforeInstallPrompt('accepted');
    expect(event.defaultPrevented).toBe(true); // 브라우저 기본 설치 띠 대신 버튼에서 띄운다
    expect(screen.getByRole('heading', { level: 2, name: '홈 화면에 앱 추가' })).toBeInTheDocument();
    const button = screen.getByRole('button', { name: '앱 설치' });
    expect(button.className).toContain('bg-surface'); // 보조 버튼(Primary 아님)

    await act(async () => {
      fireEvent.click(button);
    });
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
  });

  it('appinstalled가 오면(브라우저 메뉴로 설치 등) 버튼을 숨긴다', () => {
    stubUserAgent(ANDROID_CHROME);
    render(<InstallAppSection />);
    fireBeforeInstallPrompt('dismissed');
    expect(screen.getByRole('button', { name: '앱 설치' })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
  });

  it('iOS 사파리: 버튼 없이 공유 메뉴 안내 문구', () => {
    stubUserAgent(IPHONE_SAFARI);
    render(<InstallAppSection />);
    expect(screen.getByTestId('install-app')).toHaveAttribute('data-mode', 'ios');
    expect(screen.getByText(IOS_INSTALL_GUIDE)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('둘 다 아니면(이벤트 없는 브라우저·iOS의 다른 브라우저) 그리지 않는다', () => {
    stubUserAgent(ANDROID_CHROME);
    const { unmount } = render(<InstallAppSection />);
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
    unmount();
    stubUserAgent(IPHONE_CHROME);
    render(<InstallAppSection />);
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
  });

  it('이미 앱으로 실행 중이면(display-mode standalone 또는 navigator.standalone) 숨긴다', () => {
    stubUserAgent(ANDROID_CHROME);
    stubStandalone(true);
    const { unmount } = render(<InstallAppSection />);
    fireBeforeInstallPrompt('accepted');
    expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
    unmount();

    stubStandalone(false);
    stubUserAgent(IPHONE_SAFARI);
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    try {
      render(<InstallAppSection />);
      expect(screen.queryByTestId('install-app')).not.toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, 'standalone');
    }
  });
});
