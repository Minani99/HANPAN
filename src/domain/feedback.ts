import { getErrorCode, isDataAdapterError } from '../data/adapter';
import type { FeedbackCategory, FeedbackStatus } from '../data/types';
import { getErrorMessage } from './errorMessages';
import { charLength } from './limits';

/**
 * 앱 안 의견 보내기(베타 테스트 — 마이그레이션 13, docs/DB_SCHEMA.md §2.7·§9.23·§9.24).
 * 한도·검증은 서버 submit_feedback·admin_update_feedback과 같은 규칙이다(supabase/tests/feedback.test.ts가 비교).
 * 서버가 같은 규칙을 다시 검사한다. 클라이언트 검증은 빠른 안내용이다.
 */

export const FEEDBACK_LIMITS = {
  /** 내용 최대 글자 수(앞뒤 공백 제거 후 1~1000자) */
  bodyMax: 1000,
  /** 롤링 24시간 의견 수 */
  per24h: 10,
  /** 보낸 화면 경로 최대 글자 수 */
  pagePathMax: 200,
  /** 앱 버전 최대 글자 수 */
  appVersionMax: 40,
  /** 관리자 메모 최대 글자 수 */
  adminNoteMax: 200,
} as const;

export const FEEDBACK_CATEGORIES: readonly FeedbackCategory[] = ['bug', 'idea', 'other'];

export const FEEDBACK_CATEGORY_LABEL: Readonly<Record<FeedbackCategory, string>> = {
  bug: '버그·불편',
  idea: '바라는 기능',
  other: '그 밖',
};

export const FEEDBACK_STATUSES: readonly FeedbackStatus[] = ['new', 'read', 'done'];

export const FEEDBACK_STATUS_LABEL: Readonly<Record<FeedbackStatus, string>> = {
  new: '새 의견',
  read: '확인함',
  done: '처리 완료',
};

export function isFeedbackCategory(value: unknown): value is FeedbackCategory {
  return typeof value === 'string' && (FEEDBACK_CATEGORIES as readonly string[]).includes(value);
}

export function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return typeof value === 'string' && (FEEDBACK_STATUSES as readonly string[]).includes(value);
}

export const FEEDBACK_DIALOG_TITLE = '의견 보내기';
export const FEEDBACK_NOTICE = '보낸 화면과 앱 버전이 함께 저장돼요. 전화번호 같은 개인정보는 적지 말아 주세요.';
export const FEEDBACK_SUCCESS_MESSAGE = '의견을 보냈어요. 고마워요!';
export const FEEDBACK_RATE_LIMIT_MESSAGE = `의견은 하루 ${FEEDBACK_LIMITS.per24h}건까지 보낼 수 있어요.`;

export const FEEDBACK_FIELD_MESSAGES = {
  category: '의견 종류를 골라 주세요.',
  bodyRequired: '내용을 적어 주세요.',
  bodyTooLong: `내용은 ${FEEDBACK_LIMITS.bodyMax}자까지 쓸 수 있어요.`,
} as const;

/* ------------------------------------------------------------------ */
/* 보낸 화면 경로·앱 버전 (서버 submit_feedback과 같은 규칙)               */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line no-control-regex
const PATH_FORBIDDEN = /[\s\u0000-\u001f\u007f]/;
const APP_VERSION_PATTERN = /^[A-Za-z0-9.· -]+$/;

/** 서버와 같게: 첫 '?' 또는 '#'부터 끝까지 지우고 앞뒤 공백 제거, 빈 값은 null(경로만 남긴다) */
export function stripFeedbackPagePath(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const path = value.replace(/[?#][\s\S]*$/, '').trim();
  return path === '' ? null : path;
}

/** 저장할 수 있는 경로인지('/'로 시작, 200자 이하, 공백·제어 문자·'?'·'#' 없음) */
export function isValidFeedbackPagePath(path: string): boolean {
  return (
    path.startsWith('/') &&
    charLength(path) <= FEEDBACK_LIMITS.pagePathMax &&
    !PATH_FORBIDDEN.test(path) &&
    !path.includes('?') &&
    !path.includes('#')
  );
}

/**
 * 대화상자를 연 화면의 경로 → 보낼 값. 쿼리·해시를 떼고, 저장할 수 없는 값(너무 긴 경로 등)이면 null로 보낸다 —
 * 경로 때문에 의견 보내기가 실패하지 않게 한다(서버는 같은 규칙으로 다시 검사한다).
 */
export function toFeedbackPagePath(pathname: string | null | undefined): string | null {
  const path = stripFeedbackPagePath(pathname);
  return path !== null && isValidFeedbackPagePath(path) ? path : null;
}

/** 저장할 수 있는 앱 버전인지(40자 이하, 영문·숫자·'.'·'-'·공백·'·'만, 앞뒤 공백 없음) */
export function isValidFeedbackAppVersion(value: string): boolean {
  return (
    value !== '' &&
    value === value.trim() &&
    charLength(value) <= FEEDBACK_LIMITS.appVersionMax &&
    APP_VERSION_PATTERN.test(value)
  );
}

/**
 * 앱 버전·빌드(src/lib/appInfo.ts의 APP_VERSION·APP_COMMIT) → 보낼 값(예: '0.9.0 abc1234').
 * 화면 표시용 APP_VERSION_LABEL('HANPAN 베타 …')이 아니라 짧은 값을 보낸다. 형식이 맞지 않으면 null
 */
export function toFeedbackAppVersion(version: string, commit: string): string | null {
  const value = `${version} ${commit}`.trim();
  return isValidFeedbackAppVersion(value) ? value : null;
}

/* ------------------------------------------------------------------ */
/* 대화상자 폼                                                           */
/* ------------------------------------------------------------------ */

export interface FeedbackFormValues {
  category: FeedbackCategory | '';
  body: string;
}

export type FeedbackFormErrors = Partial<Record<keyof FeedbackFormValues, string>>;

export type FeedbackFormResult =
  | { ok: true; category: FeedbackCategory; body: string }
  | { ok: false; errors: FeedbackFormErrors };

/** 종류 필수, 내용 필수(앞뒤 공백 제거 후 1~1000자) — 서버 submit_feedback과 같은 규칙 */
export function validateFeedbackForm(values: FeedbackFormValues): FeedbackFormResult {
  const errors: FeedbackFormErrors = {};
  const body = values.body.trim();
  if (!isFeedbackCategory(values.category)) errors.category = FEEDBACK_FIELD_MESSAGES.category;
  if (body === '') errors.body = FEEDBACK_FIELD_MESSAGES.bodyRequired;
  else if (charLength(body) > FEEDBACK_LIMITS.bodyMax) errors.body = FEEDBACK_FIELD_MESSAGES.bodyTooLong;
  if (!isFeedbackCategory(values.category) || errors.body) return { ok: false, errors };
  return { ok: true, category: values.category, body };
}

/** 의견 보내기 오류 → 대화상자 안 문구. 하루 한도만 따로 안내하고 그 밖은 공통 문구 */
export function getFeedbackErrorMessage(error: unknown): string {
  const code = getErrorCode(error);
  if (code === 'RATE_LIMITED') return FEEDBACK_RATE_LIMIT_MESSAGE;
  if (code === 'VALIDATION_FAILED' && isDataAdapterError(error)) {
    if (error.detail === 'body') return FEEDBACK_FIELD_MESSAGES.bodyRequired;
    if (error.detail === 'category') return FEEDBACK_FIELD_MESSAGES.category;
  }
  return getErrorMessage(error);
}
