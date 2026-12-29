/**
 * 어댑터 계약 테스트 — 앱 안 알림(마이그레이션 14). 신청·승인·변경·취소와 켜기/끄기를 같은 시나리오로
 * (1) 실제 Supabase 어댑터 + PGlite(실제 트리거·RPC), (2) mock 어댑터에서 실행하고 결과가 같은지 비교한다.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { DataAdapter } from '../../src/data/adapter';
import { createMockAdapter } from '../../src/data/mock/adapter';
import type { MockDb, MockProfileRecord } from '../../src/data/mock/records';
import { createSeedCategories } from '../../src/data/mock/seed';
import { createSupabaseAdapter } from '../../src/data/supabase/adapter';
import type { MeetingInput, NotificationSettings } from '../../src/data/types';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../../src/domain/notifications';
import { createFakeSupabase, type FakeSupabase } from './fake-supabase-client';
import { createTestDb, hoursFromNow, type TestDb } from './harness';

type UserKey = 'host' | 'guest' | 'other' | 'leaving';

const USERS: {
  key: UserKey;
  nickname: string;
  admin?: boolean;
  onboarded?: boolean;
  status?: 'restricted' | 'deletion_requested';
}[] = [
  { key: 'host', nickname: '계약모임장' },
  { key: 'guest', nickname: '계약참가자' },
  { key: 'other', nickname: '계약다른이' },
  { key: 'leaving', nickname: '계약탈퇴요청', status: 'deletion_requested' },
];

interface Side {
  missingId: string;
  as<T>(user: UserKey | null, work: (adapter: DataAdapter) => Promise<T>): Promise<T>;
}

/* ------------------------------------------------------------------ */
/* 실제: Supabase 어댑터 + PGlite                                        */
/* ------------------------------------------------------------------ */

let db: TestDb | undefined;

async function buildReal(): Promise<Side> {
  const testDb = await createTestDb();
  db = testDb;
  const fake: FakeSupabase = createFakeSupabase(testDb);
  const adapter = createSupabaseAdapter({
    client: fake,
    kakaoAuthEnabled: false,
    browser: { origin: () => 'http://localhost:5173', href: () => 'http://localhost:5173/', replaceUrl: () => {}, defer: (task) => task() },
  });
  const user = {} as Record<UserKey, string>;
  for (const spec of USERS) {
    user[spec.key] = await testDb.createUser({
      nickname: spec.nickname,
      ...(spec.admin ? { admin: true } : {}),
      ...(spec.onboarded === false ? { onboarded: false } : {}),
      ...(spec.status ? { status: spec.status } : {}),
    });
  }
  return {
    missingId: '00000000-0000-4000-8000-000000000000',
    async as(key, work) {
      if (key === null) fake.signOutNow();
      else fake.signInAs(user[key]);
      return work(adapter);
    },
  };
}

/* ------------------------------------------------------------------ */
/* mock: 같은 모양의 MockDb                                              */
/* ------------------------------------------------------------------ */

