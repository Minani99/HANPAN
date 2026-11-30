/**
 * 마이그레이션 10(모임 후기·평점, 게임 확장, 게임 연결 검증) — docs/DB_SCHEMA.md §2.6·§9.19~§9.22, docs/SECURITY.md §3.4.
 * - 자격 매트릭스(비참가·대기·결석·종료 전·14일 경과·취소·숨김·이용 제한·탈퇴 요청), 입력 검증, 수정·삭제, 집계(숨김 제외),
 *   모임장 칭찬(자기 제외), has_played_game, 관리자 RPC 권한, 공개 출력의 민감 키, 후기 신고, 게임 쓰기 트리거·감사,
 *   모임의 게임 검증(활성·카테고리 일치), 칭찬 태그 허용 목록 = 프론트 상수, 교체한 함수 본문 = 원본 + 표시 줄.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOST_PRAISE_TAGS } from '../../src/domain/reviews';
import {
  MIGRATIONS_DIR,
  createMeetingRpc,
  createTestDb,
  daysFromNow,
  expectPermissionDenied,
  expectRpcError,
  expectSqlState,
  hoursFromNow,
  meetingInput,
  type TestDb,
} from './harness';

let db: TestDb;
beforeEach(async () => {
  db = await createTestDb();
});
afterEach(async () => {
  await db.close();
});

/* ------------------------------------------------------------------ */
/* 픽스처                                                              */
/* ------------------------------------------------------------------ */

async function insertGame(
  name: string,
  options: { category?: string; isStory?: boolean; isActive?: boolean } = {},
): Promise<string> {
  return db.asOwner((q) =>
    q.value<string>(
      `insert into public.games (name, category_id, min_players, max_players, play_minutes, is_story, is_active, description)
       values ($1, $2, 3, 6, 90, $3, $4, '예시 설명') returning id`,
      [name, options.category ?? 'party', options.isStory ?? false, options.isActive ?? true],
    ),
  );
}

const linkGame = (meetingId: string, gameId: string | null) =>
  db.asOwner((q) => q.query('update public.meetings set game_id = $2, game_name = null where id = $1', [meetingId, gameId]));

const setAttendance = (meetingId: string, userId: string, attendance: 'unknown' | 'attended' | 'absent') =>
  db.asOwner((q) =>
    q.query('update public.meeting_participants set attendance = $3 where meeting_id = $1 and user_id = $2', [
      meetingId,
      userId,
      attendance,
    ]),
  );

const setStatus = (userId: string, status: 'active' | 'restricted' | 'deletion_requested') =>
  db.asOwner((q) => q.query('update public.profiles set status = $2 where id = $1', [userId, status]));

interface Fixture {
  host: string;
  guest: string;
  other: string;
  gameId: string;
  meetingId: string;
}

/** 3시간 전 시작·2시간 진행해 1시간 전에 끝난 모임(게임 연결) + 확정·출석한 게스트 */
async function finishedFixture(options: { endedHoursAgo?: number; game?: boolean; category?: string } = {}): Promise<Fixture> {
  const host = await db.createUser({ nickname: '모임장닉' });
  const guest = await db.createUser({ nickname: '게스트닉' });
  const other = await db.createUser({ nickname: '다른사람' });
  const category = options.category ?? 'party';
  const gameId = await insertGame(`게임${Math.random().toString(36).slice(2, 8)}`, { category });
  const endedHoursAgo = options.endedHoursAgo ?? 1;
  const meetingId = await db.insertMeeting({
    hostId: host,
    categoryId: category,
    startAt: hoursFromNow(-(endedHoursAgo + 2)),
    durationMinutes: 120,
  });
  if (options.game !== false) await linkGame(meetingId, gameId);
  await db.insertParticipant(meetingId, guest, 'confirmed');
  await setAttendance(meetingId, guest, 'attended');
  return { host, guest, other, gameId, meetingId };
}

function upsert(userId: string | null, meetingId: string, input: Record<string, unknown>) {
  return db.rpc<string>(userId, 'select public.upsert_meeting_review($1, $2::jsonb)', [meetingId, JSON.stringify(input)]);
}

const reviewRows = () =>
  db.asOwner((q) =>
    q.query<{
      id: string;
      meeting_id: string;
      reviewer_id: string;
      game_id: string | null;
      game_rating: number | null;
      difficulty: string | null;
      comment: string | null;
      has_spoiler: boolean;
      host_tags: string[];
    }>('select * from public.meeting_reviews order by created_at, id'),
  );

const auditOf = (prefix: string) =>
  db.asOwner((q) =>
    q.query<{ actor_id: string | null; action: string; target_type: string; target_id: string; meta: Record<string, unknown> }>(
      `select actor_id, action, target_type, target_id, meta from public.audit_logs where action like $1 order by id`,
      [`${prefix}%`],
    ),
  );

interface MyReviewJson {
  review: Record<string, unknown> | null;
  eligibility: { canReview: boolean; reason: string | null; deadline: string };
  meetingHasGame: boolean;
  isHost: boolean;
}

const myReview = (userId: string | null, meetingId: string) =>
  db.rpc<MyReviewJson>(userId, 'select public.get_my_meeting_review($1)', [meetingId]);

/* ------------------------------------------------------------------ */
/* 테이블·권한                                                          */
/* ------------------------------------------------------------------ */

