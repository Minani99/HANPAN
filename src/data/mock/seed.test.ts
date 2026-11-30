import { describe, expect, it } from 'vitest';
import needles from '../../../scripts/seed-needles.json';
import { CATEGORY_IDS } from '../../domain/categories';
import { getMeetingPhase, isBelowMinimum } from '../../domain/meetingPhase';
import { nextKstDays, toKstDateKey } from '../../lib/date';
import { findCountMismatches } from './rules';
import { DEV_ACCOUNT_IDS, DEV_SEED_MARKER, createSeedDb, createSeedMeetings } from './seed';

const NOW = new Date('2026-11-23T03:00:00Z'); // KST 11-23(월) 12:00

describe('mock seed', () => {
  const records = createSeedMeetings(NOW);
  const visible = records.filter(
    (m) => !m.hidden && m.status !== 'cancelled' && Date.parse(m.startAt) > NOW.getTime(),
  );

  it('12~22개(끝난 모임 4개 포함 — 후기 확인용), 같은 기준 시각이면 같은 결과', () => {
    expect(records.length).toBeGreaterThanOrEqual(12);
    expect(records.length).toBeLessThanOrEqual(22);
    expect(createSeedMeetings(NOW)).toEqual(records);
    expect(new Set(records.map((m) => m.id)).size).toBe(records.length);
  });

  it('목록에 보이는 모임은 모두 앞으로 7일(KST) 안에 있다', () => {
    const window = new Set(nextKstDays(NOW, 7).map((day) => day.key));
    for (const meeting of visible) expect(window.has(toKstDateKey(meeting.startAt))).toBe(true);
  });

  it('필수 시나리오를 모두 포함한다', () => {
    expect(records.some((m) => m.title.length === 35)).toBe(true);
    expect(records.some((m) => (m.venueName ?? '').length === 30)).toBe(true);
    expect(records.some((m) => getMeetingPhase(m, NOW) === 'full')).toBe(true);
    expect(records.some((m) => getMeetingPhase(m, NOW) === 'open' && isBelowMinimum(m))).toBe(true);
    expect(records.some((m) => getMeetingPhase(m, NOW) === 'closed')).toBe(true);
    expect(records.some((m) => m.status === 'cancelled')).toBe(true);
    expect(records.some((m) => getMeetingPhase(m, NOW) === 'finished')).toBe(true);
    expect(records.some((m) => getMeetingPhase(m, NOW) === 'in_progress')).toBe(true);
    expect(records.some((m) => m.venueName === null)).toBe(true);
    expect(records.some((m) => m.hidden)).toBe(true);
    for (const categoryId of CATEGORY_IDS) {
      expect(visible.some((m) => m.categoryId === categoryId)).toBe(true);
    }
    expect(visible.filter((m) => m.categoryId === 'holdem_social').length).toBeGreaterThanOrEqual(1);
  });

  it('예시임이 분명한 제목·닉네임만 쓴다', () => {
    for (const meeting of records) {
      expect(meeting.title.startsWith('[예시]')).toBe(true);
      expect(meeting.hostNickname).toMatch(/^예시/);
      expect(meeting.imageUrl).toBeNull();
    }
  });

  it('정원·인원 값이 일관된다 (정원은 모임장 포함)', () => {
    for (const meeting of records) {
      expect(meeting.minParticipants).toBeGreaterThanOrEqual(2);
      expect(meeting.minParticipants).toBeLessThanOrEqual(meeting.maxParticipants);
      expect(meeting.confirmedCount).toBeGreaterThanOrEqual(1);
      expect(meeting.confirmedCount).toBeLessThanOrEqual(meeting.maxParticipants);
      expect(Date.parse(meeting.endAt) - Date.parse(meeting.startAt)).toBe(meeting.durationMinutes * 60_000);
    }
  });

  it('check:seed가 찾는 문자열과 seed가 동기화되어 있다', () => {
    expect(needles.marker).toBe(DEV_SEED_MARKER);
    const db = createSeedDb(NOW);
    const texts = [
      ...records.flatMap((m) => [m.title, m.venueName ?? '']),
      ...db.profiles.flatMap((p) => [p.nickname, p.devAccountDescription ?? '']),
    ];
    for (const value of needles.uniqueStrings) expect(texts).toContain(value);
  });

  it('개발용 테스트 계정 4개(일반 2·최초 설정 전 1·관리자 1), 닉네임은 예시임이 분명하다', () => {
    const db = createSeedDb(NOW);
    const accounts = db.profiles.filter((p) => p.devAccountDescription);
    expect(accounts.map((p) => p.id).sort()).toEqual(Object.values(DEV_ACCOUNT_IDS).sort());
    for (const account of accounts) expect(account.nickname).toMatch(/^예시/);
    expect(accounts.filter((p) => p.termsAgreedAt === null).map((p) => p.id)).toEqual([DEV_ACCOUNT_IDS.newcomer]);
    expect(accounts.filter((p) => p.isAdmin).map((p) => p.id)).toEqual([DEV_ACCOUNT_IDS.admin]);
    // 예시 게스트·모임장도 모두 '예시'로 시작한다
    for (const profile of db.profiles) expect(profile.nickname).toMatch(/^예시/);
  });

  it('참가 행이 인원 수와 정확히 맞는다(취소된 모임은 1/0/0)', () => {
    const db = createSeedDb(NOW);
    expect(findCountMismatches(db)).toEqual([]);
    const cancelled = db.meetings.find((m) => m.status === 'cancelled');
    expect(cancelled).toMatchObject({ confirmedCount: 1, pendingCount: 0, waitlistCount: 0 });
    expect(createSeedDb(NOW)).toEqual(db);
  });
});

