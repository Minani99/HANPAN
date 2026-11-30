import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CategoryId, Game, MeetingInput } from '../../data/types';
import { createDefaultMeetingValues, type MeetingFormValues } from '../../domain/meetingSchema';
import { addDaysToDateKey, toKstDateKey } from '../../lib/date';
import { renderInRouter } from '../../test/renderWithProviders';
import { MeetingForm } from './MeetingForm';

function game(id: string, name: string, categoryId: CategoryId, overrides: Partial<Game> = {}): Game {
  return {
    id,
    name,
    categoryId,
    minPlayers: 3,
    maxPlayers: 4,
    playMinutes: 90,
    isStory: false,
    description: '',
    isActive: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    ratingSummary: { average: null, count: 0, difficulty: { easy: 0, normal: 0, hard: 0 } },
    ...overrides,
  };
}

const GAMES = [
  game('g-catan', '카탄', 'strategy'),
  game('g-mars', '테라포밍 마스', 'strategy', { minPlayers: 1, maxPlayers: 5, playMinutes: 120 }),
  game('g-mystery', '[예시] 저택의 마지막 밤', 'murder_mystery', { isStory: true, minPlayers: 5, maxPlayers: 6, playMinutes: 180 }),
];

function renderForm(options: { mode?: 'create' | 'edit'; initial?: Partial<MeetingFormValues>; games?: readonly Game[] } = {}) {
  const onSubmit = vi.fn(async (_input: MeetingInput) => {});
  const date = addDaysToDateKey(toKstDateKey(new Date()), 5);
  const initialValues = { ...createDefaultMeetingValues(new Date()), date, ...options.initial };
  renderInRouter(
    <MeetingForm mode={options.mode ?? 'create'} initialValues={initialValues} games={options.games ?? GAMES} onSubmit={onSubmit} cancelTo="/" />,
  );
  return { onSubmit };
}

async function fillRest(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('모임 제목'), '게임 선택 확인 모임');
  await user.selectOptions(screen.getByLabelText('권역'), 'dunsan_tanbang');
}

const chooseCategory = (user: ReturnType<typeof userEvent.setup>, label: string) =>
  user.click(screen.getByRole('radio', { name: label }));

describe('MeetingForm 게임 선택', () => {
  it('장르를 고르기 전·게임이 없는 장르는 직접 입력 칸만, 게임이 있는 장르는 그 장르의 활성 게임 + 끝에 "직접 입력"', async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.queryByLabelText('게임 선택 (선택)')).not.toBeInTheDocument();
    expect(screen.getByLabelText('게임명 (선택)')).toBeInTheDocument();
    await chooseCategory(user, '파티·캐주얼');
    expect(screen.queryByLabelText('게임 선택 (선택)')).not.toBeInTheDocument();
    await chooseCategory(user, '전략');
    const select = screen.getByLabelText('게임 선택 (선택)');
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '게임 미정',
      '카탄',
      '테라포밍 마스',
      '목록에 없어요 — 직접 입력',
    ]);
    expect(screen.queryByLabelText('게임명 (선택)')).not.toBeInTheDocument();
  });

  it('게임을 고르면 gameId로 보내고(gameName 없음), 도움말에 인원·시간·스토리형', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await chooseCategory(user, '머더미스터리');
    await user.selectOptions(screen.getByLabelText('게임 선택 (선택)'), 'g-mystery');
    expect(screen.getByLabelText('게임 선택 (선택)')).toHaveAccessibleDescription('5~6명 · 약 3시간 · 스토리형 · 한 번만 플레이');
    await fillRest(user);
    await user.click(screen.getByRole('button', { name: '모임 만들기' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ categoryId: 'murder_mystery', gameId: 'g-mystery', gameName: null });
  });

  it('"목록에 없어요 — 직접 입력"을 고르면 기존 게임명 칸이 나오고 gameName으로 보낸다', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await chooseCategory(user, '전략');
    await user.selectOptions(screen.getByLabelText('게임 선택 (선택)'), '__custom__');
    await user.type(screen.getByLabelText('게임명 (선택)'), '  브라스  ');
    await fillRest(user);
    await user.click(screen.getByRole('button', { name: '모임 만들기' }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ categoryId: 'strategy', gameId: null, gameName: '브라스' });
  });

  it('장르를 바꿔 게임과 맞지 않으면 선택이 풀린다(공간-권역 규칙과 같은 방식)', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await chooseCategory(user, '전략');
    await user.selectOptions(screen.getByLabelText('게임 선택 (선택)'), 'g-catan');
    await chooseCategory(user, '머더미스터리');
    expect(screen.getByLabelText('게임 선택 (선택)')).toHaveValue('');
    await chooseCategory(user, '전략');
    expect(screen.getByLabelText('게임 선택 (선택)')).toHaveValue('');
    await fillRest(user);
    await user.click(screen.getByRole('button', { name: '모임 만들기' }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ categoryId: 'strategy', gameId: null, gameName: null });
  });

  it('수정 화면: 연결된 게임을 유지하고, 비활성 등으로 목록에 없으면 "(현재 연결된 게임)"으로 보여 준다', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm({
      mode: 'edit',
      games: GAMES.filter((item) => item.id !== 'g-catan'),
      initial: { categoryId: 'strategy', gameId: 'g-catan', gameName: '', linkedGame: { id: 'g-catan', name: '카탄' }, title: '기존 모임', regionCode: 'dunsan_tanbang' },
    });
    const select = screen.getByLabelText('게임 선택 (선택)');
    expect(select).toHaveValue('g-catan');
    expect(within(select).getByRole('option', { name: '카탄 (현재 연결된 게임)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '수정 내용 저장' }));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ gameId: 'g-catan', gameName: null });
  });

  it('서버가 game_id를 거부하면(비활성·장르 불일치) 게임 선택 칸 오류로 포커스', async () => {
    const user = userEvent.setup();
    const { DataAdapterError } = await import('../../data/adapter');
    const onSubmit = vi.fn(async () => {
      throw new DataAdapterError('VALIDATION_FAILED', { detail: 'game_id' });
    });
    const date = addDaysToDateKey(toKstDateKey(new Date()), 5);
    renderInRouter(
      <MeetingForm mode="create" initialValues={{ ...createDefaultMeetingValues(new Date()), date }} games={GAMES} onSubmit={onSubmit} cancelTo="/" />,
    );
    await chooseCategory(user, '전략');
    await user.selectOptions(screen.getByLabelText('게임 선택 (선택)'), 'g-mars');
    await fillRest(user);
    await user.click(screen.getByRole('button', { name: '모임 만들기' }));
    const select = await screen.findByLabelText('게임 선택 (선택)');
    expect(select).toHaveFocus();
    expect(select).toHaveAccessibleDescription(expect.stringContaining('선택한 게임을 지금은 고를 수 없어요.'));
  });
});