describe('meeting_reviews 테이블: RLS·권한·제약', () => {
  it('RLS가 켜져 있고 anon·authenticated는 직접 select·insert·update·delete를 못 한다(RPC만)', async () => {
    const { guest, meetingId } = await finishedFixture();
    await upsert(guest, meetingId, { game_rating: 4 });
    const rls = await db.asOwner((q) =>
      q.value<boolean>(`select relrowsecurity from pg_class where oid = 'public.meeting_reviews'::regclass`),
    );
    expect(rls).toBe(true);
    await expectPermissionDenied(db.asUser(guest, (q) => q.query('select id from public.meeting_reviews')));
    await expectPermissionDenied(db.asAnon((q) => q.query('select id from public.meeting_reviews')));
    await expectPermissionDenied(
      db.asUser(guest, (q) => q.query(`update public.meeting_reviews set game_rating = 5 where reviewer_id = $1`, [guest])),
    );
    await expectPermissionDenied(db.asUser(guest, (q) => q.query('delete from public.meeting_reviews')));
    await expectPermissionDenied(
      db.asUser(guest, (q) =>
        q.query(`insert into public.meeting_reviews (meeting_id, reviewer_id, game_rating) values ($1, $2, 5)`, [meetingId, guest]),
      ),
    );
    // reports.target_review_id는 신고자에게 컬럼 grant가 없다
    await expectPermissionDenied(db.asUser(guest, (q) => q.query('select target_review_id from public.reports')));
  });

  it('check 제약: 별점 범위·난이도 값·한 줄 평 길이·별점 필수·태그 허용 목록·빈 후기·숨김 일관성(23514)', async () => {
    const { guest, meetingId } = await finishedFixture();
    const insert = (values: string) =>
      db.asOwner((q) =>
        q.query(
          `insert into public.meeting_reviews (meeting_id, reviewer_id, game_rating, difficulty, comment, has_spoiler, host_tags, is_hidden, hidden_reason, hidden_at)
           values ($1, $2, ${values})`,
          [meetingId, guest],
        ),
      );
    for (const values of [
      `6, null, null, false, '{}', false, null, null`,
      `0, null, null, false, '{}', false, null, null`,
      `3, 'extreme', null, false, '{}', false, null, null`,
      `3, null, '${'가'.repeat(201)}', false, '{}', false, null, null`,
      `3, null, ' 앞 공백', false, '{}', false, null, null`,
      `null, 'easy', null, false, '{punctual}', false, null, null`,
      `null, null, '평', false, '{punctual}', false, null, null`,
      `3, null, null, true, '{}', false, null, null`,
      `null, null, null, false, '{rude}', false, null, null`,
      `null, null, null, false, '{punctual,punctual}', false, null, null`,
      `null, null, null, false, '{}', false, null, null`,
      `3, null, null, false, '{}', true, null, null`,
      `3, null, null, false, '{}', false, '사유', now()`,
    ]) {
      await expectSqlState(insert(values), '23514');
    }
    await insert(`3, 'easy', '좋아요', true, '{punctual,good_vibes}', false, null, null`);
    // 같은 모임·같은 사람 두 번째 행은 unique
    await expectSqlState(insert(`4, null, null, false, '{}', false, null, null`), '23505');
  });

  it('칭찬 태그 허용 목록(코드·문구·순서)이 프론트 src/domain/reviews.ts와 같다', async () => {
    const rows = await db.asOwner((q) =>
      q.query<{ tag: string; label: string }>('select tag, label from public._review_host_tags() order by sort_order'),
    );
    expect(rows).toEqual(HOST_PRAISE_TAGS.map((item) => ({ tag: item.tag, label: item.label })));
    const codes = await db.asOwner((q) => q.value<string[]>('select public._review_host_tag_codes()'));
    expect(codes).toEqual(HOST_PRAISE_TAGS.map((item) => item.tag));
  });
});

/* ------------------------------------------------------------------ */
/* 자격                                                                 */
/* ------------------------------------------------------------------ */

describe('upsert_meeting_review 자격 매트릭스', () => {
  it('확정·출석한 게스트는 쓸 수 있다(모임장도 별점만), 모임의 game_id를 복사한다', async () => {
    const { host, guest, gameId, meetingId } = await finishedFixture();
    const id = await upsert(guest, meetingId, { game_rating: 5, difficulty: 'normal', comment: '  재밌어요  ', host_tags: ['clear_rules'] });
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    await upsert(host, meetingId, { game_rating: 4 });
    const rows = await reviewRows();
    expect(rows.map((row) => [row.reviewer_id, row.game_id, row.game_rating, row.comment, row.host_tags])).toEqual([
      [guest, gameId, 5, '재밌어요', ['clear_rules']],
      [host, gameId, 4, null, []],
    ]);
    // 출석 체크를 하지 않은(unknown) 확정자도 가능
    const unknown = await db.createUser();
    await db.insertParticipant(meetingId, unknown, 'confirmed');
    await upsert(unknown, meetingId, { game_rating: 3 });
  });

  it('비참가·승인 대기·대기·거절·본인 취소 → REVIEW_NOT_ELIGIBLE(not_participant)', async () => {
    const { other, meetingId } = await finishedFixture();
    await expectRpcError(upsert(other, meetingId, { game_rating: 4 }), 'REVIEW_NOT_ELIGIBLE', 'not_participant');
    for (const status of ['pending', 'waitlisted', 'rejected', 'cancelled']) {
      const user = await db.createUser();
      await db.insertParticipant(meetingId, user, status);
      await expectRpcError(upsert(user, meetingId, { game_rating: 4 }), 'REVIEW_NOT_ELIGIBLE', 'not_participant');
    }
  });

  it('결석 처리 → absent, 종료 전(진행 중·시작 전) → not_ended, 14일 경과 → window_closed(13일은 가능)', async () => {
    const f = await finishedFixture();
    await setAttendance(f.meetingId, f.guest, 'absent');
    await expectRpcError(upsert(f.guest, f.meetingId, { game_rating: 4 }), 'REVIEW_NOT_ELIGIBLE', 'absent');

    const running = await db.insertMeeting({ hostId: f.host, startAt: hoursFromNow(-1), durationMinutes: 180 });
    await db.insertParticipant(running, f.guest, 'confirmed');
    await expectRpcError(upsert(f.guest, running, { host_tags: ['punctual'] }), 'REVIEW_NOT_ELIGIBLE', 'not_ended');
    const future = await createMeetingRpc(db, f.host);
    await expectRpcError(upsert(f.host, future, { host_tags: [] }), 'REVIEW_NOT_ELIGIBLE', 'not_ended');

    const old = await db.insertMeeting({ hostId: f.host, startAt: daysFromNow(-15), durationMinutes: 120 });
    await db.insertParticipant(old, f.guest, 'confirmed');
    await expectRpcError(upsert(f.guest, old, { host_tags: ['punctual'] }), 'REVIEW_NOT_ELIGIBLE', 'window_closed');
    const recent = await db.insertMeeting({ hostId: f.host, startAt: daysFromNow(-13), durationMinutes: 120 });
    await db.insertParticipant(recent, f.guest, 'confirmed');
    await upsert(f.guest, recent, { host_tags: ['punctual'] });
  });

  it('취소된 모임 → cancelled(게스트는 meeting_cancelled여도 cancelled가 먼저), 숨긴 모임 → hidden, 무관한 사람에게는 NOT_FOUND', async () => {
    const f = await finishedFixture();
    const cancelled = await db.insertMeeting({ hostId: f.host, startAt: daysFromNow(-2), status: 'cancelled' });
    await db.insertParticipant(cancelled, f.guest, 'meeting_cancelled');
    await expectRpcError(upsert(f.guest, cancelled, { host_tags: ['punctual'] }), 'REVIEW_NOT_ELIGIBLE', 'cancelled');
    await expectRpcError(upsert(f.host, cancelled, { game_rating: 3 }), 'REVIEW_NOT_ELIGIBLE', 'cancelled');

    await db.asOwner((q) => q.query(`update public.meetings set is_hidden = true, hidden_reason = '점검' where id = $1`, [f.meetingId]));
    await expectRpcError(upsert(f.guest, f.meetingId, { game_rating: 4 }), 'REVIEW_NOT_ELIGIBLE', 'hidden');
    await expectRpcError(upsert(f.host, f.meetingId, { game_rating: 4 }), 'REVIEW_NOT_ELIGIBLE', 'hidden');
    await expectRpcError(upsert(f.other, f.meetingId, { game_rating: 4 }), 'NOT_FOUND');
    await expectRpcError(upsert(f.guest, '00000000-0000-4000-8000-000000000000', { game_rating: 4 }), 'NOT_FOUND');
  });

  it('계정: 이용 제한 ACCOUNT_RESTRICTED, 탈퇴 요청 ACCOUNT_DELETION_REQUESTED(모임 검사보다 먼저), anon은 실행 권한 없음', async () => {
    const f = await finishedFixture();
    await setStatus(f.guest, 'restricted');
    await expectRpcError(upsert(f.guest, f.meetingId, { game_rating: 4 }), 'ACCOUNT_RESTRICTED');
    await expectRpcError(upsert(f.guest, '00000000-0000-4000-8000-000000000000', { game_rating: 4 }), 'ACCOUNT_RESTRICTED');
    await setStatus(f.guest, 'deletion_requested');
    await expectRpcError(upsert(f.guest, f.meetingId, { game_rating: 4 }), 'ACCOUNT_DELETION_REQUESTED');
    await expectPermissionDenied(upsert(null, f.meetingId, { game_rating: 4 }));
  });
});

