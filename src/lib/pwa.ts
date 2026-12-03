import { useSyncExternalStore } from 'react';
import { devError } from './devConsole';

/**
 * 홈 화면 앱(PWA): 서비스 워커 등록과 설치 안내 상태. README "PWA(홈 화면 설치)".
 * - 서비스 워커는 운영 빌드에서만 등록한다(개발 서버·E2E는 등록하지 않음). 규칙은 public/sw.js.
 * - 설치: Chromium 계열(안드로이드 크롬 등)은 beforeinstallprompt를 앱 시작 직후에 보낸다 → 시작할 때 잡아 두고
 *   마이 화면의 '앱 설치' 버튼이 prompt()를 띄운다. iOS 사파리는 이 이벤트가 없어 공유 메뉴 안내 문구를 보여 준다.
 */

/** Chromium의 beforeinstallprompt 이벤트(표준 DOM 타입에 없음) */
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * installed: 이미 앱으로 실행 중(standalone)이거나 방금 설치함 → 안내를 숨긴다
 * prompt: 브라우저 설치 창을 띄울 수 있음(beforeinstallprompt를 받아 둠)
 * ios: iOS 사파리 — 공유 메뉴의 '홈 화면에 추가'를 문구로 안내
 * none: 그 밖(설치 창을 띄울 수 없고 안내할 방법도 없음) → 숨긴다
 */
export type InstallMode = 'installed' | 'prompt' | 'ios' | 'none';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

/** 운영 빌드이고 브라우저가 지원하면, 페이지 로드가 끝난 뒤 /sw.js를 등록한다. 실패해도 앱은 그대로 동작한다(사용자에게 알리지 않음). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
      devError('[HANPAN] 서비스 워커를 등록하지 못했습니다.', error);
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/**
 * 앱 시작 때 한 번 부른다(main.tsx). beforeinstallprompt를 막아 두었다가(브라우저 기본 설치 띠 대신) 마이 화면에서 띄우고,
 * appinstalled가 오면 안내를 숨긴다. 돌려주는 함수는 리스너를 뗀다(테스트용).
 */
export function captureInstallPrompt(target: Window = window): () => void {
  const onBeforeInstallPrompt = (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  };
  const onAppInstalled = () => {
    deferredPrompt = null;
    installedNow = true;
    notify();
  };
  target.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  target.addEventListener('appinstalled', onAppInstalled);
  return () => {
    target.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    target.removeEventListener('appinstalled', onAppInstalled);
  };
}

/** 이미 홈 화면 앱으로 실행 중인지(안드로이드·데스크톱: display-mode standalone, iOS: navigator.standalone) */
export function isRunningStandalone(): boolean {
  const mediaStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return mediaStandalone || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/**
 * iOS(아이패드 데스크톱 모드 포함)의 사파리인지. 같은 기기의 다른 브라우저·앱 안 브라우저(카카오톡·네이버 등)는 제외한다
 * — 공유 메뉴 위치가 달라 사파리 기준 안내가 맞지 않는다.
 */
export function isIosSafari(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> = navigator): boolean {
  const ua = nav.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (!ios) return false;
  return /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|YaBrowser|Whale|KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//.test(ua);
}

export function getInstallMode(): InstallMode {
  if (installedNow || isRunningStandalone()) return 'installed';
  if (deferredPrompt) return 'prompt';
  if (isIosSafari()) return 'ios';
  return 'none';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const media = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)') : null;
  media?.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    media?.removeEventListener('change', listener);
  };
}

/** 설치 안내 상태(받아 둔 이벤트·설치 완료·standalone 전환에 따라 다시 그린다) */
export function useInstallMode(): InstallMode {
  return useSyncExternalStore(subscribe, getInstallMode, () => 'none');
}

/**
 * 받아 둔 설치 창을 띄운다. 이벤트는 한 번만 쓸 수 있어 띄운 뒤에는 버린다(거절하면 안내가 숨겨지고,
 * 브라우저가 나중에 이벤트를 다시 보내면 다시 보인다). 수락하면 appinstalled 전에도 바로 숨긴다.
 */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt;
  if (!event) return 'unavailable';
  deferredPrompt = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') installedNow = true;
    return choice.outcome;
  } catch (error) {
    devError('[HANPAN] 설치 창을 띄우지 못했습니다.', error);
    return 'unavailable';
  } finally {
    notify();
  }
}

/** 테스트 전용: 모듈 상태 초기화 */
export function resetInstallStateForTest(): void {
  deferredPrompt = null;
  installedNow = false;
  notify();
}
