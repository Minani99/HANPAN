/**
 * 개발용 mock의 의견 보내기 규칙 (마이그레이션 13 — docs/DB_SCHEMA.md §2.7·§9.23·§9.24의 RPC를 흉내 낸다).
 * 판단 순서·오류 코드·detail은 DB 함수와 같다(supabase/tests/adapter-contract-feedback.test.ts가 비교한다).
 * mock은 보안 경계가 아니다. 규칙의 정답은 DB다. 개발/e2e 모드에서만 동적 import 된다(정적 import 금지).
 */
import {
  FEEDBACK_LIMITS,
  isFeedbackCategory,
  isFeedbackStatus,
  isValidFeedbackAppVersion,
  isValidFeedbackPagePath,
  stripFeedbackPagePath,
} from '../../domain/feedback';
import { charLength } from '../../domain/limits';
import type {
  AdminFeedbackItem,
  FeedbackInput,
  FeedbackStatus,
  FeedbackStatusFilter,
  PageRequest,
  PageResult,
} from '../types';
import { cloneJson, type MockDb, type MockFeedbackRecord } from './records';
import {
  DAY_MS,
  fail,
  findProfile,
  iso,
  nextId,
  optionalText,
  page,
  requireActor,
  requireAdmin,
  requireOnboarded,
  type RuleResult,
} from './rules';

/**
 * submit_feedback: 계정(로그인·탈퇴 요청 거부·최초 설정 — 이용 제한 계정은 허용) → category → body → page_path
 * → app_version → 하루 10건(RATE_LIMITED feedback_24h)
 */
export function submitFeedback(db: MockDb, actorId: string | null, input: FeedbackInput, now: Date): RuleResult<string> {
  const next = cloneJson(db);
  const actor = requireActor(next, actorId);
  requireOnboarded(actor);
  if (!isFeedbackCategory(input.category)) fail('VALIDATION_FAILED', 'category');
  const body = optionalText(input.body);
  if (body === null || charLength(body) > FEEDBACK_LIMITS.bodyMax) fail('VALIDATION_FAILED', 'body');
  const pagePath = stripFeedbackPagePath(input.pagePath);
  if (pagePath !== null && !isValidFeedbackPagePath(pagePath)) fail('VALIDATION_FAILED', 'page_path');
  const appVersion = optionalText(input.appVersion);
  if (appVersion !== null && !isValidFeedbackAppVersion(appVersion)) fail('VALIDATION_FAILED', 'app_version');

  const nowMs = now.getTime();
  const recent = next.feedback.filter((item) => item.userId === actor.id && Date.parse(item.createdAt) > nowMs - DAY_MS).length;
  if (recent >= FEEDBACK_LIMITS.per24h) fail('RATE_LIMITED', 'feedback_24h');

  const id = nextId(next, 'mock-feedback');
  next.feedback.push({
    id,
    userId: actor.id,
    category: input.category,
    body,
    pagePath,
    appVersion,
    status: 'new',
    adminNote: null,
    createdAt: iso(now),
    handledAt: null,
    handledBy: null,
  });
  return { db: next, value: id };
}

function toAdminFeedbackItem(db: MockDb, record: MockFeedbackRecord): AdminFeedbackItem {
  const author = findProfile(db, record.userId);
  return {
    id: record.id,
    category: record.category,
    body: record.body,
    pagePath: record.pagePath,
    appVersion: record.appVersion,
    status: record.status,
    adminNote: record.adminNote,
    createdAt: record.createdAt,
    handledAt: record.handledAt,
    // DB와 같게: 탈퇴 요청 계정·프로필 없음은 null(이메일·사용자 id는 내보내지 않는다)
    authorNickname: author && author.status !== 'deletion_requested' ? author.nickname : null,
  };
}

/** admin_list_feedback: NOT_ADMIN → status('new'|'read'|'done'|'all') → 최신순 페이지 */
export function adminViewFeedback(
  db: MockDb,
  actorId: string | null,
  status: FeedbackStatusFilter,
  request: PageRequest,
): PageResult<AdminFeedbackItem> {
  requireAdmin(db, actorId);
  if (status !== 'all' && !isFeedbackStatus(status)) fail('VALIDATION_FAILED', 'status');
  const items = db.feedback
    .filter((item) => status === 'all' || item.status === status)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id))
    .map((item) => toAdminFeedbackItem(db, item));
  return page(items, request);
}

/** admin_update_feedback: NOT_ADMIN → status → note(≤200) → NOT_FOUND. 확인함·처리 완료면 처리 시각·처리자, 새 의견이면 지움 */
export function adminUpdateFeedback(
  db: MockDb,
  actorId: string | null,
  feedbackId: string,
  status: FeedbackStatus,
  note: string | null,
  now: Date,
): RuleResult<void> {
  const next = cloneJson(db);
  const actor = requireAdmin(next, actorId);
  if (!isFeedbackStatus(status)) fail('VALIDATION_FAILED', 'status');
  const normalized = optionalText(note);
  if (normalized !== null && charLength(normalized) > FEEDBACK_LIMITS.adminNoteMax) fail('VALIDATION_FAILED', 'note');
  const record = next.feedback.find((item) => item.id === feedbackId);
  if (!record) fail('NOT_FOUND');
  const handled = status !== 'new';
  Object.assign(record, {
    status,
    adminNote: normalized,
    handledAt: handled ? iso(now) : null,
    handledBy: handled ? actor.id : null,
  } satisfies Partial<MockFeedbackRecord>);
  return { db: next, value: undefined };
}
