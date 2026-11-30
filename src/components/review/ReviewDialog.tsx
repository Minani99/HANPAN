import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useDataAdapter } from '../../data';
import type { HostPraiseTag, Meeting, MyReviewState, ReviewDifficulty } from '../../data/types';
import { charLength } from '../../domain/limits';
import {
  HOST_PRAISE_TAGS,
  REVIEW_DELETED_MESSAGE,
  REVIEW_DIFFICULTIES,
  REVIEW_DIFFICULTY_LABEL,
  REVIEW_LIMITS,
  REVIEW_REPORT_HINT,
  REVIEW_SAVED_MESSAGE,
  emptyReviewFormValues,
  firstReviewErrorField,
  formatReviewDeadline,
  getReviewErrorMessage,
  mapReviewServerError,
  reviewToFormValues,
  validateReviewForm,
  type ReviewFormContext,
  type ReviewFormErrors,
  type ReviewFormField,
  type ReviewFormValues,
} from '../../domain/reviews';
import { hostDisplayName } from '../meeting/meetingText';
import { ReportDialog } from '../report/ReportDialog';
import { Button } from '../ui/Button';
import { Checkbox } from '../ui/Checkbox';
import { Chip } from '../ui/Chip';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { ErrorText, Notice } from '../ui/Notice';
import { Textarea } from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import { StarRating } from './StarRating';

export interface ReviewDialogProps {
  open: boolean;
  onClose: () => void;
  meeting: Pick<Meeting, 'id' | 'title' | 'gameName' | 'hostId' | 'hostNickname'>;
  /** getMyMeetingReview 결과(자격·내 후기·게임 여부·모임장 여부) */
  state: MyReviewState;
  /** 저장 성공 후(부모가 다시 불러오고 닫는다). 성공 토스트는 이 대화상자가 띄운다 */
  onSaved: () => Promise<void> | void;
  /** 삭제 성공 후 */
  onDeleted: () => Promise<void> | void;
}

/**
 * 후기 대화상자: (a) 게임 평가(게임이 연결된 모임만) + (b) 모임장 칭찬 태그(작성자가 모임장이 아니고 모임장 계정이 있을 때만).
 * 사람에게 숫자 평점은 없다 — 불편했던 점은 신고로 안내한다(운영자만 확인).
 * 한 번에 대화상자 하나만 연다: 신고·삭제 확인은 이 대화상자를 잠시 바꿔 보여 주고, 닫으면 입력이 그대로인 채로 돌아온다.
 */
export function ReviewDialog(props: ReviewDialogProps) {
  if (!props.open) return null;
  return <ReviewDialogBody {...props} />;
}

type Mode = 'form' | 'confirm-delete' | 'report';

