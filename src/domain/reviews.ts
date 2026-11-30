import { getErrorCode, isDataAdapterError } from '../data/adapter';
import type {
  HostPraise,
  HostPraiseTag,
  Meeting,
  MyParticipation,
  ReviewDifficulty,
  ReviewIneligibleReason,
  ReviewInput,
} from '../data/types';
import { getKstParts } from '../lib/date';
import { getErrorMessage } from './errorMessages';
import { charLength } from './limits';
import { getMeetingPhase } from './meetingPhase';

/**
 * 모임 후기 규칙(서버 upsert_meeting_review와 같은 규칙 — docs/DB_SCHEMA.md §2.6·§9.19).
 * 후기 한 건 = (a) 게임·시나리오 평가(공개: 별점·난이도·한 줄 평·스포일러 표시) + (b) 모임장 칭찬 태그(긍정만, 익명 집계).
 * 사람에게 숫자 평점을 매기지 않는다(보복 평점·명예훼손·신규 모임장 진입 장벽 — docs/SECURITY.md §3.2).
 * 서버가 같은 규칙을 다시 검사한다. 클라이언트 검증은 빠른 안내용이다.
 */

export const REVIEW_LIMITS = {
  /** 모임 종료 후 작성·수정·삭제할 수 있는 기간(일) */
  windowDays: 14,
  ratingMin: 1,
  ratingMax: 5,
  commentMax: 200,
  hostTagsMax: 6,
  /** 관리자 숨김 사유 */
  hiddenReasonMax: 200,
} as const;

/**
 * 모임장 칭찬 태그 허용 목록(코드 → 화면 문구). 순서·문구가 DB `_review_host_tags()`와 같아야 한다
 * (supabase/tests/reviews.test.ts가 비교한다). 긍정 태그만 둔다 — 불편했던 점은 신고로 알린다.
 */
export const HOST_PRAISE_TAGS: readonly { tag: HostPraiseTag; label: string }[] = [
  { tag: 'punctual', label: '시간 약속을 잘 지켜요' },
  { tag: 'clear_rules', label: '룰 설명이 친절해요' },
  { tag: 'good_vibes', label: '분위기를 잘 이끌어요' },
  { tag: 'clear_notice', label: '공지가 명확해요' },
  { tag: 'newbie_friendly', label: '초보도 편하게 챙겨줘요' },
  { tag: 'want_again', label: '또 같이 하고 싶어요' },
];

export const HOST_PRAISE_TAG_LABEL: Readonly<Record<HostPraiseTag, string>> = Object.fromEntries(
  HOST_PRAISE_TAGS.map((item) => [item.tag, item.label]),
) as Record<HostPraiseTag, string>;

export const REVIEW_DIFFICULTIES: readonly ReviewDifficulty[] = ['easy', 'normal', 'hard'];

export const REVIEW_DIFFICULTY_LABEL: Readonly<Record<ReviewDifficulty, string>> = {
  easy: '쉬움',
  normal: '보통',
  hard: '어려움',
};

export function isHostPraiseTag(value: unknown): value is HostPraiseTag {
  return typeof value === 'string' && HOST_PRAISE_TAGS.some((item) => item.tag === value);
}

export function isReviewDifficulty(value: unknown): value is ReviewDifficulty {
  return typeof value === 'string' && (REVIEW_DIFFICULTIES as readonly string[]).includes(value);
}

/** 후기 대화상자의 신고 안내(운영자만 확인) */
export const REVIEW_REPORT_HINT = '불편했던 점은 신고로 알려 주세요(운영자만 확인)';

export const REVIEW_SAVED_MESSAGE = '후기를 남겼어요';
export const REVIEW_DELETED_MESSAGE = '후기를 삭제했어요';

/** 스토리형 게임을 이미 플레이한 사용자에게(모임 상세) */
export const STORY_PLAYED_NOTICE = '이미 플레이한 스토리 게임이에요. 같은 시나리오라면 내용이 겹칠 수 있어요.';

/** 작성·수정 마감: 모임 종료 + 14일(ISO, UTC) */
export function reviewDeadline(endAt: string): string {
  return new Date(Date.parse(endAt) + REVIEW_LIMITS.windowDays * 24 * 60 * 60 * 1000).toISOString();
}

/** '11월 30일까지 쓸 수 있어요' (마감 시각의 KST 날짜) */
export function formatReviewDeadline(deadline: string): string {
  const { month, day } = getKstParts(deadline);
  return `${month}월 ${day}일까지 쓸 수 있어요`;
}

