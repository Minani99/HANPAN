import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, loginAs, logout, resetMockData, waitForPage } from './helpers';
import { VIEWPORTS } from './viewports';

/**
 * 모임 후기·평점(마이그레이션 10) E2E — mock. 테스트마다 새 브라우저 컨텍스트 + mock 저장소 초기화.
 * - 예시사용자A: seed-meeting-17(코드네임, 이틀 전 종료, 확정·출석, 아직 후기 없음)에 후기 작성
 * - 게임 페이지(/games/:id): 스포일러 가림·보기, 관리자 숨김 → 공개 목록에서 사라짐
 * - 모임 만들기에서 등록된 게임 선택 → 상세의 게임 줄이 게임 페이지 링크
 */

test.beforeEach(async ({ page }) => {
  await resetMockData(page);
});

test.describe('후기 작성', () => {
  test('A 로그인 → 끝난 모임 상세 → 후기 남기기 → 저장 → 게임 페이지에 반영, 모임장 칭찬 수가 늘어남', async ({ page }) => {
    await page.goto('/login');
    await loginAs(page, '예시사용자A');

    // 내 모임 '완료' 탭의 '후기 남기기' 링크로 상세에 들어간다
    await page.goto('/my/meetings?tab=done');
    await waitForPage(page);
    const row = page.locator('li').filter({ hasText: '[예시] 지난 주말 코드네임 번개' });
    await row.getByTestId('my-review-link').click();
    await expect(page).toHaveURL(/\/meetings\/seed-meeting-17$/);
    await waitForPage(page);

    const praise = page.getByTestId('meeting-host-praise');
    await expect(praise).toContainText('칭찬 3');
    const cta = page.getByTestId('detail-cta-content');
    await expect(cta).toHaveAttribute('data-kind', 'review');
    await expect(cta).toContainText(/\d+월 \d+일까지 쓸 수 있어요/);
    await cta.getByRole('button', { name: '후기 남기기' }).click();

    const dialog = page.getByRole('dialog', { name: '후기 남기기' });
    await expect(dialog).toBeVisible();
    // 빈 후기는 저장하지 않는다(폼 오류)
    await dialog.getByTestId('review-submit').click();
    await expect(dialog.getByTestId('review-form-error')).toContainText('별점이나 칭찬 태그 중 하나 이상 남겨 주세요.');
    // 별점: 라디오 그룹 — 키보드로 고르고(Space) 화살표 키로 조정
    await dialog.getByRole('radio', { name: '별점 3점' }).focus();
    await page.keyboard.press('Space');
    await expect(dialog.getByRole('radio', { name: '별점 3점' })).toBeChecked();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('radio', { name: '별점 5점' })).toBeChecked();
    await dialog.getByRole('button', { name: '보통' }).click();
    await dialog.getByLabel('한 줄 평 (선택)').fill('E2E 확인용 한 줄 평이에요. 팀플레이가 재밌어요.');
    await dialog.getByRole('button', { name: '분위기를 잘 이끌어요' }).click();
    await dialog.getByRole('button', { name: '또 같이 하고 싶어요' }).click();
    await dialog.getByTestId('review-submit').click();

    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status').filter({ hasText: '후기를 남겼어요' })).toBeVisible();
    await expect(praise).toContainText('칭찬 4');
    await expect(cta.getByRole('button', { name: '후기 수정' })).toBeVisible();

    // 새로고침해도 유지(mock 저장소)
    await page.reload();
    await waitForPage(page);
    await expect(page.getByTestId('meeting-host-praise')).toContainText('칭찬 4');

    // 게임 줄 → 게임 페이지: 내 한 줄 평이 보이고 후기 수가 늘었다(코드네임 3개 → 4개)
    await page.getByTestId('meeting-game-link').click();
    await expect(page).toHaveURL(/\/games\/seed-game-01$/);
    await expect(page.getByRole('heading', { level: 1, name: '코드네임' })).toBeVisible();
    await expect(page.getByTestId('game-rating-count')).toHaveText('후기 4개');
    const mine = page.getByTestId('game-review').filter({ hasText: 'E2E 확인용 한 줄 평' });
    await expect(mine).toHaveCount(1);
    await expect(mine).toContainText('예시사용자A');
    await expect(mine).toContainText('난이도 보통');

    // 내 모임 '완료' 탭: 이제 '후기 작성함' 배지
    await page.goto('/my/meetings?tab=done');
    await expect(page.locator('li').filter({ hasText: '[예시] 지난 주말 코드네임 번개' }).getByTestId('my-review-badge')).toHaveText('후기 작성함');
  });

  test('결석 처리된 모임은 이유만 보이고 후기 버튼이 없다', async ({ page }) => {
    await page.goto('/login');
    await loginAs(page, '예시사용자A');
    await page.goto('/meetings/seed-meeting-20');
    await waitForPage(page);
    const cta = page.getByTestId('detail-cta-content');
    await expect(cta).toContainText('결석 처리된 모임은 후기를 남길 수 없어요.');
    await expect(cta.getByRole('button', { name: /후기/ })).toHaveCount(0);
  });
});