/* ------------------------------------------------------------------ */
/* 입력 검증                                                            */
/* ------------------------------------------------------------------ */

describe('upsert_meeting_review 입력 검증', () => {
  it('별점 범위·정수·타입, 난이도 값, 한 줄 평 200자, 태그(허용 목록·중복·타입), 빈 후기', async () => {
    const { guest, meetingId } = await finishedFixture();
    const cases: [Record<string, unknown>, string][] = [
      [{ game_rating: 0 }, 'game_rating'],
      [{ game_rating: 6 }, 'game_rating'],
      [{ game_rating: 3.5 }, 'game_rating'],
      [{ game_rating: '5' }, 'game_rating'],
      [{ game_rating: 3, difficulty: 'extreme' }, 'difficulty'],
      [{ game_rating: 3, comment: '가'.repeat(201) }, 'comment'],
      [{ game_rating: 3, has_spoiler: 'yes' }, 'has_spoiler'],
      [{ host_tags: ['rude'] }, 'host_tags'],
      [{ host_tags: ['punctual', 'punctual'] }, 'host_tags'],
      [{ host_tags: 'punctual' }, 'host_tags'],
      [{ host_tags: [1] }, 'host_tags'],
      [{ difficulty: 'easy' }, 'game_rating'],
      [{ comment: '별점 없이 한 줄 평' }, 'game_rating'],
      [{}, 'empty'],
      [{ game_rating: null, host_tags: [] }, 'empty'],
    ];
    for (const [input, detail] of cases) {
      await expectRpcError(upsert(guest, meetingId, input), 'VALIDATION_FAILED', detail);
    }
    await expectRpcError(db.rpc(guest, 'select public.upsert_meeting_review($1, $2::jsonb)', [meetingId, '[1]']), 'VALIDATION_FAILED', 'input');
    expect(await reviewRows()).toEqual([]);

    // 경계값: 200자, 태그 6개 전부, 공백뿐인 한 줄 평은 없음(null), 한 줄 평 없는 스포일러 표시는 false로 저장
    await upsert(guest, meetingId, {
      game_rating: 1,
      comment: '   ',
      has_spoiler: true,
      host_tags: HOST_PRAISE_TAGS.map((item) => item.tag),
      unknown_key: 'ignored',
    });
    const [row] = await reviewRows();
    expect(row).toMatchObject({ game_rating: 1, comment: null, has_spoiler: false });
    expect(row?.host_tags).toHaveLength(6);
    await upsert(guest, meetingId, { game_rating: 5, comment: '가'.repeat(200), has_spoiler: true });
    expect((await reviewRows())[0]).toMatchObject({ comment: '가'.repeat(200), has_spoiler: true, host_tags: [] });
  });

  it('모임장은 칭찬 태그를 남길 수 없다(자기 칭찬 금지), 탈퇴한 모임장(host_id null)도 칭찬할 수 없다', async () => {
    const f = await finishedFixture();
    await expectRpcError(upsert(f.host, f.meetingId, { game_rating: 4, host_tags: ['punctual'] }), 'VALIDATION_FAILED', 'host_tags');
    await expectRpcError(upsert(f.host, f.meetingId, { host_tags: [] }), 'VALIDATION_FAILED', 'empty');
    await db.asOwner((q) => q.query('update public.meetings set host_id = null where id = $1', [f.meetingId]));
    await expectRpcError(upsert(f.guest, f.meetingId, { host_tags: ['punctual'] }), 'VALIDATION_FAILED', 'host_tags');
    await upsert(f.guest, f.meetingId, { game_rating: 3 });
  });

  it('게임이 없는 모임: 게임 필드에 값을 보내면 VALIDATION_FAILED(필드), 칭찬 태그만 가능', async () => {
    const f = await finishedFixture({ game: false });
    for (const [input, detail] of [
      [{ game_rating: 4, host_tags: ['punctual'] }, 'game_rating'],
      [{ difficulty: 'easy', host_tags: ['punctual'] }, 'difficulty'],
      [{ comment: '좋았어요', host_tags: ['punctual'] }, 'comment'],
      [{ has_spoiler: true, host_tags: ['punctual'] }, 'has_spoiler'],
      [{ host_tags: [] }, 'empty'],
    ] as const) {
      await expectRpcError(upsert(f.guest, f.meetingId, input), 'VALIDATION_FAILED', detail);
    }
    await upsert(f.guest, f.meetingId, { host_tags: ['newbie_friendly', 'want_again'], has_spoiler: false });
    expect((await reviewRows())[0]).toMatchObject({ game_id: null, game_rating: null, host_tags: ['newbie_friendly', 'want_again'] });
    // 모임장은 게임 없는 모임에 남길 것이 없다
    await expectRpcError(upsert(f.host, f.meetingId, {}), 'VALIDATION_FAILED', 'empty');
  });
});

