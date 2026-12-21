import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteObject } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { RequireAuth } from '../../auth/RequireAuth';
import { __setMockFailure, createMockAdapter } from '../../data/mock/adapter';
import type { MockDb, MockFeedbackRecord } from '../../data/mock/records';
import { DEV_ACCOUNT_IDS, createSeedDb } from '../../data/mock/seed';
import { formatFullDateTime } from '../../lib/date';
import { AdminPage } from '../../pages/AdminPage';
import { renderRoutes } from '../../test/renderWithProviders';

afterEach(() => {
  __setMockFailure(null);
});

const routes: RouteObject[] = [
  { path: '/', element: <p>홈 화면</p> },
  { path: '/login', element: <p>로그인 화면</p> },
  { Component: RequireAuth, children: [{ path: '/admin', Component: AdminPage }] },
];

function renderFeedbackTab(db?: MockDb) {
  const adapter = createMockAdapter({ delayMs: 0, persist: false, sessionUserId: DEV_ACCOUNT_IDS.admin, ...(db ? { db } : {}) });
  const result = renderRoutes(routes, { initialEntries: ['/admin?tab=feedback'], adapter });
  return { ...result, mock: adapter };
}

function extraFeedback(count: number, now: Date): MockFeedbackRecord[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `extra-feedback-${String(index + 1).padStart(2, '0')}`,
    userId: DEV_ACCOUNT_IDS.userB,
    category: 'other' as const,
    body: `추가 의견 ${index + 1}`,
    pagePath: '/',
    appVersion: '0.9.0 local',
    status: 'new' as const,
    adminNote: null,
    // 시드 의견(3시간 전)보다 최근, 번호가 작을수록 최신
    createdAt: new Date(now.getTime() - (index + 1) * 60_000).toISOString(),
    handledAt: null,
    handledBy: null,
  }));
}

