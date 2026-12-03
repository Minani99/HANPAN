import { describe, expect, it } from 'vitest';
import { FEW_SEATS_LEFT, getMeetingPhase, isBelowMinimum, isFewSeatsLeft, isRecruiting, remainingSeats } from './meetingPhase';

const NOW = new Date('2026-11-28T10:00:00Z');

function meeting(overrides: Partial<Parameters<typeof getMeetingPhase>[0]> = {}) {
  return {
    status: 'open' as const,
    startAt: '2026-11-29T10:00:00Z',
    endAt: '2026-11-29T12:00:00Z',
    confirmedCount: 3,
    maxParticipants: 6,
    ...overrides,
  };
}

describe('domain/meetingPhase', () => {
  it('기본은 open', () => {
    expect(getMeetingPhase(meeting(), NOW)).toBe('open');
    expect(isRecruiting(meeting(), NOW)).toBe(true);
  });

  it('정원이 차면 full', () => {
    expect(getMeetingPhase(meeting({ confirmedCount: 6 }), NOW)).toBe('full');
    expect(getMeetingPhase(meeting({ confirmedCount: 7 }), NOW)).toBe('full');
  });

  it('모임장이 마감하면 closed (full보다 우선)', () => {
    expect(getMeetingPhase(meeting({ status: 'closed', confirmedCount: 6 }), NOW)).toBe('closed');
  });

  it('시작 시각이 되면 in_progress (closed보다 우선)', () => {
    const started = meeting({ status: 'closed', startAt: '2026-11-28T10:00:00Z', endAt: '2026-11-28T12:00:00Z' });
    expect(getMeetingPhase(started, NOW)).toBe('in_progress');
  });

  it('종료 시각이 지나면 finished (in_progress보다 우선)', () => {
    const ended = meeting({ startAt: '2026-11-28T07:00:00Z', endAt: '2026-11-28T10:00:00Z' });
    expect(getMeetingPhase(ended, NOW)).toBe('finished');
  });

  it('취소는 모든 상태보다 우선', () => {
    const cancelledPast = meeting({ status: 'cancelled', startAt: '2026-11-20T07:00:00Z', endAt: '2026-11-20T10:00:00Z' });
    expect(getMeetingPhase(cancelledPast, NOW)).toBe('cancelled');
    expect(getMeetingPhase(meeting({ status: 'cancelled', confirmedCount: 6 }), NOW)).toBe('cancelled');
    expect(isRecruiting(meeting({ status: 'cancelled' }), NOW)).toBe(false);
  });

  it('remainingSeats는 음수가 되지 않는다', () => {
    expect(remainingSeats({ confirmedCount: 5, maxParticipants: 8 })).toBe(3);
    expect(remainingSeats({ confirmedCount: 8, maxParticipants: 8 })).toBe(0);
    expect(remainingSeats({ confirmedCount: 9, maxParticipants: 8 })).toBe(0);
  });

  it('isBelowMinimum', () => {
    expect(isBelowMinimum({ confirmedCount: 2, minParticipants: 4 })).toBe(true);
    expect(isBelowMinimum({ confirmedCount: 4, minParticipants: 4 })).toBe(false);
  });

  it('isFewSeatsLeft: 모집 중이고 남은 자리가 2 이하일 때만(경계 2는 포함, 3은 아님)', () => {
    expect(FEW_SEATS_LEFT).toBe(2);
    expect(isFewSeatsLeft(meeting({ confirmedCount: 3 }), NOW)).toBe(false); // 3자리 남음
    expect(isFewSeatsLeft(meeting({ confirmedCount: 4 }), NOW)).toBe(true); // 2자리 남음
    expect(isFewSeatsLeft(meeting({ confirmedCount: 5 }), NOW)).toBe(true); // 1자리 남음
    // 모집 중이 아니면 남은 자리가 적어도 강조하지 않는다(정원 마감·모임장 마감·취소·진행 중)
    expect(isFewSeatsLeft(meeting({ confirmedCount: 6 }), NOW)).toBe(false);
    expect(isFewSeatsLeft(meeting({ status: 'closed', confirmedCount: 5 }), NOW)).toBe(false);
    expect(isFewSeatsLeft(meeting({ status: 'cancelled', confirmedCount: 5 }), NOW)).toBe(false);
    expect(isFewSeatsLeft(meeting({ confirmedCount: 5, startAt: '2026-11-28T09:00:00Z', endAt: '2026-11-28T12:00:00Z' }), NOW)).toBe(false);
  });
});
