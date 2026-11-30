import { describe, expect, it } from 'vitest';
import { DataAdapterError } from '../adapter';
import { toTableWriteError } from './errors';
import { parseAdminReportPage, parseGames, parseHostPraise, parseMyReviewState } from './mapping';
import { toAdminReviewArgs, toGameReviewArgs, toGameRow, toListGamesArgs, toReviewPayload } from './rpcArgs';

const GAME_ID = '7c1e0e2a-4b8f-4a3e-9d1a-2f6b5c4d3e21';
const gameRow = (overrides: Record<string, unknown> = {}) => ({
  id: GAME_ID,
  name: '카탄',
  categoryId: 'strategy',
  minPlayers: 3,
  maxPlayers: 4,
  playMinutes: 90,
  isStory: false,
  description: '',
  isActive: true,
  createdAt: '2026-11-24T08:12:05.231456+00:00',
  ratingSummary: { average: 4.3, count: 12, difficulty: { easy: 1, normal: 5, hard: 2 } },
  ...overrides,
});

describe('Supabase 어댑터: 게임·후기 인자', () => {
  it('upsert_meeting_review p는 snake_case 다섯 키를 모두 보낸다', () => {
    expect(toReviewPayload({ gameRating: 4, difficulty: 'easy', comment: '좋음', hasSpoiler: false, hostTags: ['punctual'] })).toEqual({
      game_rating: 4,
      difficulty: 'easy',
      comment: '좋음',
      has_spoiler: false,
      host_tags: ['punctual'],
    });
  });

  it('목록·관리자 인자: 빈 값 생략, limit 1~50 보정, games 행은 snake_case 전체 필드', () => {
    expect(toListGamesArgs({})).toEqual({});
    expect(toListGamesArgs({ q: '  카탄 ', category: 'strategy' })).toEqual({ p_q: '카탄', p_category: 'strategy' });
    expect(toListGamesArgs({ category: 'nope' as never })).toEqual({});
    expect(toGameReviewArgs(GAME_ID, { limit: 500, offset: -1 })).toEqual({ p_game_id: GAME_ID, p_limit: 50, p_offset: 0 });
    expect(toAdminReviewArgs({ hiddenOnly: true }, { limit: 20, offset: 40 })).toEqual({ p_hidden_only: true, p_limit: 20, p_offset: 40 });
    expect(
      toGameRow({ name: 'x', categoryId: 'party', minPlayers: null, maxPlayers: 4, playMinutes: null, isStory: true, description: '', isActive: false }),
    ).toEqual({
      name: 'x',
      category_id: 'party',
      min_players: null,
      max_players: 4,
      play_minutes: null,
      is_story: true,
      description: '',
      is_active: false,
    });
  });
});

describe('Supabase 어댑터: 게임·후기 응답 검증', () => {
  it('게임 목록: 시각 정규화, 프론트가 모르는 카테고리는 빼고, 모양이 다르면 UNKNOWN(contract)', () => {
    const games = parseGames([gameRow(), gameRow({ id: '7c1e0e2a-4b8f-4a3e-9d1a-2f6b5c4d3e22', categoryId: 'brand_new' })]);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ categoryId: 'strategy', createdAt: '2026-11-24T08:12:05.231Z', ratingSummary: { average: 4.3, count: 12 } });
    expect(() => parseGames([gameRow({ ratingSummary: null })])).toThrow(DataAdapterError);
  });

  it('칭찬: 모르는 태그는 버린다. 내 후기 자격: 모르는 이유는 계약 위반(UNKNOWN)', () => {
    expect(parseHostPraise({ total: 2, tags: [{ tag: 'punctual', count: 2 }, { tag: 'rude', count: 1 }] })).toEqual({
      total: 2,
      tags: [{ tag: 'punctual', count: 2 }],
    });
    const state = {
      review: null,
      eligibility: { canReview: false, reason: 'window_closed', deadline: '2026-12-04T12:00:00+00:00' },
      meetingHasGame: true,
      isHost: false,
    };
    expect(parseMyReviewState(state).eligibility).toEqual({ canReview: false, reason: 'window_closed', deadline: '2026-12-04T12:00:00.000Z' });
    expect(() => parseMyReviewState({ ...state, eligibility: { ...state.eligibility, reason: 'whatever' } })).toThrow(DataAdapterError);
  });

  it('관리자 신고 목록: reviewId·reviewComment가 없던 응답(마이그레이션 10 전)도 null로 받는다', () => {
    const item = {
      id: GAME_ID,
      targetType: 'user',
      targetId: GAME_ID,
      targetLabel: '닉',
      targetHidden: null,
      reason: 'spam',
      body: '',
      status: 'received',
      adminNote: null,
      reporterId: null,
      reporterNickname: null,
      handledAt: null,
      createdAt: '2026-11-24T08:12:05+00:00',
    };
    expect(parseAdminReportPage({ items: [item], total: 1 }).items[0]).toMatchObject({ reviewId: null, reviewComment: null });
    expect(parseAdminReportPage({ items: [{ ...item, reviewId: GAME_ID, reviewComment: '평' }], total: 1 }).items[0]).toMatchObject({
      reviewId: GAME_ID,
      reviewComment: '평',
    });
  });

  it('games 직접 쓰기 오류: 제약 이름 → 필드(이름 중복은 name_taken, 카테고리 FK는 category_id), 입력 값은 담지 않는다', () => {
    const detail = (code: string, message: string) => toTableWriteError({ code, message, details: 'Key (lower(name))=(카탄) already exists.' }).detail;
    expect(detail('23505', 'duplicate key value violates unique constraint "games_name_lower_key"')).toBe('name_taken');
    expect(detail('23514', 'new row for relation "games" violates check constraint "games_players_order"')).toBe('min_players');
    expect(detail('23514', 'new row for relation "games" violates check constraint "games_description_length"')).toBe('description');
    expect(detail('23503', 'insert or update on table "games" violates foreign key constraint "games_category_id_fkey"')).toBe('category_id');
    // 기존 공간 FK는 그대로 region_code
    expect(detail('23503', 'insert or update on table "venues" violates foreign key constraint "venues_region_code_fkey"')).toBe('region_code');
    const error = toTableWriteError({ code: '23505', message: 'duplicate key value violates unique constraint "games_name_lower_key"', details: '카탄' });
    expect(error.message).not.toContain('카탄');
    expect(error.code).toBe('VALIDATION_FAILED');
  });
});
