import type { CategoryId, Game, GameInput } from '../data/types';
import { formatDuration } from '../lib/date';
import { isCategoryId } from './categories';
import { charLength } from './limits';

/**
 * 게임·시나리오(games) 기준값·검증. 한도는 DB check 제약(docs/DB_SCHEMA.md §2.1)과 같다.
 * 공개 게임 목록 화면은 아직 없다(나중 — docs/ROADMAP.md). 게임 페이지(/games/:id)와 모임 폼의 게임 선택만 있다.
 */

export const GAME_LIMITS = {
  nameMax: 60,
  descriptionMax: 300,
  playersMin: 1,
  playersMax: 99,
  playMinutesMin: 1,
  playMinutesMax: 1440,
} as const;

export function gamePath(id: string): string {
  return `/games/${encodeURIComponent(id)}`;
}

/** 스토리형 배지 문구 */
export const STORY_GAME_BADGE = '스토리형 · 한 번만 플레이';

/** '3~4명' / '4명' / '4명 이상' / null */
export function formatPlayers(game: Pick<Game, 'minPlayers' | 'maxPlayers'>): string | null {
  const { minPlayers: min, maxPlayers: max } = game;
  if (min !== null && max !== null) return min === max ? `${min}명` : `${min}~${max}명`;
  if (min !== null) return `${min}명 이상`;
  if (max !== null) return `${max}명까지`;
  return null;
}

/** '약 1시간 30분' / null */
export function formatPlayTime(game: Pick<Game, 'playMinutes'>): string | null {
  return game.playMinutes === null ? null : `약 ${formatDuration(game.playMinutes)}`;
}

/* ------------------------------------------------------------------ */
/* 관리자 게임 폼                                                        */
/* ------------------------------------------------------------------ */

export interface GameFormValues {
  name: string;
  categoryId: CategoryId | '';
  /** 숫자 입력(빈 값이면 null) */
  minPlayers: string;
  maxPlayers: string;
  playMinutes: string;
  isStory: boolean;
  description: string;
  isActive: boolean;
}

export type GameFormField = keyof GameFormValues;
export type GameFormErrors = Partial<Record<GameFormField, string>>;

export const GAME_FIELD_MESSAGES = {
  name: `게임 이름을 1~${GAME_LIMITS.nameMax}자로 적어 주세요.`,
  nameTaken: '같은 이름의 게임이 이미 있어요.',
  categoryId: '게임 장르를 골라 주세요.',
  players: `인원은 ${GAME_LIMITS.playersMin}~${GAME_LIMITS.playersMax}명 사이의 숫자로 적어 주세요.`,
  playersOrder: '최소 인원은 최대 인원보다 클 수 없어요.',
  playMinutes: `플레이 시간은 ${GAME_LIMITS.playMinutesMin}~${GAME_LIMITS.playMinutesMax}분 사이의 숫자로 적어 주세요.`,
  description: `설명은 ${GAME_LIMITS.descriptionMax}자까지 쓸 수 있어요.`,
} as const;

/** 폼 필드 화면 순서(첫 오류 포커스용) */
export const GAME_FIELD_ORDER: readonly GameFormField[] = [
  'name',
  'categoryId',
  'minPlayers',
  'maxPlayers',
  'playMinutes',
  'isStory',
  'description',
  'isActive',
];

/** 서버 오류 detail(DB 컬럼·제약에서 뽑은 이름) → 폼 필드 */
export const GAME_SERVER_FIELD_MAP: Readonly<Record<string, GameFormField>> = {
  name: 'name',
  name_taken: 'name',
  category_id: 'categoryId',
  min_players: 'minPlayers',
  max_players: 'maxPlayers',
  play_minutes: 'playMinutes',
  description: 'description',
};

export function emptyGameFormValues(): GameFormValues {
  return {
    name: '',
    categoryId: '',
    minPlayers: '',
    maxPlayers: '',
    playMinutes: '',
    isStory: false,
    description: '',
    isActive: true,
  };
}

export function gameToFormValues(game: Game): GameFormValues {
  return {
    name: game.name,
    categoryId: game.categoryId,
    minPlayers: game.minPlayers === null ? '' : String(game.minPlayers),
    maxPlayers: game.maxPlayers === null ? '' : String(game.maxPlayers),
    playMinutes: game.playMinutes === null ? '' : String(game.playMinutes),
    isStory: game.isStory,
    description: game.description,
    isActive: game.isActive,
  };
}

function parseOptionalInt(value: string, min: number, max: number): number | null | 'invalid' {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (!/^\d{1,4}$/.test(trimmed)) return 'invalid';
  const number = Number(trimmed);
  return number >= min && number <= max ? number : 'invalid';
}

export type GameFormResult = { ok: true; input: GameInput } | { ok: false; errors: GameFormErrors };

/** DB check 제약과 같은 규칙(이름 1~60자, 인원 1~99·최소 ≤ 최대, 시간 1~1440분, 설명 ≤300자) */
export function validateGameForm(values: GameFormValues): GameFormResult {
  const errors: GameFormErrors = {};
  const name = values.name.trim();
  if (charLength(name) < 1 || charLength(name) > GAME_LIMITS.nameMax) errors.name = GAME_FIELD_MESSAGES.name;
  if (!isCategoryId(values.categoryId)) errors.categoryId = GAME_FIELD_MESSAGES.categoryId;
  const minPlayers = parseOptionalInt(values.minPlayers, GAME_LIMITS.playersMin, GAME_LIMITS.playersMax);
  const maxPlayers = parseOptionalInt(values.maxPlayers, GAME_LIMITS.playersMin, GAME_LIMITS.playersMax);
  if (minPlayers === 'invalid') errors.minPlayers = GAME_FIELD_MESSAGES.players;
  if (maxPlayers === 'invalid') errors.maxPlayers = GAME_FIELD_MESSAGES.players;
  if (typeof minPlayers === 'number' && typeof maxPlayers === 'number' && minPlayers > maxPlayers) {
    errors.minPlayers = GAME_FIELD_MESSAGES.playersOrder;
  }
  const playMinutes = parseOptionalInt(values.playMinutes, GAME_LIMITS.playMinutesMin, GAME_LIMITS.playMinutesMax);
  if (playMinutes === 'invalid') errors.playMinutes = GAME_FIELD_MESSAGES.playMinutes;
  const description = values.description.trim();
  if (charLength(description) > GAME_LIMITS.descriptionMax) errors.description = GAME_FIELD_MESSAGES.description;

  if (Object.keys(errors).length > 0 || !isCategoryId(values.categoryId)) return { ok: false, errors };
  return {
    ok: true,
    input: {
      name,
      categoryId: values.categoryId,
      minPlayers: minPlayers as number | null,
      maxPlayers: maxPlayers as number | null,
      playMinutes: playMinutes as number | null,
      isStory: values.isStory,
      description,
      isActive: values.isActive,
    },
  };
}

export function firstGameErrorField(errors: GameFormErrors): GameFormField | null {
  return GAME_FIELD_ORDER.find((field) => errors[field]) ?? null;
}
