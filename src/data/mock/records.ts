/**
 * mock 저장소의 레코드 형태 (개발 전용).
 * DB 테이블(meetings, meeting_participants, profiles + user_private + admin_roles, venues, reports, categories,
 * games, meeting_reviews, feedback, notifications, notification_settings)을
 * 단순화해 흉내 낸다.
 * 이 파일은 mock 어댑터와 함께 동적 import 된다. 정적 import 금지.
 */
import type {
  AccountStatus,
  AttendanceStatus,
  CategoryId,
  FeedbackCategory,
  FeedbackStatus,
  HostPraiseTag,
  Meeting,
  AppNotification,
  NotificationSettings,
  ParticipantRole,
  ParticipantStatus,
  RegionCode,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  ReviewDifficulty,
  Venue,
} from '../types';

/** 공개 Meeting 타입에 없는 운영 필드(숨김·취소 시각)를 mock에서만 흉내 낸다. */
export interface MockMeetingRecord extends Meeting {
  hidden?: boolean;
  hiddenReason?: string | null;
  cancelledAt?: string | null;
}

export interface MockParticipantRecord {
  id: string;
  meetingId: string;
  userId: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  attendance: AttendanceStatus;
  message: string | null;
  appliedAt: string;
  decidedAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  attendanceMarkedAt: string | null;
}

export interface MockProfileRecord {
  id: string;
  nickname: string;
  regionCode: RegionCode | null;
  bio: string;
  favoriteCategoryIds: CategoryId[];
  status: AccountStatus;
  termsAgreedAt: string | null;
  privacyAgreedAt: string | null;
  deletionRequestedAt: string | null;
  isAdmin: boolean;
  createdAt: string;
  /** 로그인 화면의 개발용 테스트 계정이면 설명이 있다 */
  devAccountDescription?: string;
}

/** venues 테이블 흉내. created_by는 관리자 화면에도 내보내지 않는다 */
export interface MockVenueRecord extends Venue {
  createdBy: string | null;
}

/** reports 테이블 흉내. adminNote·handledBy는 관리자에게만 */
export interface MockReportRecord {
  id: string;
  reporterId: string | null;
  targetType: ReportTargetType;
  targetMeetingId: string | null;
  targetUserId: string | null;
  reason: ReportReason;
  body: string;
  status: ReportStatus;
  adminNote: string | null;
  handledBy: string | null;
  handledAt: string | null;
  createdAt: string;
  /** 후기 신고면 그 후기 id(마이그레이션 10 reports.target_review_id). 후기를 지우면 null */
  targetReviewId?: string | null;
}

/** categories 테이블 흉내(활성 여부만 바뀐다) */
export interface MockCategoryRecord {
  id: CategoryId;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

/** games 테이블 흉내(관리자가 등록, 삭제 대신 비활성) */
export interface MockGameRecord {
  id: string;
  name: string;
  categoryId: CategoryId;
  minPlayers: number | null;
  maxPlayers: number | null;
  playMinutes: number | null;
  isStory: boolean;
  description: string;
  isActive: boolean;
  createdAt: string;
}

/** meeting_reviews 테이블 흉내(모임 하나·사람 하나에 1개) */
export interface MockReviewRecord {
  id: string;
  meetingId: string;
  reviewerId: string;
  /** 작성할 때 모임의 gameId를 복사한다 */
  gameId: string | null;
  gameRating: number | null;
  difficulty: ReviewDifficulty | null;
  comment: string | null;
  hasSpoiler: boolean;
  hostTags: HostPraiseTag[];
  isHidden: boolean;
  hiddenReason: string | null;
  hiddenAt: string | null;
  hiddenBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** feedback 테이블 흉내(마이그레이션 13). 관리자 목록에는 작성자 닉네임만 내보낸다 */
export interface MockFeedbackRecord {
  id: string;
  userId: string;
  category: FeedbackCategory;
  body: string;
  pagePath: string | null;
  appVersion: string | null;
  status: FeedbackStatus;
  adminNote: string | null;
  createdAt: string;
  handledAt: string | null;
  handledBy: string | null;
}

/** notifications 테이블 흉내(마이그레이션 14). actorId는 같은 알림을 합치는 데만 쓰고 내보내지 않는다 */
export interface MockNotificationRecord extends Pick<AppNotification, 'id' | 'kind' | 'detail' | 'readAt' | 'createdAt'> {
  userId: string;
  meetingId: string;
  actorId: string | null;
}

export interface MockDb {
  meetings: MockMeetingRecord[];
  participants: MockParticipantRecord[];
  profiles: MockProfileRecord[];
  venues: MockVenueRecord[];
  reports: MockReportRecord[];
  categories: MockCategoryRecord[];
  /** v3(마이그레이션 10): 게임·후기 */
  games: MockGameRecord[];
  reviews: MockReviewRecord[];
  /** v5(마이그레이션 13): 앱 안 의견 */
  feedback: MockFeedbackRecord[];
  /** v6(마이그레이션 14): 앱 안 알림과 사용자별 설정(없으면 모두 켬) */
  notifications: MockNotificationRecord[];
  notificationSettings: Record<string, NotificationSettings>;
  /** 새 id 발급용 일련번호 */
  seq: number;
}

/** 레코드는 JSON 직렬화 가능한 값만 가진다. 깊은 복사로 호출자와 저장소를 분리한다. */
export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