/* ------------------------------------------------------------------ */
/* 수정·삭제·내 후기                                                     */
/* ------------------------------------------------------------------ */

describe('수정·삭제·get_my_meeting_review', () => {
  it('두 번째 upsert는 같은 행을 고치고(id·created_at 유지), audit review.create → review.update(fields만, 내용 없음)', async () => {
    const { guest, meetingId } = await finishedFixture();
    const first = await upsert(guest, meetingId, { game_rating: 3, comment: '처음 쓴 평', host_tags: ['punctual'] });
    await db.asOwner((q) =>
      q.query(`update public.meeting_reviews set created_at = now() - interval '1 hour', updated_at = now() - interval '1 hour'`),
    );
    const before = await db.asOwner((q) => q.one<{ c: string; u: string }>('select created_at::text as c, updated_at::text as u from public.meeting_reviews'));
    const second = await upsert(guest, meetingId, { game_rating: 5, comment: '처음 쓴 평', host_tags: ['punctual', 'good_vibes'] });
    expect(second).toBe(first);
    const after = await db.asOwner((q) => q.one<{ c: string; u: string }>('select created_at::text as c, updated_at::text as u from public.meeting_reviews'));
    expect(after.c).toBe(before.c);
    expect(after.u).not.toBe(before.u);
    expect(await reviewRows()).toHaveLength(1);

    const logs = await auditOf('review.');
    expect(logs.map((log) => [log.action, log.target_type, log.target_id, log.actor_id])).toEqual([
      ['review.create', 'review', first, guest],
      ['review.update', 'review', first, guest],
    ]);
    expect(logs[0]?.meta).toEqual({ meeting_id: meetingId, has_rating: true, tag_count: 1 });
    expect(logs[1]?.meta).toEqual({ meeting_id: meetingId, fields: ['game_rating', 'host_tags'] });
    expect(JSON.stringify(logs)).not.toContain('처음 쓴 평');
  });

  it('삭제: 기간 안에만(14일 후 window_closed), 없으면 NOT_FOUND, 이용 제한 계정도 자기 후기는 삭제 가능, audit review.delete', async () => {
    const f = await finishedFixture();
    const id = await upsert(f.guest, f.meetingId, { game_rating: 4 });
    await expectRpcError(db.rpc(f.other, 'select public.delete_my_meeting_review($1)', [f.meetingId]), 'NOT_FOUND');
    await setStatus(f.guest, 'restricted');
    await db.rpc(f.guest, 'select public.delete_my_meeting_review($1)', [f.meetingId]);
    expect(await reviewRows()).toEqual([]);
    await expectRpcError(db.rpc(f.guest, 'select public.delete_my_meeting_review($1)', [f.meetingId]), 'NOT_FOUND');
    expect((await auditOf('review.delete')).map((log) => [log.target_id, log.meta])).toEqual([[id, { meeting_id: f.meetingId }]]);

    await setStatus(f.guest, 'active');
    await upsert(f.guest, f.meetingId, { game_rating: 2 });
    await db.moveMeeting(f.meetingId, daysFromNow(-16));
    await expectRpcError(db.rpc(f.guest, 'select public.delete_my_meeting_review($1)', [f.meetingId]), 'REVIEW_NOT_ELIGIBLE', 'window_closed');
    await expectRpcError(upsert(f.guest, f.meetingId, { game_rating: 5 }), 'REVIEW_NOT_ELIGIBLE', 'window_closed');
    await setStatus(f.guest, 'deletion_requested');
    await expectRpcError(db.rpc(f.guest, 'select public.delete_my_meeting_review($1)', [f.meetingId]), 'ACCOUNT_DELETION_REQUESTED');
  });

  it('get_my_meeting_review: 후기·자격(사유·마감)·게임 여부·모임장 여부, 계정 사유가 먼저, 무관한 숨김 모임은 NOT_FOUND', async () => {
    const f = await finishedFixture();
    const empty = await myReview(f.guest, f.meetingId);
    expect(empty).toMatchObject({ review: null, eligibility: { canReview: true, reason: null }, meetingHasGame: true, isHost: false });
    const endAt = await db.asOwner((q) =>
      q.value<string>(`select to_char(end_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') from public.meetings where id = $1`, [f.meetingId]),
    );
    expect(Date.parse(empty.eligibility.deadline) - Date.parse(endAt)).toBe(14 * 24 * 60 * 60 * 1000);
    expect(empty.eligibility.deadline).toMatch(/\+00:00$/);

    await upsert(f.guest, f.meetingId, { game_rating: 4, difficulty: 'hard', comment: '어려웠지만 재밌음', host_tags: ['clear_rules'] });
    const written = await myReview(f.guest, f.meetingId);
    expect(Object.keys(written.review ?? {}).sort()).toEqual(
      ['comment', 'createdAt', 'difficulty', 'gameId', 'gameRating', 'hasSpoiler', 'hiddenReason', 'hostTags', 'id', 'isHidden', 'meetingId', 'updatedAt'].sort(),
    );
    expect(written.review).toMatchObject({ gameRating: 4, difficulty: 'hard', hostTags: ['clear_rules'], isHidden: false, gameId: f.gameId });

    expect(await myReview(f.host, f.meetingId)).toMatchObject({ isHost: true, eligibility: { canReview: true } });
    expect(await myReview(f.other, f.meetingId)).toMatchObject({ eligibility: { canReview: false, reason: 'not_participant' } });
    await setStatus(f.other, 'restricted');
    expect(await myReview(f.other, f.meetingId)).toMatchObject({ eligibility: { canReview: false, reason: 'account_restricted' } });
    await setAttendance(f.meetingId, f.guest, 'absent');
    expect(await myReview(f.guest, f.meetingId)).toMatchObject({ eligibility: { canReview: false, reason: 'absent' }, review: { gameRating: 4 } });

    await db.asOwner((q) => q.query(`update public.meetings set is_hidden = true, hidden_reason = '점검' where id = $1`, [f.meetingId]));
    expect(await myReview(f.guest, f.meetingId)).toMatchObject({ eligibility: { reason: 'hidden' } });
    await setStatus(f.other, 'active');
    await expectRpcError(myReview(f.other, f.meetingId), 'NOT_FOUND');
    await expectPermissionDenied(myReview(null, f.meetingId));
  });

  it('list_my_review_meeting_ids: 내가 후기를 쓴 모임 id만', async () => {
    const f = await finishedFixture();
    const second = await db.insertMeeting({ hostId: f.host, startAt: daysFromNow(-3) });
    await db.insertParticipant(second, f.guest, 'confirmed');
    await upsert(f.guest, f.meetingId, { game_rating: 4 });
    await upsert(f.host, f.meetingId, { game_rating: 3 });
    expect(await db.rpc<string[]>(f.guest, 'select public.list_my_review_meeting_ids()')).toEqual([f.meetingId]);
    expect(await db.rpc<string[]>(f.other, 'select public.list_my_review_meeting_ids()')).toEqual([]);
    await expectPermissionDenied(db.rpc(null, 'select public.list_my_review_meeting_ids()'));
  });
});

