/**
 * 개발 전용 예시 데이터 (HANPAN_DEV_SEED_MARKER).
 *
 * - 이 파일은 src/data/index.ts에서 개발/e2e 모드일 때만 동적 import 된다. 정적 import 금지.
 * - 프로덕션 빌드에 포함되지 않았는지 `npm run check:seed`가 검사한다 (scripts/seed-needles.json).
 * - 모든 제목은 '[예시]'로 시작하고, 닉네임·장소는 가상의 이름이다. 실존 매장명을 쓰지 않는다.
 * - 예시 공간(SEED_VENUES)은 가상의 이름·명백한 예시 주소('대전 서구 예시로 12 (가상 주소)')만 쓰고,
 *   링크는 null 또는 https://example.com/... 이다. 모임의 venueName과 같은 이름의 공간에 연결된다.
 *   대표 전화는 명백한 가짜 번호('042-000-0000' 등) 또는 null, 좌표는 대전 시내 대략값(실제 매장 위치 아님),
 *   지도 장소 링크는 허용 접두사 형식의 가짜 주소(장소 id 자리에 'hanpan-example-…')다.
 * - 개발용 테스트 계정(로그인 화면에서 선택)과 예시 게스트도 여기서 만든다. 모든 닉네임은 '예시'로 시작한다.
 * - 참가 행은 모임의 인원 수(confirmed/pending/waitlist, 모임장 포함)와 정확히 맞게 생성한다(seed.test.ts가 검사).
 * - 예시 게임(SEED_GAMES, v3): 일반 게임은 흔한 이름(코드네임·아발론·카탄 등), 스토리형 시나리오는 실제 상표명 대신
 *   '[예시] 저택의 마지막 밤' 같은 일반 이름을 쓴다. 일부 모임이 게임에 연결되고(gameId), 끝난 모임에 예시 후기가 있다.
 * - 예시 의견(v5, 마이그레이션 13): 관리자 '의견' 탭 확인용 2건(예시 게스트가 보냄, 본문은 '[예시]'로 시작).
 * - 예시 알림(v6, 마이그레이션 14): 예시사용자A에게 3건(읽지 않음 2건).
 */
import { CATEGORIES } from '../../domain/categories';
import type {
  AttendanceStatus,
  CategoryId,
  HostPraiseTag,
  Meeting,
  ParticipantStatus,
  RegionCode,
  ReviewDifficulty,
  VenueType,
} from '../types';
import { addDaysToDateKey, kstDateTimeToIso, toKstDateKey } from '../../lib/date';
import type {
  MockCategoryRecord,
  MockDb,
  MockFeedbackRecord,
  MockGameRecord,
  MockMeetingRecord,
  MockNotificationRecord,
  MockParticipantRecord,
  MockProfileRecord,
  MockReportRecord,
  MockReviewRecord,
  MockVenueRecord,
} from './records';

export type { MockMeetingRecord } from './records';

export const DEV_SEED_MARKER = 'HANPAN_DEV_SEED_MARKER';

/** 로그인 화면의 개발용 테스트 계정 id */
export const DEV_ACCOUNT_IDS = {
  /** 예시 모임을 주최하고 여러 상태의 신청 내역이 있는 일반 사용자 */
  hostA: 'dev-user-a',
  /** 예정된 신청 내역이 없는 일반 사용자(지난 모임 2개에 후기를 남김) */
  userB: 'dev-user-b',
  /** 최초 설정(닉네임·약관 동의) 전 사용자 */
  newcomer: 'dev-user-new',
  /** 관리자 권한 계정 */
  admin: 'dev-user-admin',
} as const;

type Schedule = { day: number; time: string } | { hoursFromNow: number };

interface SeedSpec
  extends Omit<
    Meeting,
    'startAt' | 'endAt' | 'createdAt' | 'pendingCount' | 'waitlistCount' | 'notice' | 'venueNote' | 'cancelReason' | 'imageUrl' | 'venueId'
  > {
  schedule: Schedule;
  createdHoursAgo: number;
  pendingCount?: number;
  waitlistCount?: number;
  notice?: string | null;
  venueNote?: string | null;
  cancelReason?: string | null;
  hidden?: boolean;
  /** 개발용 테스트 계정의 참가 행 (seed 참가자 생성 시 먼저 넣는다) */
  devParticipants?: readonly DevParticipantSpec[];
  /** 취소된 모임에서 'meeting_cancelled'로 바뀐 게스트 수(테스트 계정 포함) */
  meetingCancelledGuests?: number;
  /** 연결된 예시 게임(SEED_GAMES id). gameName은 그 게임 이름으로 채운다 */
  seedGameId?: string;
}

interface DevParticipantSpec {
  userId: string;
  status: ParticipantStatus;
  attendance?: AttendanceStatus;
  message?: string | null;
}

const HOUR_MS = 60 * 60 * 1000;
const HALF_HOUR_MS = 30 * 60 * 1000;

