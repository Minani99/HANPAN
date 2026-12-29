import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { useDataAdapter } from '../../data';

interface UnreadNotificationsValue {
  /** 읽지 않은 알림 수. 비로그인·최초 설정 전·불러오지 못했으면 0 */
  count: number;
  /** 바로 다시 센다(읽음 표시 뒤) */
  refresh: () => void;
}

const UnreadNotificationsContext = createContext<UnreadNotificationsValue>({ count: 0, refresh: () => {} });
UnreadNotificationsContext.displayName = 'UnreadNotificationsContext';

/** 화면을 보고 있는 동안 다시 세는 간격. 화면을 옮기거나 탭으로 돌아왔을 때도 이만큼 지났으면 다시 센다 */
export const UNREAD_REFRESH_MS = 60_000;

/**
 * 헤더의 읽지 않은 알림 수. AppLayout 안(라우터·인증 안쪽)에 둔다.
 * 부가 정보이므로 실패는 화면에 알리지 않는다(이전 값을 유지한다).
 */
export function UnreadNotificationsProvider({ children }: { children?: ReactNode }) {
  const adapter = useDataAdapter();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const userId = user?.onboarded && user.status !== 'deletion_requested' ? user.id : null;
  const [loaded, setLoaded] = useState<{ userId: string; count: number } | null>(null);
  const lastRequest = useRef<{ userId: string; at: number; seq: number } | null>(null);

  const refresh = useCallback(() => {
    if (!userId) return;
    const seq = (lastRequest.current?.seq ?? 0) + 1;
    lastRequest.current = { userId, at: Date.now(), seq };
    adapter.countUnreadNotifications().then(
      (count) => {
        // 그사이 다시 센 요청이 있으면 늦게 온 결과는 버린다
        if (lastRequest.current?.seq === seq) setLoaded({ userId, count });
      },
      () => {},
    );
  }, [adapter, userId]);

  const refreshIfStale = useCallback(() => {
    const last = lastRequest.current;
    if (document.visibilityState === 'hidden') return;
    if (last && last.userId === userId && Date.now() - last.at < UNREAD_REFRESH_MS) return;
    refresh();
  }, [refresh, userId]);

  useEffect(() => {
    refreshIfStale();
  }, [refreshIfStale, pathname]);

  useEffect(() => {
    if (!userId) return undefined;
    const timer = window.setInterval(refreshIfStale, UNREAD_REFRESH_MS);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [refreshIfStale, userId]);

  const count = loaded && loaded.userId === userId ? loaded.count : 0;
  const value = useMemo(() => ({ count, refresh }), [count, refresh]);
  return <UnreadNotificationsContext.Provider value={value}>{children}</UnreadNotificationsContext.Provider>;
}

export function useUnreadNotifications(): UnreadNotificationsValue {
  return useContext(UnreadNotificationsContext);
}