/* ------------------------------------------------------------------ */
/* 공개 조회·집계                                                        */
/* ------------------------------------------------------------------ */

interface GameJson {
  id: string;
  name: string;
  isActive: boolean;
  isStory: boolean;
  ratingSummary: { average: number | null; count: number; difficulty: { easy: number; normal: number; hard: number } };
}

describe('공개 조회: get_game · list_game_reviews · list_public_games · get_host_praise', () => {
  async function ratedFixture() {
    const f = await finishedFixture();
    const guests = await Promise.all([db.createUser({ nickname: '후기둘' }), db.createUser({ nickname: '후기셋' })]);
    for (const guest of guests) await db.insertParticipant(f.meetingId, guest, 'confirmed');
    await upsert(f.guest, f.meetingId, { game_rating: 5, difficulty: 'easy', comment: '첫 후기', host_tags: ['clear_rules', 'good_vibes'] });
    await upsert(guests[0]!, f.meetingId, { game_rating: 4, difficulty: 'hard', comment: '스포일러 있음', has_spoiler: true, host_tags: ['clear_rules'] });
    await upsert(guests[1]!, f.meetingId, { game_rating: 3, host_tags: ['punctual'] });
    await upsert(f.host, f.meetingId, { game_rating: 2 });
    return { ...f, guests };
  }

  it('평점 요약: 평균(소수 1자리)·개수·난이도 분포, 한 줄 평이 있는 후기만 목록에(최신순·페이지·total)', async () => {
    const f = await ratedFixture();
    const game = await db.rpc<GameJson>(null, 'select public.get_game($1)', [f.gameId]);
    expect(game.ratingSummary).toEqual({ average: 3.5, count: 4, difficulty: { easy: 1, normal: 0, hard: 1 } });
    expect(game).toMatchObject({ id: f.gameId, isActive: true, isStory: false });

    const page = await db.rpc<{ items: Record<string, unknown>[]; total: number }>(null, 'select public.list_game_reviews($1, 10, 0)', [f.gameId]);
    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.comment).sort()).toEqual(['스포일러 있음', '첫 후기']);
    expect(page.items.find((item) => item.comment === '스포일러 있음')).toMatchObject({ hasSpoiler: true, gameRating: 4, difficulty: 'hard', authorNickname: '후기둘' });
    const second = await db.rpc<{ items: unknown[]; total: number }>(null, 'select public.list_game_reviews($1, 1, 1)', [f.gameId]);
    expect(second).toMatchObject({ total: 2 });
    expect(second.items).toHaveLength(1);
    const clamped = await db.rpc<{ items: unknown[] }>(null, 'select public.list_game_reviews($1, 1000, -3)', [f.gameId]);
    expect(clamped.items).toHaveLength(2);
  });

  it('숨긴 후기·숨긴 모임의 후기는 목록·집계·칭찬에서 빠지고, 해제하면 돌아온다', async () => {
    const f = await ratedFixture();
    const admin = await db.createUser({ admin: true });
    const spoilerId = await db.asOwner((q) => q.value<string>(`select id from public.meeting_reviews where comment = '스포일러 있음'`));
    await db.rpc(admin, `select public.admin_set_review_hidden($1, true, '스포일러 표시 없이 결말 언급')`, [spoilerId]);
    const game = await db.rpc<GameJson>(null, 'select public.get_game($1)', [f.gameId]);
    expect(game.ratingSummary).toMatchObject({ count: 3, average: 3.3, difficulty: { hard: 0 } });
    const list = await db.rpc<{ items: { comment: string }[]; total: number }>(null, 'select public.list_game_reviews($1)', [f.gameId]);
    expect(list.items.map((item) => item.comment)).toEqual(['첫 후기']);
    const praise = await db.rpc<{ total: number; tags: { tag: string; count: number }[] }>(null, 'select public.get_host_praise($1)', [f.host]);
    // 같은 개수면 허용 목록 순(punctual → clear_rules → good_vibes)
    expect(praise).toEqual({
      total: 2,
      tags: [
        { tag: 'punctual', count: 1 },
        { tag: 'clear_rules', count: 1 },
        { tag: 'good_vibes', count: 1 },
      ],
    });

    await db.rpc(admin, 'select public.admin_set_review_hidden($1, false, null)', [spoilerId]);
    expect((await db.rpc<GameJson>(null, 'select public.get_game($1)', [f.gameId])).ratingSummary.count).toBe(4);

    await db.asOwner((q) => q.query(`update public.meetings set is_hidden = true, hidden_reason = '정책' where id = $1`, [f.meetingId]));
    expect((await db.rpc<GameJson>(null, 'select public.get_game($1)', [f.gameId])).ratingSummary).toEqual({
      average: null,
      count: 0,
      difficulty: { easy: 0, normal: 0, hard: 0 },
    });
    expect(await db.rpc(null, 'select public.list_game_reviews($1)', [f.gameId])).toEqual({ items: [], total: 0 });
    expect(await db.rpc(null, 'select public.get_host_praise($1)', [f.host])).toEqual({ total: 0, tags: [] });
  });

  it('모임장 칭찬: 많은 순 → 허용 목록 순, 작성자 = 모임장인 행은 세지 않는다', async () => {
    const f = await ratedFixture();
    // RPC로는 만들 수 없는 모임장 자기 태그 행(소유자 권한으로 직접) — 집계에서 제외돼야 한다
    await db.asOwner((q) => q.query(`update public.meeting_reviews set host_tags = '{want_again}' where reviewer_id = $1`, [f.host]));
    const praise = await db.rpc<{ total: number; tags: { tag: string; count: number }[] }>(null, 'select public.get_host_praise($1)', [f.host]);
    expect(praise).toEqual({
      total: 3,
      tags: [
        { tag: 'clear_rules', count: 2 },
        { tag: 'punctual', count: 1 },
        { tag: 'good_vibes', count: 1 },
      ],
    });
    expect(await db.rpc(null, 'select public.get_host_praise($1)', [f.guest])).toEqual({ total: 0, tags: [] });
  });

  it('비활성·없는 게임: get_game null, list_game_reviews 빈 목록, list_public_games에서 빠짐. 이름·카테고리 필터, 이스케이프', async () => {
    const f = await ratedFixture();
    const other = await insertGame('아발론', { category: 'deduction' });
    await insertGame('숨은 게임', { isActive: false });
    const all = await db.rpc<GameJson[]>(null, 'select public.list_public_games()');
    expect(all.map((game) => game.name)).not.toContain('숨은 게임');
    expect(all.map((game) => game.id)).toEqual(expect.arrayContaining([f.gameId, other]));
    expect((await db.rpc<GameJson[]>(null, `select public.list_public_games(p_category => 'deduction')`)).map((g) => g.id)).toEqual([other]);
    expect((await db.rpc<GameJson[]>(null, `select public.list_public_games(p_q => '  아발 ')`)).map((g) => g.id)).toEqual([other]);
    expect(await db.rpc<GameJson[]>(null, `select public.list_public_games(p_q => '%')`)).toEqual([]);
    expect(await db.rpc<GameJson[]>(null, `select public.list_public_games(p_category => 'nowhere')`)).toEqual([]);

    await db.asOwner((q) => q.query('update public.games set is_active = false where id = $1', [f.gameId]));
    expect(await db.rpc(null, 'select public.get_game($1)', [f.gameId])).toBeNull();
    expect(await db.rpc(null, 'select public.list_game_reviews($1)', [f.gameId])).toEqual({ items: [], total: 0 });
    expect(await db.rpc(null, 'select public.get_game($1)', ['00000000-0000-4000-8000-000000000000'])).toBeNull();
  });

  it('공개 출력에 작성자 id·사용자 id·숨김 정보가 없다(닉네임만)', async () => {
    const f = await ratedFixture();
    const reviewItem = (await db.rpc<{ items: Record<string, unknown>[] }>(null, 'select public.list_game_reviews($1)', [f.gameId])).items[0]!;
    expect(Object.keys(reviewItem).sort()).toEqual(['authorNickname', 'comment', 'createdAt', 'difficulty', 'gameRating', 'hasSpoiler', 'id'].sort());
    const game = await db.rpc<Record<string, unknown>>(null, 'select public.get_game($1)', [f.gameId]);
    expect(Object.keys(game).sort()).toEqual(
      ['categoryId', 'createdAt', 'description', 'id', 'isActive', 'isStory', 'maxPlayers', 'minPlayers', 'name', 'playMinutes', 'ratingSummary'].sort(),
    );
    const praise = await db.rpc<Record<string, unknown>>(null, 'select public.get_host_praise($1)', [f.host]);
    const publicText = JSON.stringify([
      await db.rpc(null, 'select public.list_game_reviews($1)', [f.gameId]),
      game,
      praise,
      await db.rpc(null, 'select public.list_public_games()'),
    ]);
    for (const userId of [f.host, f.guest, ...f.guests]) expect(publicText).not.toContain(userId);
    expect(publicText).not.toMatch(/reviewer|userId|hostId|hidden/i);
  });
});

