import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIosSafari, registerServiceWorker } from './pwa';

function stubServiceWorker() {
  const register = vi.fn().mockResolvedValue({});
  Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
  return register;
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('registerServiceWorker', () => {
  it('운영 빌드가 아니면(개발 서버·테스트) 등록하지 않는다', () => {
    const register = stubServiceWorker();
    registerServiceWorker();
    expect(register).not.toHaveBeenCalled();
  });

  it('운영 빌드면 /sw.js를 scope "/"로 등록하고, 실패해도 예외를 밖으로 던지지 않는다', async () => {
    vi.stubEnv('PROD', true);
    const register = stubServiceWorker();
    register.mockRejectedValueOnce(new Error('등록 실패'));
    expect(() => registerServiceWorker()).not.toThrow();
    expect(document.readyState).toBe('complete');
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    await Promise.resolve();
  });

  it('serviceWorker가 없는 브라우저는 아무것도 하지 않는다', () => {
    vi.stubEnv('PROD', true);
    expect('serviceWorker' in navigator).toBe(false);
    expect(() => registerServiceWorker()).not.toThrow();
  });
});

describe('isIosSafari', () => {
  const nav = (userAgent: string, platform = '', maxTouchPoints = 0) => ({ userAgent, platform, maxTouchPoints });

  it('아이폰·아이패드(데스크톱 모드 포함) 사파리만 true', () => {
    expect(
      isIosSafari(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')),
    ).toBe(true);
    expect(
      isIosSafari(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'MacIntel', 5)),
    ).toBe(true);
    // 데스크톱 맥 사파리(터치 없음)·iOS 크롬·카카오톡 인앱 브라우저·안드로이드는 false
    expect(
      isIosSafari(nav('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'MacIntel', 0)),
    ).toBe(false);
    expect(isIosSafari(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'))).toBe(false);
    expect(isIosSafari(nav('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.8.0'))).toBe(false);
    expect(isIosSafari(nav('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'))).toBe(false);
  });
});
