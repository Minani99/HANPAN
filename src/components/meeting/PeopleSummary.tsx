import type { Meeting } from '../../data/types';
import { getMeetingPhase, isBelowMinimum, isFewSeatsLeft, remainingSeats } from '../../domain/meetingPhase';
import { cn } from '../../lib/cn';

export interface PeopleDetail {
  text: string;
  /**
   * 'point': 포인트 색으로 강조 — 목록 행(AvailabilityLabel)과 같은 규칙. 모집 중이고 남은 자리가 적을 때의 'N자리 남음'(곧 마감),
   * 모집 중인데 최소 인원이 모자랄 때의 '최소 N명 · M명 더 모여야 해요'(사람이 더 필요해요). 그 밖에는 'default'.
   */
  tone: 'point' | 'default';
}

/** 인원 보조 문구와 강조 여부: 남은 자리·최소 인원·대기. 참가자 닉네임은 보여주지 않는다(UI_SPEC §4.2). */
export function peopleDetailItems(meeting: Meeting, now: Date): PeopleDetail[] {
  const phase = getMeetingPhase(meeting, now);
  const items: PeopleDetail[] = [];
  if (phase === 'open') {
    items.push({ text: `${remainingSeats(meeting)}자리 남음`, tone: isFewSeatsLeft(meeting, now) ? 'point' : 'default' });
  } else if (phase === 'full') {
    items.push({ text: meeting.allowWaitlist ? '정원 마감 · 대기 신청 가능' : '정원 마감', tone: 'default' });
  } else if (phase === 'closed') {
    items.push({ text: '모집 마감', tone: 'default' });
  }
  if (isBelowMinimum(meeting) && phase !== 'cancelled') {
    const short = meeting.minParticipants - meeting.confirmedCount;
    items.push({ text: `최소 ${meeting.minParticipants}명 · ${short}명 더 모여야 해요`, tone: phase === 'open' ? 'point' : 'default' });
  } else {
    items.push({ text: `최소 ${meeting.minParticipants}명`, tone: 'default' });
  }
  if (meeting.waitlistCount > 0) items.push({ text: `대기 ${meeting.waitlistCount}명`, tone: 'default' });
  return items;
}

/** 인원 보조 문구(글자만) */
export function peopleDetails(meeting: Meeting, now: Date): string[] {
  return peopleDetailItems(meeting, now).map((item) => item.text);
}

const POINT_TEXT = 'font-semibold text-point';

export interface PeopleSummaryProps {
  meeting: Meeting;
  now: Date;
  /** row: 모바일 본문(구분선 사이 한 줄) / panel: 데스크톱 우측 패널 */
  variant: 'row' | 'panel';
  className?: string;
}

/** '현재 참여 인원 5/8명' (정원은 모임장 포함) */
export function PeopleSummary({ meeting, now, variant, className }: PeopleSummaryProps) {
  const details = peopleDetailItems(meeting, now);
  const count = (
    <>
      <span aria-hidden="true">
        {meeting.confirmedCount}/{meeting.maxParticipants}명
      </span>
      <span className="sr-only">
        확정 {meeting.confirmedCount}명, 정원 {meeting.maxParticipants}명
      </span>
    </>
  );

  if (variant === 'row') {
    return (
      <div className={cn('border-y border-border py-4', className)} data-testid="people-summary">
        <div className="flex items-center justify-between gap-3">
          <p className="text-base font-bold text-ink">현재 참여 인원</p>
          <p className="text-xl leading-tight font-heavy tracking-tight whitespace-nowrap text-ink">{count}</p>
        </div>
        <p className="mt-1.5 text-sm leading-snug text-text text-wrap-ko">
          {details.map((item, index) => (
            <span key={item.text}>
              {index > 0 ? ' · ' : null}
              <span className={item.tone === 'point' ? POINT_TEXT : undefined} data-tone={item.tone}>
                {item.text}
              </span>
            </span>
          ))}{' '}
          <span className="text-muted">(모임장 포함)</span>
        </p>
      </div>
    );
  }

  return (
    <div className={className} data-testid="people-summary-panel">
      <p className="text-sm font-bold text-muted">현재 참여 인원 (모임장 포함)</p>
      <p className="mt-1 text-4xl leading-tight font-heavy tracking-tight text-ink">{count}</p>
      <ul role="list" className="mt-2 space-y-0.5 text-sm leading-snug text-text">
        {details.map((item) => (
          <li key={item.text} className={item.tone === 'point' ? POINT_TEXT : undefined} data-tone={item.tone}>
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
