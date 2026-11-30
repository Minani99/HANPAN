import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { ONBOARDING_PATH } from '../auth/RequireAuth';
import { BackLink } from '../components/layout/BackLink';
import { PageContainer } from '../components/layout/PageContainer';
import { InfoState, PageErrorState, PageSkeleton } from '../components/layout/PageStates';
import { ReportDialog, type ReportTarget } from '../components/report/ReportDialog';
import { StarDisplay } from '../components/review/StarRating';
import { Badge } from '../components/ui/Badge';
import { Button, ButtonLink } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorText } from '../components/ui/Notice';
import { Icon, type IconName } from '../components/ui/Icon';
import { useDataAdapter } from '../data';
import { GAME_REVIEW_PAGE_SIZE } from '../data/adapter';
import type { Game, GameReview, PageResult, ReviewDifficulty } from '../data/types';
import { useAsyncData } from '../data/useAsyncData';
import { getCategoryName } from '../domain/categories';
import { getErrorMessage } from '../domain/errorMessages';
import { STORY_GAME_BADGE, formatPlayTime, formatPlayers, gamePath } from '../domain/games';
import { REVIEW_DIFFICULTIES, REVIEW_DIFFICULTY_LABEL, formatRatingAverage } from '../domain/reviews';
import { formatFullDate } from '../lib/date';
import { saveReturnTo } from '../lib/returnTo';
import { useDocumentTitle } from '../lib/useDocumentTitle';

interface GamePageData {
  game: Game | null;
  reviews: PageResult<GameReview> | null;
}

/**
 * 게임 페이지(`/games/:id`, 공개). 활성 게임만(없거나 비활성이면 404 안내). VenueDetailPage와 같은 구성:
 * 배지 → 제목 → 정보 목록(인원·플레이 시간) → 설명 → 평점 요약(평균·별·후기 수·난이도 분포) → 한 줄 평 목록(최신순, 더 보기).
 * 스포일러 후기는 가려 두고 '보기'로 펼친다. 후기에는 작성자 닉네임만 있고 '신고'는 후기 id로 접수한다.
 */
export function GamePage() {
  const { id = '' } = useParams();
  const adapter = useDataAdapter();
  const detail = useAsyncData<GamePageData>(`game:${id}`, async () => {
    const game = await adapter.getGame(id);
    if (!game) return { game: null, reviews: null };
    const reviews = await adapter.listGameReviews(game.id, { limit: GAME_REVIEW_PAGE_SIZE, offset: 0 }).catch(() => null);
    return { game, reviews };
  });
  const game = detail.data?.game ?? null;
  useDocumentTitle(detail.status === 'success' ? (game ? game.name : '게임을 찾을 수 없어요') : '게임 정보');

  if (detail.status === 'loading') return <PageSkeleton label="게임 정보를 불러오는 중이에요." />;
  if (detail.status === 'error' || !detail.data) {
    return <PageErrorState title="게임 정보를 불러오지 못했어요." onRetry={detail.retry} />;
  }
  if (!game) {
    return (
      <InfoState
        title="게임을 찾을 수 없어요."
        description="삭제되었거나 비공개 처리됐을 수 있어요."
        actions={<ButtonLink to="/">모임 찾기로 가기</ButtonLink>}
      />
    );
  }
  return <GameView key={game.id} game={game} initialReviews={detail.data.reviews} />;
}

