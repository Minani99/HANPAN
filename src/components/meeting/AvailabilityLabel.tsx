import type { Meeting } from '../../data/types';
import { getMeetingPhase, isBelowMinimum, isFewSeatsLeft, remainingSeats, type MeetingPhase } from '../../domain/meetingPhase';
import { cn } from '../../lib/cn';
import { Badge } from '../ui/Badge';

export interface AvailabilityInfo {
  phase: MeetingPhase;
  /** 보조 문구 (예: '3자리 남음') */
  sub: string | null;
  /** 보조 문구 색: 'point'는 모집 중이고 남은 자리가 적을 때(곧 마감), 그 밖에는 'muted' */
  subTone: 'point' | 'muted';
  /** 상태 배지 (예: '정원 마감') */
  badge: string | null;
  /** 배지 색: 'point'는 모집 중인 모임의 '최소 인원 모집 중'(사람이 더 필요해요), 마감·종료 등은 'status'(회색) */
  badgeTone: 'point' | 'status';
}

const PHASE_BADGE: Partial<Record<MeetingPhase, string>> = {
  full: '정원 마감',
  closed: '모집 마감',
  in_progress: '진행 중',
  finished: '종료',
  cancelled: '취소됨',
};

export function getAvailabilityInfo(meeting: Meeting, now: Date): AvailabilityInfo {
  const phase = getMeetingPhase(meeting, now);
  if (phase === 'open') {
    const belowMinimum = isBelowMinimum(meeting);
    return {
      phase,
      sub: `${remainingSeats(meeting)}자리 남음`,
      subTone: isFewSeatsLeft(meeting, now) ? 'point' : 'muted',
      badge: belowMinimum ? '최소 인원 모집 중' : null,
      badgeTone: belowMinimum ? 'point' : 'status',
    };
  }
  if (phase === 'full') {
    return {
      phase,
      sub: meeting.allowWaitlist ? '대기 신청 가능' : null,
      subTone: 'muted',
      badge: PHASE_BADGE.full ?? null,
      badgeTone: 'status',
    };
  }
  return { phase, sub: null, subTone: 'muted', badge: PHASE_BADGE[phase] ?? null, badgeTone: 'status' };
}

export interface AvailabilityLabelProps {
  meeting: Meeting;
  now: Date;
  className?: string;
}

/**
 * 인원 현황: '5/8명' + 보조 문구/상태 배지.
 * 모바일은 한 줄 가로 배치, 데스크톱(761px~)은 오른쪽 정렬 세로 배치.
 * 포인트 색은 '곧 마감'(남은 자리 문구)과 '최소 인원 모집 중' 배지에만 쓰고, 항상 문구와 함께 보인다.
 */
export function AvailabilityLabel({ meeting, now, className }: AvailabilityLabelProps) {
  const { sub, subTone, badge, badgeTone, phase } = getAvailabilityInfo(meeting, now);
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-left',
        'md:flex-col md:items-end md:gap-0 md:text-right',
        className,
      )}
      data-testid="meeting-availability"
      data-phase={phase}
    >
      <strong className="text-base leading-tight font-heavy tracking-tight whitespace-nowrap text-ink md:text-2xl">
        <span aria-hidden="true">
          {meeting.confirmedCount}/{meeting.maxParticipants}명
        </span>
        <span className="sr-only">
          확정 {meeting.confirmedCount}명, 정원 {meeting.maxParticipants}명
        </span>
      </strong>
      {sub ? (
        <span
          className={cn(
            'text-sm leading-snug whitespace-nowrap md:mt-0.75',
            subTone === 'point' ? 'font-semibold text-point' : 'text-muted',
          )}
          data-testid="availability-sub"
          data-tone={subTone}
        >
          {sub}
        </span>
      ) : null}
      {badge ? (
        <Badge tone={badgeTone} className="md:mt-1.25" data-testid="availability-badge" data-tone={badgeTone}>
          {badge}
        </Badge>
      ) : null}
    </div>
  );
}