describe('mock seed: 게임·후기(v3)', () => {
  const db = createSeedDb(NOW);
  const DAY = 24 * 60 * 60 * 1000;

  it('게임 8개(스토리형 3·비활성 1), 연결된 모임의 장르 = 게임 장르, gameName = 게임 이름', () => {
    expect(db.games).toHaveLength(8);
    expect(db.games.filter((game) => game.isStory)).toHaveLength(3);
    expect(db.games.filter((game) => !game.isActive).map((game) => game.id)).toEqual(['seed-game-08']);
    for (const game of db.games.filter((item) => item.isStory)) expect(game.name.startsWith('[예시]')).toBe(true);
    for (const meeting of db.meetings.filter((item) => item.gameId)) {
      const game = db.games.find((item) => item.id === meeting.gameId);
      expect(game, meeting.id).toBeDefined();
      expect(game?.categoryId, meeting.id).toBe(meeting.categoryId);
      expect(meeting.gameName, meeting.id).toBe(game?.name);
    }
  });

  it('예시 후기는 자격 규칙을 지킨다(끝난 모임·확정·결석 아님·종료 후 14일 안에 작성·모임장 자기 칭찬 없음), 스포일러 1개 이상', () => {
    expect(db.reviews.length).toBeGreaterThanOrEqual(6);
    expect(db.reviews.some((review) => review.hasSpoiler)).toBe(true);
    for (const review of db.reviews) {
      const meeting = db.meetings.find((item) => item.id === review.meetingId)!;
      const row = db.participants.find((item) => item.meetingId === review.meetingId && item.userId === review.reviewerId);
      expect(row?.status, review.id).toBe('confirmed');
      expect(row?.attendance, review.id).not.toBe('absent');
      expect(Date.parse(meeting.endAt)).toBeLessThanOrEqual(Date.parse(review.createdAt));
      expect(Date.parse(review.createdAt) - Date.parse(meeting.endAt)).toBeLessThanOrEqual(14 * DAY);
      expect(review.gameId).toBe(meeting.gameId);
      if (meeting.hostId === review.reviewerId) expect(review.hostTags).toEqual([]);
      expect(review.gameRating !== null || review.hostTags.length > 0).toBe(true);
    }
  });

  it('예시사용자A: 아직 후기를 쓰지 않은, 자격 있는 끝난 모임(게임 연결)이 있다 — 후기 작성 E2E 대상', () => {
    const meeting = db.meetings.find((item) => item.id === 'seed-meeting-17')!;
    expect(meeting.gameId).toBe('seed-game-01');
    expect(Date.parse(meeting.endAt)).toBeLessThan(NOW.getTime());
    expect(NOW.getTime() - Date.parse(meeting.endAt)).toBeLessThan(14 * DAY);
    expect(db.participants.find((row) => row.meetingId === meeting.id && row.userId === DEV_ACCOUNT_IDS.hostA)).toMatchObject({
      status: 'confirmed',
      attendance: 'attended',
    });
    expect(db.reviews.some((review) => review.meetingId === meeting.id && review.reviewerId === DEV_ACCOUNT_IDS.hostA)).toBe(false);
  });
});