describe('has_played_game', () => {
  it('끝난(취소 아님) 같은 게임 모임에 확정·결석 아님이면 true. 결석·취소·종료 전·다른 게임·비참가는 false, anon은 권한 없음', async () => {
    const f = await finishedFixture();
    const played = (userId: string, gameId = f.gameId) => db.rpc<boolean>(userId, 'select public.has_played_game($1)', [gameId]);
    expect(await played(f.guest)).toBe(true);
    expect(await played(f.host)).toBe(true);
    expect(await played(f.other)).toBe(false);
    const another = await insertGame('다른 게임');
    expect(await played(f.guest, another)).toBe(false);
    await setAttendance(f.meetingId, f.guest, 'absent');
    expect(await played(f.guest)).toBe(false);

    const future = await db.insertMeeting({ hostId: f.host, startAt: hoursFromNow(5) });
    await linkGame(future, another);
    await db.insertParticipant(future, f.other, 'confirmed');
    expect(await played(f.other, another)).toBe(false);
    const cancelled = await db.insertMeeting({ hostId: f.host, startAt: daysFromNow(-2), status: 'cancelled' });
    await linkGame(cancelled, another);
    await db.insertParticipant(cancelled, f.other, 'confirmed');
    expect(await played(f.other, another)).toBe(false);
    await expectPermissionDenied(db.rpc(null, 'select public.has_played_game($1)', [f.gameId]));
  });
});

/* ------------------------------------------------------------------ */
/* 관리자                                                               */
/* ------------------------------------------------------------------ */

