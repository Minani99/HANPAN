/**
 * 개발용 mock의 게임·후기 규칙 (마이그레이션 10 — docs/DB_SCHEMA.md §2.6·§9.19~§9.22의 RPC를 흉내 낸다).
 * 판단 순서·오류 코드·detail은 DB 함수와 같다(supabase/tests/adapter-contract.test.ts가 비교한다).
 * mock은 보안 경계가 아니다. 규칙의 정답은 DB다. 개발/e2e 모드에서만 동적 import 된다(정적 import 금지).
 */
import { DELETED_USER_NICKNAME, charLength } from '../../domain/limits';
import { REPORT_LIMITS, REPORT_REASONS } from '../../domain/reports';
import { GAME_LIMITS } from '../../domain/games';
import { HOST_PRAISE_TAGS, REVIEW_DIFFICULTIES, REVIEW_LIMITS, isHostPraiseTag } from '../../domain/reviews';
import { normalizeQuery } from '../../lib/filters';
import type {
  AdminReview,
  AdminReviewQuery,
  Game,
  GameFilters,
  GameInput,
  GameRatingSummary,
  GameReview,
  HostPraise,
  HostPraiseTag,
  MyMeetingReview,
  MyReviewState,
  PageRequest,
  PageResult,
  ReviewIneligibleReason,
  ReviewInput,
  ReviewReportInput,
} from '../types';
import type { MockDb, MockGameRecord, MockMeetingRecord, MockReviewRecord } from './records';
import { cloneJson } from './records';
import {
  DAY_MS,
  fail,
  findMeeting,
  findProfile,
  hasAdminPower,
  isOnboarded,
  iso,
  nextId,
  optionalText,
  page,
  rejectRestricted,
  requireActor,
  requireAdmin,
  requireOnboarded,
  submitReport,
  type RuleResult,
} from './rules';

const WINDOW_MS = REVIEW_LIMITS.windowDays * DAY_MS;
const TAG_ORDER = new Map<string, number>(HOST_PRAISE_TAGS.map((item, index) => [item.tag, index]));

/* ------------------------------------------------------------------ */
/* 게임 JSON·평점 요약                                                   */
/* ------------------------------------------------------------------ */

/** 공개 집계 대상: 숨긴 후기·숨긴 모임의 후기 제외 */
function publicReviews(db: MockDb): MockReviewRecord[] {
  return db.reviews.filter((review) => !review.isHidden && !findMeeting(db, review.meetingId)?.hidden);
}

export function ratingSummaryOf(db: MockDb, gameId: string): GameRatingSummary {
  const rated = publicReviews(db).filter((review) => review.gameId === gameId && review.gameRating !== null);
  const total = rated.reduce((sum, review) => sum + (review.gameRating ?? 0), 0);
  return {
    // DB round(avg::numeric, 1)과 같은 반올림(정수 연산 — 부동소수 오차 없이 0.05 경계를 올림)
    average: rated.length === 0 ? null : Math.floor((20 * total + rated.length) / (2 * rated.length)) / 10,
    count: rated.length,
    difficulty: {
      easy: rated.filter((review) => review.difficulty === 'easy').length,
      normal: rated.filter((review) => review.difficulty === 'normal').length,
      hard: rated.filter((review) => review.difficulty === 'hard').length,
    },
  };
}

function toGame(db: MockDb, record: MockGameRecord): Game {
  return { ...record, ratingSummary: ratingSummaryOf(db, record.id) };
}

function categoryOrder(db: MockDb, categoryId: string): number {
  return db.categories.find((category) => category.id === categoryId)?.sortOrder ?? 999;
}

function sortGames(db: MockDb, games: readonly MockGameRecord[]): MockGameRecord[] {
  return [...games].sort(
    (a, b) =>
      categoryOrder(db, a.categoryId) - categoryOrder(db, b.categoryId) ||
      a.name.localeCompare(b.name, 'ko-KR') ||
      a.id.localeCompare(b.id),
  );
}

