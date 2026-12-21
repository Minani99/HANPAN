import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { __setMockFailure, createMockAdapter } from '../../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../../data/mock/seed';
import type { ErrorCode } from '../../data/types';
import {
  FEEDBACK_FIELD_MESSAGES,
  FEEDBACK_NOTICE,
  FEEDBACK_RATE_LIMIT_MESSAGE,
  FEEDBACK_SUCCESS_MESSAGE,
  toFeedbackAppVersion,
} from '../../domain/feedback';
import { APP_COMMIT, APP_VERSION } from '../../lib/appInfo';
import { renderRoutes } from '../../test/renderWithProviders';
import { FEEDBACK_COMMUNITY_LINK_LABEL, FeedbackDialog } from './FeedbackDialog';

afterEach(() => {
  __setMockFailure(null);
});

function renderDialog({ path = '/meetings/seed-meeting-01', onClose = vi.fn() }: { path?: string; onClose?: () => void } = {}) {
  const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId: DEV_ACCOUNT_IDS.userB });
  renderRoutes([{ path: '*', element: <FeedbackDialog open onClose={onClose} /> }], { adapter, initialEntries: [path] });
  return { adapter, onClose, dialog: screen.getByRole('dialog', { name: '의견 보내기' }) };
}

describe('FeedbackDialog', () => {
  it('종류 라디오 3개 + 개인정보 안내 + 보내기·취소. 종류를 고르지 않으면 요청하지 않고 첫 라디오로 포커스', async () => {
    const user = userEvent.setup();
    const { adapter, dialog } = renderDialog();
    const submit = vi.spyOn(adapter, 'submitFeedback');
    expect(within(dialog).getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual([
      '버그·불편',
      '바라는 기능',
      '그 밖',
    ]);
    expect(dialog).toHaveAccessibleDescription(FEEDBACK_NOTICE);
    expect(FEEDBACK_NOTICE).toBe('보낸 화면과 앱 버전이 함께 저장돼요. 전화번호 같은 개인정보는 적지 말아 주세요.');
    expect(within(dialog).getByRole('button', { name: '취소' })).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '버튼이 안 눌려요');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(dialog).toHaveTextContent(FEEDBACK_FIELD_MESSAGES.category);
    expect(within(dialog).getByRole('radio', { name: '버그·불편' })).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByText(FEEDBACK_SUCCESS_MESSAGE)).not.toBeInTheDocument();
  });

  it('내용은 필수(공백만이면 안 됨), 1000자 제한, 글자 수 표시', async () => {
    const user = userEvent.setup();
    const { adapter, dialog } = renderDialog();
    const submit = vi.spyOn(adapter, 'submitFeedback');
    const body = within(dialog).getByLabelText('내용 (필수)');
    expect(body).toBeRequired();
    expect(body).toHaveAttribute('maxLength', '1000');
    expect(body).toHaveAccessibleDescription('0/1000자');
    await user.click(within(dialog).getByRole('radio', { name: '바라는 기능' }));
    await user.type(body, '   ');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(dialog).toHaveTextContent(FEEDBACK_FIELD_MESSAGES.bodyRequired);
    expect(body).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
    await user.type(body, '알림이 있으면 좋겠어요');
    expect(within(dialog).getByText('12/1000자')).toBeInTheDocument();
  });

  it('성공하면 "의견을 보냈어요. 고마워요!" 토스트 + 닫힘. 내용은 앞뒤 공백 제거, 화면 경로는 쿼리·해시 없이, 앱 버전은 짧은 값', async () => {
    const user = userEvent.setup();
    const { adapter, onClose, dialog } = renderDialog({ path: '/meetings/seed-meeting-01?from=share#top' });
    const submit = vi.spyOn(adapter, 'submitFeedback');
    await user.click(within(dialog).getByRole('radio', { name: '버그·불편' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '  지도 버튼이 두 번 눌려요{Enter}휴대폰에서요  ');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const appVersion = toFeedbackAppVersion(APP_VERSION, APP_COMMIT);
    expect(appVersion).toMatch(/^\d+\.\d+\.\d+ local$/);
    expect(submit).toHaveBeenCalledWith({
      category: 'bug',
      body: '지도 버튼이 두 번 눌려요\n휴대폰에서요',
      pagePath: '/meetings/seed-meeting-01',
      appVersion,
    });
    expect(screen.getByRole('status')).toHaveTextContent(FEEDBACK_SUCCESS_MESSAGE);
    const saved = adapter.snapshot().feedback.find((item) => item.userId === DEV_ACCOUNT_IDS.userB);
    expect(saved).toMatchObject({ category: 'bug', pagePath: '/meetings/seed-meeting-01', appVersion, status: 'new' });
  });

  it('보내는 동안 "보내기"는 busy, 취소는 막힌다', async () => {
    const user = userEvent.setup();
    const { adapter, dialog } = renderDialog();
    let resolve: (id: string) => void = () => {};
    vi.spyOn(adapter, 'submitFeedback').mockImplementation(() => new Promise<string>((done) => (resolve = done)));
    await user.click(within(dialog).getByRole('radio', { name: '그 밖' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '고마워요');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    const busy = within(dialog).getByTestId('feedback-submit');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    expect(busy).toHaveTextContent('보내는 중…');
    expect(within(dialog).getByRole('button', { name: '취소' })).toBeDisabled();
    resolve('mock-feedback-1');
    expect(await screen.findByText(FEEDBACK_SUCCESS_MESSAGE)).toBeInTheDocument();
  });

  it.each<[ErrorCode, string | undefined, string]>([
    ['RATE_LIMITED', 'feedback_24h', FEEDBACK_RATE_LIMIT_MESSAGE],
    ['NETWORK_ERROR', undefined, '연결이 불안정해요. 잠시 후 다시 시도해 주세요.'],
    ['ACCOUNT_DELETION_REQUESTED', undefined, '탈퇴 요청된 계정이에요.'],
    ['UNKNOWN', undefined, '문제가 생겼어요. 잠시 후 다시 시도해 주세요.'],
  ])('오류 %s → 대화상자 안 role=alert, 입력 유지, 토스트 없음', async (code, detail, message) => {
    const user = userEvent.setup();
    const { onClose, dialog } = renderDialog();
    __setMockFailure({ methods: ['submitFeedback'], times: 1, code, ...(detail ? { detail } : {}) });
    await user.click(within(dialog).getByRole('radio', { name: '버그·불편' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '목록이 비어 보여요');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText('내용 (필수)')).toHaveValue('목록이 비어 보여요');
    expect(within(dialog).getByRole('radio', { name: '버그·불편' })).toBeChecked();
    expect(screen.queryByText(FEEDBACK_SUCCESS_MESSAGE)).not.toBeInTheDocument();
  });

  it('하루 10건 한도: 11번째는 한도 안내(mock 규칙 — 서버 submit_feedback과 같다)', async () => {
    const user = userEvent.setup();
    const { adapter, dialog } = renderDialog();
    for (let index = 0; index < 10; index += 1) {
      await adapter.submitFeedback({ category: 'other', body: `의견 ${index + 1}`, pagePath: '/', appVersion: null });
    }
    await user.click(within(dialog).getByRole('radio', { name: '그 밖' }));
    await user.type(within(dialog).getByLabelText('내용 (필수)'), '열한 번째');
    await user.click(within(dialog).getByRole('button', { name: '보내기' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('의견은 하루 10건까지 보낼 수 있어요.');
  });

  it('취소를 누르면 닫는다(요청 없음)', async () => {
    const user = userEvent.setup();
    const { adapter, onClose, dialog } = renderDialog();
    const submit = vi.spyOn(adapter, 'submitFeedback');
    await user.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(onClose).toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });

  it('VITE_FEEDBACK_URL이 있으면 내용 아래 "다른 테스터와 이야기하기(외부)"(새 창), 없거나 https가 아니면 없음', () => {
    vi.stubEnv('VITE_FEEDBACK_URL', 'https://forms.example/hanpan-beta');
    const first = renderDialog();
    const link = within(first.dialog).getByRole('link', { name: /다른 테스터와 이야기하기\(외부\)/ });
    expect(FEEDBACK_COMMUNITY_LINK_LABEL).toBe('다른 테스터와 이야기하기(외부)');
    expect(link).toHaveAttribute('href', 'https://forms.example/hanpan-beta');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    // 내용 입력칸보다 뒤
    const body = within(first.dialog).getByLabelText('내용 (필수)');
    expect(body.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['', 'javascript:alert(1)'])('VITE_FEEDBACK_URL=%j → 외부 링크 없음', (value) => {
    vi.stubEnv('VITE_FEEDBACK_URL', value);
    const { dialog } = renderDialog();
    expect(within(dialog).queryByRole('link')).toBeNull();
  });
});