const SPECS: readonly SeedSpec[] = [
  {
    id: 'seed-meeting-01',
    hostId: 'seed-host-01',
    hostNickname: '예시모임장A',
    categoryId: 'party',
    gameName: '코드네임',
    seedGameId: 'seed-game-01',
    title: '[예시] 퇴근하고 코드네임 한 판',
    description: '개발용 예시 모임입니다. 평일 저녁에 편하게 모여 코드네임을 해요.',
    schedule: { hoursFromNow: 3 },
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 A',
    minParticipants: 4,
    maxParticipants: 6,
    confirmedCount: 2,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 5,
  },
  {
    id: 'seed-meeting-02',
    hostId: 'seed-host-02',
    hostNickname: '예시모임장B',
    categoryId: 'deduction',
    gameName: '아발론',
    seedGameId: 'seed-game-03',
    title: '[예시] 저녁에 아발론 같이 하실 분',
    description: '개발용 예시 모임입니다. 처음 오셔도 룰을 설명해 드려요.',
    schedule: { day: 1, time: '19:00' },
    durationMinutes: 150,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 B',
    minParticipants: 5,
    maxParticipants: 8,
    confirmedCount: 5,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: true,
    status: 'open',
    createdHoursAgo: 30,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed' }],
  },
  {
    id: 'seed-meeting-03',
    hostId: 'seed-host-03',
    hostNickname: '예시모임장C',
    categoryId: 'strategy',
    gameName: '테라 미스티카',
    title: '[예시] 전략게임 진득하게 한 판',
    description: '개발용 예시 모임입니다. 4시간 정도 긴 전략 게임을 해요.',
    schedule: { day: 2, time: '13:00' },
    durationMinutes: 240,
    regionCode: 'gung_bongmyeong',
    venueName: '보드게임 카페 C',
    minParticipants: 3,
    maxParticipants: 4,
    confirmedCount: 4,
    waitlistCount: 1,
    skillLevel: 'experienced',
    approvalMode: 'manual',
    allowWaitlist: true,
    status: 'open',
    createdHoursAgo: 50,
    devParticipants: [
      { userId: DEV_ACCOUNT_IDS.hostA, status: 'waitlisted', message: '[예시] 자리가 나면 꼭 참여하고 싶어요.' },
    ],
  },
  {
    id: 'seed-meeting-04',
    hostId: 'seed-host-04',
    hostNickname: '예시모임장D',
    categoryId: 'murder_mystery',
    // 스토리형 예시 게임: 예시사용자A는 seed-meeting-18에서 이미 플레이했다('이미 플레이한 스토리 게임' 안내 확인용)
    gameName: '[예시] 저택의 마지막 밤',
    seedGameId: 'seed-game-06',
    title: '[예시] 머더미스터리 한 자리 모집',
    description: '개발용 예시 모임입니다. 시나리오 스포일러 없이 진행해요.',
    schedule: { day: 2, time: '17:00' },
    durationMinutes: 180,
    regionCode: 'gwanjeo_gasuwon',
    venueName: '파티룸 D',
    minParticipants: 5,
    maxParticipants: 5,
    confirmedCount: 4,
    pendingCount: 1,
    skillLevel: 'anyone',
    approvalMode: 'manual',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 8,
  },
  {
    id: 'seed-meeting-05',
    hostId: 'seed-host-05',
    hostNickname: '예시모임장E',
    categoryId: 'mahjong_etc',
    gameName: '리치 마작',
    title: '[예시] 리치 마작 기초부터 같이 배워요',
    description: '개발용 예시 모임입니다. 점수 계산은 함께 확인하면서 진행해요.',
    schedule: { day: 3, time: '14:00' },
    durationMinutes: 180,
    regionCode: 'eunhaeng_daeheung',
    venueName: '보드게임 카페 E',
    minParticipants: 4,
    maxParticipants: 4,
    confirmedCount: 1,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 2,
  },
  {
    id: 'seed-meeting-06',
    hostId: 'seed-host-06',
    hostNickname: '예시모임장F',
    categoryId: 'holdem_social',
    gameName: '텍사스 홀덤',
    title: '[예시] 칩만 쓰는 비금전 홀덤 친목 모임',
    description: '개발용 예시 모임입니다. 칩은 점수 표시용이며 돈이나 상품을 걸지 않아요.',
    notice: '현금·상금·경품을 걸지 않는 취미 모임입니다. 금전 거래를 제안하면 신고해 주세요.',
    schedule: { day: 3, time: '20:00' },
    durationMinutes: 150,
    regionCode: 'noeun_jijok',
    venueName: '보드게임 카페 F',
    minParticipants: 4,
    maxParticipants: 8,
    confirmedCount: 3,
    skillLevel: 'anyone',
    approvalMode: 'manual',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 20,
  },
  {
    // 35자 제목 + 30자 장소명 (긴 텍스트 줄바꿈 확인용)
    id: 'seed-meeting-07',
    hostId: 'seed-host-07',
    hostNickname: '예시모임장G',
    categoryId: 'party',
    gameName: '딕싯',
    title: '[예시] 퇴근 후 가볍게 즐기는 파티게임 모임, 초보도 환영해요',
    description: '개발용 예시 모임입니다. 긴 제목과 긴 장소명이 화면에서 어떻게 보이는지 확인하기 위한 데이터예요.',
    schedule: { day: 4, time: '15:00' },
    durationMinutes: 180,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 A 둔산점 2층 단체석 안쪽 넓은 테이블',
    minParticipants: 4,
    maxParticipants: 10,
    confirmedCount: 6,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: true,
    status: 'open',
    createdHoursAgo: 1,
  },
  {
    // 장소 미정 + 최소 인원 미달
    id: 'seed-meeting-08',
    hostId: 'seed-host-08',
    hostNickname: '예시모임장H',
    categoryId: 'deduction',
    gameName: '마피아',
    title: '[예시] 장소는 함께 정하는 마피아 게임',
    description: '개발용 예시 모임입니다. 인원이 모이면 장소를 함께 정해요.',
    venueNote: '참가가 확정되면 인원에 맞춰 장소를 정해요.',
    schedule: { day: 4, time: '19:30' },
    durationMinutes: 120,
    regionCode: 'etc_daejeon',
    venueName: null,
    minParticipants: 6,
    maxParticipants: 10,
    confirmedCount: 3,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 12,
  },
  {
    // 모임장이 수동으로 모집 마감
    id: 'seed-meeting-09',
    hostId: 'seed-host-03',
    hostNickname: '예시모임장C',
    categoryId: 'strategy',
    gameName: '테라포밍 마스',
    seedGameId: 'seed-game-05',
    title: '[예시] 테라포밍 마스 확장판 같이 해요',
    description: '개발용 예시 모임입니다. 모임장이 모집을 마감했어요.',
    schedule: { day: 5, time: '18:00' },
    durationMinutes: 240,
    regionCode: 'gung_bongmyeong',
    venueName: '보드게임 카페 C',
    minParticipants: 3,
    maxParticipants: 5,
    confirmedCount: 3,
    skillLevel: 'experienced',
    approvalMode: 'manual',
    allowWaitlist: false,
    status: 'closed',
    createdHoursAgo: 70,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'rejected' }],
  },
  {
    // 취소됨 → 목록에서 제외
    id: 'seed-meeting-10',
    hostId: 'seed-host-09',
    hostNickname: '예시모임장I',
    categoryId: 'party',
    gameName: '젠가',
    title: '[예시] 취소된 젠가 모임',
    description: '개발용 예시 모임입니다. 취소된 모임은 탐색 목록에 나오지 않아야 해요.',
    cancelReason: '모임장 사정으로 취소되었어요.',
    schedule: { day: 5, time: '14:00' },
    durationMinutes: 90,
    regionCode: 'eunhaeng_daeheung',
    venueName: '보드게임 카페 E',
    minParticipants: 3,
    maxParticipants: 6,
    // 취소된 모임은 모임장만 확정 상태로 남는다(DB 규칙: 카운트 1/0/0)
    confirmedCount: 1,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'cancelled',
    createdHoursAgo: 40,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'meeting_cancelled' }],
    meetingCancelledGuests: 2,
  },
  {
    // 이미 끝난 모임 → 목록에서 제외
    id: 'seed-meeting-11',
    hostId: 'seed-host-02',
    hostNickname: '예시모임장B',
    categoryId: 'deduction',
    gameName: '마피아',
    title: '[예시] 이미 끝난 마피아 모임',
    description: '개발용 예시 모임입니다. 지난 모임은 탐색 목록에 나오지 않아야 해요.',
    schedule: { hoursFromNow: -26 },
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 B',
    minParticipants: 5,
    maxParticipants: 8,
    confirmedCount: 7,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 120,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed', attendance: 'attended' }],
  },
  {
    // 이미 시작한 모임 → 목록에서 제외
    id: 'seed-meeting-12',
    hostId: DEV_ACCOUNT_IDS.hostA,
    hostNickname: '예시사용자A',
    categoryId: 'party',
    gameName: '할리갈리',
    title: '[예시] 지금 진행 중인 할리갈리 모임',
    description: '개발용 예시 모임입니다. 이미 시작한 모임은 탐색 목록에 나오지 않아야 해요.',
    schedule: { hoursFromNow: -1 },
    durationMinutes: 180,
    regionCode: 'gung_bongmyeong',
    venueName: '보드게임 카페 H',
    minParticipants: 3,
    maxParticipants: 6,
    confirmedCount: 4,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 48,
  },
  {
    id: 'seed-meeting-13',
    hostId: DEV_ACCOUNT_IDS.hostA,
    hostNickname: '예시사용자A',
    categoryId: 'murder_mystery',
    gameName: null,
    title: '[예시] 머더미스터리 입문 시나리오',
    description: '개발용 예시 모임입니다. 처음 해보는 분을 위한 짧은 시나리오예요.',
    schedule: { day: 6, time: '13:00' },
    durationMinutes: 150,
    regionCode: 'noeun_jijok',
    venueName: '파티룸 G',
    minParticipants: 4,
    maxParticipants: 6,
    confirmedCount: 2,
    pendingCount: 2,
    skillLevel: 'beginner_welcome',
    approvalMode: 'manual',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 4,
  },
  {
    id: 'seed-meeting-14',
    hostId: 'seed-host-01',
    hostNickname: '예시모임장A',
    categoryId: 'strategy',
    gameName: '카탄',
    seedGameId: 'seed-game-04',
    title: '[예시] 카탄 세 판 연속 리그전',
    description: '개발용 예시 모임입니다. 세 판의 점수를 합산해요.',
    schedule: { day: 6, time: '19:00' },
    durationMinutes: 210,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 A',
    minParticipants: 3,
    maxParticipants: 4,
    confirmedCount: 2,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 16,
  },
  {
    id: 'seed-meeting-15',
    hostId: 'seed-host-10',
    hostNickname: '예시모임장J',
    categoryId: 'party',
    gameName: '할리갈리',
    title: '[예시] 할리갈리 · 젠가 가볍게',
    description: '개발용 예시 모임입니다. 짧은 게임 위주로 여러 판 해요.',
    schedule: { day: 1, time: '20:00' },
    durationMinutes: 120,
    regionCode: 'gung_bongmyeong',
    venueName: '보드게임 카페 H',
    minParticipants: 3,
    maxParticipants: 6,
    confirmedCount: 3,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 26,
  },
  {
    // 운영자가 숨긴 모임 → 목록·상세에서 제외
    id: 'seed-meeting-16',
    hostId: 'seed-host-11',
    hostNickname: '예시모임장K',
    categoryId: 'holdem_social',
    gameName: '텍사스 홀덤',
    title: '[예시] 운영 정책 위반으로 숨겨진 모임',
    description: '개발용 예시 모임입니다. 숨김 처리된 모임은 어디에도 노출되지 않아야 해요.',
    schedule: { day: 2, time: '21:00' },
    durationMinutes: 120,
    regionCode: 'noeun_jijok',
    venueName: '보드게임 카페 F',
    minParticipants: 4,
    maxParticipants: 8,
    confirmedCount: 2,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 6,
    hidden: true,
  },
  /* ---- 끝난 모임(후기·평점 확인용, 탐색 목록에는 나오지 않는다) ---- */
  {
    // 예시사용자A·B가 확정·출석. B와 예시 게스트 2명은 후기를 남겼고 A는 아직 — 후기 작성 E2E 대상(이틀 전 종료 → 작성 가능)
    id: 'seed-meeting-17',
    hostId: 'seed-host-01',
    hostNickname: '예시모임장A',
    categoryId: 'party',
    gameName: '코드네임',
    seedGameId: 'seed-game-01',
    title: '[예시] 지난 주말 코드네임 번개',
    description: '개발용 예시 모임입니다. 끝난 모임의 후기 작성을 확인하기 위한 데이터예요.',
    schedule: { hoursFromNow: -50 },
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 A',
    minParticipants: 4,
    maxParticipants: 8,
    confirmedCount: 6,
    skillLevel: 'beginner_welcome',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 200,
    devParticipants: [
      { userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed', attendance: 'attended' },
      { userId: DEV_ACCOUNT_IDS.userB, status: 'confirmed', attendance: 'attended' },
    ],
  },
  {
    // 스토리형 게임. A·B 모두 후기를 남겼다(A의 후기는 스포일러 표시)
    id: 'seed-meeting-18',
    hostId: 'seed-host-04',
    hostNickname: '예시모임장D',
    categoryId: 'murder_mystery',
    gameName: '[예시] 저택의 마지막 밤',
    seedGameId: 'seed-game-06',
    title: '[예시] 저택의 마지막 밤 시나리오 모임',
    description: '개발용 예시 모임입니다. 스토리형 시나리오의 후기와 스포일러 가림을 확인하기 위한 데이터예요.',
    schedule: { hoursFromNow: -122 },
    durationMinutes: 180,
    regionCode: 'gwanjeo_gasuwon',
    venueName: '파티룸 D',
    minParticipants: 5,
    maxParticipants: 6,
    confirmedCount: 5,
    skillLevel: 'anyone',
    approvalMode: 'manual',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 300,
    devParticipants: [
      { userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed', attendance: 'attended' },
      { userId: DEV_ACCOUNT_IDS.userB, status: 'confirmed', attendance: 'attended' },
    ],
  },
  {
    // 약 20일 전 종료: 작성 기간(14일)이 지났다. A는 기간 안에 후기를 남겼다(수정할 수 없는 상태 확인용)
    id: 'seed-meeting-19',
    hostId: 'seed-host-03',
    hostNickname: '예시모임장C',
    categoryId: 'strategy',
    gameName: '카탄',
    seedGameId: 'seed-game-04',
    title: '[예시] 카탄 주말 리그 (지난 모임)',
    description: '개발용 예시 모임입니다. 후기 작성 기간이 지난 모임이에요.',
    schedule: { hoursFromNow: -483 },
    durationMinutes: 180,
    regionCode: 'gung_bongmyeong',
    venueName: '보드게임 카페 C',
    minParticipants: 3,
    maxParticipants: 4,
    confirmedCount: 4,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 600,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed', attendance: 'attended' }],
  },
  {
    // 예시사용자A가 결석 처리된 모임(후기 자격 없음 — absent)
    id: 'seed-meeting-20',
    hostId: 'seed-host-02',
    hostNickname: '예시모임장B',
    categoryId: 'deduction',
    gameName: '아발론',
    seedGameId: 'seed-game-03',
    title: '[예시] 아발론 평일 번개 (결석 처리)',
    description: '개발용 예시 모임입니다. 결석 처리된 참가자는 후기를 남길 수 없어요.',
    schedule: { hoursFromNow: -28 },
    durationMinutes: 120,
    regionCode: 'dunsan_tanbang',
    venueName: '보드게임 카페 B',
    minParticipants: 5,
    maxParticipants: 8,
    confirmedCount: 6,
    skillLevel: 'anyone',
    approvalMode: 'auto',
    allowWaitlist: false,
    status: 'open',
    createdHoursAgo: 150,
    devParticipants: [{ userId: DEV_ACCOUNT_IDS.hostA, status: 'confirmed', attendance: 'absent' }],
  },
];

/* ------------------------------------------------------------------ */
/* 예시 게임 (일반 게임은 흔한 이름, 스토리형은 [예시] 일반 이름)            */
/* ------------------------------------------------------------------ */

interface SeedGameSpec {
  id: string;
  name: string;
  categoryId: CategoryId;
  minPlayers: number | null;
  maxPlayers: number | null;
  playMinutes: number | null;
  isStory: boolean;
  description: string;
  isActive: boolean;
}

export const SEED_GAMES: readonly SeedGameSpec[] = [
  {
    id: 'seed-game-01',
    name: '코드네임',
    categoryId: 'party',
    minPlayers: 4,
    maxPlayers: 8,
    playMinutes: 20,
    isStory: false,
    description: '[예시] 두 팀이 한 단어 단서로 우리 팀 요원을 찾아내는 단어 연상 게임이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-02',
    name: '딕싯',
    categoryId: 'party',
    minPlayers: 3,
    maxPlayers: 6,
    playMinutes: 30,
    isStory: false,
    description: '[예시] 그림 카드를 보고 이야기를 떠올리는 파티 게임이에요. 아직 후기가 없는 게임 확인용이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-03',
    name: '아발론',
    categoryId: 'deduction',
    minPlayers: 5,
    maxPlayers: 10,
    playMinutes: 30,
    isStory: false,
    description: '[예시] 정체를 숨긴 악의 세력을 찾아내는 정체 숨김 추리 게임이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-04',
    name: '카탄',
    categoryId: 'strategy',
    minPlayers: 3,
    maxPlayers: 4,
    playMinutes: 90,
    isStory: false,
    description: '[예시] 자원을 모아 길과 마을을 짓는 교역 전략 게임이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-05',
    name: '테라포밍 마스',
    categoryId: 'strategy',
    minPlayers: 1,
    maxPlayers: 5,
    playMinutes: 120,
    isStory: false,
    description: '[예시] 화성을 사람이 살 수 있는 곳으로 바꾸는 긴 전략 게임이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-06',
    name: '[예시] 저택의 마지막 밤',
    categoryId: 'murder_mystery',
    minPlayers: 5,
    maxPlayers: 6,
    playMinutes: 180,
    isStory: true,
    description: '[예시] 가상의 머더미스터리 시나리오예요. 한 번 플레이하면 결말을 알게 되는 스토리형이에요.',
    isActive: true,
  },
  {
    id: 'seed-game-07',
    name: '[예시] 방탈출 카드 시나리오',
    categoryId: 'deduction',
    minPlayers: 1,
    maxPlayers: 5,
    playMinutes: 60,
    isStory: true,
    description: '[예시] 카드로 진행하는 가상의 방탈출형 시나리오예요.',
    isActive: true,
  },
  {
    // 비활성: 관리자 화면에서만 보인다(공개 게임 페이지는 404)
    id: 'seed-game-08',
    name: '[예시] 안개 낀 기차역',
    categoryId: 'murder_mystery',
    minPlayers: 4,
    maxPlayers: 6,
    playMinutes: 150,
    isStory: true,
    description: '[예시] 비활성 상태의 가상 시나리오예요.',
    isActive: false,
  },
];

const SEED_GAME_NAME = new Map(SEED_GAMES.map((game) => [game.id, game.name]));

/** 예시 게임 레코드(전부 90일 전 등록) */
export function createSeedGames(now: Date): MockGameRecord[] {
  const createdAt = new Date(now.getTime() - 90 * 24 * HOUR_MS).toISOString();
  return SEED_GAMES.map((game) => ({ ...game, createdAt }));
}

/* ------------------------------------------------------------------ */
/* 예시 공간 (가상)                                                      */
/* ------------------------------------------------------------------ */

interface SeedVenueSpec {
  id: string;
  name: string;
  regionCode: RegionCode;
  venueType: VenueType;
  address: string;
  websiteUrl: string | null;
  bookingUrl: string | null;
  /** 마이그레이션 11 — 명백한 가짜 값만. 없으면 생략(null) */
  phone?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  naverPlaceUrl?: string | null;
  kakaoPlaceUrl?: string | null;
  description: string;
  isPublic: boolean;
  /** 정보 확인일: 며칠 전(없으면 확인일 없음) */
  verifiedDaysAgo: number | null;
}

/**
 * 예시 공간. 이름은 SPECS의 venueName과 같고, 권역은 그 공간을 쓰는 모임의 권역과 같다(seed.test.ts가 검사).
 * 링크는 https://example.com/... 또는 null(실제 URL 금지). 지도 장소 링크는 허용 접두사 + 'hanpan-example-…'(실제 장소 아님).
 * 전화는 국번이 0으로 시작하는(배정되지 않는) 가짜 번호, 좌표는 대전 시내 대략값(실제 매장 위치 아님).
 */
export const SEED_VENUES: readonly SeedVenueSpec[] = [
  {
    id: 'seed-venue-01',
    name: '보드게임 카페 A',
    regionCode: 'dunsan_tanbang',
    venueType: 'board_game_cafe',
    address: '대전 서구 예시로 12 (가상 주소)',
    websiteUrl: 'https://example.com/venues/a',
    bookingUrl: 'https://example.com/venues/a/booking',
    phone: '042-000-0000',
    latitude: 36.3518,
    longitude: 127.3786,
    naverPlaceUrl: 'https://map.naver.com/p/entry/place/hanpan-example-a',
    kakaoPlaceUrl: 'https://place.map.kakao.com/hanpan-example-a',
    description: '[예시] 개발용 가상 공간이에요. 실제 매장 정보가 아니에요. 단체석이 있다고 가정한 예시 설명이에요.',
    isPublic: true,
    verifiedDaysAgo: 3,
  },
  {
    id: 'seed-venue-02',
    name: '보드게임 카페 B',
    regionCode: 'dunsan_tanbang',
    venueType: 'board_game_cafe',
    address: '대전 서구 예시대로 34 (가상 주소)',
    websiteUrl: 'https://example.com/venues/b',
    bookingUrl: null,
    phone: '010-0000-0000',
    naverPlaceUrl: 'https://naver.me/hanpanExampleB',
    description: '[예시] 개발용 가상 공간이에요. 실제 매장 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 12,
  },
  {
    id: 'seed-venue-03',
    name: '보드게임 카페 C',
    regionCode: 'gung_bongmyeong',
    venueType: 'board_game_cafe',
    address: '대전 유성구 예시로 56 (가상 주소)',
    websiteUrl: null,
    bookingUrl: null,
    description: '[예시] 개발용 가상 공간이에요. 정보 확인일이 없는 경우를 보여 줘요.',
    isPublic: true,
    verifiedDaysAgo: null,
  },
  {
    id: 'seed-venue-04',
    name: '파티룸 D',
    regionCode: 'gwanjeo_gasuwon',
    venueType: 'party_room',
    address: '대전 서구 예시남로 78, 예시빌딩 2층 (가상 주소)',
    websiteUrl: null,
    bookingUrl: 'https://example.com/venues/d/booking',
    description: '[예시] 개발용 가상 파티룸이에요. 실제 공간 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 20,
  },
  {
    id: 'seed-venue-05',
    name: '보드게임 카페 E',
    regionCode: 'eunhaeng_daeheung',
    venueType: 'board_game_cafe',
    address: '대전 중구 예시로 90 (가상 주소)',
    websiteUrl: 'https://example.com/venues/e',
    bookingUrl: null,
    latitude: 36.3277,
    longitude: 127.4271,
    description: '[예시] 개발용 가상 공간이에요. 실제 매장 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 5,
  },
  {
    id: 'seed-venue-06',
    name: '보드게임 카페 F',
    regionCode: 'noeun_jijok',
    venueType: 'board_game_cafe',
    address: '대전 유성구 예시북로 11 (가상 주소)',
    websiteUrl: null,
    bookingUrl: null,
    description: '[예시] 개발용 가상 공간이에요. 실제 매장 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 30,
  },
  {
    // 30자 공간명 + 긴 주소(줄바꿈 확인용)
    id: 'seed-venue-07',
    name: '보드게임 카페 A 둔산점 2층 단체석 안쪽 넓은 테이블',
    regionCode: 'dunsan_tanbang',
    venueType: 'board_game_cafe',
    address: '대전 서구 예시로 123번길 45, 예시빌딩 2층 단체석 안쪽 (긴 주소 줄바꿈 확인용 가상 주소)',
    websiteUrl: 'https://example.com/venues/a-long',
    bookingUrl: null,
    phone: '0507-0000-0000',
    latitude: 36.3509,
    longitude: 127.3849,
    naverPlaceUrl: 'https://m.place.naver.com/place/hanpan-example-a-long/home',
    kakaoPlaceUrl: 'https://kko.to/hanpanExampleALong',
    description: '[예시] 긴 이름과 긴 주소가 화면에서 어떻게 보이는지 확인하기 위한 가상 공간이에요.',
    isPublic: true,
    verifiedDaysAgo: 8,
  },
  {
    id: 'seed-venue-08',
    name: '보드게임 카페 H',
    regionCode: 'gung_bongmyeong',
    venueType: 'board_game_cafe',
    address: '대전 유성구 예시동로 22 (가상 주소)',
    websiteUrl: null,
    bookingUrl: null,
    description: '[예시] 개발용 가상 공간이에요. 실제 매장 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 2,
  },
  {
    id: 'seed-venue-09',
    name: '파티룸 G',
    regionCode: 'noeun_jijok',
    venueType: 'party_room',
    address: '대전 유성구 예시서로 33 (가상 주소)',
    websiteUrl: 'https://example.com/venues/g',
    bookingUrl: 'https://example.com/venues/g/booking',
    kakaoPlaceUrl: 'https://place.map.kakao.com/hanpan-example-g',
    description: '[예시] 개발용 가상 파티룸이에요. 실제 공간 정보가 아니에요.',
    isPublic: true,
    verifiedDaysAgo: 14,
  },
  {
    id: 'seed-venue-10',
    name: '모임 공간 I',
    regionCode: 'etc_daejeon',
    venueType: 'other',
    address: '대전 동구 예시로 7 (가상 주소)',
    websiteUrl: null,
    bookingUrl: null,
    description: '[예시] 카페·파티룸이 아닌 기타 유형의 가상 공간이에요.',
    isPublic: true,
    verifiedDaysAgo: 40,
  },
  {
    // 비공개 공간: 관리자 화면에서만 보인다
    id: 'seed-venue-11',
    name: '비공개 예시 공간 J',
    regionCode: 'dunsan_tanbang',
    venueType: 'party_room',
    address: '대전 서구 예시로 99 (가상 주소)',
    websiteUrl: null,
    bookingUrl: null,
    description: '[예시] 비공개 상태의 가상 공간이에요. 공개 화면에는 나오지 않아야 해요.',
    isPublic: false,
    verifiedDaysAgo: null,
  },
];

const SEED_VENUE_ID_BY_NAME = new Map(SEED_VENUES.map((venue) => [venue.name, venue.id]));

/** 예시 공간 레코드(기준 시각 now 기준 정보 확인일) */
export function createSeedVenues(now: Date): MockVenueRecord[] {
  const createdAt = new Date(now.getTime() - 60 * 24 * HOUR_MS).toISOString();
  return SEED_VENUES.map(({ verifiedDaysAgo, phone, latitude, longitude, naverPlaceUrl, kakaoPlaceUrl, ...venue }) => ({
    ...venue,
    phone: phone ?? null,
    latitude: latitude ?? null,
    longitude: longitude ?? null,
    naverPlaceUrl: naverPlaceUrl ?? null,
    kakaoPlaceUrl: kakaoPlaceUrl ?? null,
    infoVerifiedAt: verifiedDaysAgo === null ? null : new Date(now.getTime() - verifiedDaysAgo * 24 * HOUR_MS).toISOString(),
    createdAt,
    updatedAt: createdAt,
    createdBy: DEV_ACCOUNT_IDS.admin,
  }));
}

/** 카테고리(전부 활성). 이름·정렬은 DB 기준 데이터와 같다 */
export function createSeedCategories(): MockCategoryRecord[] {
  return CATEGORIES.map((category) => ({
    id: category.id,
    name: category.name,
    description: category.id === 'holdem_social' ? '금전·경품을 걸지 않는 홀덤 모임만 열 수 있어요.' : '',
    sortOrder: category.sortOrder,
    isActive: true,
  }));
}

function resolveStart(schedule: Schedule, now: Date, todayKey: string): string {
  if ('hoursFromNow' in schedule) {
    const target = now.getTime() + schedule.hoursFromNow * HOUR_MS;
    // 30분 단위로 올림해 실제 모임처럼 정시/반 시각에 맞춘다.
    return new Date(Math.ceil(target / HALF_HOUR_MS) * HALF_HOUR_MS).toISOString();
  }
  return kstDateTimeToIso(addDaysToDateKey(todayKey, schedule.day), schedule.time);
}

/** 기준 시각(now)으로부터 앞으로 7일 안에 분포한 예시 모임을 만든다. 같은 now면 항상 같은 결과. */
export function createSeedMeetings(now: Date): MockMeetingRecord[] {
  const todayKey = toKstDateKey(now);
  const venueIdFor = (name: string): string => {
    const id = SEED_VENUE_ID_BY_NAME.get(name);
    if (!id) throw new Error(`seed: 예시 공간 목록에 없는 공간 이름입니다: ${name}`);
    return id;
  };

  return SPECS.map((spec) => {
    const {
      schedule,
      createdHoursAgo,
      hidden,
      devParticipants: _devParticipants,
      meetingCancelledGuests: _meetingCancelledGuests,
      seedGameId,
      ...rest
    } = spec;
    const gameName = seedGameId ? SEED_GAME_NAME.get(seedGameId) : undefined;
    if (seedGameId && !gameName) throw new Error(`seed: 예시 게임 목록에 없는 게임입니다: ${seedGameId}`);
    const startAt = resolveStart(schedule, now, todayKey);
    const endAt = new Date(Date.parse(startAt) + spec.durationMinutes * 60 * 1000).toISOString();
    const createdAt = new Date(now.getTime() - createdHoursAgo * HOUR_MS).toISOString();
    const record: MockMeetingRecord = {
      ...rest,
      gameId: seedGameId ?? null,
      gameName: gameName ?? rest.gameName,
      notice: spec.notice ?? null,
      venueId: spec.venueName ? venueIdFor(spec.venueName) : null,
      venueNote: spec.venueNote ?? null,
      pendingCount: spec.pendingCount ?? 0,
      waitlistCount: spec.waitlistCount ?? 0,
      cancelReason: spec.cancelReason ?? null,
      imageUrl: null,
      startAt,
      endAt,
      createdAt,
    };
    if (spec.status === 'cancelled') {
      // 생성 1시간 뒤에 취소했다고 가정한다.
      record.cancelledAt = new Date(Date.parse(createdAt) + HOUR_MS).toISOString();
    }
    if (hidden) {
      record.hidden = true;
      record.hiddenReason = '[예시] 운영 정책 확인을 위해 숨김 처리했어요.';
    }
    return record;
  });
}

/* ------------------------------------------------------------------ */
/* 사용자(프로필)와 참가 신청                                            */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * HOUR_MS;

interface DevAccountSpec {
  id: string;
  nickname: string;
  description: string;
  onboarded: boolean;
  isAdmin?: boolean;
  regionCode?: MockProfileRecord['regionCode'];
  bio?: string;
  favoriteCategoryIds?: MockProfileRecord['favoriteCategoryIds'];
}

/** 로그인 화면에 보이는 개발용 테스트 계정. 실제 사용자가 아니다. */
const DEV_ACCOUNTS: readonly DevAccountSpec[] = [
  {
    id: DEV_ACCOUNT_IDS.hostA,
    nickname: '예시사용자A',
    description: '일반 사용자 · 예시 모임 주최·신청 내역 있음',
    onboarded: true,
    regionCode: 'dunsan_tanbang',
    bio: '[예시] 개발용 테스트 계정이에요.',
    favoriteCategoryIds: ['deduction', 'murder_mystery'],
  },
  {
    id: DEV_ACCOUNT_IDS.userB,
    nickname: '예시사용자B',
    description: '일반 사용자 · 예정 신청 없음(지난 모임 후기 있음)',
    onboarded: true,
  },
  {
    id: DEV_ACCOUNT_IDS.newcomer,
    nickname: '예시신규사용자',
    description: '최초 설정(닉네임·약관 동의) 전 사용자',
    onboarded: false,
  },
  {
    id: DEV_ACCOUNT_IDS.admin,
    nickname: '예시관리계정',
    description: '관리자 권한 · 관리자 도구(/admin) 사용 가능',
    onboarded: true,
    isAdmin: true,
  },
];

const SEED_GUEST_COUNT = 10;

/** seed 모임의 게스트로만 쓰이는 예시 사용자 (로그인 불가) */
function seedGuestId(index: number): string {
  return `seed-guest-${String(index + 1).padStart(2, '0')}`;
}

const PENDING_MESSAGES: readonly (string | null)[] = [
  '[예시] 처음인데 참여해도 괜찮을까요?',
  null,
  '[예시] 30분 정도 늦을 수 있어요.',
];

function createSeedProfiles(now: Date, meetings: readonly MockMeetingRecord[]): MockProfileRecord[] {
  const agreedAt = new Date(now.getTime() - 30 * DAY_MS).toISOString();
  const base = (id: string, nickname: string): MockProfileRecord => ({
    id,
    nickname,
    regionCode: null,
    bio: '',
    favoriteCategoryIds: [],
    status: 'active',
    termsAgreedAt: agreedAt,
    privacyAgreedAt: agreedAt,
    deletionRequestedAt: null,
    isAdmin: false,
    createdAt: agreedAt,
  });

  const profiles = new Map<string, MockProfileRecord>();
  for (const account of DEV_ACCOUNTS) {
    profiles.set(account.id, {
      ...base(account.id, account.nickname),
      regionCode: account.regionCode ?? null,
      bio: account.bio ?? '',
      favoriteCategoryIds: [...(account.favoriteCategoryIds ?? [])],
      termsAgreedAt: account.onboarded ? agreedAt : null,
      privacyAgreedAt: account.onboarded ? agreedAt : null,
      isAdmin: account.isAdmin ?? false,
      devAccountDescription: account.description,
    });
  }
  for (const meeting of meetings) {
    // hostId가 null이면 모임장 계정이 삭제된 모임(프로필 없음)
    if (meeting.hostId && !profiles.has(meeting.hostId)) {
      profiles.set(meeting.hostId, base(meeting.hostId, meeting.hostNickname ?? meeting.hostId));
    }
  }
  for (let index = 0; index < SEED_GUEST_COUNT; index += 1) {
    const id = seedGuestId(index);
    profiles.set(id, base(id, `예시참가자${String(index + 1).padStart(2, '0')}`));
  }
  return [...profiles.values()];
}

/**
 * 모임의 인원 수(confirmed/pending/waitlist)와 정확히 맞는 참가 행을 만든다.
 * 모임장 1행(confirmed) → 테스트 계정 행 → 나머지는 예시 게스트로 채운다.
 */
function createRoster(meeting: MockMeetingRecord, spec: SeedSpec | undefined, now: Date): MockParticipantRecord[] {
  const nowMs = now.getTime();
  const createdMs = Date.parse(meeting.createdAt);
  const timeAt = (step: number) =>
    new Date(Math.min(createdMs + step * 10 * 60 * 1000, nowMs - 60 * 1000)).toISOString();
  const meetingNo = meeting.id.replace(/^seed-meeting-/, '');
  const rows: MockParticipantRecord[] = [];

  const push = (userId: string, status: ParticipantStatus, extra: Partial<MockParticipantRecord> = {}) => {
    const appliedAt = timeAt(rows.length);
    const decided = rows.length > 0 && status !== 'pending' && status !== 'waitlisted';
    rows.push({
      id: `seed-p-${meetingNo}-${String(rows.length + 1).padStart(2, '0')}`,
      meetingId: meeting.id,
      userId,
      role: userId === meeting.hostId ? 'host' : 'guest',
      status,
      attendance: 'unknown',
      message: null,
      appliedAt,
      decidedAt: decided ? appliedAt : null,
      confirmedAt: status === 'confirmed' || status === 'meeting_cancelled' ? appliedAt : null,
      cancelledAt: status === 'meeting_cancelled' ? (meeting.cancelledAt ?? appliedAt) : null,
      attendanceMarkedAt: null,
      ...extra,
    });
  };

  // 모임장 계정이 삭제된 모임은 모임장 참가 행도 없다(DB: profiles 삭제 시 cascade)
  if (meeting.hostId) push(meeting.hostId, 'confirmed');
  for (const dev of spec?.devParticipants ?? []) {
    const attendance = dev.attendance ?? 'unknown';
    push(dev.userId, dev.status, {
      message: dev.message ?? null,
      attendance,
      attendanceMarkedAt: attendance !== 'unknown' ? meeting.endAt : null,
    });
  }

  let guestIndex = 0;
  const nextGuest = () => {
    while (rows.some((row) => row.userId === seedGuestId(guestIndex))) guestIndex += 1;
    const id = seedGuestId(guestIndex);
    guestIndex += 1;
    return id;
  };
  const fill = (status: ParticipantStatus, target: number) => {
    let have = rows.filter((row) => row.status === status).length;
    let messageIndex = 0;
    while (have < target) {
      const message = status === 'pending' ? (PENDING_MESSAGES[messageIndex % PENDING_MESSAGES.length] ?? null) : null;
      messageIndex += 1;
      push(nextGuest(), status, { message });
      have += 1;
    }
  };

  fill('confirmed', meeting.confirmedCount);
  fill('pending', meeting.pendingCount);
  fill('waitlisted', meeting.waitlistCount);
  if (meeting.status === 'cancelled') fill('meeting_cancelled', spec?.meetingCancelledGuests ?? 0);
  return rows;
}

/**
 * 관리자 화면 확인용 예시 신고(예시 사용자가 접수). 본문은 '[예시]'로 시작한다.
 * 기준 모임(SPECS)이 없으면(테스트가 다른 모임을 넘긴 경우) 사용자 대상 신고만 남는다.
 */
function createSeedReports(now: Date, meetings: readonly MockMeetingRecord[]): MockReportRecord[] {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * HOUR_MS).toISOString();
  const has = (id: string) => meetings.some((meeting) => meeting.id === id);
  const reports: MockReportRecord[] = [];
  if (has('seed-meeting-06')) {
    reports.push({
      id: 'seed-report-01',
      reporterId: seedGuestId(0),
      targetType: 'meeting',
      targetMeetingId: 'seed-meeting-06',
      targetUserId: null,
      reason: 'gambling',
      body: '[예시] 칩을 현금으로 바꿔 준다는 이야기가 있었어요. 확인 부탁드려요.',
      status: 'received',
      adminNote: null,
      handledBy: null,
      handledAt: null,
      createdAt: at(2),
    });
  }
  reports.push({
    id: 'seed-report-02',
    reporterId: seedGuestId(1),
    targetType: 'user',
    targetMeetingId: null,
    targetUserId: 'seed-host-08',
    reason: 'no_show',
    body: '[예시] 확정 후 연락 없이 두 번 오지 않았어요.',
    status: 'reviewing',
    adminNote: '[예시] 출석 기록 확인 중',
    handledBy: null,
    handledAt: null,
    createdAt: at(30),
  });
  if (has('seed-meeting-07')) {
    reports.push({
      id: 'seed-report-03',
      reporterId: seedGuestId(2),
      targetType: 'meeting',
      targetMeetingId: 'seed-meeting-07',
      targetUserId: null,
      reason: 'spam',
      body: '',
      status: 'dismissed',
      adminNote: '[예시] 일반 모임으로 확인',
      handledBy: DEV_ACCOUNT_IDS.admin,
      handledAt: at(20),
      createdAt: at(50),
    });
  }
  return reports;
}

