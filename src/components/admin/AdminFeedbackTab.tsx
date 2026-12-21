import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { ADMIN_FEEDBACK_PAGE_SIZE, getErrorCode, isDataAdapterError } from '../../data/adapter';
import { useDataAdapter } from '../../data';
import type { AdminFeedbackItem, FeedbackStatus, FeedbackStatusFilter, PageResult } from '../../data/types';
import { useAsyncData } from '../../data/useAsyncData';
import { FEEDBACK_CATEGORY_LABEL, FEEDBACK_LIMITS, FEEDBACK_STATUSES, FEEDBACK_STATUS_LABEL } from '../../domain/feedback';
import { charLength } from '../../domain/limits';
import { formatFullDateTime } from '../../lib/date';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { ErrorText } from '../ui/Notice';
import { Skeleton } from '../ui/Skeleton';
import { Textarea } from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import { adminErrorMessage } from './adminShared';

const FILTERS: readonly { value: FeedbackStatusFilter; label: string }[] = [
  ...FEEDBACK_STATUSES.map((value) => ({ value, label: FEEDBACK_STATUS_LABEL[value] })),
  { value: 'all', label: '전체' },
];

const STATUS_TONE: Record<FeedbackStatus, 'warning' | 'status' | 'success'> = {
  new: 'warning',
  read: 'status',
  done: 'success',
};

/** 상태 바꾸기 버튼 문구(지금 상태를 뺀 나머지 둘을 보여준다) */
const ACTION_LABEL: Record<FeedbackStatus, string> = {
  read: '확인함',
  done: '처리 완료',
  new: '다시 새 의견으로',
};

const ACTION_ORDER: readonly FeedbackStatus[] = ['read', 'done', 'new'];

const SAVED_MESSAGE: Record<FeedbackStatus, string> = {
  read: '의견을 확인함으로 표시했어요.',
  done: '의견을 처리 완료로 바꿨어요.',
  new: '의견을 다시 새 의견으로 돌렸어요.',
};

const EMPTY_TITLE: Record<FeedbackStatusFilter, string> = {
  new: '새 의견이 없어요.',
  read: '확인한 의견이 없어요.',
  done: '처리 완료한 의견이 없어요.',
  all: '아직 받은 의견이 없어요.',
};

/** 의견 상태 변경 오류 → 문구(status detail은 계정 상태 문구가 아니라 의견 상태 문구로) */
export function feedbackAdminErrorMessage(error: unknown): string {
  if (getErrorCode(error) === 'VALIDATION_FAILED' && isDataAdapterError(error) && error.detail === 'status') {
    return '의견 상태를 다시 확인해 주세요.';
  }
  return adminErrorMessage(error);
}

/**
 * 관리자 · 의견(베타 테스트 의견 보내기): 상태 필터(기본 새 의견), 최신순 목록, 더 보기,
 * 상태 바꾸기(확인함·처리 완료·다시 새 의견으로) + 선택 메모(200자). 처리 완료만 확인 대화상자를 거친다.
 * 서버 RPC(admin_list_feedback·admin_update_feedback)가 권한(is_admin)을 확인하고 상태 변경은 audit(admin.feedback_status)에 남긴다.
 * 작성자는 닉네임만 보인다(이메일·사용자 id 없음, 탈퇴 요청 계정은 '탈퇴한 사용자').
 */
