import { describe, expect, it } from 'vitest';
import { DataAdapterError } from '../data/adapter';
import type { Meeting } from '../data/types';
import {
  HOST_PRAISE_TAGS,
  REVIEW_FIELD_MESSAGES,
  emptyReviewFormValues,
  formatRatingAverage,
  formatReviewDeadline,
  getReviewErrorMessage,
  mapReviewServerError,
  myMeetingReviewStatus,
  praiseSummaryText,
  reviewDeadline,
  validateReviewForm,
  type ReviewFormValues,
} from './reviews';

const GUEST = { meetingHasGame: true, isHost: false, hostExists: true };
const values = (overrides: Partial<ReviewFormValues> = {}): ReviewFormValues => ({ ...emptyReviewFormValues(), ...overrides });

describe('domain/reviews 폼 검증(서버와 같은 기준)', () => {
  it('빈 후기는 form 오류(섹션 구성에 맞는 문구), 별점 없이 난이도·한 줄 평이면 별점 오류', () => {
    expect(validateReviewForm(values(), GUEST)).toEqual({ ok: false, errors: { form: REVIEW_FIELD_MESSAGES.emptyWithGame } });
    expect(validateReviewForm(values(), { ...GUEST, isHost: true })).toMatchObject({ errors: { form: REVIEW_FIELD_MESSAGES.emptyRatingOnly } });
    expect(validateReviewForm(values(), { ...GUEST, meetingHasGame: false })).toMatchObject({ errors: { form: REVIEW_FIELD_MESSAGES.emptyTagsOnly } });
    expect(validateReviewForm(values({ comment: '재밌음' }), GUEST)).toEqual({ ok: false, errors: { gameRating: REVIEW_FIELD_MESSAGES.ratingRequired } });
    expect(validateReviewForm(values({ difficulty: 'easy', hostTags: ['punctual'] }), GUEST)).toMatchObject({
      errors: { gameRating: REVIEW_FIELD_MESSAGES.ratingRequired },
    });
    expect(validateReviewForm(values({ gameRating: 3, comment: '가'.repeat(201) }), GUEST)).toMatchObject({
      errors: { comment: REVIEW_FIELD_MESSAGES.commentTooLong },
    });
  });

  it('정규화: 앞뒤 공백 제거·빈 한 줄 평 null, 한 줄 평 없는 스포일러는 false, 없는 섹션의 값은 보내지 않는다', () => {
    expect(validateReviewForm(values({ gameRating: 4, comment: '  좋았어요  ', hasSpoiler: true, hostTags: ['clear_rules'] }), GUEST)).toEqual({
      ok: true,
      input: { gameRating: 4, difficulty: null, comment: '좋았어요', hasSpoiler: true, hostTags: ['clear_rules'] },
    });
    expect(validateReviewForm(values({ gameRating: 4, comment: '   ', hasSpoiler: true }), GUEST)).toMatchObject({
      input: { comment: null, hasSpoiler: false },
    });
    // 모임장: 태그를 보내지 않는다 / 게임 없는 모임: 게임 필드를 보내지 않는다
    expect(validateReviewForm(values({ gameRating: 5, hostTags: ['punctual'] }), { ...GUEST, isHost: true })).toMatchObject({
      input: { gameRating: 5, hostTags: [] },
    });
    expect(validateReviewForm(values({ gameRating: 5, comment: 'x', hostTags: ['punctual'] }), { ...GUEST, meetingHasGame: false })).toEqual({
      ok: true,
      input: { gameRating: null, difficulty: null, comment: null, hasSpoiler: false, hostTags: ['punctual'] },
    });
    expect(validateReviewForm(values({ hostTags: HOST_PRAISE_TAGS.map((item) => item.tag) }), GUEST)).toMatchObject({ ok: true });
  });

  it('서버 오류 매핑: VALIDATION_FAILED detail → 필드, REVIEW_NOT_ELIGIBLE detail → 이유 문구', () => {
    expect(mapReviewServerError(new DataAdapterError('VALIDATION_FAILED', { detail: 'host_tags' }), GUEST)?.field).toBe('hostTags');
    expect(mapReviewServerError(new DataAdapterError('VALIDATION_FAILED', { detail: 'empty' }), GUEST)).toEqual({
      field: 'form',
      message: REVIEW_FIELD_MESSAGES.emptyWithGame,
    });
    expect(mapReviewServerError(new DataAdapterError('NOT_FOUND'), GUEST)).toBeNull();
    expect(getReviewErrorMessage(new DataAdapterError('REVIEW_NOT_ELIGIBLE', { detail: 'absent' }))).toBe('결석 처리된 모임은 후기를 남길 수 없어요.');
    expect(getReviewErrorMessage(new DataAdapterError('REVIEW_NOT_ELIGIBLE'))).toBe('이 모임에는 지금 후기를 남길 수 없어요.');
  });
});

