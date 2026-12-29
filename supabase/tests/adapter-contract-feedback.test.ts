/**
 * 어댑터 계약 테스트 — 앱 안 의견 보내기(마이그레이션 13). 새 어댑터 메서드 3개를 같은 시나리오로
 * (1) 실제 Supabase 어댑터 + PGlite(실제 SQL 함수), (2) mock 어댑터(같은 모양의 MockDb)에서 실행하고
 * 결과(정규화한 값 또는 오류 code·detail)가 같은지 비교한다. mock 규칙이 DB와 같은 판단 순서·코드를 내는지의 근거다.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { DataAdapter } from '../../src/data/adapter';
import { createMockAdapter } from '../../src/data/mock/adapter';
import type { MockDb, MockProfileRecord } from '../../src/data/mock/records';
import { createSeedCategories } from '../../src/data/mock/seed';
import { createSupabaseAdapter } from '../../src/data/supabase/adapter';
import type { AdminFeedbackItem, FeedbackCategory, FeedbackInput, PageResult } from '../../src/data/types';
import { createFakeSupabase, type FakeSupabase } from './fake-supabase-client';
import { createTestDb, type TestDb } from './harness';

type UserKey = 'author' | 'restricted' | 'fresh' | 'leaving' | 'later' | 'admin';

const USERS: {
  key: UserKey;
  nickname: string;
  admin?: boolean;
  onboarded?: boolean;
  status?: 'restricted' | 'deletion_requested';
}[] = [
  { key: 'author', nickname: '계약작성자' },
  { key: 'restricted', nickname: '계약제한', status: 'restricted' },
  { key: 'fresh', nickname: '계약신규', onboarded: false },
  { key: 'leaving', nickname: '계약탈퇴요청', status: 'deletion_requested' },
  { key: 'later', nickname: '계약나중탈퇴' },
  { key: 'admin', nickname: '계약관리', admin: true },
];

interface Side {
  missingId: string;
  as<T>(user: UserKey | null, work: (adapter: DataAdapter) => Promise<T>): Promise<T>;
  setStatus(user: UserKey, status: 'deletion_requested'): Promise<void>;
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
    async setStatus(key, status) {
      await testDb.asOwner((q) => q.query('update public.profiles set status = $2 where id = $1', [user[key], status]));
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
    missingId: 'no-such-feedback',
    async as(key, work) {
      const adapter = createMockAdapter({ delayMs: 0, persist: false, db: state, sessionUserId: key === null ? null : id(key) });
      try {
        return await work(adapter);
      } finally {
        state = adapter.snapshot();
      }
    },
    async setStatus(key, status) {
      state = { ...state, profiles: state.profiles.map((profile) => (profile.id === id(key) ? { ...profile, status } : profile)) };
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

const input = (overrides: Partial<FeedbackInput> = {}): FeedbackInput => ({
  category: 'bug',
  body: '계약 의견',
  pagePath: '/meetings',
  appVersion: '0.9.0 abc1234',
  ...overrides,
});

/** id·시각은 구현마다 다르므로 형태만, 순서는 본문으로(같은 밀리초에 쓴 mock 행의 순서가 DB와 다를 수 있다) */
function view(result: PageResult<AdminFeedbackItem>) {
  return {
    total: result.total,
    items: result.items
      .map((item) => ({
        ...item,
        id: typeof item.id,
        createdAt: typeof item.createdAt,
        handledAt: item.handledAt === null ? null : typeof item.handledAt,
      }))
      .sort((a, b) => a.body.localeCompare(b.body)),
    keys: Object.keys(result.items[0] ?? {}).sort(),
  };
}

