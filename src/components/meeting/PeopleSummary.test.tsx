import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Meeting } from '../../data/types';
import { PeopleSummary, peopleDetailItems } from './PeopleSummary';

const NOW = new Date('2026-11-23T03:00:00Z');

function makeMeeting(overrides: Partial<Meeting> = {}): Meeting {
  return {
    id: 'm-1',
    hostId: 'h-1',
    hostNickname: '예시모임장',
    categoryId: 'party',
    gameName: null,
    title: '[예시] 모임',
    description: '설명',
    notice: null,
    startAt: '2026-11-28T10:00:00Z',
    endAt: '2026-11-28T12:00:00Z',
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang',
    venueId: null,
    venueName: null,
    venueNote: null,
    minParticipants: 4,
    maxParticipants: 8,
    confirmedCount: 5,
    pendingCount: 0,
    waitlistCount: 0,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    cancelReason: null,
    imageUrl: null,
    createdAt: '2026-11-20T00:00:00Z',
    ...overrides,
  };
}

describe('PeopleSummary', () => {
  it('목록 행과 같은 규칙으로 포인트 색: 모집 중 남은 자리 2 이하, 모집 중 최소 인원 미달', () => {
    expect(peopleDetailItems(makeMeeting({ confirmedCount: 5 }), NOW)).toEqual([
      { text: '3자리 남음', tone: 'default' },
      { text: '최소 4명', tone: 'default' },
    ]);
    expect(peopleDetailItems(makeMeeting({ confirmedCount: 6 }), NOW)[0]).toEqual({ text: '2자리 남음', tone: 'point' });
    expect(peopleDetailItems(makeMeeting({ confirmedCount: 2 }), NOW)).toEqual([
      { text: '6자리 남음', tone: 'default' },
      { text: '최소 4명 · 2명 더 모여야 해요', tone: 'point' },
    ]);
    // 모집 중이 아니면(모임장 마감) 최소 인원 미달이어도 강조하지 않는다
    expect(peopleDetailItems(makeMeeting({ status: 'closed', confirmedCount: 2 }), NOW)).toEqual([
      { text: '모집 마감', tone: 'default' },
      { text: '최소 4명 · 2명 더 모여야 해요', tone: 'default' },
    ]);
  });

  it('모바일 줄·데스크톱 패널 모두 강조 문구에 text-point를 붙이고, 글자는 그대로 이어진다', () => {
    const meeting = makeMeeting({ confirmedCount: 2, minParticipants: 3, maxParticipants: 4 });
    const { unmount } = render(<PeopleSummary meeting={meeting} now={NOW} variant="row" />);
    expect(screen.getByTestId('people-summary')).toHaveTextContent('2자리 남음 · 최소 3명 · 1명 더 모여야 해요 (모임장 포함)');
    expect(screen.getByText('2자리 남음')).toHaveClass('text-point', 'font-semibold');
    expect(screen.getByText('최소 3명 · 1명 더 모여야 해요')).toHaveClass('text-point');
    unmount();

    render(<PeopleSummary meeting={makeMeeting({ confirmedCount: 5 })} now={NOW} variant="panel" />);
    expect(screen.getByText('3자리 남음')).not.toHaveClass('text-point');
    expect(screen.getByText('최소 4명')).not.toHaveClass('text-point');
  });
});
