/**
 * 마이그레이션 13(앱 안 의견 보내기) — docs/DB_SCHEMA.md §2.7·§9.23·§9.24, docs/SECURITY.md §3·§4·§5.
 * - 테이블: RLS 켬, anon·authenticated 직접 select·insert·update·delete 거부(RPC만), check 제약
 * - submit_feedback: 비로그인 거부(실행 권한 없음), 계정 상태(이용 제한 허용·최초 설정 전·탈퇴 요청 거부), 입력 검증
 *   (빈 본문·1001자·잘못된 종류·경로 형식·버전 형식), 보낸 화면 경로의 쿼리·해시 잘라 내기, 하루 10건 제한
 * - 관리자 전용 목록·처리(NOT_ADMIN, 이용 제한·탈퇴 요청 관리자 포함), 처리 시각·처리자, 감사 기록, 목록 키(이메일·사용자 id 없음)
 * - 남의 의견은 볼 수 없다(일반 사용자에게 읽기 경로 없음), 계정 삭제 시 의견도 삭제
 * - 프론트 규칙(src/domain/feedback.ts)과 경로·버전 판단이 같다
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  isValidFeedbackAppVersion,
  isValidFeedbackPagePath,
  stripFeedbackPagePath,
} from '../../src/domain/feedback';
import { createTestDb, expectPermissionDenied, expectRpcError, expectSqlState, type TestDb } from './harness';

let db: TestDb;
beforeEach(async () => {
  db = await createTestDb();
});
afterEach(async () => {
  await db.close();
});

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

const submit = (
  userId: string | null,
  category: string | null = 'bug',
  body: string | null = '검색 결과가 비어 보여요',
  pagePath: string | null = '/meetings',
  appVersion: string | null = '0.9.0 abc1234',
) =>
  db.rpc<string>(userId, 'select public.submit_feedback($1, $2, $3, $4)', [category, body, pagePath, appVersion]);

type FeedbackRow = {
  user_id: string;
  category: string;
  body: string;
  page_path: string | null;
  app_version: string | null;
  status: string;
  admin_note: string | null;
  handled_at: string | null;
  handled_by: string | null;
};

const rowOf = (id: string) =>
  db.asOwner((q) =>
    q.one<FeedbackRow>(
      `select user_id, category, body, page_path, app_version, status, admin_note, handled_at::text, handled_by
       from public.feedback where id = $1`,
      [id],
    ),
  );

type ListResult = { items: Record<string, unknown>[]; total: number };

const list = (userId: string | null, status: string | null = 'new', limit = 20, offset = 0) =>
  db.rpc<ListResult>(userId, 'select public.admin_list_feedback($1, $2, $3)', [status, limit, offset]);

const update = (userId: string | null, id: string, status: string | null, note: string | null = null) =>
  db.rpc(userId, 'select public.admin_update_feedback($1, $2, $3)', [id, status, note]);

const setStatus = (userId: string, status: 'active' | 'restricted' | 'deletion_requested') =>
  db.asOwner((q) => q.query('update public.profiles set status = $2 where id = $1', [userId, status]));

/* ------------------------------------------------------------------ */
/* 테이블                                                               */
/* ------------------------------------------------------------------ */

