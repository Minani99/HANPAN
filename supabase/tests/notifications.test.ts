/**
 * 마이그레이션 14(앱 안 알림) — docs/DB_SCHEMA.md §2.8·§9.25, docs/SECURITY.md §3.4.
 * 화면이 쓰는 흐름은 adapter-contract-notifications.test.ts가 mock과 함께 확인한다. 여기서는 DB에만 있는 것
 * (직접 접근 거부, 남의 알림 격리, 합치기, 보관 기간, 숨김 모임, 탈퇴·계정 삭제)을 확인한다.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  apply,
  createMeetingRpc,
  createTestDb,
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

interface Item {
  id: string;
  kind: string;
  detail: string | null;
  meetingId: string | null;
  meetingTitle: string | null;
  readAt: string | null;
}
const list = (user: string | null) =>
  db.rpc<{ items: Item[]; total: number; unread: number }>(user, 'select public.list_my_notifications(50, 0)');
const kinds = async (user: string) => (await list(user)).items.map((item) => item.kind).sort();
const unread = (user: string | null) => db.rpc<number>(user, 'select public.count_my_unread_notifications()');
const markRead = (user: string, id: string | null = null) => db.rpc(user, 'select public.mark_my_notifications_read($1)', [id]);
const save = (user: string | null, ...values: (boolean | null)[]) =>
  db.rpc(user, 'select public.update_my_notification_settings($1, $2, $3, $4)', values);
const updateMeeting = (host: string, id: string, input: Record<string, unknown>) =>
  db.rpc(host, 'select public.update_meeting($1, $2::jsonb)', [id, JSON.stringify(input)]);
const cancelMine = (user: string, id: string) => db.rpc(user, 'select public.cancel_my_application($1)', [id]);

describe('권한과 격리', () => {
  it('두 테이블 모두 직접 읽고 쓸 수 없고, 비로그인은 RPC도 실행할 수 없다', async () => {
    const user = await db.createUser();
    for (const table of ['notifications', 'notification_settings']) {
      await expectPermissionDenied(db.asUser(user, (q) => q.query(`select * from public.${table}`)));
      await expectPermissionDenied(db.asAnon((q) => q.query(`select * from public.${table}`)));
      await expectPermissionDenied(db.asUser(user, (q) => q.query(`delete from public.${table}`)));
    }
    await expectPermissionDenied(
      db.asUser(user, (q) => q.query('insert into public.notification_settings (user_id) values ($1)', [user])),
    );
    await expectPermissionDenied(
      db.asUser(user, (q) => q.query(`select public._notify($1, 'meeting_cancelled', $1)`, [user])),
    );
    await expectPermissionDenied(list(null));
    await expectPermissionDenied(unread(null));
    await expectPermissionDenied(save(null, true, true, true, true));
  });

  it('남의 알림은 보이지 않고, 남의 알림 id로 읽음 표시를 해도 바뀌지 않는다. 신청자 id는 내보내지 않는다', async () => {
    const [host, guest] = [await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host);
    await apply(db, guest, meeting, '비밀 메시지');
    const mine = await list(host);
    expect(mine).toMatchObject({ total: 1, unread: 1 });
    expect(Object.keys(mine.items[0]!).sort()).toEqual(['createdAt', 'detail', 'id', 'kind', 'meetingId', 'meetingTitle', 'readAt']);
    expect(JSON.stringify(mine)).not.toContain(guest);
    expect(JSON.stringify(mine)).not.toContain('비밀');
    expect((await list(guest)).total).toBe(0);
    await markRead(guest, mine.items[0]!.id);
    await markRead(guest);
    expect(await unread(host)).toBe(1);
    await markRead(host, mine.items[0]!.id);
    expect(await unread(host)).toBe(0);
  });

  it('check 제약: 종류, 신청자·변경 내용은 해당 종류에만(23514)', async () => {
    const [host, guest] = [await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host);
    const insert = (kind: string, actor: string | null, detail: string | null) =>
      db.asOwner((q) =>
        q.query('insert into public.notifications (user_id, kind, meeting_id, actor_id, detail) values ($1, $2, $3, $4, $5)', [
          host, kind, meeting, actor, detail,
        ]),
      );
    await expectSqlState(insert('unknown', null, null), '23514');
    await expectSqlState(insert('application_received', null, null), '23514');
    await expectSqlState(insert('meeting_cancelled', guest, null), '23514');
    await expectSqlState(insert('meeting_updated', null, null), '23514');
    await expectSqlState(insert('meeting_updated', null, 'title'), '23514');
    await expectSqlState(insert('meeting_cancelled', null, 'time'), '23514');
  });

  it('탈퇴 요청 계정은 RPC를 쓸 수 없고 새 알림도 받지 않는다. 이용 제한 계정은 읽을 수 있다', async () => {
    const [host, guest] = [await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host);
    await db.asOwner((q) => q.query(`update public.profiles set status = 'deletion_requested' where id = $1`, [host]));
    await apply(db, guest, meeting);
    expect(await db.asOwner((q) => q.value('select count(*)::int from public.notifications'))).toBe(0);
    await expectRpcError(list(host), 'ACCOUNT_DELETION_REQUESTED');
    await db.asOwner((q) => q.query(`update public.profiles set status = 'restricted' where id = $1`, [host]));
    expect((await list(host)).total).toBe(0);
  });
});

describe('합치기와 보관', () => {
  it('같은 사람이 신청·취소를 반복해도 읽지 않은 알림은 종류마다 하나, 다른 사람의 신청은 따로', async () => {
    const [host, a, b] = [await db.createUser(), await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host);
    for (let i = 0; i < 3; i += 1) {
      await apply(db, a, meeting);
      await cancelMine(a, meeting);
    }
    await apply(db, b, meeting);
    expect(await kinds(host)).toEqual(['application_cancelled', 'application_received', 'application_received']);
    // 읽은 뒤의 새 신청은 새 알림이다
    await markRead(host);
    await apply(db, a, meeting);
    expect(await list(host)).toMatchObject({ total: 4, unread: 1 });
  });

  it('읽기 전에 시간과 장소를 차례로 바꾸면 하나로 합쳐 both, 제목만 바꾸면 알림이 없다', async () => {
    const [host, guest] = [await db.createUser(), await db.createUser()];
    const input = meetingInput();
    const meeting = await createMeetingRpc(db, host, input);
    await apply(db, guest, meeting);
    await updateMeeting(host, meeting, { ...input, title: '제목만 바꿈' });
    expect((await list(guest)).total).toBe(0);
    const moved = { ...input, start_at: hoursFromNow(72).toISOString() };
    await updateMeeting(host, meeting, moved);
    expect((await list(guest)).items).toMatchObject([{ kind: 'meeting_updated', detail: 'time' }]);
    await updateMeeting(host, meeting, { ...moved, venue_note: '2층' });
    expect((await list(guest)).items).toMatchObject([{ kind: 'meeting_updated', detail: 'both' }]);
  });

  it('90일이 지난 알림은 목록·개수에서 빠지고, 새 알림이 생길 때 지워진다', async () => {
    const [host, a, b] = [await db.createUser(), await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host);
    await apply(db, a, meeting);
    await db.asOwner((q) => q.query(`update public.notifications set created_at = now() - interval '91 days'`));
    expect(await list(host)).toMatchObject({ total: 0, unread: 0 });
    expect(await unread(host)).toBe(0);
    await apply(db, b, meeting);
    expect(await db.asOwner((q) => q.value('select count(*)::int from public.notifications'))).toBe(1);
  });
});

describe('숨김 모임·탈퇴', () => {
  it('숨긴 모임의 알림은 참가자에게 모임 id·제목을 보여 주지 않는다(모임장에게는 보인다)', async () => {
    const [host, guest] = [await db.createUser(), await db.createUser()];
    const meeting = await createMeetingRpc(db, host, { approval_mode: 'manual' });
    await apply(db, guest, meeting);
    const participant = await db.asOwner((q) =>
      q.value<string>('select id from public.meeting_participants where user_id = $1', [guest]),
    );
    await db.rpc(host, `select public.decide_participant($1, 'approve')`, [participant]);
    await db.asOwner((q) => q.query('update public.meetings set is_hidden = true where id = $1', [meeting]));
    expect((await list(guest)).items).toMatchObject([{ kind: 'application_approved', meetingId: null, meetingTitle: null }]);
    expect((await list(host)).items).toMatchObject([{ kind: 'application_received', meetingId: meeting }]);
  });

  it('탈퇴 요청: 신청해 둔 모임의 모임장과 주최 모임의 참가자가 알림을 받는다. 계정을 삭제하면 관련 알림·설정이 지워진다', async () => {
    const [leaving, host, guest] = [await db.createUser(), await db.createUser(), await db.createUser()];
    const applied = await createMeetingRpc(db, host);
    const hosted = await createMeetingRpc(db, leaving);
    await apply(db, leaving, applied);
    await apply(db, guest, hosted);
    await save(leaving, true, true, true, false);
    await db.rpc(leaving, 'select public.request_account_deletion()');
    expect(await kinds(host)).toEqual(['application_cancelled', 'application_received']);
    expect(await kinds(guest)).toEqual(['meeting_cancelled']);
    await db.asOwner((q) => q.query('delete from auth.users where id = $1', [leaving]));
    expect(await kinds(host)).toEqual([]);
    expect(await db.asOwner((q) => q.value('select count(*)::int from public.notification_settings'))).toBe(0);
    // 모임장 계정이 삭제돼도 모임이 남으므로 참가자의 취소 알림은 남는다
    expect(await kinds(guest)).toEqual(['meeting_cancelled']);
  });
});

describe('설정', () => {
  it('null은 VALIDATION_FAILED(필드 이름)이고 저장되지 않는다', async () => {
    const user = await db.createUser();
    await expectRpcError(save(user, null, true, true, true), 'VALIDATION_FAILED', 'enabled');
    await expectRpcError(save(user, true, null, true, true), 'VALIDATION_FAILED', 'applications');
    await expectRpcError(save(user, true, true, null, true), 'VALIDATION_FAILED', 'decisions');
    await expectRpcError(save(user, true, true, true, null), 'VALIDATION_FAILED', 'changes');
    expect(await db.asOwner((q) => q.value('select count(*)::int from public.notification_settings'))).toBe(0);
  });
});
