import { describe, expect, it } from 'vitest';
import { EXTERNAL_URL_MAX_LENGTH, safeExternalUrl } from './externalUrl';
import { FEEDBACK_URL_INVALID_MESSAGE, FEEDBACK_URL_MAX_LENGTH, parseFeedbackUrl } from './feedbackUrl';

describe('lib/feedbackUrl (VITE_FEEDBACK_URL)', () => {
  it('없거나 공백뿐이면 unset(링크 없음)', () => {
    expect(parseFeedbackUrl(undefined)).toEqual({ status: 'unset' });
    expect(parseFeedbackUrl(null)).toEqual({ status: 'unset' });
    expect(parseFeedbackUrl('')).toEqual({ status: 'unset' });
    expect(parseFeedbackUrl('   ')).toEqual({ status: 'unset' });
  });

  it('https 주소는 앞뒤 공백을 지우고 정규화한 주소로', () => {
    expect(parseFeedbackUrl(' https://forms.example/hanpan-beta?usp=share ')).toEqual({
      status: 'ok',
      url: 'https://forms.example/hanpan-beta?usp=share',
    });
    expect(parseFeedbackUrl('https://FORMS.example')).toEqual({ status: 'ok', url: 'https://forms.example/' });
  });

  it('https가 아니거나 위험한 주소는 invalid: javascript:·data:·http:·//·사용자 정보·가운데 공백·제어 문자·500자 초과', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://forms.example/a',
      '//forms.example/a',
      'forms.example/a',
      'https://user:pass@forms.example/a',
      'https://forms.example/a b',
      'https://forms.example/a\tb',
      'https://forms.example/a\nb',
      `https://forms.example/${'a'.repeat(500)}`,
      'https://',
    ]) {
      expect(parseFeedbackUrl(bad), bad).toEqual({ status: 'invalid' });
    }
  });

  it('외부 링크 규칙(safeExternalUrl)과 결과가 같다 — 가운데 공백이 없는 입력에서 통과 여부·정규화 주소가 일치', () => {
    expect(FEEDBACK_URL_MAX_LENGTH).toBe(EXTERNAL_URL_MAX_LENGTH);
    for (const input of [
      'https://forms.example/hanpan-beta',
      ' https://Forms.Example:8443/a?b=1#c ',
      'HTTPS://forms.example',
      'https://forms.example/한글',
      'https://user@forms.example/',
      'https://:pass@forms.example/',
      'http://forms.example',
      'javascript:alert(1)',
      'https:forms.example',
      'https:///path',
      `https://forms.example/${'a'.repeat(EXTERNAL_URL_MAX_LENGTH - 'https://forms.example/'.length)}`,
      `https://forms.example/${'a'.repeat(EXTERNAL_URL_MAX_LENGTH)}`,
    ]) {
      const result = parseFeedbackUrl(input);
      expect(result.status === 'ok' ? result.url : null, input).toBe(safeExternalUrl(input));
    }
  });

  it('빌드 실패·경고 문구에는 입력값이 없다', () => {
    expect(FEEDBACK_URL_INVALID_MESSAGE).toContain('VITE_FEEDBACK_URL');
    expect(FEEDBACK_URL_INVALID_MESSAGE).not.toMatch(/javascript|forms\.example/);
  });
});
