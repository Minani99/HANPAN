import { Link, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { unreadBadgeText } from '../../domain/notifications';
import { isPathWithin } from '../layout/navigation';
import { Icon } from '../ui/Icon';
import { VisuallyHidden } from '../ui/VisuallyHidden';
import { useUnreadNotifications } from './UnreadNotifications';

/** 헤더의 알림 링크(모바일·데스크톱 공통). 최초 설정을 마친 로그인 사용자에게만 보인다 */
export function NotificationBell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { count } = useUnreadNotifications();
  if (!user?.onboarded) return null;
  return (
    <Link
      to="/notifications"
      aria-current={isPathWithin(pathname, '/notifications') ? 'page' : undefined}
      className="relative -mr-2.5 grid size-touch shrink-0 place-items-center rounded-lg text-ink hover:bg-soft md:mr-0"
      data-testid="notification-bell"
    >
      <Icon name="bell" size="1.375rem" />
      <VisuallyHidden>{count > 0 ? `알림, 읽지 않음 ${count}개` : '알림'}</VisuallyHidden>
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-1 left-1/2 min-w-4.5 rounded-full bg-point px-1 text-center text-eyebrow leading-normal font-bold text-white"
          data-testid="notification-badge"
        >
          {unreadBadgeText(count)}
        </span>
      ) : null}
    </Link>
  );
}
