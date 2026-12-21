import { expect, test } from '@playwright/test';
import { loginAs, logout, resetMockData, waitForPage } from './helpers';

/**
 * 앱 안 의견 보내기(베타 테스트 — 마이그레이션 13, mock).
 * 비로그인으로 푸터 "의견 보내기" → 로그인 → 보던 화면으로 돌아와 보내기 → 관리자 "의견" 탭에서 확인하고 상태를 바꾼다.
 */
test.describe('의견 보내기', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockData(page);
  });

  test('푸터 의견 보내기(비로그인 → 로그인 후 같은 화면) → 관리자 의견 탭에서 확인·확인함 처리', async ({ page }) => {
    await page.goto('/meetings/seed-meeting-01?from=e2e');
    await waitForPage(page);
    await page.getByRole('contentinfo').getByRole('button', { name: '의견 보내기' }).click();
    await page.waitForURL((url) => url.pathname === '/login');
    await loginAs(page, '예시사용자A');
    // 로그인 뒤 보던 화면(쿼리 포함)으로 돌아온다
    await expect(page).toHaveURL(/\/meetings\/seed-meeting-01\?from=e2e$/);
    await waitForPage(page);

    await page.getByRole('contentinfo').getByRole('button', { name: '의견 보내기' }).click();
    const dialog = page.getByRole('dialog', { name: '의견 보내기' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('보낸 화면과 앱 버전이 함께 저장돼요. 전화번호 같은 개인정보는 적지 말아 주세요.');
    // 종류를 고르지 않으면 보내지 않는다
    await dialog.getByLabel('내용 (필수)').fill('E2E 의견: 모임 시작 전에 알림이 오면 좋겠어요.\n두 번째 줄');
    await dialog.getByRole('button', { name: '보내기' }).click();
    await expect(dialog).toContainText('의견 종류를 골라 주세요.');
    await dialog.getByRole('radio', { name: '바라는 기능' }).check();
    await dialog.getByRole('button', { name: '보내기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '의견을 보냈어요. 고마워요!' })).toBeVisible();
    await expect(dialog).toBeHidden();

    await logout(page);
    await loginAs(page, '예시관리계정');
    await page.goto('/admin?tab=feedback');
    await waitForPage(page);
    await expect(page.getByRole('tab', { name: '의견' })).toHaveAttribute('aria-selected', 'true');
    const item = page.getByTestId('admin-feedback-item').filter({ hasText: 'E2E 의견' });
    await expect(item).toBeVisible();
    await expect(item).toContainText('바라는 기능');
    await expect(item.getByTestId('admin-feedback-status')).toHaveText('새 의견');
    await expect(item).toContainText('보낸 사람 예시사용자A');
    // 줄바꿈을 지키고(접지 않음), 보낸 화면은 쿼리 없이
    await expect(item.getByTestId('admin-feedback-body')).toHaveText('E2E 의견: 모임 시작 전에 알림이 오면 좋겠어요.\n두 번째 줄');
    await expect(item.getByTestId('admin-feedback-context')).toContainText(/화면 \/meetings\/seed-meeting-01 · 앱 버전 \d+\.\d+\.\d+ \S+/);
    await expect(item.getByTestId('admin-feedback-context')).not.toContainText('from=e2e');

    await item.getByLabel('메모 (선택 · 운영자만 봐요)').fill('E2E 확인');
    await item.getByRole('button', { name: '확인함' }).click();
    await expect(page.getByRole('status').filter({ hasText: '의견을 확인함으로 표시했어요.' })).toBeVisible();
    await expect(item).toBeHidden();
    await page.getByRole('group', { name: '의견 상태' }).getByRole('button', { name: '확인함' }).click();
    const read = page.getByTestId('admin-feedback-item').filter({ hasText: 'E2E 의견' });
    await expect(read.getByTestId('admin-feedback-status')).toHaveText('확인함');
    await expect(read.getByLabel('메모 (선택 · 운영자만 봐요)')).toHaveValue('E2E 확인');
  });
});
