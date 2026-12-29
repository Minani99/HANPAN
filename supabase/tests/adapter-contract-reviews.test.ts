/**
 * 어댑터 계약 테스트 — 게임·후기(마이그레이션 10). 새 어댑터 메서드 전부를 같은 시나리오로
 * (1) 실제 Supabase 어댑터 + PGlite(실제 SQL 함수), (2) mock 어댑터(같은 모양의 MockDb)에서 실행하고
 * 결과(정규화한 값 또는 오류 code·detail)가 같은지 비교한다. mock 규칙이 DB와 같은 판단 순서·코드를 내는지의 근거다.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DataAdapter } from '../../src/data/adapter';
import { createMockAdapter } from '../../src/data/mock/adapter';
import type { MockDb, MockMeetingRecord, MockParticipantRecord, MockProfileRecord } from '../../src/data/mock/records';
import { createSeedCategories } from '../../src/data/mock/seed';
import { createSupabaseAdapter } from '../../src/data/supabase/adapter';
import type { CategoryId, GameInput, ReviewInput } from '../../src/data/types';
import { addDaysToDateKey, kstDateTimeToIso, toKstDateKey } from '../../src/lib/date';
import { createFakeSupabase, type FakeSupabase } from './fake-supabase-client';
import { createTestDb, hoursFromNow, type TestDb } from './harness';

/* ------------------------------------------------------------------ */
/* 시나리오 정의(양쪽에 같은 모양으로 만든다)                              */
/* ------------------------------------------------------------------ */

type UserKey = 'host' | 'guest' | 'other' | 'pending' | 'absent' | 'restricted' | 'leaving' | 'second' | 'admin';
type GameKey = 'codenames' | 'mystery' | 'retired';
type MeetingKey = 'finished' | 'noGame' | 'old' | 'running' | 'cancelled' | 'hidden';

const USERS: { key: UserKey; nickname: string; admin?: boolean; status?: 'restricted' | 'deletion_requested' }[] = [
  { key: 'host', nickname: '계약모임장' },
  { key: 'guest', nickname: '계약게스트' },
  { key: 'other', nickname: '계약다른사람' },
  { key: 'pending', nickname: '계약대기' },
  { key: 'absent', nickname: '계약결석' },
  { key: 'restricted', nickname: '계약제한', status: 'restricted' },
  { key: 'leaving', nickname: '계약탈퇴요청', status: 'deletion_requested' },
  { key: 'second', nickname: '계약두번째' },
  { key: 'admin', nickname: '계약관리', admin: true },
];

const GAMES: { key: GameKey; name: string; category: CategoryId; isStory: boolean; isActive: boolean }[] = [
  { key: 'codenames', name: '계약 코드네임', category: 'party', isStory: false, isActive: true },
  { key: 'mystery', name: '계약 저택 시나리오', category: 'murder_mystery', isStory: true, isActive: true },
  { key: 'retired', name: '계약 은퇴 게임', category: 'party', isStory: false, isActive: false },
];

interface MeetingSpec {
  key: MeetingKey;
  category: CategoryId;
  game: GameKey | null;
  /** 시작 시각(지금 기준 시간) */
  startHours: number;
  duration: number;
  status?: 'cancelled';
  hidden?: boolean;
}

const MEETINGS: MeetingSpec[] = [
  { key: 'finished', category: 'party', game: 'codenames', startHours: -3, duration: 120 },
  { key: 'noGame', category: 'party', game: null, startHours: -5, duration: 120 },
  { key: 'old', category: 'party', game: 'codenames', startHours: -16 * 24, duration: 120 },
  { key: 'running', category: 'murder_mystery', game: 'mystery', startHours: -1, duration: 180 },
  { key: 'cancelled', category: 'party', game: 'codenames', startHours: -30, duration: 120, status: 'cancelled' },
  { key: 'hidden', category: 'party', game: 'codenames', startHours: -4, duration: 120, hidden: true },
];