describe('domain/reviews 표시', () => {
  it('마감: 종료 + 14일, KST 날짜로 안내(UTC 오후 = KST 다음 날 경계)', () => {
    expect(reviewDeadline('2026-11-16T14:30:00.000Z')).toBe('2026-11-30T14:30:00.000Z');
    expect(formatReviewDeadline('2026-11-30T14:30:00.000Z')).toBe('11월 30일까지 쓸 수 있어요');
    expect(formatReviewDeadline('2026-11-30T15:30:00.000Z')).toBe('12월 1일까지 쓸 수 있어요');
  });

  it('평균 소수 1자리, 칭찬 요약(상위 2개)', () => {
    expect(formatRatingAverage(4.25)).toBe('4.3');
    expect(formatRatingAverage(4)).toBe('4.0');
    expect(formatRatingAverage(null)).toBeNull();
    expect(praiseSummaryText({ total: 12, tags: [{ tag: 'clear_rules', count: 5 }, { tag: 'punctual', count: 3 }, { tag: 'want_again', count: 1 }] })).toBe(
      '칭찬 12 · 룰 설명이 친절해요 5 · 시간 약속을 잘 지켜요 3',
    );
    expect(praiseSummaryText({ total: 0, tags: [] })).toBeNull();
    expect(praiseSummaryText(null)).toBeNull();
  });
});

describe('domain/reviews 내 모임 완료 탭 상태', () => {
  const NOW = new Date('2026-11-30T03:00:00Z');
  const base = {
    id: 'm',
    gameId: 'g',
    status: 'open',
    startAt: '2026-11-28T10:00:00Z',
    endAt: '2026-11-28T12:00:00Z',
    confirmedCount: 3,
    maxParticipants: 6,
    allowWaitlist: false,
  } as unknown as Meeting;
  const guest = { role: 'guest' as const, status: 'confirmed' as const, attendance: 'attended' as const };

  it('작성함 > 기간 안 확정·결석 아님이면 작성 가능 > 그 밖은 없음', () => {
    expect(myMeetingReviewStatus(base, guest, NOW, true)).toBe('reviewed');
    expect(myMeetingReviewStatus(base, guest, NOW, false)).toBe('can_review');
    expect(myMeetingReviewStatus(base, { ...guest, attendance: 'absent' }, NOW, false)).toBe('none');
    expect(myMeetingReviewStatus(base, { ...guest, status: 'cancelled' }, NOW, false)).toBe('none');
    expect(myMeetingReviewStatus({ ...base, endAt: '2026-11-10T12:00:00Z', startAt: '2026-11-10T10:00:00Z' }, guest, NOW, false)).toBe('none');
    expect(myMeetingReviewStatus({ ...base, status: 'cancelled' }, guest, NOW, false)).toBe('none');
    expect(myMeetingReviewStatus({ ...base, isHidden: true }, guest, NOW, false)).toBe('none');
    // 모임장은 게임이 연결된 모임만(칭찬 태그가 없으므로)
    const host = { role: 'host' as const, status: 'confirmed' as const, attendance: 'unknown' as const };
    expect(myMeetingReviewStatus(base, host, NOW, false)).toBe('can_review');
    expect(myMeetingReviewStatus({ ...base, gameId: null }, host, NOW, false)).toBe('none');
  });
});