async function runScenario(side: Side): Promise<Record<string, unknown>> {
  const log: Record<string, unknown> = {};
  const send = (user: UserKey | null, value: FeedbackInput) => outcome(side.as(user, (a) => a.submitFeedback(value)));

  log.submit = {
    anon: await send(null, input()),
    fresh: await send('fresh', input()),
    leaving: await send('leaving', input()),
    leavingInvalid: await send('leaving', input({ category: 'praise' as FeedbackCategory, body: '' })),
    category: await send('author', input({ category: 'praise' as FeedbackCategory })),
    categoryFirst: await send('author', input({ category: 'praise' as FeedbackCategory, body: '   ' })),
    emptyBody: await send('author', input({ body: '  \n ' })),
    longBody: await send('author', input({ body: '가'.repeat(1001) })),
    path: await send('author', input({ pagePath: 'meetings' })),
    longPath: await send('author', input({ pagePath: `/${'a'.repeat(200)}` })),
    version: await send('author', input({ appVersion: '0.9.0<b>' })),
    ok: await send('author', input({ body: '  계약 첫 의견  ', pagePath: '/auth/callback?code=secret#x', appVersion: ' 0.9.0 · abc1234 ' })),
    restricted: await send('restricted', input({ category: 'idea', body: '계약 제한 계정 의견', pagePath: null, appVersion: null })),
    later: await send('later', input({ category: 'other', body: '계약 나중에 탈퇴할 사람' })),
  };
  const more: string[] = [];
  for (let index = 2; index <= 10; index += 1) more.push(await send('author', input({ body: `계약 의견 ${String(index).padStart(2, '0')}` })));
  log.more = more;
  log.rateLimited = await send('author', input({ body: '계약 11번째' }));

  await side.setStatus('later', 'deletion_requested');
  const listAs = (user: UserKey | null, status: Parameters<DataAdapter['adminListFeedback']>[0], limit = 20, offset = 0) =>
    side.as(user, (a) => a.adminListFeedback(status, { limit, offset }));
  log.list = {
    author: await outcome(listAs('author', 'new')),
    restricted: await outcome(listAs('restricted', 'all')),
    anon: await outcome(listAs(null, 'new')),
    badStatus: await outcome(listAs('admin', 'closed' as 'new')),
    fresh: view(await listAs('admin', 'new')),
    firstPage: (await listAs('admin', 'all', 5, 0)).items.length,
    lastPage: (await listAs('admin', 'all', 5, 10)).items.length,
  };

  const firstItem = (await listAs('admin', 'new', 50, 0)).items.find((item) => item.body === '계약 첫 의견');
  const target = firstItem?.id ?? side.missingId;
  const updateAs = (user: UserKey | null, id: string, status: Parameters<DataAdapter['adminUpdateFeedback']>[1], note: string | null) =>
    outcome(side.as(user, (a) => a.adminUpdateFeedback(id, status, note)));
  log.update = {
    author: await updateAs('author', target, 'read', null),
    anon: await updateAs(null, target, 'read', null),
    missing: await updateAs('admin', side.missingId, 'read', null),
    badStatus: await updateAs('admin', target, 'all' as 'new', null),
    longNote: await updateAs('admin', target, 'read', '가'.repeat(201)),
    read: await updateAs('admin', target, 'read', '  계약 재현 확인  '),
  };
  log.afterRead = {
    read: view(await listAs('admin', 'read')),
    freshTotal: (await listAs('admin', 'new')).total,
  };
  log.done = await updateAs('admin', target, 'done', null);
  log.afterDone = view(await listAs('admin', 'done'));
  log.reopen = await updateAs('admin', target, 'new', '계약 다시 확인');
  log.afterReopen = (await listAs('admin', 'new', 50, 0)).items
    .filter((item) => item.body === '계약 첫 의견')
    .map((item) => ({ status: item.status, adminNote: item.adminNote, handledAt: item.handledAt }));
  log.allTotal = (await listAs('admin', 'all', 50, 0)).total;
  return log;
}

/* ------------------------------------------------------------------ */
/* 테스트                                                               */
/* ------------------------------------------------------------------ */

afterEach(async () => {
  await db?.close();
  db = undefined;
});