/**
 * 관리자 '의견' 탭 확인용 예시 의견(마이그레이션 13). 예시 게스트가 보냈고 본문은 '[예시]'로 시작한다.
 * 새 의견 1건 + 처리 완료 1건(관리자 메모 포함).
 */
function createSeedFeedback(now: Date): MockFeedbackRecord[] {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * HOUR_MS).toISOString();
  return [
    {
      id: 'seed-feedback-01',
      userId: seedGuestId(3),
      category: 'bug',
      body: '[예시] 지역 선택 창을 닫으면 화면이 맨 위로 올라가요.\n휴대폰에서 두 번 겪었어요.',
      pagePath: '/meetings',
      appVersion: '0.9.0 local',
      status: 'new',
      adminNote: null,
      createdAt: at(3),
      handledAt: null,
      handledBy: null,
    },
    {
      id: 'seed-feedback-02',
      userId: seedGuestId(4),
      category: 'idea',
      body: '[예시] 모임 시작 하루 전에 알림을 받으면 좋겠어요.',
      pagePath: '/my/meetings',
      appVersion: '0.9.0 local',
      status: 'done',
      adminNote: '[예시] 알림은 다음 단계에서 검토',
      createdAt: at(30),
      handledAt: at(20),
      handledBy: DEV_ACCOUNT_IDS.admin,
    },
  ];
}