describe('관리자 후기·게임 RPC', () => {
  it('일반 사용자·이용 제한/탈퇴 요청 관리자는 NOT_ADMIN, anon은 실행 권한 없음', async () => {
    const f = await finishedFixture();
    const reviewId = await upsert(f.guest, f.meetingId, { game_rating: 4, comment: '평' });
    const admin = await db.createUser({ admin: true });
    const calls: [string, unknown[]][] = [
      ['select public.admin_list_reviews()', []],
      ['select public.admin_set_review_hidden($1, true, $2)', [reviewId, '사유']],
      ['select public.admin_list_games()', []],
    ];
    for (const [sql, params] of calls) {
      await expectRpcError(db.rpc(f.guest, sql, params), 'NOT_ADMIN');
      await expectPermissionDenied(db.rpc(null, sql, params));
    }
    for (const status of ['restricted', 'deletion_requested'] as const) {
      await setStatus(admin, status);
      for (const [sql, params] of calls) await expectRpcError(db.rpc(admin, sql, params), 'NOT_ADMIN');
    }
  });

  it('admin_list_reviews(숨김만·페이지), admin_set_review_hidden(사유 필수·audit), admin_list_games(비활성 포함)', async () => {
    const f = await finishedFixture();
    const admin = await db.createUser({ admin: true });
    const reviewId = await upsert(f.guest, f.meetingId, { game_rating: 4, comment: '관리자 확인용', host_tags: ['punctual'] });
    await upsert(f.host, f.meetingId, { game_rating: 2 });
    const list = await db.rpc<{ items: Record<string, unknown>[]; total: number }>(admin, 'select public.admin_list_reviews()');
    expect(list.total).toBe(2);
    expect(list.items.find((item) => item.id === reviewId)).toMatchObject({
      meetingId: f.meetingId,
      meetingTitle: '테스트 모임',
      gameId: f.gameId,
      reviewerId: f.guest,
      reviewerNickname: '게스트닉',
      gameRating: 4,
      comment: '관리자 확인용',
      hostTags: ['punctual'],
      isHidden: false,
      hiddenReason: null,
      hiddenAt: null,
    });

    await expectRpcError(db.rpc(admin, 'select public.admin_set_review_hidden($1, true, $2)', [reviewId, '  ']), 'VALIDATION_FAILED', 'reason');
    await expectRpcError(db.rpc(admin, 'select public.admin_set_review_hidden($1, true, $2)', [reviewId, '가'.repeat(201)]), 'VALIDATION_FAILED', 'reason');
    await expectRpcError(db.rpc(admin, 'select public.admin_set_review_hidden($1, null, null)', [reviewId]), 'VALIDATION_FAILED', 'hidden');
    await expectRpcError(
      db.rpc(admin, 'select public.admin_set_review_hidden($1, true, $2)', ['00000000-0000-4000-8000-000000000000', '사유']),
      'NOT_FOUND',
    );
    await db.rpc(admin, 'select public.admin_set_review_hidden($1, true, $2)', [reviewId, ' 개인 연락처 포함 ']);
    const hidden = await db.rpc<{ items: Record<string, unknown>[]; total: number }>(admin, 'select public.admin_list_reviews(p_hidden_only => true)');
    expect(hidden.total).toBe(1);
    expect(hidden.items[0]).toMatchObject({ id: reviewId, isHidden: true, hiddenReason: '개인 연락처 포함' });
    expect(String(hidden.items[0]?.hiddenAt)).toMatch(/\+00:00$/);
    // 작성자는 숨김 여부·사유를 본다
    expect((await myReview(f.guest, f.meetingId)).review).toMatchObject({ isHidden: true, hiddenReason: '개인 연락처 포함' });
    await db.rpc(admin, 'select public.admin_set_review_hidden($1, false, $2)', [reviewId, '무시되는 사유']);
    expect(
      await db.asOwner((q) => q.one('select is_hidden, hidden_reason, hidden_at, hidden_by from public.meeting_reviews where id = $1', [reviewId])),
    ).toEqual({ is_hidden: false, hidden_reason: null, hidden_at: null, hidden_by: null });
    expect((await auditOf('admin.review_hidden')).map((log) => [log.actor_id, log.target_type, log.target_id, log.meta])).toEqual([
      [admin, 'review', reviewId, { hidden: true }],
      [admin, 'review', reviewId, { hidden: false }],
    ]);

    await insertGame('비활성 게임', { isActive: false });
    const games = await db.rpc<GameJson[]>(admin, 'select public.admin_list_games()');
    expect(games.map((game) => [game.name, game.isActive])).toEqual(expect.arrayContaining([['비활성 게임', false]]));
    expect(games).toHaveLength(2);
  });
});

/* ------------------------------------------------------------------ */
/* 후기 신고                                                            */
/* ------------------------------------------------------------------ */

describe('submit_review_report: 후기 id로 작성자(user) 신고', () => {
  it('접수 → user 신고 + target_review_id, 관리자 목록에 reviewId·reviewComment. 중복·자기·숨김·한 줄 평 없음·하루 10건', async () => {
    const f = await finishedFixture();
    const admin = await db.createUser({ admin: true });
    const reviewId = await upsert(f.guest, f.meetingId, { game_rating: 1, comment: '연락처 010-0000-0000' });
    const report = (userId: string | null, id: string, reason = 'inappropriate', body: string | null = null) =>
      db.rpc<string>(userId, 'select public.submit_review_report($1, $2::public.report_reason, $3)', [id, reason, body]);

    const reportId = await report(f.other, reviewId);
    const row = await db.asOwner((q) =>
      q.one('select target_type::text, target_user_id, target_meeting_id, target_review_id, reporter_id from public.reports where id = $1', [reportId]),
    );
    expect(row).toEqual({ target_type: 'user', target_user_id: f.guest, target_meeting_id: null, target_review_id: reviewId, reporter_id: f.other });
    await expectRpcError(report(f.other, reviewId), 'DUPLICATE_REPORT');
    await expectRpcError(report(f.guest, reviewId), 'CANNOT_REPORT_SELF');
    await expectRpcError(report(f.host, reviewId, 'other', '  '), 'VALIDATION_FAILED', 'body');
    await expectRpcError(report(f.host, '00000000-0000-4000-8000-000000000000'), 'NOT_FOUND');
    await expectPermissionDenied(report(null, reviewId));

    const items = await db.rpc<{ items: Record<string, unknown>[] }>(admin, 'select public.admin_list_report_items()');
    expect(items.items[0]).toMatchObject({ id: reportId, targetType: 'user', targetId: f.guest, targetLabel: '게스트닉', reviewId, reviewComment: '연락처 010-0000-0000' });

    const hostReviewId = await upsert(f.host, f.meetingId, { game_rating: 3 });
    await expectRpcError(report(f.other, hostReviewId), 'NOT_FOUND'); // 한 줄 평 없는 후기는 공개되지 않는다
    await db.rpc(admin, `select public.admin_set_review_hidden($1, true, '확인')`, [reviewId]);
    await expectRpcError(report(f.host, reviewId), 'NOT_FOUND');

    // 후기를 지우면 신고는 남고 참조만 끊긴다
    await db.rpc(admin, `select public.admin_set_review_hidden($1, false, null)`, [reviewId]);
    await db.rpc(f.guest, 'select public.delete_my_meeting_review($1)', [f.meetingId]);
    expect(await db.asOwner((q) => q.value('select target_review_id from public.reports where id = $1', [reportId]))).toBeNull();
    // 일반 신고 목록 키는 그대로 + reviewId null
    const plain = await db.rpc<string>(f.other, `select public.submit_report('meeting', $1, 'spam', null)`, [f.meetingId]);
    const after = await db.rpc<{ items: Record<string, unknown>[] }>(admin, 'select public.admin_list_report_items()');
    expect(after.items.find((item) => item.id === plain)).toMatchObject({ targetType: 'meeting', reviewId: null, reviewComment: null });
  });

  it('하루 10건 레이트 리밋은 일반 신고와 함께 센다(RATE_LIMITED report_24h)', async () => {
    const f = await finishedFixture();
    const reviewId = await upsert(f.guest, f.meetingId, { game_rating: 2, comment: '평' });
    const targets = await Promise.all(Array.from({ length: 10 }, () => db.createUser()));
    for (const target of targets) await db.rpc(f.other, `select public.submit_report('user', $1, 'spam', null)`, [target]);
    await expectRpcError(
      db.rpc(f.other, `select public.submit_review_report($1, 'spam', null)`, [reviewId]),
      'RATE_LIMITED',
      'report_24h',
    );
  });
});