describe('계약: 의견 보내기 — Supabase 어댑터(PGlite)와 mock이 같은 결과·코드를 낸다', () => {
  it('보내기(계정·검증·경로 자르기·하루 10건)·관리자 목록(상태 필터·페이지·닉네임)·처리(상태·메모·처리 시각)', async () => {
    const real = await runScenario(await buildReal());
    const mocked = await runScenario(buildMock());

    // 실제 SQL 결과를 먼저 고정(규칙 회귀 방지) — 그다음 mock이 같은지 비교한다
    expect(real.submit).toEqual({
      anon: 'AUTH_REQUIRED',
      fresh: 'PROFILE_INCOMPLETE',
      leaving: 'ACCOUNT_DELETION_REQUESTED',
      leavingInvalid: 'ACCOUNT_DELETION_REQUESTED',
      category: 'VALIDATION_FAILED:category',
      categoryFirst: 'VALIDATION_FAILED:category',
      emptyBody: 'VALIDATION_FAILED:body',
      longBody: 'VALIDATION_FAILED:body',
      path: 'VALIDATION_FAILED:page_path',
      longPath: 'VALIDATION_FAILED:page_path',
      version: 'VALIDATION_FAILED:app_version',
      ok: 'OK',
      restricted: 'OK',
      later: 'OK',
    });
    expect(real.more).toEqual(Array.from({ length: 9 }, () => 'OK'));
    expect(real.rateLimited).toBe('RATE_LIMITED:feedback_24h');
    expect(real.list).toMatchObject({
      author: 'NOT_ADMIN',
      restricted: 'NOT_ADMIN',
      anon: 'AUTH_REQUIRED',
      badStatus: 'VALIDATION_FAILED:status',
      firstPage: 5,
      lastPage: 2,
    });
    const fresh = real.list as { fresh: ReturnType<typeof view> };
    expect(fresh.fresh.total).toBe(12);
    expect(fresh.fresh.keys).toEqual([
      'adminNote',
      'appVersion',
      'authorNickname',
      'body',
      'category',
      'createdAt',
      'handledAt',
      'id',
      'pagePath',
      'status',
    ]);
    expect(fresh.fresh.items.find((item) => item.body === '계약 첫 의견')).toEqual({
      id: 'string',
      category: 'bug',
      body: '계약 첫 의견',
      pagePath: '/auth/callback',
      appVersion: '0.9.0 · abc1234',
      status: 'new',
      adminNote: null,
      createdAt: 'string',
      handledAt: null,
      authorNickname: '계약작성자',
    });
    expect(fresh.fresh.items.find((item) => item.body === '계약 제한 계정 의견')).toMatchObject({ category: 'idea', pagePath: null, appVersion: null, authorNickname: '계약제한' });
    expect(fresh.fresh.items.find((item) => item.body === '계약 나중에 탈퇴할 사람')).toMatchObject({ authorNickname: null });
    expect(real.update).toEqual({
      author: 'NOT_ADMIN',
      anon: 'AUTH_REQUIRED',
      missing: 'NOT_FOUND',
      badStatus: 'VALIDATION_FAILED:status',
      longNote: 'VALIDATION_FAILED:note',
      read: 'OK',
    });
    expect(real.afterRead).toMatchObject({
      read: { total: 1, items: [{ body: '계약 첫 의견', status: 'read', adminNote: '계약 재현 확인', handledAt: 'string' }] },
      freshTotal: 11,
    });
    expect(real.afterDone).toMatchObject({ total: 1, items: [{ status: 'done', adminNote: null, handledAt: 'string' }] });
    expect(real.afterReopen).toEqual([{ status: 'new', adminNote: '계약 다시 확인', handledAt: null }]);
    expect(real.allTotal).toBe(12);

    // mock은 실제 SQL과 같은 결과
    expect(mocked).toEqual(real);
  }, 60_000);
});