/** 예시사용자A의 예시 알림(v6, 마이그레이션 14): 읽지 않음 2건, 읽음 1건. 모임이 있을 때만 */
function createSeedNotifications(now: Date, meetings: readonly MockMeetingRecord[]): MockNotificationRecord[] {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 60 * 60 * 1000).toISOString();
  const common = { userId: DEV_ACCOUNT_IDS.hostA, actorId: null };
  const items: MockNotificationRecord[] = [
    { ...common, id: 'seed-notification-01', kind: 'meeting_updated', detail: 'time', meetingId: 'seed-meeting-03', readAt: null, createdAt: at(2) },
    { ...common, id: 'seed-notification-02', kind: 'meeting_cancelled', detail: null, meetingId: 'seed-meeting-10', readAt: null, createdAt: at(20) },
    { ...common, id: 'seed-notification-03', kind: 'application_approved', detail: null, meetingId: 'seed-meeting-02', readAt: at(24), createdAt: at(26) },
  ];
  return items.filter((item) => meetings.some((meeting) => meeting.id === item.meetingId));
}

/* ------------------------------------------------------------------ */
/* 예시 후기 (끝난 모임의 확정 참가자만 — 자격 규칙과 같다)                  */
/* ------------------------------------------------------------------ */

interface SeedReviewSpec {
  id: string;
  meetingId: string;
  reviewerId: string;
  gameRating: number | null;
  difficulty: ReviewDifficulty | null;
  comment: string | null;
  hasSpoiler?: boolean;
  hostTags: HostPraiseTag[];
  /** 모임 종료 뒤 몇 시간 뒤에 썼는지 */
  writtenHoursAfterEnd: number;
}

