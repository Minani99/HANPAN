import { describe, expect, it } from 'vitest';
import { DataAdapterError } from '../data/adapter';
import { RATE_LIMIT_MESSAGES } from './errorMessages';
import {
  FEEDBACK_CATEGORY_LABEL,
  FEEDBACK_FIELD_MESSAGES,
  FEEDBACK_LIMITS,
  FEEDBACK_RATE_LIMIT_MESSAGE,
  FEEDBACK_STATUS_LABEL,
  getFeedbackErrorMessage,
  isValidFeedbackAppVersion,
  stripFeedbackPagePath,
  toFeedbackAppVersion,
  toFeedbackPagePath,
  validateFeedbackForm,
} from './feedback';

describe('domain/feedback', () => {
  it('종류·상태 문구와 한도(서버 submit_feedback·admin_update_feedback과 같은 값)', () => {
    expect(FEEDBACK_CATEGORY_LABEL).toEqual({ bug: '버그·불편', idea: '바라는 기능', other: '그 밖' });
    expect(FEEDBACK_STATUS_LABEL).toEqual({ new: '새 의견', read: '확인함', done: '처리 완료' });
    expect(FEEDBACK_LIMITS).toEqual({ bodyMax: 1000, per24h: 10, pagePathMax: 200, appVersionMax: 40, adminNoteMax: 200 });
  });

  it('validateFeedbackForm: 종류 필수, 내용 필수(앞뒤 공백 제거 후 1~1000자)', () => {
    expect(validateFeedbackForm({ category: '', body: '내용' })).toEqual({ ok: false, errors: { category: FEEDBACK_FIELD_MESSAGES.category } });
    expect(validateFeedbackForm({ category: 'bug', body: '   ' })).toEqual({ ok: false, errors: { body: FEEDBACK_FIELD_MESSAGES.bodyRequired } });
    expect(validateFeedbackForm({ category: 'bug', body: '가'.repeat(1001) })).toEqual({
      ok: false,
      errors: { body: FEEDBACK_FIELD_MESSAGES.bodyTooLong },
    });
    expect(validateFeedbackForm({ category: 'idea', body: `  ${'가'.repeat(1000)}  ` })).toEqual({
      ok: true,
      category: 'idea',
      body: '가'.repeat(1000),
    });
    expect(validateFeedbackForm({ category: 'other', body: ' 첫 줄\n둘째 줄 ' })).toEqual({ ok: true, category: 'other', body: '첫 줄\n둘째 줄' });
  });

  it('보낸 화면 경로: 쿼리·해시를 떼고, 저장할 수 없는 값은 null(의견 보내기가 경로 때문에 실패하지 않게)', () => {
    expect(stripFeedbackPagePath('/meetings/abc?from=share#top')).toBe('/meetings/abc');
    expect(stripFeedbackPagePath('?only=query')).toBeNull();
    expect(stripFeedbackPagePath(null)).toBeNull();
    expect(toFeedbackPagePath('/meetings/abc?x=1')).toBe('/meetings/abc');
    expect(toFeedbackPagePath('/')).toBe('/');
    expect(toFeedbackPagePath(`/${'a'.repeat(200)}`)).toBeNull();
    expect(toFeedbackPagePath('/has space')).toBeNull();
    expect(toFeedbackPagePath('relative/path')).toBeNull();
    expect(toFeedbackPagePath('')).toBeNull();
  });

  it('앱 버전: 표시용 라벨이 아니라 짧은 값("0.9.0 abc1234"), 형식이 틀리면 null', () => {
    expect(toFeedbackAppVersion('0.9.0', 'abc1234')).toBe('0.9.0 abc1234');
    expect(toFeedbackAppVersion('0.9.0', 'local')).toBe('0.9.0 local');
    expect(toFeedbackAppVersion('0.9.0', 'x'.repeat(40))).toBeNull();
    expect(toFeedbackAppVersion('0.9.0', '<script>')).toBeNull();
    expect(isValidFeedbackAppVersion('HANPAN 베타 0.9.0 · 빌드 local')).toBe(false);
    expect(isValidFeedbackAppVersion(' 0.9.0')).toBe(false);
    expect(isValidFeedbackAppVersion('')).toBe(false);
  });

  it('오류 문구: 하루 한도는 따로, 그 밖은 공통 문구', () => {
    expect(getFeedbackErrorMessage(new DataAdapterError('RATE_LIMITED', { detail: 'feedback_24h' }))).toBe(
      '의견은 하루 10건까지 보낼 수 있어요.',
    );
    expect(FEEDBACK_RATE_LIMIT_MESSAGE).toBe(RATE_LIMIT_MESSAGES.feedback_24h);
    expect(getFeedbackErrorMessage(new DataAdapterError('VALIDATION_FAILED', { detail: 'body' }))).toBe(FEEDBACK_FIELD_MESSAGES.bodyRequired);
    expect(getFeedbackErrorMessage(new DataAdapterError('VALIDATION_FAILED', { detail: 'page_path' }))).toBe('입력한 내용을 다시 확인해 주세요.');
    expect(getFeedbackErrorMessage(new DataAdapterError('NETWORK_ERROR'))).toBe('연결이 불안정해요. 잠시 후 다시 시도해 주세요.');
    expect(getFeedbackErrorMessage(new Error('internal'))).toBe('문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
  });
});
