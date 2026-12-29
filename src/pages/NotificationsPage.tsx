import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { PageContainer } from '../components/layout/PageContainer';
import { PageErrorState, PageSkeleton } from '../components/layout/PageStates';
import { PageTitle } from '../components/layout/PageTitle';
import { NotificationSettingsForm } from '../components/notifications/NotificationSettingsForm';
import { useUnreadNotifications } from '../components/notifications/UnreadNotifications';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Notice } from '../components/ui/Notice';
import { useToast } from '../components/ui/Toast';
import { VisuallyHidden } from '../components/ui/VisuallyHidden';
import { useDataAdapter } from '../data';
import { NOTIFICATION_PAGE_SIZE } from '../data/adapter';
import type { AppNotification, NotificationPage } from '../data/types';
import { useAsyncData } from '../data/useAsyncData';
import { getErrorMessage } from '../domain/errorMessages';
import { NOTIFICATION_RETENTION_DAYS, notificationMessage, notificationPath } from '../domain/notifications';
import { cn } from '../lib/cn';
import { formatMeetingDateTime } from '../lib/date';
import { useDocumentTitle } from '../lib/useDocumentTitle';

/** 알림 (`/notifications`, 로그인·최초 설정 필요): 최신순 목록, 읽음 표시, 켜기/끄기 */
export function NotificationsPage() {
  useDocumentTitle('알림');
  const adapter = useDataAdapter();
  const { userKey } = useAuth();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savedEnabled, setSavedEnabled] = useState<boolean | null>(null);
  const data = useAsyncData(`notifications:${userKey}`, async () => {
    const [page, settings] = await Promise.all([
      adapter.listNotifications({ limit: NOTIFICATION_PAGE_SIZE, offset: 0 }),
      // 꺼짐 안내는 부가 정보: 실패하면 안내만 빠진다
      adapter.getNotificationSettings().catch(() => null),
    ]);
    return { page, enabled: settings?.enabled ?? true };
  });

  if (data.status === 'loading') return <PageSkeleton label="알림을 불러오는 중이에요." />;
  if (data.status === 'error' || !data.data) {
    return <PageErrorState title="알림을 불러오지 못했어요." onRetry={data.retry} />;
  }
  const enabled = savedEnabled ?? data.data.enabled;

  return (
    <PageContainer className="pt-2 pb-12 md:pt-4 md:pb-20">
      <div className="max-w-xl">
        <PageTitle title="알림" description={`최근 ${NOTIFICATION_RETENTION_DAYS}일 동안의 알림을 보여 드려요.`} />
        {enabled ? null : (
          <Notice tone="info" className="mb-5">
            알림이 꺼져 있어요. 알림 설정에서 켜면 그때부터 새 알림이 쌓여요.
          </Notice>
        )}
        <NotificationList initial={data.data.page} enabled={enabled} onOpenSettings={() => setSettingsOpen(true)} />
      </div>
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} title="알림 설정" size="sm">
        <NotificationSettingsForm onSaved={(settings) => setSavedEnabled(settings.enabled)} />
      </Dialog>
    </PageContainer>
  );
}

function NotificationList({
  initial,
  enabled,
  onOpenSettings,
}: {
  initial: NotificationPage;
  enabled: boolean;
  onOpenSettings: () => void;
}) {
  const adapter = useDataAdapter();
  const toast = useToast();
  const { refresh } = useUnreadNotifications();
  const [items, setItems] = useState(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [unread, setUnread] = useState(initial.unread);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await adapter.listNotifications({ limit: NOTIFICATION_PAGE_SIZE, offset: items.length });
      setItems((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setTotal(page.total);
      setUnread(page.unread);
    } catch (error) {
      toast.show(getErrorMessage(error), { tone: 'error' });
    } finally {
      setLoadingMore(false);
    }
  };

  const markRead = async (id: string | null) => {
    await adapter.markNotificationsRead(id);
    const readAt = new Date().toISOString();
    setItems((prev) => prev.map((item) => (item.readAt === null && (id === null || item.id === id) ? { ...item, readAt } : item)));
    setUnread((prev) => (id === null ? 0 : Math.max(0, prev - 1)));
    refresh();
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await markRead(null);
    } catch (error) {
      toast.show(getErrorMessage(error), { tone: 'error' });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={onOpenSettings}>
          알림 설정
        </Button>
        {unread > 0 ? (
          <Button variant="secondary" size="sm" loading={markingAll} loadingLabel="읽음으로 표시하는 중" onClick={markAll}>
            모두 읽음으로 표시
          </Button>
        ) : null}
      </div>
      {items.length === 0 ? (
        <EmptyState
          title="아직 알림이 없어요."
          description={
            enabled
              ? '신청이 승인되거나 신청한 모임의 일정이 바뀌면 여기에서 알려 드려요.'
              : '알림을 켜면 신청 승인이나 일정 변경을 여기에서 알려 드려요.'
          }
        />
      ) : (
        <ul role="list" aria-label="알림 목록" className="mt-4 border-t border-border" data-testid="notification-list">
          {items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              // 읽음 표시는 부가 동작: 실패해도 이동을 막지 않는다
              onOpen={() => void markRead(item.id).catch(() => {})}
            />
          ))}
        </ul>
      )}
      {items.length < total ? (
        <Button variant="secondary" fullWidth className="mt-6" loading={loadingMore} loadingLabel="알림을 더 불러오는 중" onClick={loadMore}>
          더 보기
        </Button>
      ) : null}
    </>
  );
}

function NotificationRow({ item, onOpen }: { item: AppNotification; onOpen: () => void }) {
  const isUnread = item.readAt === null;
  const path = notificationPath(item);
  const content = (
    <>
      <span aria-hidden="true" className={cn('mt-2 size-2 shrink-0 rounded-full', isUnread ? 'bg-point' : 'bg-transparent')} />
      <span className="min-w-0">
        <span className={cn('block text-base text-ink text-wrap-ko', isUnread ? 'font-bold' : 'font-medium')}>
          {isUnread ? <VisuallyHidden>읽지 않음: </VisuallyHidden> : null}
          {notificationMessage(item)}
        </span>
        <span className="mt-0.5 block text-md text-text text-wrap-ko">{item.meetingTitle ?? '지금은 볼 수 없는 모임이에요'}</span>
        <time dateTime={item.createdAt} className="mt-1 block text-sm text-muted">
          {formatMeetingDateTime(item.createdAt)}
        </time>
      </span>
    </>
  );
  const className = 'flex w-full items-start gap-3 py-4 text-left';
  return (
    <li className="border-b border-border" data-testid="notification-item">
      {path ? (
        <Link to={path} onClick={isUnread ? onOpen : undefined} className={cn(className, 'hover:bg-hover')}>
          {content}
        </Link>
      ) : isUnread ? (
        // 열 수 있는 모임이 없으면 누를 때 읽음 표시만 한다
        <button type="button" onClick={onOpen} className={cn(className, 'hover:bg-hover')}>
          {content}
        </button>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  );
}