const SEED_REVIEWS: readonly SeedReviewSpec[] = [
  {
    id: 'seed-review-01',
    meetingId: 'seed-meeting-17',
    reviewerId: DEV_ACCOUNT_IDS.userB,
    gameRating: 4,
    difficulty: 'normal',
    comment: '[예시] 처음인데도 금방 익혔어요. 팀끼리 머리를 맞대는 게 재밌어요.',
    hostTags: ['clear_rules', 'good_vibes'],
    writtenHoursAfterEnd: 3,
  },
  {
    id: 'seed-review-02',
    meetingId: 'seed-meeting-17',
    reviewerId: 'seed-guest-01',
    gameRating: 5,
    difficulty: 'easy',
    comment: '[예시] 가볍게 여러 판 하기 좋았어요.',
    hostTags: ['clear_rules'],
    writtenHoursAfterEnd: 5,
  },
  {
    id: 'seed-review-03',
    meetingId: 'seed-meeting-17',
    reviewerId: 'seed-guest-02',
    gameRating: 4,
    difficulty: null,
    comment: null,
    hostTags: ['punctual'],
    writtenHoursAfterEnd: 8,
  },
  {
    id: 'seed-review-04',
    meetingId: 'seed-meeting-18',
    reviewerId: DEV_ACCOUNT_IDS.hostA,
    gameRating: 5,
    difficulty: 'hard',
    comment: '[예시] 마지막 장면에서 범인이 밝혀질 때 소름이 돋았어요. 단서가 처음부터 있었어요.',
    hasSpoiler: true,
    hostTags: ['good_vibes', 'want_again'],
    writtenHoursAfterEnd: 2,
  },
  {
    id: 'seed-review-05',
    meetingId: 'seed-meeting-18',
    reviewerId: DEV_ACCOUNT_IDS.userB,
    gameRating: 4,
    difficulty: 'normal',
    comment: '[예시] 몰입감이 좋았어요. 처음이라면 시간을 넉넉히 잡으세요.',
    hostTags: ['newbie_friendly'],
    writtenHoursAfterEnd: 10,
  },
  {
    id: 'seed-review-06',
    meetingId: 'seed-meeting-19',
    reviewerId: DEV_ACCOUNT_IDS.hostA,
    gameRating: 3,
    difficulty: 'normal',
    comment: '[예시] 교역이 활발해서 좋았지만 한 판이 길었어요.',
    hostTags: ['clear_notice'],
    writtenHoursAfterEnd: 20,
  },
  {
    id: 'seed-review-07',
    meetingId: 'seed-meeting-19',
    reviewerId: 'seed-guest-01',
    gameRating: 5,
    difficulty: 'hard',
    comment: '[예시] 전략을 세우는 재미가 있어요.',
    hostTags: [],
    writtenHoursAfterEnd: 30,
  },
  {
    id: 'seed-review-08',
    meetingId: 'seed-meeting-20',
    reviewerId: 'seed-guest-01',
    gameRating: 4,
    difficulty: 'easy',
    comment: '[예시] 정체를 숨기는 긴장감이 좋았어요.',
    hostTags: ['clear_notice'],
    writtenHoursAfterEnd: 4,
  },
];