/** get_game: 활성 게임만 */
export function viewGame(db: MockDb, gameId: string): Game | null {
  const game = db.games.find((item) => item.id === gameId && item.isActive);
  return game ? toGame(db, game) : null;
}

/** list_public_games: 활성만, 카테고리·이름 필터, 카테고리 정렬 → 이름 순, 최대 100 */
export function viewGames(db: MockDb, filters: GameFilters): Game[] {
  const q = normalizeQuery(filters.q)?.toLocaleLowerCase('ko-KR');
  return sortGames(
    db,
    db.games.filter(
      (game) =>
        game.isActive &&
        (!filters.category || game.categoryId === filters.category) &&
        (!q || game.name.toLocaleLowerCase('ko-KR').includes(q)),
    ),
  )
    .slice(0, 100)
    .map((game) => toGame(db, game));
}

/** list_game_reviews: 활성 게임, 숨김 제외, 한 줄 평이 있는 후기만, 최신순 */
export function viewGameReviews(db: MockDb, gameId: string, request: PageRequest): PageResult<GameReview> {
  const game = db.games.find((item) => item.id === gameId && item.isActive);
  if (!game) return { items: [], total: 0 };
  const items = publicReviews(db)
    .filter((review) => review.gameId === gameId && review.comment !== null && review.gameRating !== null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id))
    .map(
      (review): GameReview => ({
        id: review.id,
        gameRating: review.gameRating ?? 0,
        difficulty: review.difficulty,
        comment: review.comment ?? '',
        hasSpoiler: review.hasSpoiler,
        authorNickname: findProfile(db, review.reviewerId)?.nickname ?? DELETED_USER_NICKNAME,
        createdAt: review.createdAt,
      }),
    );
  return page(items, request);
}

