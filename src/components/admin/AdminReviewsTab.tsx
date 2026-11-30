import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { ADMIN_PAGE_SIZE } from '../../data/adapter';
import { useDataAdapter } from '../../data';
import type { AdminReview } from '../../data/types';
import { useAsyncData } from '../../data/useAsyncData';
import { gamePath } from '../../domain/games';
import { charLength } from '../../domain/limits';
import { HOST_PRAISE_TAG_LABEL, REVIEW_DIFFICULTY_LABEL, REVIEW_LIMITS } from '../../domain/reviews';
import { formatFullDateTime } from '../../lib/date';
import { meetingPath } from '../meeting/MeetingRow';
import { StarDisplay } from '../review/StarRating';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { Skeleton } from '../ui/Skeleton';
import { Textarea } from '../ui/Textarea';
import { useToast } from '../ui/Toast';
import { Pager, adminErrorMessage } from './adminShared';

type Filter = 'all' | 'hidden';
type PendingAction = { kind: 'hide' | 'unhide'; review: AdminReview } | null;

/**
 * 관리자 · 후기: 전체/숨김만 필터, 숨김(사유 필수)·해제(확인 대화상자). 숨긴 후기는 게임 페이지 목록과 평점·칭찬 집계에서 빠진다.
 * 서버 RPC(admin_set_review_hidden)가 권한(is_admin)을 확인하고 audit(admin.review_hidden)을 남긴다.
 */