/** 예시 후기. 기준 모임이 없거나(테스트가 다른 모임을 넘긴 경우) 확정 참가자가 아니면 만들지 않는다 */
function createSeedReviews(
  meetings: readonly MockMeetingRecord[],
  participants: readonly MockParticipantRecord[],
): MockReviewRecord[] {
  return SEED_REVIEWS.flatMap((spec): MockReviewRecord[] => {
    const meeting = meetings.find((item) => item.id === spec.meetingId);
    const confirmed = participants.some(
      (row) => row.meetingId === spec.meetingId && row.userId === spec.reviewerId && row.status === 'confirmed',
    );
    if (!meeting || !confirmed) return [];
    const hasGame = Boolean(meeting.gameId);
    const at = new Date(Date.parse(meeting.endAt) + spec.writtenHoursAfterEnd * HOUR_MS).toISOString();
    return [
      {
        id: spec.id,
        meetingId: spec.meetingId,
        reviewerId: spec.reviewerId,
        gameId: meeting.gameId ?? null,
        gameRating: hasGame ? spec.gameRating : null,
        difficulty: hasGame ? spec.difficulty : null,
        comment: hasGame ? spec.comment : null,
        hasSpoiler: Boolean(hasGame && spec.comment && spec.hasSpoiler),
        hostTags: meeting.hostId === spec.reviewerId ? [] : [...spec.hostTags],
        isHidden: false,
        hiddenReason: null,
        hiddenAt: null,
        hiddenBy: null,
        createdAt: at,
        updatedAt: at,
      },
    ];
  });
}