function ReviewDialogBody({ open, onClose, meeting, state, onSaved, onDeleted }: ReviewDialogProps) {
  const adapter = useDataAdapter();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('form');
  const [values, setValues] = useState<ReviewFormValues>(() => (state.review ? reviewToFormValues(state.review) : emptyReviewFormValues()));
  const [errors, setErrors] = useState<ReviewFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const formErrorRef = useRef<HTMLDivElement>(null);
  const tagsLabelId = useId();
  const difficultyLabelId = useId();

  const context: ReviewFormContext = {
    meetingHasGame: state.meetingHasGame,
    isHost: state.isHost,
    hostExists: meeting.hostId !== null,
  };
  const showGame = context.meetingHasGame;
  const showPraise = !context.isHost && context.hostExists;
  const editing = state.review !== null;
  const commentLength = charLength(values.comment.trim());

  const set = <K extends keyof ReviewFormValues>(field: K, value: ReviewFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      // 별점·태그를 고르면 '빈 후기' 오류도, 난이도·한 줄 평을 바꾸면 '별점 필요' 오류도 함께 지운다
      const related: ReviewFormField[] =
        field === 'gameRating' || field === 'hostTags'
          ? [field, 'form']
          : field === 'difficulty' || field === 'comment'
            ? [field, 'gameRating']
            : [];
      if (!related.some((key) => prev[key])) return prev;
      const next = { ...prev };
      for (const key of related) delete next[key];
      return next;
    });
  };

  const toggleTag = (tag: HostPraiseTag) => {
    set('hostTags', values.hostTags.includes(tag) ? values.hostTags.filter((item) => item !== tag) : [...values.hostTags, tag]);
  };

  const toggleDifficulty = (difficulty: ReviewDifficulty) => {
    set('difficulty', values.difficulty === difficulty ? null : difficulty);
  };

  const focusField = (field: ReviewFormField) => {
    const root = formRef.current;
    if (!root) return;
    if (field === 'form') {
      formErrorRef.current?.focus();
      return;
    }
    const target =
      root.querySelector<HTMLElement>(`[data-review-field="${field}"] [data-focus-target]`) ??
      root.querySelector<HTMLElement>(`[data-review-field="${field}"] textarea, [data-review-field="${field}"] button, [data-review-field="${field}"] input`);
    target?.focus();
  };

  const submit = async () => {
    if (busy) return;
    setSubmitError(null);
    const result = validateReviewForm(values, context);
    if (!result.ok) {
      flushSync(() => setErrors(result.errors));
      const first = firstReviewErrorField(result.errors);
      if (first) focusField(first);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await adapter.saveMeetingReview(meeting.id, result.input);
      toast.show(REVIEW_SAVED_MESSAGE, { tone: 'success' });
      await onSaved();
    } catch (error) {
      const mapped = mapReviewServerError(error, context);
      if (mapped) {
        flushSync(() => setErrors({ [mapped.field]: mapped.message }));
        focusField(mapped.field);
      } else {
        setSubmitError(getReviewErrorMessage(error));
      }
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    await adapter.deleteMyMeetingReview(meeting.id);
    toast.show(REVIEW_DELETED_MESSAGE, { tone: 'success' });
    await onDeleted();
  };

  if (mode === 'confirm-delete') {
    return (
      <ConfirmDialog
        open
        onClose={() => setMode('form')}
        title="후기를 삭제할까요?"
        description={meeting.title}
        confirmLabel="후기 삭제"
        confirmLoadingLabel="후기를 삭제하는 중"
        cancelLabel="그대로 두기"
        tone="danger"
        onConfirm={confirmDelete}
        errorMessage={getReviewErrorMessage}
      >
        <p>별점·한 줄 평·칭찬 태그가 모두 지워져요. 작성 기간 안이면 다시 남길 수 있어요.</p>
      </ConfirmDialog>
    );
  }

  if (mode === 'report' && meeting.hostId) {
    return (
      <ReportDialog
        open
        onClose={() => setMode('form')}
        targets={[{ type: 'user', id: meeting.hostId, label: `모임장 ${hostDisplayName(meeting)}` }]}
      />
    );
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={editing ? '후기 수정' : '후기 남기기'}
      description={
        <>
          <span className="block font-semibold text-text text-wrap-ko">{meeting.title}</span>
          <span className="block">{formatReviewDeadline(state.eligibility.deadline)}</span>
        </>
      }
      footer={
        <>
          {editing ? (
            <Button variant="danger" onClick={() => setMode('confirm-delete')} disabled={busy} className="mr-auto" aria-haspopup="dialog" data-testid="review-delete">
              후기 삭제
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            닫기
          </Button>
          <Button onClick={submit} loading={busy} loadingLabel="후기를 저장하는 중" data-testid="review-submit">
            {busy ? '저장 중…' : editing ? '수정 내용 저장' : '후기 남기기'}
          </Button>
        </>
      }
    >
      <div ref={formRef} className="space-y-7" data-testid="review-dialog">
        {state.review?.isHidden ? (
          <Notice tone="warning" title="운영 정책에 따라 숨김 처리된 후기예요">
            {state.review.hiddenReason ? `사유: ${state.review.hiddenReason}` : '다른 사람에게는 보이지 않아요.'}
          </Notice>
        ) : null}

        {showGame ? (
          <section aria-labelledby={`${difficultyLabelId}-game`} className="space-y-5" data-testid="review-game-section">
            <div>
              <h3 id={`${difficultyLabelId}-game`} className="text-lg leading-snug font-heavy text-ink">
                게임 평가
              </h3>
              <p className="mt-1 text-sm text-muted text-wrap-ko">
                {meeting.gameName ? `${meeting.gameName} · ` : ''}게임 페이지에 공개돼요. 별점만 남겨도 돼요.
              </p>
            </div>
            <div data-review-field="gameRating">
              <StarRating
                legend="재미 별점"
                name="review-rating"
                value={values.gameRating}
                onChange={(value) => set('gameRating', value)}
                error={errors.gameRating}
                fieldName="gameRating"
              />
            </div>
            <div data-review-field="difficulty">
              <p id={difficultyLabelId} className="mb-2 text-sm font-bold text-ink">
                난이도 (선택)
              </p>
              <div role="group" aria-labelledby={difficultyLabelId} className="flex flex-wrap gap-2">
                {REVIEW_DIFFICULTIES.map((difficulty) => (
                  <Chip key={difficulty} selected={values.difficulty === difficulty} onClick={() => toggleDifficulty(difficulty)}>
                    {REVIEW_DIFFICULTY_LABEL[difficulty]}
                  </Chip>
                ))}
              </div>
              {errors.difficulty ? <ErrorText message={errors.difficulty} className="mt-1.5" /> : null}
            </div>
            <div data-review-field="comment" className="space-y-1">
              <Textarea
                label="한 줄 평 (선택)"
                rows={3}
                value={values.comment}
                onChange={(event) => set('comment', event.target.value)}
                maxLength={REVIEW_LIMITS.commentMax}
                placeholder="어떤 점이 재미있었는지 짧게 적어 주세요."
                hint={`${commentLength}/${REVIEW_LIMITS.commentMax}자 · 결말·반전·정답을 적었다면 스포일러로 표시해 주세요. 연락처·개인 비방은 쓰지 마세요.`}
                error={errors.comment}
                disabled={busy}
              />
              <Checkbox
                label="스포일러가 있어요"
                checked={values.hasSpoiler}
                onChange={(event) => set('hasSpoiler', event.target.checked)}
                disabled={busy || values.comment.trim() === ''}
                hint={values.comment.trim() === '' ? '한 줄 평을 쓰면 고를 수 있어요.' : '게임 페이지에서 가려서 보여 줘요.'}
              />
            </div>
          </section>
        ) : null}

        {showPraise ? (
          <section aria-labelledby={tagsLabelId} className="space-y-3" data-testid="review-praise-section" data-review-field="hostTags">
            <div>
              <h3 id={tagsLabelId} className="text-lg leading-snug font-heavy text-ink">
                모임장 칭찬
              </h3>
              <p className="mt-1 text-sm text-muted text-wrap-ko">
                {hostDisplayName(meeting)}님에게 고마웠던 점을 골라 주세요(여러 개 가능). 누가 남겼는지는 공개되지 않고 개수만 보여요.
              </p>
            </div>
            <div role="group" aria-labelledby={tagsLabelId} className="flex flex-wrap gap-2">
              {HOST_PRAISE_TAGS.map((item) => (
                <Chip key={item.tag} selected={values.hostTags.includes(item.tag)} onClick={() => toggleTag(item.tag)}>
                  {item.label}
                </Chip>
              ))}
            </div>
            {errors.hostTags ? <ErrorText message={errors.hostTags} /> : null}
            <div className="flex flex-wrap items-center gap-x-2 border-t border-border pt-3">
              <p className="text-sm leading-relaxed text-text text-wrap-ko">{REVIEW_REPORT_HINT}</p>
              <Button
                variant="text"
                size="sm"
                leadingIcon={<Icon name="flag" size="1.1em" />}
                onClick={() => setMode('report')}
                disabled={busy}
                aria-haspopup="dialog"
              >
                신고하기
              </Button>
            </div>
          </section>
        ) : null}

        <div
          ref={formErrorRef}
          tabIndex={-1}
          className="focus-visible:outline-none"
          data-testid="review-form-error"
          hidden={!errors.form && !submitError}
        >
          <ErrorText message={errors.form ?? submitError} />
        </div>
      </div>
    </Dialog>
  );
}