/* ------------------------------------------------------------------ */
/* games: 컬럼·트리거·감사, 모임의 게임 검증                               */
/* ------------------------------------------------------------------ */

describe('games 확장: is_story·description, before 트리거, 감사 기록', () => {
  const gameAudit = () => auditOf('admin.game_');

  it('관리자 insert/update: 앞뒤 공백 제거·설명 null → \'\', id·created_at 유지, 감사 meta는 바뀐 필드 이름만', async () => {
    const admin = await db.createUser({ admin: true });
    const id = await db.asUser(admin, (q) =>
      q.value<string>(
        `insert into public.games (name, category_id, is_story, description) values ('  [테스트] 시나리오  ', 'murder_mystery', true, null) returning id`,
      ),
    );
    expect(await db.asOwner((q) => q.one('select name, description, is_story from public.games where id = $1', [id]))).toEqual({
      name: '[테스트] 시나리오',
      description: '',
      is_story: true,
    });
    const before = await db.asOwner((q) => q.value<string>('select created_at::text from public.games where id = $1', [id]));
    await db.asUser(admin, (q) =>
      q.query(
        `update public.games set description = '  한 번만 즐기는 시나리오  ', is_story = false, created_at = now() - interval '9 days', id = gen_random_uuid() where id = $1`,
        [id],
      ),
    );
    expect(await db.asOwner((q) => q.value<string>('select created_at::text from public.games where id = $1', [id]))).toBe(before);
    // 공백만 다른 update는 바뀐 값이 없어 기록하지 않는다
    await db.asUser(admin, (q) => q.query(`update public.games set name = ' [테스트] 시나리오 ' where id = $1`, [id]));
    const logs = await gameAudit();
    expect(logs.map((log) => [log.action, log.actor_id, log.meta])).toEqual([
      ['admin.game_create', admin, { is_active: true }],
      ['admin.game_update', admin, { fields: ['description', 'is_story'], is_active: true }],
    ]);
    expect(JSON.stringify(logs)).not.toContain('시나리오');
  });

  it('일반 사용자: insert 42501, update 0행. 설명 301자·빈 이름은 23514, 이름 중복(대소문자 무시)은 23505', async () => {
    const admin = await db.createUser({ admin: true });
    const user = await db.createUser();
    const id = await insertGame('Catan', { category: 'strategy' });
    await expectPermissionDenied(db.asUser(user, (q) => q.query(`insert into public.games (name, category_id) values ('몰래', 'party')`)));
    expect(await db.asUser(user, (q) => q.query(`update public.games set is_story = true where id = $1 returning id`, [id]))).toEqual([]);
    await expectSqlState(
      db.asUser(admin, (q) => q.query(`update public.games set description = $2 where id = $1`, [id, '가'.repeat(301)])),
      '23514',
    );
    await expectSqlState(db.asUser(admin, (q) => q.query(`insert into public.games (name, category_id) values ('   ', 'party')`)), '23514');
    await expectSqlState(db.asUser(admin, (q) => q.query(`insert into public.games (name, category_id) values ('catan', 'party')`)), '23505');
  });
});

describe('모임의 게임 연결 검증(_meeting_input 교체): 활성 게임 + 카테고리 일치', () => {
  it('생성: 비활성·카테고리 다른 게임은 VALIDATION_FAILED(game_id), 맞으면 연결되고 gameName은 게임 이름', async () => {
    const host = await db.createUser();
    const party = await insertGame('코드네임', { category: 'party' });
    const inactive = await insertGame('비활성', { category: 'party', isActive: false });
    await expectRpcError(createMeetingRpc(db, host, { category_id: 'strategy', game_id: party }), 'VALIDATION_FAILED', 'game_id');
    await expectRpcError(createMeetingRpc(db, host, { game_id: inactive }), 'VALIDATION_FAILED', 'game_id');
    await expectRpcError(createMeetingRpc(db, host, { game_id: party, game_name: '코드네임' }), 'VALIDATION_FAILED', 'game');
    const id = await createMeetingRpc(db, host, { game_id: party });
    expect(await db.rpc(null, 'select public.get_meeting($1)', [id])).toMatchObject({ gameId: party, gameName: '코드네임' });
  });

  it('수정: 게임·카테고리 그대로면 통과(게임 카테고리·활성이 나중에 바뀌어도), 카테고리를 바꾸면 다시 검사', async () => {
    const host = await db.createUser();
    const party = await insertGame('딕싯', { category: 'party' });
    const strategy = await insertGame('카탄', { category: 'strategy' });
    const id = await createMeetingRpc(db, host, { game_id: party });
    const update = (overrides: Record<string, unknown>) =>
      db.rpc(host, 'select public.update_meeting($1, $2::jsonb)', [id, JSON.stringify(meetingInput({ game_id: party, ...overrides }))]);
    await db.asOwner((q) => q.query(`update public.games set category_id = 'deduction', is_active = false where id = $1`, [party]));
    await update({ title: '제목만 바꿈' });
    await expectRpcError(update({ category_id: 'strategy' }), 'VALIDATION_FAILED', 'game_id');
    await update({ category_id: 'strategy', game_id: strategy });
    expect(await db.rpc(null, 'select public.get_meeting($1)', [id])).toMatchObject({ categoryId: 'strategy', gameId: strategy, gameName: '카탄' });
    await expectRpcError(update({ category_id: 'party', game_id: strategy }), 'VALIDATION_FAILED', 'game_id');
  });
});

describe('교체한 함수 본문 = 원본 + 표시 줄', () => {
  function functionBlock(file: string, name: string): string {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const start = sql.indexOf(`create or replace function public.${name}(`);
    if (start < 0) throw new Error(`${file}에 ${name} 없음`);
    const end = sql.indexOf('\n$$;', start);
    return sql.slice(start, end + 4);
  }
  const stripMarked = (block: string) =>
    block
      .split('\n')
      .filter((line) => !line.includes('(마이그레이션 10)'))
      .join('\n');

  it.each([
    ['_meeting_input', '20261124000300_functions.sql'],
    ['admin_list_report_items', '20261124000700_admin_tools.sql'],
  ])('%s: 마이그레이션 10의 본문에서 표시 줄을 빼면 %s의 원본과 같다', (name, original) => {
    const replaced = functionBlock('20261130000100_meeting_reviews.sql', name);
    expect(replaced).toContain('(마이그레이션 10)');
    expect(stripMarked(replaced)).toBe(functionBlock(original, name));
  });
});