describe('feedback 테이블: RLS·권한·제약', () => {
  it('RLS가 켜져 있고 anon·authenticated는 직접 select·insert·update·delete를 못 한다(RPC만), anon은 RPC 실행 권한도 없다', async () => {
    const user = await db.createUser();
    const id = await submit(user);
    const rls = await db.asOwner((q) => q.value<boolean>(`select relrowsecurity from pg_class where oid = 'public.feedback'::regclass`));
    expect(rls).toBe(true);
    await expectPermissionDenied(db.asUser(user, (q) => q.query('select id from public.feedback')));
    await expectPermissionDenied(db.asAnon((q) => q.query('select id from public.feedback')));
    await expectPermissionDenied(
      db.asUser(user, (q) =>
        q.query(`insert into public.feedback (user_id, category, body) values ($1, 'bug', '직접 넣기')`, [user]),
      ),
    );
    await expectPermissionDenied(db.asUser(user, (q) => q.query(`update public.feedback set status = 'done' where id = $1`, [id])));
    await expectPermissionDenied(db.asUser(user, (q) => q.query('delete from public.feedback')));
    await expectPermissionDenied(submit(null));
    await expectPermissionDenied(list(null));
    await expectPermissionDenied(update(null, id, 'read'));
    expect((await rowOf(id)).status).toBe('new');
  });

  it('check 제약: 종류·상태 값, 본문 길이·앞뒤 공백, 경로 형식(쿼리·해시·공백 없음), 버전 형식, 처리 상태 일관성(23514)', async () => {
    const user = await db.createUser();
    const insert = (columns: string, values: string) =>
      db.asOwner((q) => q.query(`insert into public.feedback (user_id, ${columns}) values ($1, ${values})`, [user]));
    await insert('category, body', `'bug', '정상'`);
    for (const [columns, values] of [
      ['category, body', `'praise', '정상'`],
      ['category, body', `'bug', ''`],
      ['category, body', `'bug', repeat('가', 1001)`],
      ['category, body', `'bug', ' 앞 공백'`],
      ['category, body, page_path', `'bug', '정상', 'meetings'`],
      ['category, body, page_path', `'bug', '정상', '/auth/callback?code=x'`],
      ['category, body, page_path', `'bug', '정상', '/a#b'`],
      ['category, body, page_path', `'bug', '정상', '/a b'`],
      ['category, body, page_path', `'bug', '정상', '/' || repeat('a', 200)`],
      ['category, body, app_version', `'bug', '정상', '0.9.0<b>'`],
      ['category, body, app_version', `'bug', '정상', repeat('1', 41)`],
      ['category, body, status', `'bug', '정상', 'closed'`],
      ['category, body, status', `'bug', '정상', 'read'`],
      ['category, body, admin_note', `'bug', '정상', repeat('가', 201)`],
    ] as const) {
      await expectSqlState(insert(columns, values), '23514');
    }
  });
});

/* ------------------------------------------------------------------ */
/* submit_feedback                                                      */
/* ------------------------------------------------------------------ */

