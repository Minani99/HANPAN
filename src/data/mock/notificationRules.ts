/**
 * 개발용 mock의 앱 안 알림 규칙 (마이그레이션 14 — docs/DB_SCHEMA.md §2.8·§9.25의 트리거·RPC를 흉내 낸다).
 * supabase/tests/adapter-contract-notifications.test.ts가 DB와 비교한다.
 * mock은 보안 경계가 아니다. 규칙의 정답은 DB다. 개발/e2e 모드에서만 동적 import 된다(정적 import 금지).
 */
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  NOTIFICATION_RETENTION_DAYS,
  notificationsEnabledFor,
} from '../../domain/notifications';
import type { AppNotification, NotificationKind, NotificationPage, NotificationSettings, PageRequest } from '../types';
import { cloneJson, type MockDb, type MockMeetingRecord, type MockNotificationRecord } from './records';
import { DAY_MS, canSeeMeeting, fail, findMeeting, findProfile, iso, nextId, page, requireActor, type RuleResult } from './rules';

const ACTIVE = ['pending', 'confirmed', 'waitlisted'];

function cutoff(now: Date): number {
  return now.getTime() - NOTIFICATION_RETENTION_DAYS * DAY_MS;
}

function settingsOf(db: MockDb, userId: string): NotificationSettings {
  return db.notificationSettings[userId] ?? DEFAULT_NOTIFICATION_SETTINGS;
}

/** _notify: 받는 사람 확인 → 설정 확인 → 90일 지난 알림 삭제 → 읽지 않은 같은 알림이 있으면 합치고 없으면 추가. db를 직접 고친다 */
export function notify(
  db: MockDb,
  userId: string | null,
  kind: NotificationKind,
  meetingId: string,
  now: Date,
  { actorId = null, detail = null }: { actorId?: string | null; detail?: AppNotification['detail'] } = {},
): void {
  const recipient = findProfile(db, userId);
  if (!recipient || recipient.status === 'deletion_requested') return;
  if (!notificationsEnabledFor(settingsOf(db, recipient.id), kind)) return;
  db.notifications = db.notifications.filter(
    (item) => item.userId !== recipient.id || Date.parse(item.createdAt) >= cutoff(now),
  );
  const same = db.notifications.find(
    (item) =>
      item.readAt === null &&
      item.userId === recipient.id &&
      item.meetingId === meetingId &&
      item.kind === kind &&
      item.actorId === actorId,
  );
  if (same) {
    same.createdAt = iso(now);
    if (same.detail !== detail) same.detail = 'both';
    return;
  }
  db.notifications.push({
    id: nextId(db, 'mock-notification'),
    userId: recipient.id,
    kind,
    meetingId,
    actorId,
    detail,
    readAt: null,
    createdAt: iso(now),
  });
}

type ScheduleFields = Pick<MockMeetingRecord, 'startAt' | 'durationMinutes' | 'regionCode' | 'venueId' | 'venueNote'>;

/** meetings_notify 트리거: 일정·장소가 바뀌면 신청 중인 게스트에게 */
export function notifyMeetingChange(db: MockDb, before: ScheduleFields, after: MockMeetingRecord, now: Date): void {
  const time =
    Date.parse(before.startAt) !== Date.parse(after.startAt) || before.durationMinutes !== after.durationMinutes;
  const place =
    before.regionCode !== after.regionCode || before.venueId !== after.venueId || before.venueNote !== after.venueNote;
  if (!time && !place) return;
  const detail = time && place ? 'both' : time ? 'time' : 'place';
  for (const row of db.participants) {
    if (row.meetingId === after.id && row.role === 'guest' && ACTIVE.includes(row.status)) {
      notify(db, row.userId, 'meeting_updated', after.id, now, { detail });
    }
  }
}

function mine(db: MockDb, userId: string, now: Date): MockNotificationRecord[] {
  return db.notifications.filter((item) => item.userId === userId && Date.parse(item.createdAt) >= cutoff(now));
}

/** list_my_notifications: 최신순. 볼 수 없는(숨김) 모임은 id·제목을 비운다 */
export function viewNotifications(db: MockDb, viewerId: string | null, request: PageRequest, now: Date): NotificationPage {
  const viewer = requireActor(db, viewerId);
  const rows = mine(db, viewer.id, now);
  const items = [...rows]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id))
    .map((item): AppNotification => {
      const meeting = findMeeting(db, item.meetingId);
      const visible = meeting && canSeeMeeting(meeting, viewer) ? meeting : null;
      return {
        id: item.id,
        kind: item.kind,
        detail: item.detail,
        meetingId: visible?.id ?? null,
        meetingTitle: visible?.title ?? null,
        readAt: item.readAt,
        createdAt: item.createdAt,
      };
    });
  return { ...page(items, request), unread: rows.filter((item) => item.readAt === null).length };
}

export function countUnread(db: MockDb, viewerId: string | null, now: Date): number {
  const viewer = requireActor(db, viewerId);
  return mine(db, viewer.id, now).filter((item) => item.readAt === null).length;
}

/** mark_my_notifications_read: id가 null이면 전부. 남의·없는 알림은 조용히 넘어간다 */
export function markRead(db: MockDb, actorId: string | null, id: string | null, now: Date): RuleResult<void> {
  const next = cloneJson(db);
  const actor = requireActor(next, actorId);
  for (const item of next.notifications) {
    if (item.userId === actor.id && item.readAt === null && (id === null || item.id === id)) item.readAt = iso(now);
  }
  return { db: next, value: undefined };
}

export function viewSettings(db: MockDb, viewerId: string | null): NotificationSettings {
  return { ...settingsOf(db, requireActor(db, viewerId).id) };
}

export function updateSettings(db: MockDb, actorId: string | null, input: NotificationSettings): RuleResult<void> {
  const next = cloneJson(db);
  const actor = requireActor(next, actorId);
  for (const key of ['enabled', 'applications', 'decisions', 'changes'] as const) {
    if (typeof input[key] !== 'boolean') fail('VALIDATION_FAILED', key);
  }
  next.notificationSettings[actor.id] = {
    enabled: input.enabled,
    applications: input.applications,
    decisions: input.decisions,
    changes: input.changes,
  };
  return { db: next, value: undefined };
}
