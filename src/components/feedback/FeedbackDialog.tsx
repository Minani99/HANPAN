import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router';
import { useDataAdapter } from '../../data';
import type { FeedbackCategory } from '../../data/types';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABEL,
  FEEDBACK_DIALOG_TITLE,
  FEEDBACK_LIMITS,
  FEEDBACK_NOTICE,
  FEEDBACK_SUCCESS_MESSAGE,
  getFeedbackErrorMessage,
  toFeedbackAppVersion,
  toFeedbackPagePath,
  validateFeedbackForm,
  type FeedbackFormErrors,
} from '../../domain/feedback';
import { charLength } from '../../domain/limits';
import { APP_COMMIT, APP_VERSION } from '../../lib/appInfo';
import { readPublicEnv } from '../../lib/env';
import { Button } from '../ui/Button';
import { ChoiceGroup, type ChoiceOption } from '../ui/ChoiceGroup';
import { Dialog } from '../ui/Dialog';
import { ExternalLink } from '../ui/ExternalLink';
import { ErrorText } from '../ui/Notice';
import { Textarea } from '../ui/Textarea';
import { useToast } from '../ui/Toast';

export interface FeedbackDialogProps {
  open: boolean;
  onClose: () => void;
}

export const FEEDBACK_COMMUNITY_LINK_LABEL = '다른 테스터와 이야기하기(외부)';

const CATEGORY_OPTIONS: readonly ChoiceOption<FeedbackCategory>[] = FEEDBACK_CATEGORIES.map((category) => ({
  value: category,
  label: FEEDBACK_CATEGORY_LABEL[category],
}));

/**
 * 의견 보내기 대화상자(submit_feedback — 베타 테스트). 종류(필수) + 내용(필수, 1000자).
 * 대화상자를 연 화면의 경로(쿼리·해시 제외)와 짧은 앱 버전(예: '0.9.0 abc1234')을 함께 보낸다.
 * 실제로 저장됐을 때만 토스트를 띄운다. 실패하면 입력을 유지하고 대화상자 안에 오류를 보여준다.
 * 로그인·최초 설정 확인은 여는 쪽(FeedbackButton)이 하고, 서버가 다시 확인한다.
 */
export function FeedbackDialog(props: FeedbackDialogProps) {
  if (!props.open) return null;
  return <FeedbackDialogBody {...props} />;
}

function FeedbackDialogBody({ open, onClose }: FeedbackDialogProps) {
  const adapter = useDataAdapter();
  const toast = useToast();
  const location = useLocation();
  // 대화상자를 연 화면의 경로 — 열려 있는 동안 고정한다(쿼리·해시는 보내지 않는다)
  const [pagePath] = useState(() => toFeedbackPagePath(location.pathname));
  const [category, setCategory] = useState<FeedbackCategory | ''>('');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<FeedbackFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  // 선택: 운영자가 정한 외부 테스터 모임 주소(VITE_FEEDBACK_URL, https만)
  const communityUrl = readPublicEnv().feedbackUrl;

  const submit = async () => {
    if (busy) return;
    setSubmitError(null);
    const result = validateFeedbackForm({ category, body });
    if (!result.ok) {
      flushSync(() => setErrors(result.errors));
      const field = result.errors.category ? 'category' : 'body';
      formRef.current
        ?.querySelector<HTMLElement>(`[data-feedback-field="${field}"] input, [data-feedback-field="${field}"] textarea`)
        ?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await adapter.submitFeedback({
        category: result.category,
        body: result.body,
        pagePath,
        appVersion: toFeedbackAppVersion(APP_VERSION, APP_COMMIT),
      });
      toast.show(FEEDBACK_SUCCESS_MESSAGE, { tone: 'success' });
      onClose();
    } catch (error) {
      setSubmitError(getFeedbackErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={FEEDBACK_DIALOG_TITLE}
      description={FEEDBACK_NOTICE}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button onClick={submit} loading={busy} loadingLabel="의견을 보내는 중" data-testid="feedback-submit">
            {busy ? '보내는 중…' : '보내기'}
          </Button>
        </>
      }
    >
      <div ref={formRef} className="space-y-5" data-testid="feedback-form">
        <div data-feedback-field="category">
          <ChoiceGroup
            legend="의견 종류"
            name="feedback-category"
            layout="list"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(value) => {
              setCategory(value);
              if (errors.category) setErrors((prev) => ({ ...prev, category: undefined }));
            }}
            error={errors.category}
            required
          />
        </div>
        <div data-feedback-field="body">
          <Textarea
            label="내용 (필수)"
            rows={5}
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              if (errors.body) setErrors((prev) => ({ ...prev, body: undefined }));
            }}
            maxLength={FEEDBACK_LIMITS.bodyMax}
            placeholder="어떤 화면에서 무엇을 하다가 어떤 일이 있었는지, 무엇이 있으면 좋을지 적어 주세요."
            hint={`${charLength(body.trim())}/${FEEDBACK_LIMITS.bodyMax}자`}
            error={errors.body}
            required
            disabled={busy}
            data-testid="feedback-body"
          />
        </div>
        {communityUrl ? (
          <p className="text-sm text-text">
            <ExternalLink href={communityUrl} data-testid="feedback-community-link">
              {FEEDBACK_COMMUNITY_LINK_LABEL}
            </ExternalLink>
          </p>
        ) : null}
        <ErrorText message={submitError} />
      </div>
    </Dialog>
  );
}
