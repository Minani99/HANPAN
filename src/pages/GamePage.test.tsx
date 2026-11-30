import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { createMockAdapter } from '../data/mock/adapter';
import { createSeedDb, DEV_ACCOUNT_IDS } from '../data/mock/seed';
import { createUnconfiguredAdapter } from '../data/unconfigured';
import { RETURN_TO_STORAGE_KEY } from '../lib/returnTo';
import { renderRoutes } from '../test/renderWithProviders';
import { GamePage } from './GamePage';

const routes: RouteObject[] = [
  { path: '/', element: <p>홈 화면</p> },
  { path: '/login', element: <p>로그인 화면</p> },
  { path: '/games/:id', Component: GamePage },
];

function renderGame(id: string, sessionUserId: string | null = null, adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId })) {
  return { ...renderRoutes(routes, { initialEntries: [`/games/${id}`], adapter }), adapter };
}

afterEach(() => {
  window.sessionStorage.clear();
});

describe('GamePage', () => {
  it('스토리형 게임: 배지·정보·설명, 평점 요약(평균·후기 수·난이도 분포)', async () => {
    renderGame('seed-game-06');
    expect(await screen.findByRole('heading', { level: 1, name: '[예시] 저택의 마지막 밤' })).toBeInTheDocument();
    expect(screen.getByTestId('game-story-badge')).toHaveTextContent('스토리형 · 한 번만 플레이');
    expect(screen.getByTestId('game-info')).toHaveTextContent('5~6명');
    expect(screen.getByTestId('game-info')).toHaveTextContent('약 3시간');
    expect(screen.getByTestId('game-description')).toHaveTextContent('스토리형이에요');
    expect(screen.getByTestId('game-rating-average')).toHaveTextContent('4.5');
    expect(screen.getByRole('img', { name: '평균 별점 4.5점' })).toBeInTheDocument();
    expect(screen.getByTestId('game-rating-count')).toHaveTextContent('후기 2개');
    const difficulty = screen.getByTestId('game-difficulty');
    expect(difficulty).toHaveTextContent('쉬움0명');
    expect(difficulty).toHaveTextContent('보통1명');
    expect(difficulty).toHaveTextContent('어려움1명');
  });

  it('스포일러 후기는 가려 두고 "보기"(aria-expanded)로 펼친다. 작성자 닉네임·날짜·별점', async () => {
    const user = userEvent.setup();
    renderGame('seed-game-06');
    const items = await screen.findAllByTestId('game-review');
    expect(items).toHaveLength(2);
    const spoiler = items.find((item) => within(item).queryByTestId('game-review-spoiler'))!;
    expect(spoiler).toHaveTextContent('예시사용자A');
    expect(within(spoiler).getByRole('img', { name: '별점 5점' })).toBeInTheDocument();
    const comment = within(spoiler).getByTestId('game-review-comment');
    expect(comment).not.toBeVisible();
    const toggle = within(spoiler).getByRole('button', { name: '보기' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', comment.id);
    await user.click(toggle);
    expect(comment).toBeVisible();
    expect(comment).toHaveTextContent('범인이 밝혀질 때');
    expect(within(spoiler).getByRole('button', { name: '가리기' })).toHaveAttribute('aria-expanded', 'true');
    // 스포일러가 아닌 후기는 바로 보인다
    const plain = items.find((item) => item !== spoiler)!;
    expect(within(plain).getByTestId('game-review-comment')).toBeVisible();
    expect(within(plain).queryByRole('button', { name: '보기' })).not.toBeInTheDocument();
  });

  it('후기가 없는 게임: 별점 없음 + 빈 상태', async () => {
    renderGame('seed-game-02');
    expect(await screen.findByRole('heading', { level: 1, name: '딕싯' })).toBeInTheDocument();
    expect(screen.getByTestId('game-rating-summary')).toHaveTextContent('아직 별점이 없어요.');
    expect(screen.getByRole('heading', { name: '아직 남겨진 한 줄 평이 없어요.' })).toBeInTheDocument();
  });

  it('없거나 비활성인 게임은 404 안내(서비스 설정 전에도 가짜 데이터 없이 404)', async () => {
    renderGame('seed-game-08');
    expect(await screen.findByRole('heading', { level: 1, name: '게임을 찾을 수 없어요.' })).toBeInTheDocument();
    cleanup();
    renderGame('no-such-game');
    expect(await screen.findByRole('heading', { level: 1, name: '게임을 찾을 수 없어요.' })).toBeInTheDocument();
  });

  it('서비스 설정 전(unconfigured)에는 게임이 없다', async () => {
    renderGame('seed-game-01', null, createUnconfiguredAdapter() as never);
    expect(await screen.findByRole('heading', { level: 1, name: '게임을 찾을 수 없어요.' })).toBeInTheDocument();
  });

  it('"더 보기"로 다음 페이지를 이어 붙인다(10개씩)', async () => {
    const user = userEvent.setup();
    const db = createSeedDb(new Date());
    const base = db.reviews.find((review) => review.id === 'seed-review-01')!;
    for (let index = 0; index < 11; index += 1) {
      db.reviews.push({
        ...base,
        id: `extra-review-${index}`,
        reviewerId: `seed-guest-0${(index % 9) + 1}`,
        comment: `[예시] 추가 후기 ${index}`,
        createdAt: new Date(Date.parse(base.createdAt) - (index + 1) * 60_000).toISOString(),
      });
    }
    renderGame('seed-game-01', null, createMockAdapter({ delayMs: 0, persist: false, db }));
    expect(await screen.findAllByTestId('game-review')).toHaveLength(10);
    expect(screen.getByRole('heading', { level: 2, name: /한 줄 평/ })).toHaveTextContent('13');
    await user.click(screen.getByTestId('game-review-more'));
    await waitFor(() => expect(screen.getAllByTestId('game-review')).toHaveLength(13));
    expect(screen.queryByTestId('game-review-more')).not.toBeInTheDocument();
  });

  it('신고: 후기 id로 작성자 신고(대상 "후기 작성자 닉네임"), 비로그인이면 returnTo를 저장하고 로그인으로', async () => {
    const user = userEvent.setup();
    const { adapter } = renderGame('seed-game-06', DEV_ACCOUNT_IDS.userB);
    const items = await screen.findAllByTestId('game-review');
    const aReview = items.find((item) => item.textContent?.includes('예시사용자A'))!;
    await user.click(within(aReview).getByRole('button', { name: '신고 (예시사용자A님의 후기)' }));
    const dialog = screen.getByRole('dialog', { name: '신고하기' });
    expect(dialog).toHaveTextContent('신고 대상: 후기 작성자 예시사용자A');
    await user.click(within(dialog).getByRole('radio', { name: '부적절한 내용' }));
    await user.click(within(dialog).getByRole('button', { name: '신고하기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('신고가 접수됐어요');
    const report = (adapter as ReturnType<typeof createMockAdapter>)
      .snapshot()
      .reports.find((item) => item.reporterId === DEV_ACCOUNT_IDS.userB);
    expect(report).toMatchObject({ targetType: 'user', targetUserId: DEV_ACCOUNT_IDS.hostA, targetReviewId: 'seed-review-04' });
  });

  it('신고: 비로그인이면 로그인으로(returnTo = 게임 페이지)', async () => {
    const user = userEvent.setup();
    const { router } = renderGame('seed-game-06');
    const [first] = await screen.findAllByTestId('game-review');
    await user.click(within(first!).getByRole('button', { name: /^신고/ }));
    expect(window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY)).toBe('/games/seed-game-06');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });
});