export function AdminFeedbackTab() {
  const adapter = useDataAdapter();
  const { userKey } = useAuth();
  const [filter, setFilter] = useState<FeedbackStatusFilter>('new');
  const firstPage = useAsyncData(`admin-feedback:${filter}:${userKey}`, () =>
    adapter.adminListFeedback(filter, { limit: ADMIN_FEEDBACK_PAGE_SIZE, offset: 0 }),
  );

  return (
    <div data-testid="admin-feedback">
      <div role="group" aria-label="의견 상태" className="scrollbar-none -m-1.5 flex gap-1.75 overflow-x-auto p-1.5 md:gap-2.25">
        {FILTERS.map((item) => (
          <Chip key={item.value} selected={filter === item.value} onClick={() => setFilter(item.value)}>
            {item.label}
          </Chip>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted text-wrap-ko">
        테스터가 앱 안에서 보낸 의견이에요. 보낸 화면 경로와 앱 버전이 함께 저장돼요. 메모는 운영자만 보고, 의견을 보낸 사람에게는 보이지 않아요.
      </p>

      {firstPage.status === 'loading' ? (
        <div aria-busy="true" className="mt-4 space-y-3">
          <p role="status" className="sr-only">
            의견 목록을 불러오는 중이에요.
          </p>
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : null}
      {firstPage.status === 'error' ? (
        <ErrorState title="의견 목록을 불러오지 못했어요." description={adminErrorMessage(firstPage.error)} onRetry={firstPage.retry} />
      ) : null}
      {firstPage.status === 'success' && firstPage.data ? (
        <FeedbackList key={`${filter}:${userKey}`} filter={filter} initial={firstPage.data} />
      ) : null}
    </div>
  );
}

/** 첫 페이지 이후의 목록 상태(더 보기로 이어 붙이기, 상태를 바꾼 의견은 필터에 맞지 않으면 목록에서 뺀다) */
function FeedbackList({ filter, initial }: { filter: FeedbackStatusFilter; initial: PageResult<AdminFeedbackItem> }) {
  const adapter = useDataAdapter();
  const [items, setItems] = useState<AdminFeedbackItem[]>(initial.items);
  const [total, setTotal] = useState(initial.total);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const focusTargetRef = useRef<HTMLDivElement>(null);
  const focusAfterRemove = useRef(false);

  // 누른 버튼이 의견과 함께 목록에서 사라지면 포커스를 목록 요약(비면 빈 상태)으로 옮긴다.
  // 확인 대화상자가 닫힌 뒤(effect)에 옮겨야 대화상자의 포커스 가두기에 걸리지 않는다.
  useEffect(() => {
    if (!focusAfterRemove.current) return;
    focusAfterRemove.current = false;
    focusTargetRef.current?.focus();
  }, [items]);

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      // 목록에서 뺀 의견은 서버 기준으로도 이 필터에서 빠졌으므로 지금 개수가 다음 시작 위치다
      const next = await adapter.adminListFeedback(filter, { limit: ADMIN_FEEDBACK_PAGE_SIZE, offset: items.length });
      setItems((prev) => [...prev, ...next.items.filter((item) => !prev.some((existing) => existing.id === item.id))]);
      setTotal(next.total);
    } catch (error) {
      setMoreError(adminErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUpdated = (updated: AdminFeedbackItem) => {
    if (filter === 'all' || updated.status === filter) {
      setItems((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      return;
    }
    focusAfterRemove.current = true;
    setItems((prev) => prev.filter((item) => item.id !== updated.id));
    setTotal((prev) => Math.max(0, prev - 1));
  };

  if (items.length === 0 && total === 0) {
    return (
      <div ref={focusTargetRef} tabIndex={-1} className="focus-visible:outline-offset-2">
        <EmptyState title={EMPTY_TITLE[filter]} />
      </div>
    );
  }

  return (
    <>
      <div ref={focusTargetRef} tabIndex={-1} className="mt-4 focus-visible:outline-offset-2">
        <p className="text-sm text-muted" data-testid="admin-feedback-total">
          총 {total}건
        </p>
      </div>
      <ul role="list" className="mt-2 border-t border-border" data-testid="admin-feedback-list">
        {items.map((item) => (
          <FeedbackRow key={item.id} item={item} onUpdated={handleUpdated} />
        ))}
      </ul>
      {items.length < total ? (
        <div className="mt-6 flex flex-col items-center gap-2">
          <Button variant="secondary" onClick={loadMore} loading={loadingMore} loadingLabel="의견을 더 불러오는 중" data-testid="admin-feedback-more">
            더 보기
          </Button>
          <ErrorText message={moreError} />
        </div>
      ) : null}
    </>
  );
}

function FeedbackRow({ item, onUpdated }: { item: AdminFeedbackItem; onUpdated: (updated: AdminFeedbackItem) => void }) {
  const adapter = useDataAdapter();
  const toast = useToast();
  const [note, setNote] = useState(item.adminNote ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busyStatus, setBusyStatus] = useState<FeedbackStatus | null>(null);
  const [confirmDone, setConfirmDone] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusAfterUpdate = useRef(false);
  const noteTrimmed = note.trim();
  const noteTooLong = charLength(noteTrimmed) > FEEDBACK_LIMITS.adminNoteMax;

  // '전체' 보기에서 상태가 바뀌면 누른 버튼이 사라지므로 이 의견의 첫 버튼으로 포커스를 옮긴다(대화상자가 닫힌 뒤)
  useEffect(() => {
    if (!focusAfterUpdate.current) return;
    focusAfterUpdate.current = false;
    actionsRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [item.status]);

  /** 상태·메모 저장(메모는 매번 덮어쓴다). 성공하면 대화상자를 닫고 목록에 반영한다. 실패하면 throw */
  const update = async (status: FeedbackStatus) => {
    await adapter.adminUpdateFeedback(item.id, status, noteTrimmed || null);
    toast.show(SAVED_MESSAGE[status], { tone: 'success' });
    setConfirmDone(false);
    setBusyStatus(null);
    focusAfterUpdate.current = true;
    onUpdated({
      ...item,
      status,
      adminNote: noteTrimmed || null,
      handledAt: status === 'new' ? null : new Date().toISOString(),
    });
  };

  const handleAction = async (status: FeedbackStatus) => {
    if (busyStatus || noteTooLong) return;
    setError(null);
    if (status === 'done') {
      setConfirmDone(true);
      return;
    }
    setBusyStatus(status);
    try {
      await update(status);
    } catch (caught) {
      setError(feedbackAdminErrorMessage(caught));
      setBusyStatus(null);
    }
  };

  // 실패하면 throw → ConfirmDialog가 문구를 보여주고 열린 채로 둔다
  const confirm = () => update('done');

  return (
    <li className="border-b border-border py-5" data-testid="admin-feedback-item">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone="genre">{FEEDBACK_CATEGORY_LABEL[item.category]}</Badge>
        <Badge tone={STATUS_TONE[item.status]} data-testid="admin-feedback-status">
          {FEEDBACK_STATUS_LABEL[item.status]}
        </Badge>
      </p>
      <p className="mt-2 text-md leading-relaxed whitespace-pre-wrap text-text text-wrap-ko" data-testid="admin-feedback-body">
        {item.body}
      </p>
      <p className="mt-2 text-sm text-muted text-wrap-ko">
        보낸 사람 {item.authorNickname ?? '탈퇴한 사용자'} · {formatFullDateTime(item.createdAt)}
        {item.handledAt ? ` · 처리 ${formatFullDateTime(item.handledAt)}` : ''}
      </p>
      <p className="mt-1 text-sm text-muted text-wrap-ko" data-testid="admin-feedback-context">
        화면 {item.pagePath ?? '기록 없음'} · 앱 버전 {item.appVersion ?? '기록 없음'}
      </p>

      <Textarea
        label="메모 (선택 · 운영자만 봐요)"
        containerClassName="mt-4 max-w-xl"
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={FEEDBACK_LIMITS.adminNoteMax}
        hint={`${charLength(noteTrimmed)}/${FEEDBACK_LIMITS.adminNoteMax}자 · 상태를 바꿀 때 함께 저장돼요.`}
        error={noteTooLong ? `${FEEDBACK_LIMITS.adminNoteMax}자까지 쓸 수 있어요.` : undefined}
        disabled={busyStatus !== null}
      />
      <div ref={actionsRef} className="mt-3 flex flex-wrap items-center gap-2">
        {ACTION_ORDER.filter((status) => status !== item.status).map((status) => (
          <Button
            key={status}
            variant="secondary"
            size="sm"
            onClick={() => handleAction(status)}
            loading={busyStatus === status}
            loadingLabel="저장하는 중"
            disabled={noteTooLong || (busyStatus !== null && busyStatus !== status)}
            aria-haspopup={status === 'done' ? 'dialog' : undefined}
            data-testid={`admin-feedback-action-${status}`}
          >
            {ACTION_LABEL[status]}
          </Button>
        ))}
        <ErrorText message={error} />
      </div>

      <ConfirmDialog
        open={confirmDone}
        onClose={() => setConfirmDone(false)}
        title="이 의견을 처리 완료로 바꿀까요?"
        description={`${FEEDBACK_CATEGORY_LABEL[item.category]} · ${item.authorNickname ?? '탈퇴한 사용자'}`}
        confirmLabel="처리 완료"
        confirmLoadingLabel="저장하는 중"
        cancelLabel="그대로 두기"
        onConfirm={confirm}
        errorMessage={feedbackAdminErrorMessage}
      >
        <p>처리 완료 목록으로 옮겨져요. 필요하면 &lsquo;다시 새 의견으로&rsquo; 되돌릴 수 있어요.</p>
        {noteTrimmed ? <p className="mt-2 text-wrap-ko">함께 저장할 메모: {noteTrimmed}</p> : null}
      </ConfirmDialog>
    </li>
  );
}