describe('submit_feedback', () => {
  it('저장: 본문 앞뒤 공백 제거, 보낸 화면 경로는 쿼리·해시를 잘라 경로만(OAuth code가 남지 않는다), 상태 new', async () => {
    const user = await db.createUser();
    const id = await submit(user, 'idea', '  모임 알림이 있으면 좋겠어요\n주말에 자주 봐요  ', '/auth/callback?code=secret-value#state=x', ' 0.9.0 · abc1234 ');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await rowOf(id)).toEqual({
      user_id: user,
      category: 'idea',
      body: '모임 알림이 있으면 좋겠어요\n주말에 자주 봐요',
      page_path: '/auth/callback',
      app_version: '0.9.0 · abc1234',
      status: 'new',
      admin_note: null,
      handled_at: null,
      handled_by: null,
    });
    const stored = await db.asOwner((q) => q.value<string>('select to_jsonb(f)::text from public.feedback f where id = $1', [id]));
    expect(stored).not.toContain('secret-value');
    // 해시만·쿼리만 있는 값은 경로가 비어 null, 경로·버전을 안 보내도 된다
    expect((await rowOf(await submit(user, 'other', '내용', '?q=1', null))).page_path).toBeNull();
    expect(await rowOf(await submit(user, 'bug', '내용', null, null))).toMatchObject({ page_path: null, app_version: null });
    expect((await rowOf(await submit(user, 'bug', '내용', '/meetings/abc#top', '  '))).page_path).toBe('/meetings/abc');
  });

  it('검증: 빈 본문·공백만·1001자, 잘못된 종류, 경로 형식, 버전 형식 → VALIDATION_FAILED(필드). 1000자는 된다', async () => {
    const user = await db.createUser();
    await expectRpcError(submit(user, 'bug', null), 'VALIDATION_FAILED', 'body');
    await expectRpcError(submit(user, 'bug', '   \n  '), 'VALIDATION_FAILED', 'body');
    await expectRpcError(submit(user, 'bug', '가'.repeat(1001)), 'VALIDATION_FAILED', 'body');
    await expectRpcError(submit(user, 'praise'), 'VALIDATION_FAILED', 'category');
    await expectRpcError(submit(user, null), 'VALIDATION_FAILED', 'category');
    await expectRpcError(submit(user, 'praise', null), 'VALIDATION_FAILED', 'category'); // 종류를 먼저 본다
    await expectRpcError(submit(user, 'bug', '내용', 'meetings'), 'VALIDATION_FAILED', 'page_path');
    await expectRpcError(submit(user, 'bug', '내용', 'https://evil.example/x'), 'VALIDATION_FAILED', 'page_path');
    await expectRpcError(submit(user, 'bug', '내용', '/a b'), 'VALIDATION_FAILED', 'page_path');
    await expectRpcError(submit(user, 'bug', '내용', `/${'a'.repeat(200)}`), 'VALIDATION_FAILED', 'page_path');
    await expectRpcError(submit(user, 'bug', '내용', '/ok', '0.9.0<script>'), 'VALIDATION_FAILED', 'app_version');
    await expectRpcError(submit(user, 'bug', '내용', '/ok', '1'.repeat(41)), 'VALIDATION_FAILED', 'app_version');
    expect((await rowOf(await submit(user, 'bug', '가'.repeat(1000), `/${'a'.repeat(199)}`, '1'.repeat(40)))).body).toHaveLength(1000);
  });

  it('하루 10건: 11번째는 RATE_LIMITED(feedback_24h), 다른 사람은 따로 세고, 24시간이 지난 의견은 세지 않는다', async () => {
    const user = await db.createUser();
    const other = await db.createUser();
    for (let index = 0; index < 10; index += 1) await submit(user, 'bug', `의견 ${index + 1}`);
    await expectRpcError(submit(user), 'RATE_LIMITED', 'feedback_24h');
    await submit(other);
    await db.asOwner((q) =>
      q.query(`update public.feedback set created_at = now() - interval '25 hours' where user_id = $1 and body = '의견 1'`, [user]),
    );
    await submit(user, 'bug', '하루 지난 뒤');
    await expectRpcError(submit(user), 'RATE_LIMITED', 'feedback_24h');
    // 실패한 요청은 저장되지 않는다
    expect(await db.asOwner((q) => q.value<number>('select count(*)::int from public.feedback where user_id = $1', [user]))).toBe(11);
  }, 60_000);

  it('계정: 이용 제한 계정은 보낼 수 있고, 최초 설정 전 PROFILE_INCOMPLETE, 탈퇴 요청 ACCOUNT_DELETION_REQUESTED(검증보다 먼저)', async () => {
    const restricted = await db.createUser({ status: 'restricted' });
    const fresh = await db.createUser({ onboarded: false });
    const leaving = await db.createUser({ status: 'deletion_requested' });
    await submit(restricted);
    await expectRpcError(submit(fresh), 'PROFILE_INCOMPLETE');
    await expectRpcError(submit(leaving), 'ACCOUNT_DELETION_REQUESTED');
    await expectRpcError(submit(leaving, 'praise', null), 'ACCOUNT_DELETION_REQUESTED');
  });

  it('보낸 화면 경로·앱 버전 판단이 프론트(src/domain/feedback.ts)와 같다', async () => {
    const user = await db.createUser();
    const paths = [
      '/meetings',
      '/meetings/abc?tab=1',
      '/auth/callback#access_token=x',
      '  /profile  ',
      '?q=1',
      '#top',
      '',
      'meetings',
      '//evil.example',
      '/a b',
      '/a\tb',
      `/${'a'.repeat(199)}`,
      `/${'a'.repeat(200)}`,
      `/${'a'.repeat(200)}?q=1`,
      '/games/%EC%BD%94%EB%93%9C',
    ];
    for (const raw of paths) {
      const strip = stripFeedbackPagePath(raw);
      const expected = strip === null ? { ok: true, path: null } : isValidFeedbackPagePath(strip) ? { ok: true, path: strip } : { ok: false };
      let actual: { ok: true; path: string | null } | { ok: false };
      try {
        actual = { ok: true, path: (await rowOf(await submit(user, 'bug', '경로 확인', raw, null))).page_path };
      } catch (error) {
        expect((error as { message?: string; detail?: string }).detail, raw).toBe('page_path');
        actual = { ok: false };
      }
      expect(actual, JSON.stringify(raw)).toEqual(expected);
      await db.asOwner((q) => q.query('delete from public.feedback where user_id = $1', [user]));
    }
    const versions = ['0.9.0 abc1234', '0.9.0 local', '1.0.0-rc.1 · 1a2b3c4', '1'.repeat(40), '1'.repeat(41), '0.9.0<b>', '버전', '0.9.0_x'];
    for (const raw of versions) {
      let ok = true;
      try {
        await submit(user, 'bug', '버전 확인', null, raw);
      } catch (error) {
        expect((error as { detail?: string }).detail, raw).toBe('app_version');
        ok = false;
      }
      expect(ok, raw).toBe(isValidFeedbackAppVersion(raw));
      await db.asOwner((q) => q.query('delete from public.feedback where user_id = $1', [user]));
    }
  });
});