/** 후기를 쓸 수 없는 이유 → 짧은 안내(상세 CTA의 안내 문구) */
export const REVIEW_INELIGIBLE_MESSAGE: Readonly<Record<ReviewIneligibleReason, string>> = {
  account_deletion_requested: '탈퇴 요청된 계정은 후기를 남길 수 없어요.',
  account_restricted: '이용이 제한된 계정은 후기를 남길 수 없어요.',
  profile_incomplete: '닉네임 설정과 약관 동의를 마친 뒤 후기를 남길 수 있어요.',
  cancelled: '취소된 모임은 후기를 남길 수 없어요.',
  hidden: '운영 정책에 따라 숨김 처리된 모임이라 후기를 남길 수 없어요.',
  not_participant: '참가가 확정된 사람만 후기를 남길 수 있어요.',
  not_ended: '모임이 끝나면 후기를 남길 수 있어요.',
  window_closed: '후기는 모임이 끝나고 14일 안에만 쓸 수 있어요.',
  absent: '결석 처리된 모임은 후기를 남길 수 없어요.',
};

/** '4.3' — 소수 1자리. 없으면 null */
export function formatRatingAverage(average: number | null): string | null {
  return average === null ? null : average.toFixed(1);
}

/** '★ 4.3 (12)' 대신 화면 문구용: 평점이 없으면 null */
export function ratingShortLabel(summary: { average: number | null; count: number } | null | undefined): string | null {
  if (!summary || summary.count === 0 || summary.average === null) return null;
  return `${formatRatingAverage(summary.average)} (${summary.count})`;
}

/** 칭찬 상위 n개(많은 순 — 서버 정렬 그대로) */
export function topPraiseTags(praise: HostPraise | null | undefined, count = 2): { tag: HostPraiseTag; label: string; count: number }[] {
  if (!praise) return [];
  return praise.tags.slice(0, count).map((item) => ({ ...item, label: HOST_PRAISE_TAG_LABEL[item.tag] }));
}

/** 모임장 줄 칭찬 요약: '칭찬 12 · 룰 설명이 친절해요 5' (칭찬이 없으면 null) */
export function praiseSummaryText(praise: HostPraise | null | undefined, top = 2): string | null {
  if (!praise || praise.total === 0) return null;
  const tags = topPraiseTags(praise, top).map((item) => `${item.label} ${item.count}`);
  return [`칭찬 ${praise.total}`, ...tags].join(' · ');
}

/* ------------------------------------------------------------------ */
/* 후기 폼 검증                                                          */
/* ------------------------------------------------------------------ */

export interface ReviewFormValues {
  /** 0이면 선택 안 함 */
  gameRating: number;
  difficulty: ReviewDifficulty | null;
  comment: string;
  hasSpoiler: boolean;
  hostTags: HostPraiseTag[];
}

export type ReviewFormField = 'gameRating' | 'difficulty' | 'comment' | 'hostTags' | 'form';
export type ReviewFormErrors = Partial<Record<ReviewFormField, string>>;

export interface ReviewFormContext {
  /** 모임에 게임이 연결돼 있는지(없으면 게임 평가 섹션이 없다) */
  meetingHasGame: boolean;
  /** 작성자가 모임장인지(모임장은 칭찬 태그 섹션이 없다) */
  isHost: boolean;
  /** 모임장 계정이 남아 있는지(탈퇴한 모임장은 칭찬할 수 없다) */
  hostExists: boolean;
}

export const REVIEW_FIELD_MESSAGES = {
  ratingRequired: '난이도나 한 줄 평을 남기려면 별점을 골라 주세요.',
  ratingRange: '별점은 1점부터 5점까지 고를 수 있어요.',
  commentTooLong: `한 줄 평은 ${REVIEW_LIMITS.commentMax}자까지 쓸 수 있어요.`,
  hostTags: '칭찬 태그를 다시 확인해 주세요.',
  emptyWithGame: '별점이나 칭찬 태그 중 하나 이상 남겨 주세요.',
  emptyRatingOnly: '별점을 골라 주세요.',
  emptyTagsOnly: '칭찬 태그를 하나 이상 골라 주세요.',
} as const;

export const REVIEW_FIELD_ORDER: readonly ReviewFormField[] = ['gameRating', 'difficulty', 'comment', 'hostTags', 'form'];

export function emptyReviewFormValues(): ReviewFormValues {
  return { gameRating: 0, difficulty: null, comment: '', hasSpoiler: false, hostTags: [] };
}

export function reviewToFormValues(review: {
  gameRating: number | null;
  difficulty: ReviewDifficulty | null;
  comment: string | null;
  hasSpoiler: boolean;
  hostTags: readonly HostPraiseTag[];
}): ReviewFormValues {
  return {
    gameRating: review.gameRating ?? 0,
    difficulty: review.difficulty,
    comment: review.comment ?? '',
    hasSpoiler: review.hasSpoiler,
    hostTags: [...review.hostTags],
  };
}

function emptyMessage(context: ReviewFormContext): string {
  const tagsAvailable = !context.isHost && context.hostExists;
  if (context.meetingHasGame && tagsAvailable) return REVIEW_FIELD_MESSAGES.emptyWithGame;
  if (context.meetingHasGame) return REVIEW_FIELD_MESSAGES.emptyRatingOnly;
  return REVIEW_FIELD_MESSAGES.emptyTagsOnly;
}

export type ReviewFormResult = { ok: true; input: ReviewInput } | { ok: false; errors: ReviewFormErrors };