test.describe('게임 페이지', () => {
  test('스포일러 후기는 가려 두고 "보기"로 펼친다(aria-expanded), 스토리형 배지·평점 요약', async ({ page }) => {
    await page.goto('/games/seed-game-06');
    await expect(page.getByRole('heading', { level: 1, name: '[예시] 저택의 마지막 밤' })).toBeVisible();
    await expect(page.getByTestId('game-story-badge')).toHaveText('스토리형 · 한 번만 플레이');
    await expect(page.getByTestId('game-rating-average')).toHaveText('4.5');
    const spoiler = page.getByTestId('game-review').filter({ has: page.getByTestId('game-review-spoiler') });
    await expect(spoiler.getByText('스포일러가 있는 후기예요')).toBeVisible();
    const comment = spoiler.getByTestId('game-review-comment');
    await expect(comment).toBeHidden();
    const toggle = spoiler.getByRole('button', { name: '보기' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(comment).toBeVisible();
    await expect(spoiler.getByRole('button', { name: '가리기' })).toHaveAttribute('aria-expanded', 'true');
  });

  test('관리자가 후기를 숨기면 게임 페이지 목록·평점에서 사라진다 → 해제하면 돌아온다', async ({ page }) => {
    const target = '[예시] 처음인데도 금방 익혔어요.';
    await page.goto('/games/seed-game-01');
    await expect(page.getByTestId('game-review').filter({ hasText: target })).toHaveCount(1);
    await expect(page.getByTestId('game-rating-count')).toHaveText('후기 3개');

    await page.goto('/login');
    await loginAs(page, '예시관리계정');
    await page.goto('/admin?tab=reviews');
    const row = page.getByTestId('admin-review').filter({ hasText: target });
    await row.getByRole('button', { name: '숨기기' }).click();
    const dialog = page.getByRole('dialog', { name: '이 후기를 숨길까요?' });
    await expect(dialog.getByRole('button', { name: '숨기기' })).toBeDisabled();
    await dialog.getByLabel('숨김 사유 (필수)').fill('E2E 숨김 확인');
    await dialog.getByRole('button', { name: '숨기기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '후기를 숨겼어요.' })).toBeVisible();
    await expect(row).toContainText('숨김 사유: E2E 숨김 확인');

    await page.goto('/games/seed-game-01');
    await expect(page.getByRole('heading', { level: 1, name: '코드네임' })).toBeVisible();
    await expect(page.getByTestId('game-review').filter({ hasText: target })).toHaveCount(0);
    await expect(page.getByTestId('game-rating-count')).toHaveText('후기 2개');

    await page.goto('/admin?tab=reviews');
    await page.getByRole('button', { name: '숨김만' }).click();
    await page.getByTestId('admin-review').filter({ hasText: target }).getByRole('button', { name: '숨김 해제' }).click();
    await page.getByRole('dialog', { name: '숨김을 해제할까요?' }).getByRole('button', { name: '숨김 해제' }).click();
    await expect(page.getByText('숨긴 후기가 없어요.')).toBeVisible();
    await page.goto('/games/seed-game-01');
    await expect(page.getByTestId('game-review').filter({ hasText: target })).toHaveCount(1);
  });

  test('없거나 비활성인 게임은 404 안내', async ({ page }) => {
    await page.goto('/games/seed-game-08');
    await expect(page.getByRole('heading', { level: 1, name: '게임을 찾을 수 없어요.' })).toBeVisible();
  });

  test('게임 페이지·관리자 게임/후기 탭 6개 뷰포트 가로 넘침 없음', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/login');
    await loginAs(page, '예시관리계정');
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      for (const path of ['/games/seed-game-06', '/admin?tab=games', '/admin?tab=reviews']) {
        await page.goto(path);
        await waitForPage(page);
        await expectNoHorizontalOverflow(page, `${path} ${viewport.width}px`);
      }
    }
  });
});

test.describe('모임 만들기의 게임 선택', () => {
  test('장르 → 등록된 게임 선택 → 생성 → 상세의 게임 줄이 게임 페이지 링크, 장르를 바꾸면 선택이 풀린다', async ({ page }) => {
    await page.goto('/login');
    await loginAs(page, '예시사용자B');
    await page.goto('/meetings/new');
    await waitForPage(page);

    // 장르 전 · 게임 없는 장르: 직접 입력 칸만
    await expect(page.getByLabel('게임 선택 (선택)')).toHaveCount(0);
    await page.locator('label').filter({ hasText: /^전략$/ }).click();
    const select = page.getByLabel('게임 선택 (선택)');
    await select.selectOption({ label: '카탄' });
    await expect(page.getByLabel('게임명 (선택)')).toHaveCount(0);
    await page.locator('label').filter({ hasText: /^파티·캐주얼$/ }).click();
    await expect(select).toHaveValue('');
    await page.locator('label').filter({ hasText: /^전략$/ }).click();
    await select.selectOption({ label: '카탄' });

    await page.getByLabel('모임 제목').fill('E2E 게임 선택 모임');
    await page.getByLabel('시작 시간').selectOption('20:00');
    await page.getByLabel('권역').selectOption('dunsan_tanbang');
    await page.getByRole('button', { name: '모임 만들기' }).click();

    await expect(page).toHaveURL(/\/meetings\/mock-meeting-\d+$/);
    const gameLink = page.getByTestId('meeting-game-link');
    await expect(gameLink).toHaveText('카탄');
    await expect(gameLink).toHaveAttribute('href', '/games/seed-game-04');
    await expect(page.getByTestId('meeting-game-rating')).toContainText('4.0 (2');
    await gameLink.click();
    await expect(page.getByRole('heading', { level: 1, name: '카탄' })).toBeVisible();
  });

  test('스토리형 게임을 이미 플레이한 사람에게는 상세에 안내가 나온다', async ({ page }) => {
    await page.goto('/login');
    await loginAs(page, '예시사용자A');
    await page.goto('/meetings/seed-meeting-04');
    await waitForPage(page);
    await expect(page.getByTestId('story-played-notice')).toHaveText(
      '이미 플레이한 스토리 게임이에요. 같은 시나리오라면 내용이 겹칠 수 있어요.',
    );
    await logout(page);
    await loginAs(page, '예시사용자B');
    await page.goto('/meetings/seed-meeting-04');
    await waitForPage(page);
    // B도 seed-meeting-18(같은 게임)에 출석했다
    await expect(page.getByTestId('story-played-notice')).toBeVisible();
  });
});