/** get_host_praise: 숨김 제외, 작성자 ≠ 모임장. total = 태그가 1개 이상인 후기 수 */
export function viewHostPraise(db: MockDb, hostId: string): HostPraise {
  const praised = publicReviews(db).filter(
    (review) =>
      review.hostTags.length > 0 && review.reviewerId !== hostId && findMeeting(db, review.meetingId)?.hostId === hostId,
  );
  const counts = new Map<HostPraiseTag, number>();
  for (const review of praised) for (const tag of review.hostTags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return {
    total: praised.length,
    tags: [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || (TAG_ORDER.get(a.tag) ?? 0) - (TAG_ORDER.get(b.tag) ?? 0)),
  };
}

/** has_played_game: 끝난(취소 아님) 같은 게임 모임에 확정·결석 아님 */
export function viewHasPlayedGame(db: MockDb, viewerId: string | null, gameId: string, now: Date): boolean {
  if (!viewerId) return false;
  return db.participants.some((row) => {
    if (row.userId !== viewerId || row.status !== 'confirmed' || row.attendance === 'absent') return false;
    const meeting = findMeeting(db, row.meetingId);
    return Boolean(
      meeting && meeting.gameId === gameId && meeting.status !== 'cancelled' && Date.parse(meeting.endAt) <= now.getTime(),
    );
  });
}

/* ------------------------------------------------------------------ */
/* 자격 (DB _review_meeting_visible · _review_ineligible_reason)          */
/* ------------------------------------------------------------------ */

/** 숨긴 모임은 모임장·관리자·참가 행이 있는 사람에게만 존재를 알린다 */
function reviewMeetingVisible(db: MockDb, meeting: MockMeetingRecord, viewerId: string): boolean {
  if (!meeting.hidden) return true;
  if (meeting.hostId === viewerId || hasAdminPower(findProfile(db, viewerId))) return true;
  return db.participants.some((row) => row.meetingId === meeting.id && row.userId === viewerId);
}

/** cancelled → hidden → not_participant → not_ended → window_closed → absent */
function meetingIneligibleReason(db: MockDb, meeting: MockMeetingRecord, userId: string, now: Date): ReviewIneligibleReason | null {
  if (meeting.status === 'cancelled') return 'cancelled';
  if (meeting.hidden) return 'hidden';
  const row = db.participants.find((item) => item.meetingId === meeting.id && item.userId === userId);
  if (!row || row.status !== 'confirmed') return 'not_participant';
  const endMs = Date.parse(meeting.endAt);
  if (endMs > now.getTime()) return 'not_ended';
  if (now.getTime() > endMs + WINDOW_MS) return 'window_closed';
  if (row.attendance === 'absent') return 'absent';
  return null;
}

function requireReviewMeeting(db: MockDb, meetingId: string, viewerId: string): MockMeetingRecord {
  const meeting = findMeeting(db, meetingId);
  if (!meeting || !reviewMeetingVisible(db, meeting, viewerId)) fail('NOT_FOUND');
  return meeting;
}

function toMyReview(review: MockReviewRecord): MyMeetingReview {
  return {
    id: review.id,
    meetingId: review.meetingId,
    gameId: review.gameId,
    gameRating: review.gameRating,
    difficulty: review.difficulty,
    comment: review.comment,
    hasSpoiler: review.hasSpoiler,
    hostTags: [...review.hostTags],
    isHidden: review.isHidden,
    hiddenReason: review.hiddenReason,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

/** get_my_meeting_review. 비로그인이면 null(어댑터가 RPC 없이 null을 돌려주는 것과 같다) */
export function viewMyMeetingReview(db: MockDb, viewerId: string | null, meetingId: string, now: Date): MyReviewState | null {
  if (!viewerId) return null;
  const meeting = requireReviewMeeting(db, meetingId, viewerId);
  const viewer = findProfile(db, viewerId);
  let reason: ReviewIneligibleReason | null;
  if (!viewer) reason = 'profile_incomplete';
  else if (viewer.status === 'deletion_requested') reason = 'account_deletion_requested';
  else if (viewer.status === 'restricted') reason = 'account_restricted';
  else if (!isOnboarded(viewer)) reason = 'profile_incomplete';
  else reason = meetingIneligibleReason(db, meeting, viewerId, now);
  const review = db.reviews.find((item) => item.meetingId === meetingId && item.reviewerId === viewerId);
  return {
    review: review ? toMyReview(review) : null,
    eligibility: {
      canReview: reason === null,
      reason,
      deadline: new Date(Date.parse(meeting.endAt) + WINDOW_MS).toISOString(),
    },
    meetingHasGame: Boolean(meeting.gameId),
    isHost: meeting.hostId === viewerId,
  };
}

export function viewMyReviewedMeetingIds(db: MockDb, viewerId: string | null): string[] {
  if (!findProfile(db, viewerId)) fail('AUTH_REQUIRED');
  return db.reviews
    .filter((review) => review.reviewerId === viewerId)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.meetingId.localeCompare(b.meetingId))
    .slice(0, 500)
    .map((review) => review.meetingId);
}

/* ------------------------------------------------------------------ */
/* 작성·수정·삭제                                                        */
/* ------------------------------------------------------------------ */

/**
 * upsert_meeting_review와 같은 순서: 계정 → 모임 NOT_FOUND → REVIEW_NOT_ELIGIBLE → 입력(game_rating → difficulty → comment
 * → has_spoiler → host_tags → 게임 없는 모임의 게임 필드 → 별점 필수 → 모임장 자기 칭찬·탈퇴한 모임장 → empty)
 */
export function saveMeetingReview(
  db: MockDb,
  actorId: string | null,
  meetingId: string,
  input: ReviewInput,
  now: Date,
): RuleResult<string> {
  const next = cloneJson(db);
  const actor = requireActor(next, actorId);
  rejectRestricted(actor);
  requireOnboarded(actor);
  const meeting = requireReviewMeeting(next, meetingId, actor.id);
  const reason = meetingIneligibleReason(next, meeting, actor.id, now);
  if (reason) fail('REVIEW_NOT_ELIGIBLE', reason);

  const rating = input.gameRating ?? null;
  if (rating !== null && (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5)) {
    fail('VALIDATION_FAILED', 'game_rating');
  }
  const difficulty = input.difficulty ?? null;
  if (difficulty !== null && !REVIEW_DIFFICULTIES.includes(difficulty)) fail('VALIDATION_FAILED', 'difficulty');
  const comment = optionalText(input.comment);
  if (comment !== null && charLength(comment) > REVIEW_LIMITS.commentMax) fail('VALIDATION_FAILED', 'comment');
  if (input.hasSpoiler !== undefined && input.hasSpoiler !== null && typeof input.hasSpoiler !== 'boolean') {
    fail('VALIDATION_FAILED', 'has_spoiler');
  }
  let spoiler = input.hasSpoiler === true;
  const tags: HostPraiseTag[] = [];
  if (input.hostTags !== undefined && input.hostTags !== null) {
    if (!Array.isArray(input.hostTags)) fail('VALIDATION_FAILED', 'host_tags');
    for (const tag of input.hostTags as unknown[]) {
      if (!isHostPraiseTag(tag) || tags.includes(tag)) fail('VALIDATION_FAILED', 'host_tags');
      tags.push(tag);
    }
    if (tags.length > REVIEW_LIMITS.hostTagsMax) fail('VALIDATION_FAILED', 'host_tags');
  }

  if (!meeting.gameId) {
    if (rating !== null) fail('VALIDATION_FAILED', 'game_rating');
    if (difficulty !== null) fail('VALIDATION_FAILED', 'difficulty');
    if (comment !== null) fail('VALIDATION_FAILED', 'comment');
    if (spoiler) fail('VALIDATION_FAILED', 'has_spoiler');
  } else if (rating === null && (difficulty !== null || comment !== null)) {
    fail('VALIDATION_FAILED', 'game_rating');
  }
  spoiler = spoiler && comment !== null;
  if (tags.length > 0 && (meeting.hostId === null || meeting.hostId === actor.id)) fail('VALIDATION_FAILED', 'host_tags');
  if (rating === null && tags.length === 0) fail('VALIDATION_FAILED', 'empty');

  const at = iso(now);
  const existing = next.reviews.find((review) => review.meetingId === meetingId && review.reviewerId === actor.id);
  const fields = { gameRating: rating, difficulty, comment, hasSpoiler: spoiler, hostTags: tags };
  if (existing) {
    Object.assign(existing, fields, { updatedAt: at });
    return { db: next, value: existing.id };
  }
  const id = nextId(next, 'mock-review');
  next.reviews.push({
    id,
    meetingId,
    reviewerId: actor.id,
    gameId: meeting.gameId ?? null,
    ...fields,
    isHidden: false,
    hiddenReason: null,
    hiddenAt: null,
    hiddenBy: null,
    createdAt: at,
    updatedAt: at,
  });
  return { db: next, value: id };
}

/** delete_my_meeting_review: 계정(이용 제한 허용) → 모임 NOT_FOUND → 내 후기 NOT_FOUND → 기간(window_closed) */
export function deleteMyMeetingReview(db: MockDb, actorId: string | null, meetingId: string, now: Date): RuleResult<void> {
  const next = cloneJson(db);
  const actor = requireActor(next, actorId);
  const meeting = findMeeting(next, meetingId);
  if (!meeting) fail('NOT_FOUND');
  const index = next.reviews.findIndex((review) => review.meetingId === meetingId && review.reviewerId === actor.id);
  if (index < 0) fail('NOT_FOUND');
  if (now.getTime() > Date.parse(meeting.endAt) + WINDOW_MS) fail('REVIEW_NOT_ELIGIBLE', 'window_closed');
  const [removed] = next.reviews.splice(index, 1);
  // reports.target_review_id on delete set null
  for (const report of next.reports) if (removed && report.targetReviewId === removed.id) report.targetReviewId = null;
  return { db: next, value: undefined };
}

/**
 * submit_review_report: 계정(이용 제한 허용) → 인자 → 후기 없음/비공개 NOT_FOUND → 자기 후기 CANNOT_REPORT_SELF
 * → submit_report('user', 작성자)와 같은 규칙(하루 10건·중복) + targetReviewId 기록
 */
export function submitReviewReport(db: MockDb, actorId: string | null, input: ReviewReportInput, now: Date): RuleResult<string> {
  const actor = requireActor(db, actorId);
  requireOnboarded(actor);
  if (typeof input.reviewId !== 'string' || input.reviewId === '') fail('VALIDATION_FAILED', 'target_id');
  if (!REPORT_REASONS.includes(input.reason)) fail('VALIDATION_FAILED', 'reason');
  const body = optionalText(input.body) ?? '';
  if (charLength(body) > REPORT_LIMITS.bodyMax) fail('VALIDATION_FAILED', 'body');
  if (input.reason === 'other' && body === '') fail('VALIDATION_FAILED', 'body');
  const review = db.reviews.find((item) => item.id === input.reviewId);
  if (!review || review.isHidden || review.comment === null || findMeeting(db, review.meetingId)?.hidden) fail('NOT_FOUND');
  if (review.reviewerId === actor.id) fail('CANNOT_REPORT_SELF');
  const result = submitReport(db, actorId, { targetType: 'user', targetId: review.reviewerId, reason: input.reason, body: input.body }, now);
  const created = result.db.reports.find((report) => report.id === result.value);
  if (created) created.targetReviewId = review.id;
  return result;
}

/* ------------------------------------------------------------------ */
/* 관리자                                                               */
/* ------------------------------------------------------------------ */

export function adminViewReviews(
  db: MockDb,
  actorId: string | null,
  query: AdminReviewQuery,
  request: PageRequest,
): PageResult<AdminReview> {
  requireAdmin(db, actorId);
  const items = db.reviews
    .filter((review) => !query.hiddenOnly || review.isHidden)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id))
    .map((review): AdminReview => {
      const meeting = findMeeting(db, review.meetingId);
      return {
        id: review.id,
        meetingId: review.meetingId,
        meetingTitle: meeting?.title ?? '',
        gameId: review.gameId,
        gameName: review.gameId ? (db.games.find((game) => game.id === review.gameId)?.name ?? null) : null,
        reviewerId: review.reviewerId,
        reviewerNickname: findProfile(db, review.reviewerId)?.nickname ?? null,
        gameRating: review.gameRating,
        difficulty: review.difficulty,
        comment: review.comment,
        hasSpoiler: review.hasSpoiler,
        hostTags: [...review.hostTags],
        isHidden: review.isHidden,
        hiddenReason: review.hiddenReason,
        hiddenAt: review.hiddenAt,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
      };
    });
  return page(items, request);
}