const PARTICIPANTS: { meeting: MeetingKey; user: UserKey; status: 'confirmed' | 'pending' | 'meeting_cancelled'; attendance?: 'attended' | 'absent' }[] = [
  { meeting: 'finished', user: 'guest', status: 'confirmed', attendance: 'attended' },
  { meeting: 'finished', user: 'second', status: 'confirmed', attendance: 'attended' },
  { meeting: 'finished', user: 'pending', status: 'pending' },
  { meeting: 'finished', user: 'absent', status: 'confirmed', attendance: 'absent' },
  { meeting: 'finished', user: 'restricted', status: 'confirmed' },
  { meeting: 'finished', user: 'leaving', status: 'confirmed' },
  { meeting: 'noGame', user: 'guest', status: 'confirmed' },
  { meeting: 'old', user: 'guest', status: 'confirmed' },
  { meeting: 'running', user: 'guest', status: 'confirmed' },
  { meeting: 'cancelled', user: 'guest', status: 'meeting_cancelled' },
  { meeting: 'hidden', user: 'guest', status: 'confirmed' },
];

interface Ids {
  user: Record<UserKey, string>;
  game: Record<GameKey, string>;
  meeting: Record<MeetingKey, string>;
  missingMeeting: string;
  missingGame: string;
}

/** 한쪽 구현: 사용자 전환 + 어댑터 */
interface Side {
  ids: Ids;
  /** userKey(null이면 비로그인)로 어댑터 메서드 하나 실행 */
  as<T>(user: UserKey | null, work: (adapter: DataAdapter) => Promise<T>): Promise<T>;
}

/* ------------------------------------------------------------------ */
/* 실제: Supabase 어댑터 + PGlite                                        */
/* ------------------------------------------------------------------ */

let db: TestDb;
let fake: FakeSupabase;

