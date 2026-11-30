import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { __setMockFailure, createMockAdapter, type MockDataAdapter } from '../../data/mock/adapter';
import { DEV_ACCOUNT_IDS } from '../../data/mock/seed';
import type { Meeting, MyReviewState } from '../../data/types';
import { REVIEW_FIELD_MESSAGES, REVIEW_SAVED_MESSAGE } from '../../domain/reviews';
import { renderRoutes } from '../../test/renderWithProviders';
import { ReviewDialog } from './ReviewDialog';

afterEach(() => {
  __setMockFailure(null);
});

async function setup(meetingId: string, sessionUserId: string) {
  const adapter: MockDataAdapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId });
  const meeting = (await adapter.getMeeting(meetingId)) as Meeting;
  const state = (await adapter.getMyMeetingReview(meetingId)) as MyReviewState;
  const onSaved = vi.fn();
  const onDeleted = vi.fn();
  const onClose = vi.fn();
  renderRoutes(
    [
      {
        path: '*',
        element: <ReviewDialog open meeting={meeting} state={state} onSaved={onSaved} onDeleted={onDeleted} onClose={onClose} />,
      },
    ],
    { adapter },
  );
  return { adapter, meeting, state, onSaved, onDeleted, onClose };
}

describe('ReviewDialog', () => {
  it('게임이 연결된 모임 + 게스트: 게임 평가와 모임장 칭찬 섹션, 마감 안내, 빈 후기는 폼 오류로 포커스(요청 없음)', async () => {
    const user = userEvent.setup();
    const { adapter, onSaved } = await setup('seed-meeting-17', DEV_ACCOUNT_IDS.hostA);
    const save = vi.spyOn(adapter, 'saveMeetingReview');
    const dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    expect(dialog).toHaveAccessibleDescription(expect.stringMatching(/\d+월 \d+일까지 쓸 수 있어요/));
    expect(within(dialog).getByTestId('review-game-section')).toHaveTextContent('코드네임');
    expect(within(dialog).getByTestId('review-praise-section')).toHaveTextContent('불편했던 점은 신고로 알려 주세요(운영자만 확인)');
    expect(within(dialog).getAllByRole('radio')).toHaveLength(5);
    expect(within(dialog).getByRole('button', { name: '시간 약속을 잘 지켜요' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(within(dialog).getByTestId('review-submit'));
    const formError = within(dialog).getByTestId('review-form-error');
    expect(formError).toHaveTextContent(REVIEW_FIELD_MESSAGES.emptyWithGame);
    expect(formError).toHaveFocus();
    expect(save).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('한 줄 평만 쓰고 별점이 없으면 별점 오류 + 첫 별로 포커스, 고치면 저장 → 토스트(성공 때만) + onSaved', async () => {
    const user = userEvent.setup();
    const { adapter, onSaved } = await setup('seed-meeting-17', DEV_ACCOUNT_IDS.hostA);
    const dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    await user.type(within(dialog).getByLabelText('한 줄 평 (선택)'), '  팀 대결이 재밌었어요  ');
    await user.click(within(dialog).getByRole('button', { name: '어려움' }));
    expect(within(dialog).getByRole('button', { name: '어려움' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(dialog).getByTestId('review-submit'));
    expect(within(dialog).getByRole('group', { name: '재미 별점' })).toHaveTextContent(REVIEW_FIELD_MESSAGES.ratingRequired);
    expect(within(dialog).getByRole('radio', { name: '별점 1점' })).toHaveFocus();
    expect(screen.queryByText(REVIEW_SAVED_MESSAGE)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('radio', { name: '별점 4점' }));
    await user.click(within(dialog).getByLabelText('스포일러가 있어요'));
    await user.click(within(dialog).getByRole('button', { name: '룰 설명이 친절해요' }));
    await user.click(within(dialog).getByRole('button', { name: '또 같이 하고 싶어요' }));
    await user.click(within(dialog).getByTestId('review-submit'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status')).toHaveTextContent(REVIEW_SAVED_MESSAGE);
    const saved = adapter.snapshot().reviews.find((review) => review.meetingId === 'seed-meeting-17' && review.reviewerId === DEV_ACCOUNT_IDS.hostA);
    expect(saved).toMatchObject({
      gameRating: 4,
      difficulty: 'hard',
      comment: '팀 대결이 재밌었어요',
      hasSpoiler: true,
      hostTags: ['clear_rules', 'want_again'],
    });
  });

  it('저장 실패: 토스트 없이 대화상자에 오류, onSaved를 부르지 않는다', async () => {
    const user = userEvent.setup();
    const { onSaved } = await setup('seed-meeting-17', DEV_ACCOUNT_IDS.hostA);
    __setMockFailure({ methods: ['saveMeetingReview'], times: 1, code: 'REVIEW_NOT_ELIGIBLE', detail: 'window_closed' });
    const dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    await user.click(within(dialog).getByRole('button', { name: '시간 약속을 잘 지켜요' }));
    await user.click(within(dialog).getByTestId('review-submit'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('후기는 모임이 끝나고 14일 안에만 쓸 수 있어요.');
    expect(screen.queryByText(REVIEW_SAVED_MESSAGE)).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('작성자가 모임장이면 칭찬 태그 섹션(과 신고 안내)이 없고 게임 평가만 있다', async () => {
    await setup('seed-meeting-17', 'seed-host-01');
    const dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    expect(within(dialog).getByTestId('review-game-section')).toBeInTheDocument();
    expect(within(dialog).queryByTestId('review-praise-section')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '신고하기' })).not.toBeInTheDocument();
  });

  it('게임이 없는 모임이면 게임 평가 섹션이 없고 칭찬 태그만으로 저장된다', async () => {
    const user = userEvent.setup();
    const { adapter, onSaved } = await setup('seed-meeting-11', DEV_ACCOUNT_IDS.hostA);
    const dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    expect(within(dialog).queryByTestId('review-game-section')).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
    await user.click(within(dialog).getByTestId('review-submit'));
    expect(within(dialog).getByTestId('review-form-error')).toHaveTextContent(REVIEW_FIELD_MESSAGES.emptyTagsOnly);
    await user.click(within(dialog).getByRole('button', { name: '공지가 명확해요' }));
    await user.click(within(dialog).getByTestId('review-submit'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(adapter.snapshot().reviews.find((review) => review.meetingId === 'seed-meeting-11')).toMatchObject({
      gameId: null,
      gameRating: null,
      hostTags: ['clear_notice'],
    });
  });

  it('수정 모드: 기존 값으로 시작, "후기 삭제"는 확인 대화상자 → 삭제 토스트 + onDeleted, 취소하면 입력이 그대로', async () => {
    const user = userEvent.setup();
    const { adapter, onDeleted } = await setup('seed-meeting-18', DEV_ACCOUNT_IDS.hostA);
    let dialog = screen.getByRole('dialog', { name: '후기 수정' });
    expect(within(dialog).getByRole('radio', { name: '별점 5점' })).toBeChecked();
    expect(within(dialog).getByLabelText('스포일러가 있어요')).toBeChecked();
    expect(within(dialog).getByRole('button', { name: '분위기를 잘 이끌어요' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(dialog).getByRole('radio', { name: '별점 3점' }));

    await user.click(within(dialog).getByTestId('review-delete'));
    let confirm = screen.getByRole('dialog', { name: '후기를 삭제할까요?' });
    await user.click(within(confirm).getByRole('button', { name: '그대로 두기' }));
    dialog = screen.getByRole('dialog', { name: '후기 수정' });
    expect(within(dialog).getByRole('radio', { name: '별점 3점' })).toBeChecked();

    await user.click(within(dialog).getByTestId('review-delete'));
    confirm = screen.getByRole('dialog', { name: '후기를 삭제할까요?' });
    await user.click(within(confirm).getByRole('button', { name: '후기 삭제' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('status')).toHaveTextContent('후기를 삭제했어요');
    expect(adapter.snapshot().reviews.some((review) => review.id === 'seed-review-04')).toBe(false);
  });

  it('신고하기: 같은 자리에서 모임장 신고 대화상자로 바뀌고, 닫으면 입력이 그대로인 후기 대화상자로 돌아온다', async () => {
    const user = userEvent.setup();
    await setup('seed-meeting-17', DEV_ACCOUNT_IDS.hostA);
    let dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    await user.click(within(dialog).getByRole('button', { name: '초보도 편하게 챙겨줘요' }));
    await user.click(within(dialog).getByRole('button', { name: '신고하기' }));
    const report = screen.getByRole('dialog', { name: '신고하기' });
    expect(report).toHaveTextContent('신고 대상: 모임장 예시모임장A');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.click(within(report).getAllByRole('button', { name: '닫기' })[0]!);
    dialog = screen.getByRole('dialog', { name: '후기 남기기' });
    expect(within(dialog).getByRole('button', { name: '초보도 편하게 챙겨줘요' })).toHaveAttribute('aria-pressed', 'true');
  });
});