/** admin_set_review_hidden: NOT_ADMIN → hidden → reason(숨길 때 필수, ≤200) → NOT_FOUND */
export function adminSetReviewHidden(
  db: MockDb,
  actorId: string | null,
  reviewId: string,
  hidden: boolean,
  reason: string | null,
  now: Date,
): RuleResult<void> {
  const next = cloneJson(db);
  const actor = requireAdmin(next, actorId);
  if (typeof hidden !== 'boolean') fail('VALIDATION_FAILED', 'hidden');
  const normalized = optionalText(reason);
  if (hidden && (normalized === null || charLength(normalized) > REVIEW_LIMITS.hiddenReasonMax)) fail('VALIDATION_FAILED', 'reason');
  const review = next.reviews.find((item) => item.id === reviewId);
  if (!review) fail('NOT_FOUND');
  Object.assign(review, {
    isHidden: hidden,
    hiddenReason: hidden ? normalized : null,
    hiddenAt: hidden ? iso(now) : null,
    hiddenBy: hidden ? actor.id : null,
    updatedAt: iso(now),
  } satisfies Partial<MockReviewRecord>);
  return { db: next, value: undefined };
}

export function adminViewGames(db: MockDb, actorId: string | null): Game[] {
  requireAdmin(db, actorId);
  return sortGames(db, db.games)
    .slice(0, 500)
    .map((game) => toGame(db, game));
}