/* ------------------------------------------------------------------ */
/* 관리자                                                               */
/* ------------------------------------------------------------------ */

describe('관리자 의견 RPC', () => {
  it('일반 사용자·이용 제한/탈퇴 요청 관리자는 NOT_ADMIN — 남의 의견을 읽을 경로가 없다', async () => {
    const author = await db.createUser();
    const other = await db.createUser();
    const admin = await db.createUser({ admin: true });
    const id = await submit(author, 'bug', '다른 사람에게 보이면 안 되는 내용');
    for (const userId of [author, other]) {
      await expectRpcError(list(userId), 'NOT_ADMIN');
      await expectRpcError(list(userId, 'all'), 'NOT_ADMIN');
      await expectRpcError(update(userId, id, 'read'), 'NOT_ADMIN');
    }
    for (const status of ['restricted', 'deletion_requested'] as const) {
      await setStatus(admin, status);
      await expectRpcError(list(admin), 'NOT_ADMIN');
      await expectRpcError(update(admin, id, 'done'), 'NOT_ADMIN');
    }
    expect((await rowOf(id)).status).toBe('new');
  });

  it('admin_list_feedback: 기본 새 의견·상태 필터·전체, 최신순·페이지·total, 키(이메일·사용자 id 없음), 탈퇴 요청 작성자는 닉네임 null', async () => {
    const admin = await db.createUser({ admin: true });
    const author = await db.createUser({ nickname: '의견작성자', email: 'author.private@example.test' });
    const leaver = await db.createUser({ nickname: '떠날사람' });
    const first = await submit(author, 'bug', '첫 의견', '/meetings', '0.9.0 abc1234');
    const second = await submit(author, 'idea', '둘째 의견', null, null);
    const third = await submit(leaver, 'other', '셋째 의견');
    await db.asOwner((q) =>
      q.query(
        `update public.feedback set created_at = now() - make_interval(mins => case id when $1 then 30 when $2 then 20 else 10 end)`,
        [first, second],
      ),
    );
    await update(admin, second, 'read');
    await setStatus(leaver, 'deletion_requested');

    const fresh = await list(admin);
    expect(fresh.total).toBe(2);
    expect(fresh.items.map((item) => item.id)).toEqual([third, first]);
    expect(fresh.items[1]).toEqual({
      id: first,
      category: 'bug',
      body: '첫 의견',
      pagePath: '/meetings',
      appVersion: '0.9.0 abc1234',
      status: 'new',
      adminNote: null,
      createdAt: expect.stringMatching(/\+00:00$/),
      handledAt: null,
      authorNickname: '의견작성자',
    });
    expect(fresh.items[0]).toMatchObject({ id: third, authorNickname: null });
    expect(JSON.stringify(fresh)).not.toContain('author.private');
    expect(JSON.stringify(fresh)).not.toContain(author);

    expect((await list(admin, 'read')).items.map((item) => item.id)).toEqual([second]);
    expect((await list(admin, 'done')).total).toBe(0);
    const all = await list(admin, 'all');
    expect(all.items.map((item) => item.id)).toEqual([third, second, first]);
    expect(all.total).toBe(3);
    expect((await db.rpc<ListResult>(admin, 'select public.admin_list_feedback()')).total).toBe(2);
    expect((await list(admin, null)).total).toBe(2); // null → 새 의견
    const paged = await list(admin, 'all', 1, 1);
    expect(paged).toMatchObject({ total: 3, items: [{ id: second }] });
    expect((await list(admin, 'all', 0, 0)).items).toHaveLength(1); // limit 하한 1
    expect((await list(admin, 'all', 500, -5)).items).toHaveLength(3); // limit 상한 50, offset 하한 0
    await expectRpcError(list(admin, 'closed'), 'VALIDATION_FAILED', 'status');
  });

  it('admin_update_feedback: 상태·메모(앞뒤 공백 제거·200자), 처리 시각·처리자, 새 의견으로 되돌리면 지움, audit, 없는 id NOT_FOUND', async () => {
    const admin = await db.createUser({ admin: true });
    const author = await db.createUser();
    const id = await submit(author);

    await expectRpcError(update(admin, id, 'closed'), 'VALIDATION_FAILED', 'status');
    await expectRpcError(update(admin, id, null), 'VALIDATION_FAILED', 'status');
    await expectRpcError(update(admin, id, 'all'), 'VALIDATION_FAILED', 'status');
    await expectRpcError(update(admin, id, 'read', '가'.repeat(201)), 'VALIDATION_FAILED', 'note');
    await expectRpcError(update(admin, MISSING_ID, 'read'), 'NOT_FOUND');

    await update(admin, id, 'read', '  재현 확인 중  ');
    const read = await rowOf(id);
    expect(read).toMatchObject({ status: 'read', admin_note: '재현 확인 중', handled_by: admin });
    expect(read.handled_at).not.toBeNull();
    await update(admin, id, 'done', '가'.repeat(200));
    expect(await rowOf(id)).toMatchObject({ status: 'done', admin_note: '가'.repeat(200), handled_by: admin });
    await update(admin, id, 'new', '   ');
    expect(await rowOf(id)).toMatchObject({ status: 'new', admin_note: null, handled_at: null, handled_by: null });
    const listed = await list(admin, 'new');
    expect(listed.items[0]).toMatchObject({ id, status: 'new', adminNote: null, handledAt: null });

    const logs = await db.asOwner((q) =>
      q.query<{ actor_id: string; target_type: string; target_id: string; meta: Record<string, unknown> }>(
        `select actor_id, target_type, target_id, meta from public.audit_logs where action = 'admin.feedback_status' order by id`,
      ),
    );
    expect(logs).toEqual([
      { actor_id: admin, target_type: 'feedback', target_id: id, meta: { from: 'new', to: 'read', note: '재현 확인 중' } },
      { actor_id: admin, target_type: 'feedback', target_id: id, meta: { from: 'read', to: 'done', note: '가'.repeat(200) } },
      { actor_id: admin, target_type: 'feedback', target_id: id, meta: { from: 'done', to: 'new', note: null } },
    ]);
    // 감사 기록에 의견 본문은 남지 않는다
    expect(JSON.stringify(logs)).not.toContain('검색 결과가 비어 보여요');
  });

  it('계정을 삭제하면 그 사람의 의견도 지워지고, 처리한 관리자 계정이 삭제되면 처리자만 null', async () => {
    const admin = await db.createUser({ admin: true });
    const author = await db.createUser();
    const keeper = await db.createUser();
    await submit(author);
    const kept = await submit(keeper);
    await update(admin, kept, 'done', '처리');
    await db.asOwner((q) => q.query('delete from auth.users where id = $1', [author]));
    expect(await db.asOwner((q) => q.value<number>('select count(*)::int from public.feedback where user_id = $1', [author]))).toBe(0);
    await db.asOwner((q) => q.query('delete from auth.users where id = $1', [admin]));
    expect(await rowOf(kept)).toMatchObject({ status: 'done', handled_by: null, admin_note: '처리' });
  });
});