/**
 * 개발용 mock 저장소 초기 상태: 예시 모임 + 테스트 계정·예시 사용자 + 인원 수와 일치하는 참가 행
 * + 예시 공간·카테고리·신고·게임·후기·의견. meetings를 넘기면 그 모임으로 만든다(테스트용). 같은 now면 항상 같은 결과.
 */
export function createSeedDb(now: Date, meetings: readonly MockMeetingRecord[] = createSeedMeetings(now)): MockDb {
  const specById = new Map(SPECS.map((spec) => [spec.id, spec]));
  const ownMeetings = meetings.map((meeting) => ({ ...meeting }));
  const profiles = createSeedProfiles(now, ownMeetings);
  const participants = ownMeetings.flatMap((meeting) => createRoster(meeting, specById.get(meeting.id), now));
  return {
    meetings: ownMeetings,
    participants,
    profiles,
    venues: createSeedVenues(now),
    // 대상·신고자 프로필이 있는 신고만(테스트가 다른 모임을 넘긴 경우 대비)
    reports: createSeedReports(now, ownMeetings).filter(
      (report) =>
        profiles.some((profile) => profile.id === report.reporterId) &&
        (report.targetUserId === null || profiles.some((profile) => profile.id === report.targetUserId)),
    ),
    categories: createSeedCategories(),
    games: createSeedGames(now),
    reviews: createSeedReviews(ownMeetings, participants),
    // 작성자 프로필이 있는 의견만(테스트가 다른 모임을 넘긴 경우 대비)
    feedback: createSeedFeedback(now).filter((item) => profiles.some((profile) => profile.id === item.userId)),
    notifications: createSeedNotifications(now, ownMeetings),
    notificationSettings: {},
    seq: 1,
  };
}