function isOptionalIntBetween(value: unknown, min: number, max: number): boolean {
  return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max);
}

/** DB check 제약·트리거와 같은 규칙(앞뒤 공백 제거, 길이·범위, 카테고리 FK, 이름 중복은 name_taken) */
function normalizeGameInput(db: MockDb, input: GameInput, currentId: string | null): Omit<MockGameRecord, 'id' | 'createdAt'> {
  const G = GAME_LIMITS;
  const name = optionalText(input.name) ?? '';
  if (charLength(name) < 1 || charLength(name) > G.nameMax) fail('VALIDATION_FAILED', 'name');
  // categories FK(on delete restrict) — 없는 카테고리면 DB는 23503 → 어댑터가 VALIDATION_FAILED(category_id)
  if (!db.categories.some((category) => category.id === input.categoryId)) fail('VALIDATION_FAILED', 'category_id');
  if (!isOptionalIntBetween(input.minPlayers, G.playersMin, G.playersMax)) fail('VALIDATION_FAILED', 'min_players');
  if (!isOptionalIntBetween(input.maxPlayers, G.playersMin, G.playersMax)) fail('VALIDATION_FAILED', 'max_players');
  if (input.minPlayers !== null && input.maxPlayers !== null && input.minPlayers > input.maxPlayers) {
    fail('VALIDATION_FAILED', 'min_players');
  }
  if (!isOptionalIntBetween(input.playMinutes, G.playMinutesMin, G.playMinutesMax)) fail('VALIDATION_FAILED', 'play_minutes');
  const description = (input.description ?? '').trim();
  if (charLength(description) > G.descriptionMax) fail('VALIDATION_FAILED', 'description');
  if (typeof input.isStory !== 'boolean') fail('VALIDATION_FAILED', 'is_story');
  if (typeof input.isActive !== 'boolean') fail('VALIDATION_FAILED', 'is_active');
  const lower = name.toLowerCase();
  if (db.games.some((game) => game.id !== currentId && game.name.toLowerCase() === lower)) fail('VALIDATION_FAILED', 'name_taken');
  return {
    name,
    categoryId: input.categoryId,
    minPlayers: input.minPlayers,
    maxPlayers: input.maxPlayers,
    playMinutes: input.playMinutes,
    isStory: input.isStory,
    description,
    isActive: input.isActive,
  };
}