export function AdminReviewsTab() {
  const adapter = useDataAdapter();
  const toast = useToast();
  const { userKey } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [offset, setOffset] = useState(0);
  const [pending, setPending] = useState<PendingAction>(null);
  const [reason, setReason] = useState('');
  const reviews = useAsyncData(`admin-reviews:${filter}:${offset}:${userKey}`, () =>
    adapter.adminListReviews({ hiddenOnly: filter === 'hidden' }, { limit: ADMIN_PAGE_SIZE, offset }),
  );

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setOffset(0);
  };

  const open = (kind: 'hide' | 'unhide', review: AdminReview) => {
    setReason('');
    setPending({ kind, review });
  };

  const reasonTrimmed = reason.trim();
  const reasonTooLong = charLength(reasonTrimmed) > REVIEW_LIMITS.hiddenReasonMax;
  const confirmDisabled = pending?.kind === 'hide' ? reasonTrimmed === '' || reasonTooLong : false;

  const confirm = async () => {
    if (!pending) return;
    // 실패하면 throw → ConfirmDialog가 adminErrorMessage 문구를 보여주고 열린 채로 둔다
    await adapter.adminSetReviewHidden(pending.review.id, pending.kind === 'hide', pending.kind === 'hide' ? reasonTrimmed : null);
    toast.show(pending.kind === 'hide' ? '후기를 숨겼어요.' : '후기 숨김을 해제했어요.', { tone: 'success' });
    setPending(null);
    await reviews.refresh().catch(() => reviews.retry());
  };

  return (
    <div data-testid="admin-reviews">
      <div role="group" aria-label="후기 보기" className="scrollbar-none -m-1.5 flex gap-1.75 overflow-x-auto p-1.5 md:gap-2.25">
        <Chip selected={filter === 'all'} onClick={() => changeFilter('all')}>
          전체
        </Chip>
        <Chip selected={filter === 'hidden'} onClick={() => changeFilter('hidden')}>
          숨김만
        </Chip>
      </div>
      <p className="mt-3 text-sm text-muted text-wrap-ko">
        개인 비방·연락처·광고, 스포일러 표시 없는 결말 언급 등 운영 기준에 어긋난 후기만 숨겨요. 숨긴 후기는 게임 페이지와 평점·칭찬 집계에서
        빠지고, 작성자에게는 숨김 사유가 보여요.
      </p>

      {reviews.status === 'loading' ? (
        <div aria-busy="true" className="mt-4 space-y-3">
          <p role="status" className="sr-only">
            후기 목록을 불러오는 중이에요.
          </p>
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : null}
      {reviews.status === 'error' ? (
        <ErrorState title="후기 목록을 불러오지 못했어요." description={adminErrorMessage(reviews.error)} onRetry={reviews.retry} />
      ) : null}
      {reviews.status === 'success' && reviews.data ? (
        reviews.data.items.length === 0 ? (
          <EmptyState title={filter === 'hidden' ? '숨긴 후기가 없어요.' : '아직 후기가 없어요.'} />
        ) : (
          <>
            <ul role="list" className="mt-4 border-t border-border" data-testid="admin-review-list">
              {reviews.data.items.map((review) => (
                <li key={review.id} className="border-b border-border py-4" data-testid="admin-review">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="flex flex-wrap items-center gap-2">
                        {review.isHidden ? <Badge tone="warning">숨김</Badge> : null}
                        {review.gameName && review.gameId ? (
                          <Link to={gamePath(review.gameId)} className="text-md font-bold text-ink underline-offset-4 hover:underline">
                            {review.gameName}
                          </Link>
                        ) : (
                          <span className="text-md font-bold text-muted">게임 없음</span>
                        )}
                        {review.gameRating !== null ? (
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                            <StarDisplay value={review.gameRating} size="0.95rem" />
                            {review.gameRating}점
                          </span>
                        ) : null}
                        {review.difficulty ? <Badge tone="genre">난이도 {REVIEW_DIFFICULTY_LABEL[review.difficulty]}</Badge> : null}
                        {review.hasSpoiler ? <Badge tone="status">스포일러</Badge> : null}
                      </p>
                      <Link
                        to={meetingPath(review.meetingId)}
                        className="mt-1.5 block text-base leading-snug font-bold text-ink text-wrap-ko underline-offset-4 hover:underline"
                      >
                        {review.meetingTitle}
                      </Link>
                      <p className="mt-1.5 text-md leading-relaxed whitespace-pre-wrap text-text text-wrap-ko" data-testid="admin-review-comment">
                        {review.comment ?? <span className="text-muted">한 줄 평 없음</span>}
                      </p>
                      {review.hostTags.length > 0 ? (
                        <p className="mt-1.5 text-sm text-text text-wrap-ko">
                          칭찬: {review.hostTags.map((tag) => HOST_PRAISE_TAG_LABEL[tag]).join(' · ')}
                        </p>
                      ) : null}
                      <p className="mt-1.5 text-sm text-muted">
                        작성자 {review.reviewerNickname ?? '탈퇴한 사용자'} · 작성 {formatFullDateTime(review.createdAt)}
                      </p>
                      {review.isHidden && review.hiddenReason ? (
                        <p className="mt-1 text-sm text-text text-wrap-ko">숨김 사유: {review.hiddenReason}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {review.isHidden ? (
                        <Button variant="secondary" size="sm" onClick={() => open('unhide', review)} aria-haspopup="dialog">
                          숨김 해제
                        </Button>
                      ) : (
                        <Button variant="secondary" size="sm" onClick={() => open('hide', review)} aria-haspopup="dialog">
                          숨기기
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <Pager offset={offset} limit={ADMIN_PAGE_SIZE} total={reviews.data.total} onChange={setOffset} label="후기" />
          </>
        )
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'hide' ? '이 후기를 숨길까요?' : '숨김을 해제할까요?'}
        description={pending ? `${pending.review.gameName ?? '게임 없음'} · ${pending.review.reviewerNickname ?? '탈퇴한 사용자'}` : undefined}
        confirmLabel={pending?.kind === 'hide' ? '숨기기' : '숨김 해제'}
        confirmLoadingLabel="처리하는 중"
        cancelLabel="그대로 두기"
        tone={pending?.kind === 'hide' ? 'danger' : 'default'}
        onConfirm={confirm}
        confirmDisabled={confirmDisabled}
        errorMessage={adminErrorMessage}
      >
        {pending?.kind === 'hide' ? (
          <>
            <p>게임 페이지 목록과 평점·모임장 칭찬 집계에서 빠져요. 작성자는 자기 후기에서 숨김 사유를 볼 수 있어요.</p>
            <Textarea
              label="숨김 사유 (필수)"
              containerClassName="mt-4"
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={REVIEW_LIMITS.hiddenReasonMax}
              hint={`${charLength(reasonTrimmed)}/${REVIEW_LIMITS.hiddenReasonMax}자 · 작성자에게 보여요.`}
              error={reasonTooLong ? `${REVIEW_LIMITS.hiddenReasonMax}자까지 쓸 수 있어요.` : undefined}
              required
            />
          </>
        ) : pending ? (
          <p>다시 게임 페이지와 집계에 포함돼요.</p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