function InfoRow({ icon, label, children }: { icon: IconName; label: string; children: string }) {
  return (
    <div className="grid grid-cols-[minmax(4.5rem,auto)_minmax(0,1fr)] gap-x-4 py-3 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
      <dt className="flex items-start gap-1.5 text-sm leading-relaxed font-semibold text-muted">
        <Icon name={icon} size="1.1em" className="mt-[0.3em]" />
        {label}
      </dt>
      <dd className="min-w-0 text-base leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

function GameView({ game, initialReviews }: { game: Game; initialReviews: PageResult<GameReview> | null }) {
  const adapter = useDataAdapter();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<GameReview[]>(initialReviews?.items ?? []);
  const [total, setTotal] = useState(initialReviews?.total ?? 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const summary = game.ratingSummary;
  const players = formatPlayers(game);
  const playTime = formatPlayTime(game);
  const average = formatRatingAverage(summary.average);
  const difficultyTotal = REVIEW_DIFFICULTIES.reduce((sum, key) => sum + summary.difficulty[key], 0);

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await adapter.listGameReviews(game.id, { limit: GAME_REVIEW_PAGE_SIZE, offset: reviews.length });
      setReviews((prev) => [...prev, ...next.items.filter((item) => !prev.some((existing) => existing.id === item.id))]);
      setTotal(next.total);
    } catch (error) {
      setMoreError(getErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleSpoiler = (reviewId: string) => {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(reviewId)) next.delete(reviewId);
      else next.add(reviewId);
      return next;
    });
  };

  const report = (review: GameReview) => {
    const here = gamePath(game.id);
    if (!user) {
      saveReturnTo(here);
      navigate('/login');
      return;
    }
    if (!user.onboarded) {
      saveReturnTo(here);
      navigate(ONBOARDING_PATH);
      return;
    }
    setReportTarget({ type: 'review', id: review.id, label: `후기 작성자 ${review.authorNickname}` });
  };

  return (
    <PageContainer className="pt-2 pb-12 md:pt-4 md:pb-20">
      <BackLink to="/" label="모임 목록" />
      <article aria-labelledby="game-title" className="mt-2 max-w-3xl md:mt-3">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-snug font-semibold text-muted">
          <Badge tone="genre">{getCategoryName(game.categoryId)}</Badge>
          {game.isStory ? (
            <Badge tone="status" data-testid="game-story-badge">
              {STORY_GAME_BADGE}
            </Badge>
          ) : null}
        </p>
        <h1 id="game-title" className="mt-2.5 text-3xl leading-tight font-heavy tracking-detail text-ink text-wrap-ko md:mt-3 md:text-4xl">
          {game.name}
        </h1>

        {players || playTime ? (
          <dl className="mt-5 divide-y divide-border border-y border-border md:mt-6" data-testid="game-info">
            {players ? (
              <InfoRow icon="users" label="인원">
                {players}
              </InfoRow>
            ) : null}
            {playTime ? (
              <InfoRow icon="clock" label="플레이 시간">
                {playTime}
              </InfoRow>
            ) : null}
          </dl>
        ) : null}

        {game.description ? (
          <p className="mt-5 text-base leading-loose whitespace-pre-wrap text-text text-wrap-ko" data-testid="game-description">
            {game.description}
          </p>
        ) : null}

        <section aria-labelledby="game-rating" className="mt-8" data-testid="game-rating-summary">
          <h2 id="game-rating" className="text-lg leading-snug font-heavy text-ink">
            평점
          </h2>
          {summary.count === 0 || average === null ? (
            <p className="mt-3 text-base text-muted">아직 별점이 없어요.</p>
          ) : (
            <div className="mt-3 grid gap-5 rounded-lg border border-border px-4 py-4 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] md:px-5">
              <div>
                <p className="flex items-baseline gap-2">
                  <span className="text-4xl leading-none font-heavy tracking-detail text-ink" data-testid="game-rating-average">
                    {average}
                  </span>
                  <span className="text-sm text-muted">/ 5</span>
                </p>
                <StarDisplay value={summary.average ?? 0} size="1.15rem" label={`평균 별점 ${average}점`} className="mt-2" />
                <p className="mt-1.5 text-sm text-text" data-testid="game-rating-count">
                  후기 {summary.count}개
                </p>
              </div>
              <DifficultyBars difficulty={summary.difficulty} total={difficultyTotal} />
            </div>
          )}
        </section>
      </article>

      <section aria-labelledby="game-reviews" className="mt-12 max-w-3xl md:mt-14">
        <h2 id="game-reviews" className="border-b border-ink pb-3 text-2xl leading-snug font-heavy tracking-section text-ink">
          한 줄 평 <span className="text-lg font-bold text-muted">{total}</span>
        </h2>
        {initialReviews === null ? (
          <p className="py-8 text-md text-muted">후기를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>
        ) : reviews.length === 0 ? (
          <EmptyState
            title="아직 남겨진 한 줄 평이 없어요."
            description="이 게임으로 열린 모임에 참가했다면 모임이 끝난 뒤 14일 안에 후기를 남길 수 있어요."
            headingLevel="h3"
          />
        ) : (
          <>
            <ul role="list" data-testid="game-review-list">
              {reviews.map((review) => (
                <GameReviewItem
                  key={review.id}
                  review={review}
                  revealed={revealed.has(review.id)}
                  onToggle={() => toggleSpoiler(review.id)}
                  onReport={() => report(review)}
                />
              ))}
            </ul>
            {reviews.length < total ? (
              <div className="mt-6 flex flex-col items-center gap-2">
                <Button variant="secondary" onClick={loadMore} loading={loadingMore} loadingLabel="후기를 더 불러오는 중" data-testid="game-review-more">
                  더 보기
                </Button>
                <ErrorText message={moreError} />
              </div>
            ) : null}
          </>
        )}
      </section>

      <ReportDialog open={reportTarget !== null} onClose={() => setReportTarget(null)} targets={reportTarget ? [reportTarget] : []} />
    </PageContainer>
  );
}

/** 난이도 분포 3줄: 막대는 기존 토큰(트랙 soft·테두리 border, 채움 ink)만 쓴다 */
function DifficultyBars({ difficulty, total }: { difficulty: Record<ReviewDifficulty, number>; total: number }) {
  return (
    <div>
      <p className="text-sm font-bold text-ink">난이도</p>
      {total === 0 ? (
        <p className="mt-2 text-sm text-muted">난이도를 고른 후기가 아직 없어요.</p>
      ) : (
        <dl className="mt-2 space-y-2" data-testid="game-difficulty">
          {REVIEW_DIFFICULTIES.map((key) => {
            const count = difficulty[key];
            const percent = Math.round((count / total) * 100);
            return (
              <div key={key} className="grid grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-3">
                <dt className="text-sm text-text">{REVIEW_DIFFICULTY_LABEL[key]}</dt>
                <dd className="h-2.5 overflow-hidden rounded-full border border-border bg-soft" aria-hidden="true">
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${percent}%` }} />
                </dd>
                <dd className="text-right text-sm font-semibold text-ink">{count}명</dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}

function GameReviewItem({
  review,
  revealed,
  onToggle,
  onReport,
}: {
  review: GameReview;
  revealed: boolean;
  onToggle: () => void;
  onReport: () => void;
}) {
  const commentId = useId();
  const hidden = review.hasSpoiler && !revealed;
  return (
    <li className="border-b border-border py-5" data-testid="game-review">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <StarDisplay value={review.gameRating} size="1rem" />
        <span className="text-sm font-bold text-ink">{review.gameRating}점</span>
        {review.difficulty ? <Badge tone="genre">난이도 {REVIEW_DIFFICULTY_LABEL[review.difficulty]}</Badge> : null}
        {review.hasSpoiler ? <Badge tone="status">스포일러</Badge> : null}
      </div>
      {review.hasSpoiler ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-soft px-4 py-3" data-testid="game-review-spoiler">
          <p className="text-md text-text">스포일러가 있는 후기예요</p>
          <Button variant="text" size="sm" onClick={onToggle} aria-expanded={revealed} aria-controls={commentId}>
            {revealed ? '가리기' : '보기'}
          </Button>
        </div>
      ) : null}
      <p
        id={commentId}
        hidden={hidden}
        className="mt-2.5 text-base leading-relaxed whitespace-pre-wrap text-text text-wrap-ko"
        data-testid="game-review-comment"
      >
        {review.comment}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <span className="font-semibold text-text">{review.authorNickname}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={review.createdAt}>{formatFullDate(review.createdAt)}</time>
        <Button
          variant="text"
          size="sm"
          onClick={onReport}
          aria-haspopup="dialog"
          aria-label={`신고 (${review.authorNickname}님의 후기)`}
          className="ml-auto"
        >
          신고
        </Button>
      </div>
    </li>
  );
}