describe('AdminFeedbackTab (관리자 · 의견)', () => {
  it('기본은 "새 의견": 종류·상태 배지, 줄바꿈을 지킨 본문, 닉네임, 화면 경로·앱 버전, KST 시각', async () => {
    const { mock } = renderFeedbackTab();
    expect(await screen.findByRole('tab', { name: '의견' })).toHaveAttribute('aria-selected', 'true');
    const group = screen.getByRole('group', { name: '의견 상태' });
    expect(within(group).getAllByRole('button').map((chip) => chip.textContent)).toEqual(['새 의견', '확인함', '처리 완료', '전체']);
    expect(within(group).getByRole('button', { name: '새 의견' })).toHaveAttribute('aria-pressed', 'true');

    const rows = await screen.findAllByTestId('admin-feedback-item');
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    const seed = mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-01')!;
    expect(row).toHaveTextContent('버그·불편');
    expect(within(row).getByTestId('admin-feedback-status')).toHaveTextContent('새 의견');
    const body = within(row).getByTestId('admin-feedback-body');
    expect(body.textContent).toBe('[예시] 지역 선택 창을 닫으면 화면이 맨 위로 올라가요.\n휴대폰에서 두 번 겪었어요.');
    expect(body).toHaveClass('whitespace-pre-wrap');
    expect(row).toHaveTextContent(`보낸 사람 예시참가자04 · ${formatFullDateTime(seed.createdAt)}`);
    expect(within(row).getByTestId('admin-feedback-context')).toHaveTextContent('화면 /meetings · 앱 버전 0.9.0 local');
    expect(row).not.toHaveTextContent('@');
    expect(within(row).getByRole('button', { name: '확인함' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: '처리 완료' })).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: '다시 새 의견으로' })).toBeNull();
    expect(screen.getByTestId('admin-feedback-total')).toHaveTextContent('총 1건');
  });

  it('"확인함" + 메모 → 새 의견 목록에서 빠지고(빈 상태로 포커스) 확인함 목록에 메모와 함께 나온다', async () => {
    const user = userEvent.setup();
    const { mock } = renderFeedbackTab();
    const row = await screen.findByTestId('admin-feedback-item');
    const note = within(row).getByLabelText('메모 (선택 · 운영자만 봐요)');
    expect(note).toHaveAttribute('maxLength', '200');
    await user.type(note, '  재현 확인 중  ');
    await user.click(within(row).getByRole('button', { name: '확인함' }));
    expect(await screen.findByText('의견을 확인함으로 표시했어요.')).toBeInTheDocument();
    expect(await screen.findByText('새 의견이 없어요.')).toBeInTheDocument();
    expect(screen.getByText('새 의견이 없어요.').closest('[tabindex="-1"]')).toHaveFocus();
    expect(mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-01')).toMatchObject({
      status: 'read',
      adminNote: '재현 확인 중',
      handledBy: DEV_ACCOUNT_IDS.admin,
    });

    await user.click(screen.getByRole('button', { name: '확인함' }));
    const read = await screen.findByTestId('admin-feedback-item');
    expect(within(read).getByTestId('admin-feedback-status')).toHaveTextContent('확인함');
    expect(within(read).getByLabelText('메모 (선택 · 운영자만 봐요)')).toHaveValue('재현 확인 중');
    expect(within(read).getByRole('button', { name: '처리 완료' })).toBeInTheDocument();
    expect(within(read).getByRole('button', { name: '다시 새 의견으로' })).toBeInTheDocument();
  });

  it('"처리 완료"만 확인 대화상자를 거친다(그대로 두기 → 변화 없음, 처리 완료 → 저장)', async () => {
    const user = userEvent.setup();
    const { mock } = renderFeedbackTab();
    const row = await screen.findByTestId('admin-feedback-item');
    await user.click(within(row).getByRole('button', { name: '처리 완료' }));
    let dialog = screen.getByRole('dialog', { name: '이 의견을 처리 완료로 바꿀까요?' });
    await user.click(within(dialog).getByRole('button', { name: '그대로 두기' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-01')?.status).toBe('new');

    await user.click(within(row).getByRole('button', { name: '처리 완료' }));
    dialog = screen.getByRole('dialog', { name: '이 의견을 처리 완료로 바꿀까요?' });
    await user.click(within(dialog).getByRole('button', { name: '처리 완료' }));
    expect(await screen.findByText('의견을 처리 완료로 바꿨어요.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('새 의견이 없어요.')).toBeInTheDocument();
    expect(mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-01')).toMatchObject({ status: 'done', adminNote: null });
  });

  it('"전체": 모든 상태를 최신순으로, 상태를 바꾸면 그 자리에서 배지가 바뀌고 포커스는 그 의견의 첫 버튼으로', async () => {
    const user = userEvent.setup();
    const { mock } = renderFeedbackTab();
    await screen.findByTestId('admin-feedback-item');
    await user.click(screen.getByRole('button', { name: '전체' }));
    await waitFor(() => expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(2));
    const rows = screen.getAllByTestId('admin-feedback-item');
    expect(rows[0]).toHaveTextContent('[예시] 지역 선택 창을');
    expect(rows[1]).toHaveTextContent('[예시] 모임 시작 하루 전에');
    expect(within(rows[1]!).getByTestId('admin-feedback-status')).toHaveTextContent('처리 완료');
    expect(within(rows[1]!).getByLabelText('메모 (선택 · 운영자만 봐요)')).toHaveValue('[예시] 알림은 다음 단계에서 검토');
    expect(rows[1]).toHaveTextContent('처리 ');

    await user.click(within(rows[1]!).getByRole('button', { name: '다시 새 의견으로' }));
    expect(await screen.findByText('의견을 다시 새 의견으로 돌렸어요.')).toBeInTheDocument();
    const after = screen.getAllByTestId('admin-feedback-item');
    expect(after).toHaveLength(2);
    expect(within(after[1]!).getByTestId('admin-feedback-status')).toHaveTextContent('새 의견');
    expect(within(after[1]!).getByRole('button', { name: '확인함' })).toHaveFocus();
    expect(mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-02')).toMatchObject({
      status: 'new',
      handledAt: null,
      handledBy: null,
    });
  });

  it('탈퇴 요청한 사용자의 의견은 "탈퇴한 사용자", 경로·버전이 없으면 "기록 없음"', async () => {
    const now = new Date();
    const db = createSeedDb(now);
    db.profiles = db.profiles.map((profile) => (profile.id === 'seed-guest-04' ? { ...profile, status: 'deletion_requested' } : profile));
    db.feedback = db.feedback.map((item) => (item.id === 'seed-feedback-01' ? { ...item, pagePath: null, appVersion: null } : item));
    renderFeedbackTab(db);
    const row = await screen.findByTestId('admin-feedback-item');
    expect(row).toHaveTextContent('보낸 사람 탈퇴한 사용자');
    expect(row).not.toHaveTextContent('예시참가자04');
    expect(within(row).getByTestId('admin-feedback-context')).toHaveTextContent('화면 기록 없음 · 앱 버전 기록 없음');
  });

  it('"더 보기": 20개씩 이어 붙이고, 다 불러오면 버튼이 사라진다. 실패하면 버튼 아래 오류', async () => {
    const user = userEvent.setup();
    const now = new Date();
    const db = createSeedDb(now);
    db.feedback = [...db.feedback, ...extraFeedback(24, now)];
    renderFeedbackTab(db);
    await waitFor(() => expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(20));
    expect(screen.getByTestId('admin-feedback-total')).toHaveTextContent('총 25건');

    __setMockFailure({ methods: ['adminListFeedback'], times: 1 });
    await user.click(screen.getByTestId('admin-feedback-more'));
    expect(await screen.findByRole('alert')).toHaveTextContent('연결이 불안정해요.');
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(20);

    await user.click(screen.getByTestId('admin-feedback-more'));
    await waitFor(() => expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(25));
    expect(screen.queryByTestId('admin-feedback-more')).toBeNull();
    const ids = screen.getAllByTestId('admin-feedback-body').map((body) => body.textContent);
    expect(new Set(ids).size).toBe(25);
    expect(ids.at(-1)).toContain('[예시] 지역 선택 창을');
  });

  it('목록을 못 불러오면 오류 상태 + 다시 시도', async () => {
    const user = userEvent.setup();
    __setMockFailure({ methods: ['adminListFeedback'], times: 1 });
    renderFeedbackTab();
    expect(await screen.findByRole('heading', { name: '의견 목록을 불러오지 못했어요.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(await screen.findByTestId('admin-feedback-item')).toBeInTheDocument();
  });

  it('상태 변경이 실패하면 그 의견 아래 오류, 목록은 그대로(NOT_FOUND → 새로고침 안내)', async () => {
    const user = userEvent.setup();
    const { mock } = renderFeedbackTab();
    const row = await screen.findByTestId('admin-feedback-item');
    __setMockFailure({ methods: ['adminUpdateFeedback'], times: 1, code: 'NOT_FOUND' });
    await user.click(within(row).getByRole('button', { name: '확인함' }));
    expect(await within(row).findByRole('alert')).toHaveTextContent('대상을 찾을 수 없어요. 새로고침해 주세요.');
    expect(screen.getAllByTestId('admin-feedback-item')).toHaveLength(1);
    expect(mock.snapshot().feedback.find((item) => item.id === 'seed-feedback-01')?.status).toBe('new');
  });
});