async function buildReal(): Promise<Side> {
  db = await createTestDb();
  fake = createFakeSupabase(db);
  const adapter = createSupabaseAdapter({
    client: fake,
    kakaoAuthEnabled: false,
    browser: { origin: () => 'http://localhost:5173', href: () => 'http://localhost:5173/', replaceUrl: () => {}, defer: (task) => task() },
  });
  const user = {} as Record<UserKey, string>;
  for (const spec of USERS) {
    user[spec.key] = await db.createUser({
      nickname: spec.nickname,
      ...(spec.admin ? { admin: true } : {}),
      ...(spec.status ? { status: spec.status } : {}),
    });
  }
  const game = {} as Record<GameKey, string>;
  for (const spec of GAMES) {
    game[spec.key] = await db.asOwner((q) =>
      q.value<string>(
        `insert into public.games (name, category_id, min_players, max_players, play_minutes, is_story, is_active, description)
         values ($1, $2, 4, 8, 60, $3, $4, '계약 테스트용') returning id`,
        [spec.name, spec.category, spec.isStory, spec.isActive],
      ),
    );
  }
  const meeting = {} as Record<MeetingKey, string>;
  for (const spec of MEETINGS) {
    const id = await db.insertMeeting({
      hostId: user.host,
      categoryId: spec.category,
      startAt: hoursFromNow(spec.startHours),
      durationMinutes: spec.duration,
      maxParticipants: 10,
      title: `계약 ${spec.key}`,
      ...(spec.status ? { status: spec.status } : {}),
      ...(spec.hidden ? { isHidden: true } : {}),
    });
    if (spec.game) await db.asOwner((q) => q.query('update public.meetings set game_id = $2 where id = $1', [id, game[spec.game!]]));
    if (spec.hidden) await db.asOwner((q) => q.query(`update public.meetings set hidden_reason = '점검' where id = $1`, [id]));
    meeting[spec.key] = id;
  }
  for (const row of PARTICIPANTS) {
    await db.insertParticipant(meeting[row.meeting], user[row.user], row.status);
    if (row.attendance) {
      await db.asOwner((q) =>
        q.query('update public.meeting_participants set attendance = $3 where meeting_id = $1 and user_id = $2', [
          meeting[row.meeting],
          user[row.user],
          row.attendance,
        ]),
      );
    }
  }
  const ids: Ids = {
    user,
    game,
    meeting,
    missingMeeting: '00000000-0000-4000-8000-000000000000',
    missingGame: '00000000-0000-4000-8000-000000000001',
  };
  return {
    ids,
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
  const nowMs = Date.now();
  const at = (hours: number) => new Date(nowMs + hours * 3_600_000).toISOString();
  const user = Object.fromEntries(USERS.map((spec) => [spec.key, `m-user-${spec.key}`])) as Record<UserKey, string>;
  const game = Object.fromEntries(GAMES.map((spec) => [spec.key, `m-game-${spec.key}`])) as Record<GameKey, string>;
  const meeting = Object.fromEntries(MEETINGS.map((spec) => [spec.key, `m-meeting-${spec.key}`])) as Record<MeetingKey, string>;
  const profiles: MockProfileRecord[] = USERS.map((spec) => ({
    id: user[spec.key],
    nickname: spec.nickname,
    regionCode: null,
    bio: '',
    favoriteCategoryIds: [],
    status: spec.status ?? 'active',
    termsAgreedAt: at(-24 * 30),
    privacyAgreedAt: at(-24 * 30),
    deletionRequestedAt: null,
    isAdmin: spec.admin ?? false,
    createdAt: at(-24 * 30),
  }));
  const participants: MockParticipantRecord[] = [];
  let seq = 0;
  const pushRow = (meetingId: string, userId: string, role: 'host' | 'guest', status: MockParticipantRecord['status'], attendance: MockParticipantRecord['attendance'] = 'unknown') => {
    seq += 1;
    participants.push({
      id: `m-p-${seq}`,
      meetingId,
      userId,
      role,
      status,
      attendance,
      message: null,
      appliedAt: at(-24 * 40),
      decidedAt: null,
      confirmedAt: status === 'confirmed' ? at(-24 * 40) : null,
      cancelledAt: null,
      attendanceMarkedAt: null,
    });
  };
  const meetings: MockMeetingRecord[] = MEETINGS.map((spec) => {
    pushRow(meeting[spec.key], user.host, 'host', 'confirmed');
    const gameSpec = spec.game ? GAMES.find((item) => item.key === spec.game) : undefined;
    const record: MockMeetingRecord = {
      id: meeting[spec.key],
      hostId: user.host,
      hostNickname: '계약모임장',
      categoryId: spec.category,
      gameId: spec.game ? game[spec.game] : null,
      gameName: gameSpec?.name ?? null,
      title: `계약 ${spec.key}`,
      description: '',
      notice: null,
      startAt: at(spec.startHours),
      endAt: at(spec.startHours + spec.duration / 60),
      durationMinutes: spec.duration,
      regionCode: 'dunsan_tanbang',
      venueId: null,
      venueName: null,
      venueNote: null,
      minParticipants: 2,
      maxParticipants: 10,
      confirmedCount: 1,
      pendingCount: 0,
      waitlistCount: 0,
      skillLevel: 'anyone',
      approvalMode: 'auto',
      allowWaitlist: true,
      status: spec.status ?? 'open',
      cancelReason: null,
      imageUrl: null,
      createdAt: at(-24 * 40),
    };
    if (spec.status === 'cancelled') record.cancelledAt = at(-24 * 39);
    if (spec.hidden) {
      record.hidden = true;
      record.hiddenReason = '점검';
    }
    return record;
  });
  for (const row of PARTICIPANTS) pushRow(meeting[row.meeting], user[row.user], 'guest', row.status, row.attendance ?? 'unknown');
  for (const record of meetings) {
    const rows = participants.filter((row) => row.meetingId === record.id);
    record.confirmedCount = rows.filter((row) => row.status === 'confirmed').length;
    record.pendingCount = rows.filter((row) => row.status === 'pending').length;
  }
  let state: MockDb = {
    meetings,
    participants,
    profiles,
    venues: [],
    reports: [],
    categories: createSeedCategories(),
    games: GAMES.map((spec) => ({
      id: game[spec.key],
      name: spec.name,
      categoryId: spec.category,
      minPlayers: 4,
      maxPlayers: 8,
      playMinutes: 60,
      isStory: spec.isStory,
      description: '계약 테스트용',
      isActive: spec.isActive,
      createdAt: at(-24 * 60),
    })),
    reviews: [],
    feedback: [],
    notifications: [],
    notificationSettings: {},
    seq: 1,
  };
  return {
    ids: { user, game, meeting, missingMeeting: 'no-such-meeting', missingGame: 'no-such-game' },
    async as(key, work) {
      const adapter = createMockAdapter({ delayMs: 0, persist: false, db: state, sessionUserId: key === null ? null : user[key] });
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

/** 성공이면 'OK'(또는 값), 실패면 'CODE' / 'CODE:detail' */
async function outcome(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const { code, detail } = error as { code: string; detail?: string };
    return detail && detail !== 'invalid_id' ? `${code}:${detail}` : code;
  }
}

const review = (overrides: Partial<ReviewInput> = {}): ReviewInput => ({
  gameRating: null,
  difficulty: null,
  comment: null,
  hasSpoiler: false,
  hostTags: [],
  ...overrides,
});

const gameInput = (overrides: Partial<GameInput> = {}): GameInput => ({
  name: '계약 새 게임',
  categoryId: 'strategy',
  minPlayers: 2,
  maxPlayers: 4,
  playMinutes: 45,
  isStory: false,
  description: '  새 게임 설명  ',
  isActive: true,
  ...overrides,
});

/** id → 시나리오 키(양쪽 비교용). 모르는 id는 'new' */
function keyOfId(ids: Ids, id: string | null | undefined): string {
  if (id === null || id === undefined) return 'null';
  for (const group of [ids.user, ids.game, ids.meeting] as Record<string, string>[]) {
    const found = Object.entries(group).find(([, value]) => value === id);
    if (found) return found[0];
  }
  return 'new';
}

/** 시나리오 전체를 한쪽에서 실행하고 비교 가능한 기록을 만든다 */
async function runScenario(side: Side): Promise<Record<string, unknown>> {
  const { ids } = side;
  const m = ids.meeting;
  const log: Record<string, unknown> = {};

  // 1) 쓰기 전 자격
  const eligibility = async (user: UserKey | null, meeting: string) => {
    try {
      const state = await side.as(user, (a) => a.getMyMeetingReview(meeting));
      return state
        ? { ...state.eligibility, deadline: typeof state.eligibility.deadline, hasReview: state.review !== null, meetingHasGame: state.meetingHasGame, isHost: state.isHost }
        : null;
    } catch (error) {
      return (error as { code: string }).code;
    }
  };
  log.eligibility = {
    guest: await eligibility('guest', m.finished),
    host: await eligibility('host', m.finished),
    other: await eligibility('other', m.finished),
    absent: await eligibility('absent', m.finished),
    restricted: await eligibility('restricted', m.finished),
    leaving: await eligibility('leaving', m.finished),
    noGame: await eligibility('guest', m.noGame),
    old: await eligibility('guest', m.old),
    running: await eligibility('guest', m.running),
    cancelled: await eligibility('guest', m.cancelled),
    hiddenGuest: await eligibility('guest', m.hidden),
    hiddenOther: await eligibility('other', m.hidden),
    missing: await eligibility('guest', ids.missingMeeting),
    anon: await eligibility(null, m.finished),
  };

  // 2) 저장: 자격 매트릭스 + 입력 검증
  const save = (user: UserKey | null, meeting: string, input: ReviewInput) => outcome(side.as(user, (a) => a.saveMeetingReview(meeting, input)));
  log.save = {
    other: await save('other', m.finished, review({ gameRating: 4 })),
    pending: await save('pending', m.finished, review({ gameRating: 4 })),
    absent: await save('absent', m.finished, review({ gameRating: 4 })),
    running: await save('guest', m.running, review({ gameRating: 4 })),
    old: await save('guest', m.old, review({ gameRating: 4 })),
    cancelled: await save('guest', m.cancelled, review({ hostTags: ['punctual'] })),
    hiddenGuest: await save('guest', m.hidden, review({ gameRating: 4 })),
    hiddenOther: await save('other', m.hidden, review({ gameRating: 4 })),
    restricted: await save('restricted', m.finished, review({ gameRating: 4 })),
    leaving: await save('leaving', m.finished, review({ gameRating: 4 })),
    anon: await save(null, m.finished, review({ gameRating: 4 })),
    missing: await save('guest', ids.missingMeeting, review({ gameRating: 4 })),
    ratingRange: await save('guest', m.finished, review({ gameRating: 6 })),
    difficultyNeedsRating: await save('guest', m.finished, review({ difficulty: 'easy', hostTags: ['punctual'] })),
    commentTooLong: await save('guest', m.finished, review({ gameRating: 3, comment: '가'.repeat(201) })),
    duplicateTags: await save('guest', m.finished, review({ hostTags: ['punctual', 'punctual'] })),
    empty: await save('guest', m.finished, review()),
    hostTags: await save('host', m.finished, review({ gameRating: 4, hostTags: ['good_vibes'] })),
    noGameRating: await save('guest', m.noGame, review({ gameRating: 4, hostTags: ['punctual'] })),
    noGameSpoiler: await save('guest', m.noGame, review({ hasSpoiler: true, hostTags: ['punctual'] })),
    noGameTags: await save('guest', m.noGame, review({ hostTags: ['newbie_friendly'] })),
    guest: await save('guest', m.finished, review({ gameRating: 5, difficulty: 'easy', comment: '  계약 첫 후기  ', hostTags: ['clear_rules', 'good_vibes'] })),
    second: await save('second', m.finished, review({ gameRating: 3, difficulty: 'hard', comment: '계약 스포일러', hasSpoiler: true, hostTags: ['clear_rules'] })),
    host: await save('host', m.finished, review({ gameRating: 2 })),
  };

  // 3) 수정 경로(같은 id)·내 후기
  const firstId = await side.as('guest', (a) => a.saveMeetingReview(m.finished, review({ gameRating: 4, comment: '계약 수정한 후기', hostTags: ['clear_rules', 'punctual'] })));
  const mine = await side.as('guest', (a) => a.getMyMeetingReview(m.finished));
  log.updated = {
    sameId: mine?.review?.id === firstId,
    review: mine?.review
      ? { gameRating: mine.review.gameRating, difficulty: mine.review.difficulty, comment: mine.review.comment, hasSpoiler: mine.review.hasSpoiler, hostTags: mine.review.hostTags, isHidden: mine.review.isHidden, game: keyOfId(ids, mine.review.gameId) }
      : null,
  };
  log.reviewedIds = {
    guest: (await side.as('guest', (a) => a.listMyReviewedMeetingIds())).map((id) => keyOfId(ids, id)).sort(),
    other: await side.as('other', (a) => a.listMyReviewedMeetingIds()),
    anon: await outcome(side.as(null, (a) => a.listMyReviewedMeetingIds())),
  };

  // 4) 공개 조회·집계
  const gameView = async (id: string) => {
    const game = await side.as(null, (a) => a.getGame(id));
    return game ? { name: game.name, categoryId: game.categoryId, isStory: game.isStory, isActive: game.isActive, ratingSummary: game.ratingSummary } : null;
  };
  const reviewsView = async (id: string) => {
    const pageResult = await side.as(null, (a) => a.listGameReviews(id, { limit: 10, offset: 0 }));
    return {
      total: pageResult.total,
      items: pageResult.items
        .map((item) => ({ rating: item.gameRating, difficulty: item.difficulty, comment: item.comment, spoiler: item.hasSpoiler, author: item.authorNickname }))
        .sort((a, b) => a.comment.localeCompare(b.comment)),
      keys: Object.keys(pageResult.items[0] ?? {}).sort(),
    };
  };
  log.publicRead = {
    codenames: await gameView(ids.game.codenames),
    retired: await gameView(ids.game.retired),
    missing: await gameView(ids.missingGame),
    reviews: await reviewsView(ids.game.codenames),
    secondPage: (await side.as(null, (a) => a.listGameReviews(ids.game.codenames, { limit: 1, offset: 1 }))).items.length,
    gamesAll: (await side.as(null, (a) => a.listGames({}))).map((game) => game.name).sort(),
    gamesParty: (await side.as(null, (a) => a.listGames({ category: 'party' }))).map((game) => game.name),
    gamesQuery: (await side.as(null, (a) => a.listGames({ q: '저택' }))).map((game) => game.name),
    praiseHost: await side.as(null, (a) => a.getHostPraise(ids.user.host)),
    praiseGuest: await side.as(null, (a) => a.getHostPraise(ids.user.guest)),
  };
  log.played = {
    guest: await side.as('guest', (a) => a.hasPlayedGame(ids.game.codenames)),
    guestMystery: await side.as('guest', (a) => a.hasPlayedGame(ids.game.mystery)),
    absent: await side.as('absent', (a) => a.hasPlayedGame(ids.game.codenames)),
    other: await side.as('other', (a) => a.hasPlayedGame(ids.game.codenames)),
    anon: await side.as(null, (a) => a.hasPlayedGame(ids.game.codenames)),
  };

  // 5) 후기 신고(후기 id로)
  const listed = await side.as(null, (a) => a.listGameReviews(ids.game.codenames, { limit: 10, offset: 0 }));
  const guestReviewId = listed.items.find((item) => item.authorNickname === '계약게스트')?.id ?? 'missing';
  const hostReview = await side.as('host', (a) => a.getMyMeetingReview(m.finished));
  const report = (user: UserKey | null, reviewId: string, reason: 'inappropriate' | 'other' = 'inappropriate', body: string | null = null) =>
    outcome(side.as(user, (a) => a.submitReviewReport({ reviewId, reason, body })));
  log.report = {
    first: await report('other', guestReviewId),
    duplicate: await report('other', guestReviewId),
    self: await report('guest', guestReviewId),
    otherNoBody: await report('pending', guestReviewId, 'other', '  '),
    noComment: await report('other', hostReview?.review?.id ?? 'missing'),
    anon: await report(null, guestReviewId),
  };
  const reports = await side.as('admin', (a) => a.adminListReports({}, { limit: 20, offset: 0 }));
  log.reportItems = reports.items.map((item) => ({ targetType: item.targetType, target: keyOfId(ids, item.targetId), reviewComment: item.reviewComment, hasReviewId: Boolean(item.reviewId) }));

  // 6) 관리자: 권한
  const notAdmin = async (user: UserKey) => ({
    listReviews: await outcome(side.as(user, (a) => a.adminListReviews({}, { limit: 20, offset: 0 }))),
    setHidden: await outcome(side.as(user, (a) => a.adminSetReviewHidden(guestReviewId, true, '사유'))),
    listGames: await outcome(side.as(user, (a) => a.adminListGames())),
    saveGame: await outcome(side.as(user, (a) => a.adminSaveGame(null, gameInput()))),
    updateGame: await outcome(side.as(user, (a) => a.adminSaveGame(ids.game.codenames, gameInput({ name: '바꾼 이름', categoryId: 'party' })))),
    setActive: await outcome(side.as(user, (a) => a.adminSetGameActive(ids.game.codenames, false))),
  });
  log.notAdmin = { guest: await notAdmin('guest'), restricted: await notAdmin('restricted') };
  log.anonAdmin = await outcome(side.as(null, (a) => a.adminListGames()));

  // 7) 관리자: 후기 숨김 → 공개 목록·집계에서 빠짐 → 해제
  const hide = (hidden: boolean, reason: string | null) => outcome(side.as('admin', (a) => a.adminSetReviewHidden(guestReviewId, hidden, reason)));
  log.hide = {
    blankReason: await hide(true, '   '),
    missing: await outcome(side.as('admin', (a) => a.adminSetReviewHidden(ids.missingGame, true, '사유'))),
    hide: await hide(true, ' 연락처 포함 '),
    afterHide: { game: await gameView(ids.game.codenames), reviews: (await reviewsView(ids.game.codenames)).items.map((item) => item.author) },
    praiseAfterHide: await side.as(null, (a) => a.getHostPraise(ids.user.host)),
    adminHiddenOnly: (await side.as('admin', (a) => a.adminListReviews({ hiddenOnly: true }, { limit: 20, offset: 0 }))).items.map((item) => ({
      reviewer: keyOfId(ids, item.reviewerId),
      nickname: item.reviewerNickname,
      meeting: keyOfId(ids, item.meetingId),
      meetingTitle: item.meetingTitle,
      game: keyOfId(ids, item.gameId),
      gameName: item.gameName,
      isHidden: item.isHidden,
      hiddenReason: item.hiddenReason,
      hiddenAt: typeof item.hiddenAt,
      hostTags: item.hostTags,
    })),
    authorSees: (await side.as('guest', (a) => a.getMyMeetingReview(m.finished)))?.review?.hiddenReason ?? null,
    unhide: await hide(false, null),
    adminAll: (await side.as('admin', (a) => a.adminListReviews({}, { limit: 20, offset: 0 }))).total,
  };

  // 8) 관리자: 게임 등록·수정·활성 전환
  const saveGame = (id: string | null, input: GameInput) => outcome(side.as('admin', (a) => a.adminSaveGame(id, input)));
  log.games = {
    create: await saveGame(null, gameInput()),
    duplicate: await saveGame(null, gameInput({ name: '계약 코드네임' })),
    duplicateCase: await saveGame(null, gameInput({ name: '  계약 새 게임 ' })),
    blankName: await saveGame(null, gameInput({ name: '   ', description: '' })),
    longDescription: await saveGame(null, gameInput({ name: '설명 긴 게임', description: '가'.repeat(301) })),
    playersOrder: await saveGame(null, gameInput({ name: '인원 거꾸로', minPlayers: 6, maxPlayers: 3 })),
    playMinutes: await saveGame(null, gameInput({ name: '시간 0분', playMinutes: 0 })),
    update: await saveGame(ids.game.mystery, gameInput({ name: '계약 저택 시나리오', categoryId: 'murder_mystery', isStory: true, description: '고친 설명' })),
    updateMissing: await saveGame(ids.missingGame, gameInput({ name: '없는 게임' })),
    deactivate: await outcome(side.as('admin', (a) => a.adminSetGameActive(ids.game.mystery, false))),
    deactivateMissing: await outcome(side.as('admin', (a) => a.adminSetGameActive(ids.missingGame, false))),
    mysteryPublic: await gameView(ids.game.mystery),
    adminList: (await side.as('admin', (a) => a.adminListGames())).map((game) => [game.name, game.categoryId, game.isActive, game.description, game.isStory]).sort(),
  };

  // 9) 모임 만들기의 게임 연결(활성·카테고리 일치)
  const startAt = kstDateTimeToIso(addDaysToDateKey(toKstDateKey(new Date()), 3), '19:00');
  const meetingInput = (categoryId: CategoryId, gameId: string | null) => ({
    categoryId,
    gameId,
    gameName: null,
    title: '계약 게임 연결 모임',
    description: '',
    notice: null,
    startAt,
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang' as const,
    venueId: null,
    venueNote: null,
    minParticipants: 2,
    maxParticipants: 4,
    skillLevel: 'anyone' as const,
    approvalMode: 'auto' as const,
    allowWaitlist: true,
    holdemPolicyAgreed: false,
  });
  log.meetingGame = {
    mismatch: await outcome(side.as('other', (a) => a.createMeeting(meetingInput('strategy', ids.game.codenames)))),
    inactive: await outcome(side.as('other', (a) => a.createMeeting(meetingInput('party', ids.game.retired)))),
    linked: await side.as('other', async (a) => {
      const id = await a.createMeeting(meetingInput('party', ids.game.codenames));
      const created = await a.getMeeting(id);
      return { game: keyOfId(ids, created?.gameId), gameName: created?.gameName };
    }),
  };

  // 10) 삭제
  log.delete = {
    guest: await outcome(side.as('guest', (a) => a.deleteMyMeetingReview(m.finished))),
    again: await outcome(side.as('guest', (a) => a.deleteMyMeetingReview(m.finished))),
    other: await outcome(side.as('other', (a) => a.deleteMyMeetingReview(m.finished))),
    missing: await outcome(side.as('guest', (a) => a.deleteMyMeetingReview(ids.missingMeeting))),
    anon: await outcome(side.as(null, (a) => a.deleteMyMeetingReview(m.finished))),
    reportKeepsAfterDelete: (await side.as('admin', (a) => a.adminListReports({}, { limit: 20, offset: 0 }))).items.map((item) => item.reviewId ?? null),
    afterDelete: await reviewsView(ids.game.codenames),
  };
  return log;
}

/* ------------------------------------------------------------------ */
/* 테스트                                                               */
/* ------------------------------------------------------------------ */

beforeEach(() => {
  fake = undefined as unknown as FakeSupabase;
});
afterEach(async () => {
  await db?.close();
});

describe('계약: 게임·후기 — Supabase 어댑터(PGlite)와 mock이 같은 결과·코드를 낸다', () => {
  it('자격·저장·수정·공개 조회·칭찬·플레이 여부·후기 신고·관리자(숨김·게임)·모임 게임 연결·삭제', async () => {
    const real = await runScenario(await buildReal());
    const mocked = await runScenario(buildMock());

    // 실제 SQL 결과를 먼저 고정(규칙 회귀 방지) — 그다음 mock이 같은지 비교한다
    expect(real.eligibility).toMatchObject({
      guest: { canReview: true, reason: null, deadline: 'string', hasReview: false, meetingHasGame: true, isHost: false },
      host: { canReview: true, isHost: true },
      other: { canReview: false, reason: 'not_participant' },
      absent: { reason: 'absent' },
      restricted: { reason: 'account_restricted' },
      leaving: { reason: 'account_deletion_requested' },
      noGame: { canReview: true, meetingHasGame: false },
      old: { reason: 'window_closed' },
      running: { reason: 'not_ended' },
      cancelled: { reason: 'cancelled' },
      hiddenGuest: { reason: 'hidden' },
      hiddenOther: 'NOT_FOUND',
      missing: 'NOT_FOUND',
      anon: null,
    });
    expect(real.save).toEqual({
      other: 'REVIEW_NOT_ELIGIBLE:not_participant',
      pending: 'REVIEW_NOT_ELIGIBLE:not_participant',
      absent: 'REVIEW_NOT_ELIGIBLE:absent',
      running: 'REVIEW_NOT_ELIGIBLE:not_ended',
      old: 'REVIEW_NOT_ELIGIBLE:window_closed',
      cancelled: 'REVIEW_NOT_ELIGIBLE:cancelled',
      hiddenGuest: 'REVIEW_NOT_ELIGIBLE:hidden',
      hiddenOther: 'NOT_FOUND',
      restricted: 'ACCOUNT_RESTRICTED',
      leaving: 'ACCOUNT_DELETION_REQUESTED',
      anon: 'AUTH_REQUIRED',
      missing: 'NOT_FOUND',
      ratingRange: 'VALIDATION_FAILED:game_rating',
      difficultyNeedsRating: 'VALIDATION_FAILED:game_rating',
      commentTooLong: 'VALIDATION_FAILED:comment',
      duplicateTags: 'VALIDATION_FAILED:host_tags',
      empty: 'VALIDATION_FAILED:empty',
      hostTags: 'VALIDATION_FAILED:host_tags',
      noGameRating: 'VALIDATION_FAILED:game_rating',
      noGameSpoiler: 'VALIDATION_FAILED:has_spoiler',
      noGameTags: 'OK',
      guest: 'OK',
      second: 'OK',
      host: 'OK',
    });
    expect(real.publicRead).toMatchObject({
      codenames: { ratingSummary: { average: 3, count: 3, difficulty: { easy: 0, normal: 0, hard: 1 } } },
      retired: null,
      missing: null,
      reviews: {
        total: 2,
        keys: ['authorNickname', 'comment', 'createdAt', 'difficulty', 'gameRating', 'hasSpoiler', 'id'],
      },
      secondPage: 1,
      gamesParty: ['계약 코드네임'],
      gamesQuery: ['계약 저택 시나리오'],
      praiseHost: { total: 3, tags: [{ tag: 'clear_rules', count: 2 }, { tag: 'punctual', count: 1 }, { tag: 'newbie_friendly', count: 1 }] },
      praiseGuest: { total: 0, tags: [] },
    });
    expect(real.played).toEqual({ guest: true, guestMystery: false, absent: false, other: false, anon: false });
    expect(real.report).toEqual({
      first: 'OK',
      duplicate: 'DUPLICATE_REPORT',
      self: 'CANNOT_REPORT_SELF',
      otherNoBody: 'VALIDATION_FAILED:body',
      noComment: 'NOT_FOUND',
      anon: 'AUTH_REQUIRED',
    });
    expect(real.games).toMatchObject({
      create: 'OK',
      duplicate: 'VALIDATION_FAILED:name_taken',
      duplicateCase: 'VALIDATION_FAILED:name_taken',
      blankName: 'VALIDATION_FAILED:name',
      longDescription: 'VALIDATION_FAILED:description',
      playersOrder: 'VALIDATION_FAILED:min_players',
      playMinutes: 'VALIDATION_FAILED:play_minutes',
      update: 'OK',
      updateMissing: 'NOT_FOUND',
      deactivate: 'OK',
      deactivateMissing: 'NOT_FOUND',
      mysteryPublic: null,
    });
    expect(real.meetingGame).toEqual({
      mismatch: 'VALIDATION_FAILED:game_id',
      inactive: 'VALIDATION_FAILED:game_id',
      linked: { game: 'codenames', gameName: '계약 코드네임' },
    });
    expect(real.delete).toMatchObject({ guest: 'OK', again: 'NOT_FOUND', other: 'NOT_FOUND', missing: 'NOT_FOUND', anon: 'AUTH_REQUIRED' });

    // mock은 실제 SQL과 같은 결과
    expect(mocked).toEqual(real);
  }, 60_000);
});