function buildMock(): Side {
  const agreedAt = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const id = (key: UserKey) => `m-user-${key}`;
  const profiles: MockProfileRecord[] = USERS.map((spec) => ({
    id: id(spec.key),
    nickname: spec.onboarded === false ? '플레이어000001' : spec.nickname,
    regionCode: null,
    bio: '',
    favoriteCategoryIds: [],
    status: spec.status ?? 'active',
    termsAgreedAt: spec.onboarded === false ? null : agreedAt,
    privacyAgreedAt: spec.onboarded === false ? null : agreedAt,
    deletionRequestedAt: null,
    isAdmin: spec.admin ?? false,
    createdAt: agreedAt,
  }));
  let state: MockDb = {
    meetings: [],
    participants: [],
    profiles,
    venues: [],
    reports: [],
    categories: createSeedCategories(),
    games: [],
    reviews: [],
    feedback: [],
    notifications: [],
    notificationSettings: {},
    seq: 1,
  };
  return {
    missingId: 'no-such-notification',
    async as(key, work) {
      const adapter = createMockAdapter({ delayMs: 0, persist: false, db: state, sessionUserId: key === null ? null : id(key) });
      try {
        return await work(adapter);
      } finally {
        state = adapter.snapshot();
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* 공통 실행·정규화                                                      */
/* ------------------------------------------------------------------ */

/** 성공이면 'OK', 실패면 'CODE' / 'CODE:detail' */
async function outcome(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const { code, detail } = error as { code: string; detail?: string };
    return detail && detail !== 'invalid_id' ? `${code}:${detail}` : code;
  }
}

const START = hoursFromNow(48).toISOString();
const meeting = (overrides: Partial<MeetingInput> = {}): MeetingInput => ({
  categoryId: 'party',
  gameId: null,
  gameName: null,
  title: '계약 모임',
  description: '',
  notice: null,
  startAt: START,
  durationMinutes: 120,
  regionCode: 'dunsan_tanbang',
  venueId: null,
  venueNote: null,
  minParticipants: 2,
  maxParticipants: 6,
  skillLevel: 'anyone',
  approvalMode: 'manual',
  allowWaitlist: true,
  holdemPolicyAgreed: false,
  ...overrides,
});

const settings = (patch: Partial<NotificationSettings>): NotificationSettings => ({ ...DEFAULT_NOTIFICATION_SETTINGS, ...patch });

async function run(side: Side): Promise<Record<string, unknown>> {
  const log: Record<string, unknown> = {};
  /** 종류·변경 내용·제목·읽음 여부만(id·시각은 두 쪽이 다르다). 같은 시각이 있을 수 있어 정렬해 비교한다 */
  const inbox = (user: UserKey) =>
    side.as(user, async (adapter) => {
      const page = await adapter.listNotifications({ limit: 50, offset: 0 });
      return {
        items: page.items
          .map((item) => `${item.kind}/${item.detail}/${item.meetingTitle}/${item.meetingId ? 'link' : 'none'}/${item.readAt ? 'read' : 'unread'}`)
          .sort(),
        total: page.total,
        unread: page.unread,
        count: await adapter.countUnreadNotifications(),
      };
    });
  const create = (input: MeetingInput) => side.as('host', (adapter) => adapter.createMeeting(input));
  const decide = (id: string, decision: 'approve' | 'reject') =>
    side.as('host', async (adapter) => {
      const row = (await adapter.listParticipants(id)).find((item) => item.status === 'pending');
      await adapter.decideParticipant(row!.id, decision);
    });

  // 기본값은 모두 켬
  log.defaults = await side.as('guest', (adapter) => adapter.getNotificationSettings());

  // 신청 → 모임장, 승인 → 신청자, 일정 변경·취소 → 신청자
  const first = await create(meeting());
  await side.as('guest', (adapter) => adapter.applyToMeeting(first, '메시지'));
  log.hostAfterApply = await inbox('host');
  await decide(first, 'approve');
  await side.as('host', (adapter) => adapter.updateMeeting(first, meeting({ title: '제목만 바꿈' })));
  await side.as('host', (adapter) => adapter.updateMeeting(first, meeting({ durationMinutes: 180 })));
  log.guestAfterTime = await inbox('guest');
  await side.as('host', (adapter) => adapter.updateMeeting(first, meeting({ durationMinutes: 180, venueNote: '2층' })));
  await side.as('host', (adapter) => adapter.cancelMeeting(first, '사정'));
  log.guestAfterCancel = await inbox('guest');

  // 읽음: 하나만 → 없는 id → 전부
  const firstId = await side.as('guest', async (adapter) => (await adapter.listNotifications({ limit: 1, offset: 0 })).items[0]!.id);
  await side.as('guest', (adapter) => adapter.markNotificationsRead(firstId));
  log.unreadAfterOne = await side.as('guest', (adapter) => adapter.countUnreadNotifications());
  await side.as('host', (adapter) => adapter.markNotificationsRead(null));
  log.otherUserUntouched = await side.as('guest', (adapter) => adapter.countUnreadNotifications());
  await side.as('guest', (adapter) => adapter.markNotificationsRead(null));
  log.guestAllRead = await inbox('guest');

  // 거절, 신청 취소
  const second = await create(meeting({ title: '둘째 모임' }));
  await side.as('other', (adapter) => adapter.applyToMeeting(second));
  await decide(second, 'reject');
  log.otherRejected = await inbox('other');
  await side.as('guest', (adapter) => adapter.applyToMeeting(second));
  await side.as('guest', (adapter) => adapter.cancelMyApplication(second));
  log.hostAfterGuestCancel = await inbox('host');

  // 종류별 끄기: 그 종류만 오지 않는다
  const before = { host: await inbox('host'), guest: await inbox('guest') };
  await side.as('host', (adapter) => adapter.updateNotificationSettings(settings({ applications: false })));
  await side.as('guest', (adapter) => adapter.updateNotificationSettings(settings({ changes: false })));
  const third = await create(meeting({ title: '셋째 모임' }));
  await side.as('guest', (adapter) => adapter.applyToMeeting(third));
  await decide(third, 'approve');
  await side.as('host', (adapter) => adapter.updateMeeting(third, meeting({ title: '셋째 모임', regionCode: 'doan' })));
  log.hostApplicationsOff = (await inbox('host')).total - before.host.total;
  log.guestChangesOff = (await inbox('guest')).total - before.guest.total;

  // 전체 끄기: 종류가 켜져 있어도 오지 않고, 종류 값은 남는다. 다시 켜면 그때부터 온다
  await side.as('guest', (adapter) => adapter.updateNotificationSettings(settings({ enabled: false, decisions: false })));
  await side.as('host', (adapter) => adapter.cancelMeeting(third));
  log.guestAllOff = (await inbox('guest')).total - before.guest.total;
  log.savedSettings = await side.as('guest', (adapter) => adapter.getNotificationSettings());
  await side.as('guest', (adapter) => adapter.updateNotificationSettings(settings({})));
  log.guestBackOn = (await inbox('guest')).total - before.guest.total;

  // 오류
  log.missingRead = await outcome(side.as('guest', (adapter) => adapter.markNotificationsRead(side.missingId)));
  for (const user of [null, 'leaving'] as const) {
    log[`list:${user}`] = await outcome(side.as(user, (adapter) => adapter.listNotifications({ limit: 20, offset: 0 })));
    log[`count:${user}`] = await outcome(side.as(user, (adapter) => adapter.countUnreadNotifications()));
    log[`settings:${user}`] = await outcome(side.as(user, (adapter) => adapter.getNotificationSettings()));
    log[`save:${user}`] = await outcome(side.as(user, (adapter) => adapter.updateNotificationSettings(settings({}))));
  }
  log.badSettings = await outcome(
    side.as('guest', (adapter) => adapter.updateNotificationSettings({ ...settings({}), changes: null as unknown as boolean })),
  );
  return log;
}

afterEach(async () => {
  await db?.close();
  db = undefined;
});

describe('알림 계약: DB와 mock이 같다', () => {
  it('신청·승인·거절·변경·취소, 읽음 표시, 종류별·전체 켜기/끄기, 오류', async () => {
    const real = await run(await buildReal());
    const mock = await run(buildMock());
    expect(mock).toEqual(real);

    // 두 쪽이 같이 틀리지 않도록 기대값도 직접 확인한다
    expect(real.defaults).toEqual(DEFAULT_NOTIFICATION_SETTINGS);
    expect(real.hostAfterApply).toMatchObject({ items: ['application_received/null/계약 모임/link/unread'], unread: 1, count: 1 });
    expect(real.guestAfterTime).toMatchObject({
      items: ['application_approved/null/계약 모임/link/unread', 'meeting_updated/time/계약 모임/link/unread'],
    });
    expect(real.guestAfterCancel).toMatchObject({
      items: [
        'application_approved/null/계약 모임/link/unread',
        'meeting_cancelled/null/계약 모임/link/unread',
        'meeting_updated/both/계약 모임/link/unread',
      ],
      unread: 3,
    });
    expect(real).toMatchObject({
      unreadAfterOne: 2,
      otherUserUntouched: 2,
      guestAllRead: { unread: 0, total: 3 },
      otherRejected: { items: ['application_rejected/null/둘째 모임/link/unread'] },
      hostApplicationsOff: 0,
      guestChangesOff: 1,
      guestAllOff: 1,
      guestBackOn: 1,
      savedSettings: { enabled: false, applications: true, decisions: false, changes: true },
      'list:null': 'AUTH_REQUIRED',
      'save:leaving': 'ACCOUNT_DELETION_REQUESTED',
      badSettings: 'VALIDATION_FAILED:changes',
    });
  }, 60_000);
});
