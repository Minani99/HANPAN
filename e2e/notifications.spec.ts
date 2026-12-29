import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, loginAs, logout, resetMockData, waitForPage } from './helpers';

/** 앱 안 알림과 켜기/끄기(마이그레이션 14, mock): 신청 → 모임장에게 알림 → 끄면 더 오지 않는다 */
test.describe('알림', () => {
  test.beforeEach(async ({ page }) => {
    await resetMockData(page);
  });

  test('참가 신청이 모임장 알림으로 오고, 알림을 끄면 신청 취소는 알림으로 오지 않는다', async ({ page }) => {
    const meetingPath = '/meetings/seed-meeting-13'; // 예시사용자A가 연 승인제 모임
    await loginAs(page, '예시사용자B');
    await page.goto(meetingPath);
    await waitForPage(page);
    await page.getByRole('button', { name: '참가 신청하기 (승인제)' }).click();
    await page.getByRole('dialog', { name: '참가 신청' }).getByRole('button', { name: '신청하기' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await logout(page);

    await loginAs(page, '예시사용자A');
    await expect(page.getByTestId('notification-bell')).toHaveAccessibleName('알림, 읽지 않음 3개');
    await page.getByTestId('notification-bell').click();
    await expect(page.getByTestId('notification-item').first()).toContainText('새 참가 신청이 들어왔어요.');
    await page.getByRole('button', { name: '알림 설정' }).click();
    const dialog = page.getByRole('dialog', { name: '알림 설정' });
    await dialog.getByRole('switch', { name: '알림 받기' }).click();
    await expect(page.getByText('알림이 꺼져 있어요. 알림 설정에서')).toBeVisible();
    await dialog.getByRole('button', { name: '닫기' }).click();
    await page.getByTestId('notification-item').first().getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`${meetingPath}/participants$`));
    await expect(page.getByTestId('notification-bell')).toHaveAccessibleName('알림, 읽지 않음 2개');
    await logout(page);

    await loginAs(page, '예시사용자B');
    await page.goto(meetingPath);
    await waitForPage(page);
    await page.getByRole('button', { name: '신청 취소' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /신청 취소/ }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await logout(page);

    await loginAs(page, '예시사용자A');
    await page.goto('/notifications');
    await expect(page.getByTestId('notification-item')).toHaveCount(4);
    await expect(page.getByTestId('notification-list')).not.toContainText('신청을 취소했어요');
  });

  for (const width of [320, 390, 1280]) {
    test(`${width}px에서 헤더 종과 알림 화면이 넘치지 않는다`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await loginAs(page, '예시사용자A');
      await page.goto('/notifications');
      await expect(page.getByTestId('notification-badge')).toHaveText('2');
      await expectNoHorizontalOverflow(page, `알림 ${width}`);
      const header = await page.locator('header').first().boundingBox();
      expect(header!.height).toBeLessThanOrEqual(80);
    });
  }
});
