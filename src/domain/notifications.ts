import type { AppNotification, NotificationKind, NotificationSettings } from '../data/types';

/**
 * 앱 안 알림(마이그레이션 14, docs/DB_SCHEMA.md §2.8·§9.25)의 종류·설정·문구.
 * 어떤 종류가 어느 설정을 따르는지는 DB 함수 _notify와 같아야 한다(계약 테스트가 비교한다).
 * 이메일·푸시는 보내지 않는다. 화면 문구에서 보낸다고 말하지 않는다.
 */

export type NotificationSettingGroup = Exclude<keyof NotificationSettings, 'enabled'>;

/** 저장한 적이 없는 사용자의 설정(모두 켬) */
export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: true,
  applications: true,
  decisions: true,
  changes: true,
};

/** 보관 기간. 지난 알림은 목록에서 빠지고, 새 알림이 생길 때 지운다 */
export const NOTIFICATION_RETENTION_DAYS = 90;

export const NOTIFICATION_KIND_GROUP: Record<NotificationKind, NotificationSettingGroup> = {
  application_received: 'applications',
  application_cancelled: 'applications',
  application_approved: 'decisions',
  application_rejected: 'decisions',
  meeting_updated: 'changes',
  meeting_cancelled: 'changes',
};

export const NOTIFICATION_SETTING_ITEMS: readonly {
  group: NotificationSettingGroup;
  label: string;
  hint: string;
}[] = [
  { group: 'changes', label: '일정·장소 변경과 모임 취소', hint: '내가 신청한 모임의 일정이나 장소가 바뀌거나 모임이 취소될 때' },
  { group: 'decisions', label: '신청 승인·거절', hint: '모임장이 내 신청을 승인하거나 거절할 때' },
  { group: 'applications', label: '내 모임의 신청·취소', hint: '내가 연 모임에 신청이 들어오거나 신청이 취소될 때' },
];

export function notificationsEnabledFor(settings: NotificationSettings, kind: NotificationKind): boolean {
  return settings.enabled && settings[NOTIFICATION_KIND_GROUP[kind]];
}

const UPDATED_MESSAGE = {
  time: '일정이 바뀌었어요.',
  place: '장소가 바뀌었어요.',
  both: '일정과 장소가 바뀌었어요.',
} as const;

export function notificationMessage(item: Pick<AppNotification, 'kind' | 'detail'>): string {
  switch (item.kind) {
    case 'application_received':
      return '새 참가 신청이 들어왔어요.';
    case 'application_cancelled':
      return '참가자가 신청을 취소했어요.';
    case 'application_approved':
      return '참가가 확정됐어요.';
    case 'application_rejected':
      return '참가 신청이 거절됐어요.';
    case 'meeting_updated':
      return UPDATED_MESSAGE[item.detail ?? 'both'];
    case 'meeting_cancelled':
      return '모임이 취소됐어요.';
  }
}

/** 알림을 누르면 가는 곳. 볼 수 없는 모임이면 null */
export function notificationPath(item: Pick<AppNotification, 'kind' | 'meetingId'>): string | null {
  if (!item.meetingId) return null;
  const base = `/meetings/${encodeURIComponent(item.meetingId)}`;
  return NOTIFICATION_KIND_GROUP[item.kind] === 'applications' ? `${base}/participants` : base;
}

/** 헤더 숫자: 99를 넘으면 '99+' */
export function unreadBadgeText(count: number): string {
  return count > 99 ? '99+' : String(count);
}