export function adminSaveGame(
  db: MockDb,
  actorId: string | null,
  gameId: string | null,
  input: GameInput,
  now: Date,
): RuleResult<string> {
  const next = cloneJson(db);
  requireAdmin(next, actorId);
  if (gameId !== null && !next.games.some((game) => game.id === gameId)) fail('NOT_FOUND');
  const value = normalizeGameInput(next, input, gameId);
  if (gameId === null) {
    const id = nextId(next, 'mock-game');
    next.games.push({ id, ...value, createdAt: iso(now) });
    return { db: next, value: id };
  }
  const game = next.games.find((item) => item.id === gameId);
  if (!game) fail('NOT_FOUND');
  Object.assign(game, value);
  // 연결된 모임의 게임 이름(DB는 meeting_to_json이 games.name을 읽는다)
  for (const meeting of next.meetings) if (meeting.gameId === game.id) meeting.gameName = game.name;
  return { db: next, value: game.id };
}

export function adminSetGameActive(db: MockDb, actorId: string | null, gameId: string, isActive: boolean): RuleResult<void> {
  const next = cloneJson(db);
  requireAdmin(next, actorId);
  const game = next.games.find((item) => item.id === gameId);
  if (!game) fail('NOT_FOUND');
  game.isActive = isActive;
  return { db: next, value: undefined };
}