/**
 * 폼 값 → 서버 입력. 섹션이 없는 값(게임 없는 모임의 게임 필드, 모임장의 칭찬 태그)은 보내지 않는다(null/빈 배열).
 * 빈 후기(별점·태그 모두 없음)는 'form' 오류. 서버 오류 detail과 같은 기준이다.
 */
export function validateReviewForm(values: ReviewFormValues, context: ReviewFormContext): ReviewFormResult {
  const errors: ReviewFormErrors = {};
  const tagsAvailable = !context.isHost && context.hostExists;
  const comment = context.meetingHasGame ? values.comment.trim() : '';
  const rating = context.meetingHasGame && values.gameRating > 0 ? values.gameRating : null;
  const difficulty = context.meetingHasGame ? values.difficulty : null;
  const hostTags = tagsAvailable ? [...new Set(values.hostTags)].filter(isHostPraiseTag) : [];

  if (rating !== null && (!Number.isInteger(rating) || rating < REVIEW_LIMITS.ratingMin || rating > REVIEW_LIMITS.ratingMax)) {
    errors.gameRating = REVIEW_FIELD_MESSAGES.ratingRange;
  } else if (rating === null && (difficulty !== null || comment !== '')) {
    errors.gameRating = REVIEW_FIELD_MESSAGES.ratingRequired;
  }
  if (charLength(comment) > REVIEW_LIMITS.commentMax) errors.comment = REVIEW_FIELD_MESSAGES.commentTooLong;
  if (hostTags.length > REVIEW_LIMITS.hostTagsMax) errors.hostTags = REVIEW_FIELD_MESSAGES.hostTags;
  if (rating === null && hostTags.length === 0 && !errors.gameRating) errors.form = emptyMessage(context);

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    input: {
      gameRating: rating,
      difficulty,
      comment: comment === '' ? null : comment,
      hasSpoiler: comment !== '' && values.hasSpoiler,
      hostTags,
    },
  };
}

export function firstReviewErrorField(errors: ReviewFormErrors): ReviewFormField | null {
  return REVIEW_FIELD_ORDER.find((field) => errors[field]) ?? null;
}

/** 서버 오류(VALIDATION_FAILED detail) → 폼 필드 오류. 연결할 수 없으면 null(폼 오류로) */
export function mapReviewServerError(error: unknown, context: ReviewFormContext): { field: ReviewFormField; message: string } | null {
  if (getErrorCode(error) !== 'VALIDATION_FAILED' || !isDataAdapterError(error)) return null;
  switch (error.detail) {
    case 'game_rating':
      return { field: 'gameRating', message: REVIEW_FIELD_MESSAGES.ratingRequired };
    case 'difficulty':
      return { field: 'difficulty', message: '난이도를 다시 골라 주세요.' };
    case 'comment':
      return { field: 'comment', message: REVIEW_FIELD_MESSAGES.commentTooLong };
    case 'host_tags':
      return { field: 'hostTags', message: REVIEW_FIELD_MESSAGES.hostTags };
    case 'empty':
      return { field: 'form', message: emptyMessage(context) };
    default:
      return null;
  }
}

/** 후기 저장·삭제 오류 → 문구 */
export function getReviewErrorMessage(error: unknown): string {
  if (getErrorCode(error) === 'REVIEW_NOT_ELIGIBLE' && isDataAdapterError(error) && error.detail) {
    const message = REVIEW_INELIGIBLE_MESSAGE[error.detail as ReviewIneligibleReason];
    if (message) return message;
  }
  if (getErrorCode(error) === 'NOT_FOUND') return '모임이나 후기를 찾을 수 없어요. 새로고침해 주세요.';
  return getErrorMessage(error);
}

/* ------------------------------------------------------------------ */
/* 내 모임 '완료' 탭: 후기 상태(서버 자격 규칙을 내 참가 기록으로 미리 계산 — 서버가 다시 검사한다)  */
/* ------------------------------------------------------------------ */

export type MyMeetingReviewStatus = 'reviewed' | 'can_review' | 'none';

/**
 * - reviewed: 이미 후기를 남김
 * - can_review: 확정 참가(모임장 포함)·결석 아님·종료 후 14일 안·취소/숨김 아님. 모임장은 게임이 연결된 모임만(칭찬 태그를 남길 수 없으므로)
 * - none: 그 밖(배지·링크 없음). 계정 상태(이용 제한 등)는 화면이 따로 본다
 */
export function myMeetingReviewStatus(
  meeting: Meeting,
  participation: Pick<MyParticipation, 'role' | 'status' | 'attendance'> | null,
  now: Date,
  reviewed: boolean,
): MyMeetingReviewStatus {
  if (reviewed) return 'reviewed';
  if (meeting.isHidden || getMeetingPhase(meeting, now) !== 'finished') return 'none';
  const isHost = participation?.role === 'host';
  if (!participation || participation.status !== 'confirmed' || participation.attendance === 'absent') return 'none';
  if (isHost && !meeting.gameId) return 'none';
  if (now.getTime() > Date.parse(reviewDeadline(meeting.endAt))) return 'none';
  return 'can_review';
}
