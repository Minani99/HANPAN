/**
 * npm run db:bundle(scripts/bundle-migrations.mjs) 결과를 빈 DB에 한 번에 실행해도 마이그레이션을 순서대로 적용한 것과
 * 같은 결과가 되는지 확인한다(SQL Editor 붙여 넣기용). seed는 포함하지 않는다.
 * --after <타임스탬프>: 이미 적용한 프로젝트에 새 파일만 붙여 넣는 묶음 — 그 뒤 파일만 담고, 한 트랜잭션으로 적용돼야 한다.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, describe, expect, it } from 'vitest';
import { SUPABASE_DIR, SUPABASE_STUB_SQL, migrationFiles, readSql } from './harness';

const ROOT = join(SUPABASE_DIR, '..');
const tempDir = mkdtempSync(join(tmpdir(), 'hanpan-bundle-'));
const SCRIPT = join(ROOT, 'scripts', 'bundle-migrations.mjs');
/** 개발 프로젝트에 처음 적용한 마지막 마이그레이션(2026-11-26 기준 — 마이그레이션 10을 붙여 넣던 단계) */
const APPLIED_UNTIL = '20261124000900';
/** 개발 프로젝트에 이미 적용된 마지막 마이그레이션(2026-12-02 기준 — 마이그레이션 11을 붙여 넣는 단계) */
const APPLIED_UNTIL_V10 = '20261130000100';
const CONTACT_MAP_FILE = '20261202000100_venue_contact_map.sql';
/** 마이그레이션 11까지 적용한 프로젝트(2026-12-03 기준 — 마이그레이션 12를 붙여 넣는 단계) */
const APPLIED_UNTIL_V11 = '20261202000100';
const REGIONS_V2_FILE = '20261203000100_regions_v2.sql';
/** 마이그레이션 12까지 적용한 프로젝트(2026-12-22 기준 — 마이그레이션 13을 붙여 넣는 단계) */
const APPLIED_UNTIL_V12 = '20261203000100';
const FEEDBACK_FILE = '20261208000100_feedback.sql';
/** 마이그레이션 13까지 적용한 프로젝트(2026-12-29 기준 — 마이그레이션 14를 붙여 넣는 단계) */
const APPLIED_UNTIL_V13 = '20261208000100';
const NOTIFICATIONS_FILE = '20261229000100_notifications.sql';

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

function runBundle(args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

describe('db:bundle', () => {
  it('마이그레이션을 파일명 순서로 이어 붙이고(seed 제외), 빈 DB에 한 번에 적용된다', async () => {
    const output = join(tempDir, 'all-migrations.sql');
    const run = runBundle([output]);
    expect(run.status, run.stderr).toBe(0);

    const bundle = readFileSync(output, 'utf8');
    const names = migrationFiles().map((file) => basename(file));
    const positions = names.map((name) => bundle.indexOf(`-- ${name}`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(bundle).not.toContain('HANPAN_DEV_SEED_MARKER');
    expect(bundle).not.toContain('[예시]');

    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      await pg.exec(bundle);
      const result = await pg.query<{ regions: number; categories: number; relaxed: boolean; blocked: boolean; reviews: boolean }>(
        `select (select count(*)::int from public.regions) as regions,
                (select count(*)::int from public.categories) as categories,
                public._is_reserved_nickname('한판승부') as relaxed,
                public._is_reserved_nickname('한판') as blocked,
                to_regclass('public.meeting_reviews') is not null as reviews`,
      );
      expect(result.rows[0]).toEqual({ regions: 10, categories: 6, relaxed: false, blocked: true, reviews: true });
    } finally {
      await pg.close();
    }
  }, 60_000);

  it(`--after ${APPLIED_UNTIL}: 그 뒤 파일만 담고(begin … commit), 마이그레이션 1~9를 적용한 DB에 한 트랜잭션으로 적용된다`, async () => {
    const output = join(tempDir, 'after.sql');
    const run = runBundle(['--after', APPLIED_UNTIL, output]);
    expect(run.status, run.stderr).toBe(0);
    const bundle = readFileSync(output, 'utf8');

    const names = migrationFiles().map((file) => basename(file));
    const newer = names.filter((name) => name.slice(0, 14) > APPLIED_UNTIL);
    const older = names.filter((name) => name.slice(0, 14) <= APPLIED_UNTIL);
    expect(newer.length).toBeGreaterThan(0);
    for (const name of newer) expect(bundle).toContain(`-- ${name}`);
    for (const name of older) expect(bundle).not.toContain(`-- ${name}\n`);
    expect(bundle).toMatch(/^begin;$/m);
    expect(bundle.trimEnd().endsWith('commit;')).toBe(true);
    expect(bundle).not.toContain('HANPAN_DEV_SEED_MARKER');

    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL)) {
        await pg.exec(readSql(file));
      }
      expect((await pg.query<{ t: string | null }>(`select to_regclass('public.meeting_reviews')::text as t`)).rows[0]?.t).toBeNull();
      await pg.exec(bundle);
      const result = await pg.query<{ reviews: boolean; is_story: boolean; review_fk: boolean }>(
        `select to_regclass('public.meeting_reviews') is not null as reviews,
                exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'games' and column_name = 'is_story') as is_story,
                exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'reports' and column_name = 'target_review_id') as review_fk`,
      );
      expect(result.rows[0]).toEqual({ reviews: true, is_story: true, review_fk: true });
    } finally {
      await pg.close();
    }
  }, 60_000);

  it('새 마이그레이션들을 마이그레이션 1~9 뒤에 명시적인 한 트랜잭션(begin … commit)으로 이어서 적용해도 성공한다', async () => {
    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      const files = migrationFiles();
      for (const file of files.filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL)) await pg.exec(readSql(file));
      const newer = files.filter((path) => basename(path).slice(0, 14) > APPLIED_UNTIL).map(readSql);
      await pg.exec(`begin;\n${newer.join('\n')}\ncommit;`);
      const status = await pg.query<{ n: number }>(`select count(*)::int as n from pg_proc where proname = 'upsert_meeting_review'`);
      expect(status.rows[0]?.n).toBe(1);
    } finally {
      await pg.close();
    }
  }, 60_000);

  it(`--after ${APPLIED_UNTIL_V10}: 마이그레이션 11~14 네 파일만 담고(begin … commit), 1~10을 적용한 DB에 한 트랜잭션으로 적용된다`, async () => {
    const output = join(tempDir, 'after-v10.sql');
    const run = runBundle(['--after', APPLIED_UNTIL_V10, output]);
    expect(run.status, run.stderr).toBe(0);
    const bundle = readFileSync(output, 'utf8');
    const names = migrationFiles().map((file) => basename(file));
    const newer = names.filter((name) => name.slice(0, 14) > APPLIED_UNTIL_V10);
    expect(newer).toEqual([CONTACT_MAP_FILE, REGIONS_V2_FILE, FEEDBACK_FILE, NOTIFICATIONS_FILE]);
    expect(bundle).toContain(`-- ${CONTACT_MAP_FILE}`);
    expect(bundle).toContain(`-- ${REGIONS_V2_FILE}`);
    expect(bundle).toContain(`-- ${FEEDBACK_FILE}`);
    expect(bundle.indexOf(`-- ${CONTACT_MAP_FILE}`)).toBeLessThan(bundle.indexOf(`-- ${REGIONS_V2_FILE}`));
    expect(bundle.indexOf(`-- ${REGIONS_V2_FILE}`)).toBeLessThan(bundle.indexOf(`-- ${FEEDBACK_FILE}`));
    for (const name of names.filter((item) => !newer.includes(item))) expect(bundle).not.toContain(`-- ${name}\n`);
    expect(bundle).toMatch(/^begin;$/m);
    expect(bundle.trimEnd().endsWith('commit;')).toBe(true);
    expect(bundle).not.toContain('HANPAN_DEV_SEED_MARKER');

    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V10)) await pg.exec(readSql(file));
      await pg.exec(`insert into public.venues (name, region_code, address, venue_type, is_public) values ('기존 공간', 'dunsan_tanbang', '주소', 'other', true)`);
      await pg.exec(bundle);
      const result = await pg.query<{ columns: string[]; keys: string[] }>(
        `select (select array_agg(column_name::text order by column_name) from information_schema.columns
                  where table_schema = 'public' and table_name = 'venues'
                    and column_name in ('phone', 'latitude', 'longitude', 'naver_place_url', 'kakao_place_url')) as columns,
                (select array_agg(k order by k) from public.venues v, jsonb_object_keys(public.venue_to_json(v)) as k
                  where k in ('phone', 'latitude', 'longitude', 'naverPlaceUrl', 'kakaoPlaceUrl')) as keys`,
      );
      expect(result.rows[0]).toEqual({
        columns: ['kakao_place_url', 'latitude', 'longitude', 'naver_place_url', 'phone'],
        keys: ['kakaoPlaceUrl', 'latitude', 'longitude', 'naverPlaceUrl', 'phone'],
      });
      // 기존 행은 새 컬럼이 모두 null(제약을 지킨다)
      const existing = await pg.query<{ phone: string | null; latitude: number | null }>(`select phone, latitude from public.venues`);
      expect(existing.rows).toEqual([{ phone: null, latitude: null }]);
      // 마이그레이션 12: 권역 10행
      expect((await pg.query<{ n: number }>(`select count(*)::int as n from public.regions`)).rows[0]?.n).toBe(10);
    } finally {
      await pg.close();
    }
  }, 60_000);

  it('마이그레이션 11만 1~10 뒤에 명시적인 한 트랜잭션(begin … commit)으로 적용해도, 파일 그대로(트랜잭션 없이) 적용해도 성공한다', async () => {
    for (const wrap of [true, false]) {
      const pg = await PGlite.create();
      try {
        await pg.exec(SUPABASE_STUB_SQL);
        const files = migrationFiles();
        for (const file of files.filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V10)) await pg.exec(readSql(file));
        const sql = readSql(files.find((path) => basename(path) === CONTACT_MAP_FILE)!);
        await pg.exec(wrap ? `begin;\n${sql}\ncommit;` : sql);
        const constraints = await pg.query<{ n: number }>(
          `select count(*)::int as n from pg_constraint where conrelid = 'public.venues'::regclass
           and conname in ('venues_phone_format', 'venues_coordinates_pair', 'venues_latitude_range', 'venues_longitude_range',
                           'venues_naver_place_url_format', 'venues_kakao_place_url_format')`,
        );
        expect(constraints.rows[0]?.n, `wrap=${wrap}`).toBe(6);
      } finally {
        await pg.close();
      }
    }
  }, 60_000);

  it(`--after ${APPLIED_UNTIL_V11}: 마이그레이션 12~14 세 파일만 담고(begin … commit), 1~11을 적용한 DB(기존 데이터·운영자가 바꾼 권역 이름)에 적용된다`, async () => {
    const output = join(tempDir, 'after-v11.sql');
    const run = runBundle(['--after', APPLIED_UNTIL_V11, output]);
    expect(run.status, run.stderr).toBe(0);
    const bundle = readFileSync(output, 'utf8');
    const names = migrationFiles().map((file) => basename(file));
    expect(names.filter((name) => name.slice(0, 14) > APPLIED_UNTIL_V11)).toEqual([REGIONS_V2_FILE, FEEDBACK_FILE, NOTIFICATIONS_FILE]);
    expect(bundle).toContain(`-- ${REGIONS_V2_FILE}`);
    expect(bundle).toContain(`-- ${FEEDBACK_FILE}`);
    expect(bundle).toContain(`마이그레이션 ${names.length - 3}개를 이미 적용한 프로젝트`);
    for (const name of names.filter((item) => ![REGIONS_V2_FILE, FEEDBACK_FILE, NOTIFICATIONS_FILE].includes(item))) expect(bundle).not.toContain(`-- ${name}\n`);
    expect(bundle).toMatch(/^begin;$/m);
    expect(bundle.trimEnd().endsWith('commit;')).toBe(true);
    expect(bundle).not.toContain('HANPAN_DEV_SEED_MARKER');

    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V11)) await pg.exec(readSql(file));
      await pg.exec(`insert into public.venues (name, region_code, address, venue_type, is_public) values ('기존 공간', 'dunsan_tanbang', '주소', 'other', true);
                     update public.regions set name = '둔산·탄방·삼천' where code = 'dunsan_tanbang';`);
      await pg.exec(bundle);
      const regions = await pg.query<{ code: string; name: string }>(`select code, name from public.regions order by sort_order`);
      expect(regions.rows.map((row) => row.code)).toEqual([
        'dunsan_tanbang',
        'wolpyeong_galma',
        'gung_bongmyeong',
        'eunhaeng_daeheung',
        'noeun_jijok',
        'gwanjeo_gasuwon',
        'doan',
        'yongjeon_gayang',
        'songchon_jungni',
        'etc_daejeon',
      ]);
      expect(regions.rows[0]?.name).toBe('둔산·탄방·삼천');
      expect((await pg.query<{ region_code: string }>(`select region_code from public.venues`)).rows).toEqual([{ region_code: 'dunsan_tanbang' }]);
      // 마이그레이션 12만 다시 실행해도 10행(멱등 — 실수로 두 번 붙여 넣어도 안전)
      await pg.exec(readSql(migrationFiles().find((path) => basename(path) === REGIONS_V2_FILE)!));
      expect((await pg.query<{ n: number }>(`select count(*)::int as n from public.regions`)).rows[0]?.n).toBe(10);
    } finally {
      await pg.close();
    }
  }, 60_000);

  it(`--after ${APPLIED_UNTIL_V12}: 마이그레이션 13·14 두 파일만 담고(begin … commit), 1~12를 적용한 DB(기존 사용자·신고 있음)에 적용된다`, async () => {
    const output = join(tempDir, 'after-v12.sql');
    const run = runBundle(['--after', APPLIED_UNTIL_V12, output]);
    expect(run.status, run.stderr).toBe(0);
    const bundle = readFileSync(output, 'utf8');
    const names = migrationFiles().map((file) => basename(file));
    expect(names.filter((name) => name.slice(0, 14) > APPLIED_UNTIL_V12)).toEqual([FEEDBACK_FILE, NOTIFICATIONS_FILE]);
    expect(bundle).toContain(`-- ${FEEDBACK_FILE}`);
    expect(bundle).toContain(`마이그레이션 ${names.length - 2}개를 이미 적용한 프로젝트`);
    for (const name of names.filter((item) => item !== FEEDBACK_FILE && item !== NOTIFICATIONS_FILE)) expect(bundle).not.toContain(`-- ${name}\n`);
    expect(bundle).toMatch(/^begin;$/m);
    expect(bundle.trimEnd().endsWith('commit;')).toBe(true);
    expect(bundle).not.toContain('HANPAN_DEV_SEED_MARKER');

    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V12)) await pg.exec(readSql(file));
      expect((await pg.query<{ t: string | null }>(`select to_regclass('public.feedback')::text as t`)).rows[0]?.t).toBeNull();
      await pg.exec(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000aa', 'before@example.test')`);
      const before = await pg.query<{ n: number }>(`select count(*)::int as n from public.profiles`);
      await pg.exec(bundle);
      const result = await pg.query<{ feedback: boolean; rls: boolean; fns: number; profiles: number }>(
        `select to_regclass('public.feedback') is not null as feedback,
                (select relrowsecurity from pg_class where oid = 'public.feedback'::regclass) as rls,
                (select count(*)::int from pg_proc where proname in ('submit_feedback', 'admin_list_feedback', 'admin_update_feedback')) as fns,
                (select count(*)::int from public.profiles) as profiles`,
      );
      expect(result.rows[0]).toEqual({ feedback: true, rls: true, fns: 3, profiles: before.rows[0]?.n });
    } finally {
      await pg.close();
    }
  }, 60_000);

  it('마이그레이션 13만 1~12 뒤에 명시적인 한 트랜잭션(begin … commit)으로 적용해도, 파일 그대로(트랜잭션 없이) 적용해도 성공한다', async () => {
    for (const wrap of [true, false]) {
      const pg = await PGlite.create();
      try {
        await pg.exec(SUPABASE_STUB_SQL);
        const files = migrationFiles();
        for (const file of files.filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V12)) await pg.exec(readSql(file));
        const sql = readSql(files.find((path) => basename(path) === FEEDBACK_FILE)!);
        await pg.exec(wrap ? `begin;\n${sql}\ncommit;` : sql);
        const constraints = await pg.query<{ n: number }>(
          `select count(*)::int as n from pg_constraint where conrelid = 'public.feedback'::regclass and contype = 'c'`,
        );
        expect(constraints.rows[0]?.n, `wrap=${wrap}`).toBe(8);
      } finally {
        await pg.close();
      }
    }
  }, 60_000);

  it(`--after ${APPLIED_UNTIL_V13}: 마이그레이션 14 한 파일만 담고(begin … commit), 진행 중인 모임·신청이 있는 DB에 적용되며 지난 일로 알림을 만들지 않는다`, async () => {
    const output = join(tempDir, 'after-v13.sql');
    const run = runBundle(['--after', APPLIED_UNTIL_V13, output]);
    expect(run.status, run.stderr).toBe(0);
    const bundle = readFileSync(output, 'utf8');
    const names = migrationFiles().map((file) => basename(file));
    expect(names.filter((name) => name.slice(0, 14) > APPLIED_UNTIL_V13)).toEqual([NOTIFICATIONS_FILE]);
    expect(bundle).toContain(`-- ${NOTIFICATIONS_FILE}`);
    expect(bundle).not.toContain(`-- ${FEEDBACK_FILE}\n`);
    expect(bundle).toMatch(/^begin;$/m);
    expect(bundle.trimEnd().endsWith('commit;')).toBe(true);

    const host = '00000000-0000-4000-8000-0000000000aa';
    const guest = '00000000-0000-4000-8000-0000000000bb';
    const pg = await PGlite.create();
    try {
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V13)) await pg.exec(readSql(file));
      await pg.exec(`insert into auth.users (id, email) values ('${host}', 'host@example.test'), ('${guest}', 'guest@example.test');
        insert into public.meetings (host_id, category_id, title, start_at, end_at, duration_minutes, region_code, min_participants, max_participants, skill_level, approval_mode)
        values ('${host}', 'party', '기존 모임', now() + interval '2 days', now() + interval '2 days 2 hours', 120, 'dunsan_tanbang', 2, 4, 'anyone', 'manual');
        insert into public.meeting_participants (meeting_id, user_id, role, status) select id, '${guest}', 'guest', 'pending' from public.meetings;`);
      await pg.exec(bundle);
      const count = async () => (await pg.query<{ n: number }>(`select count(*)::int as n from public.notifications`)).rows[0]?.n;
      expect(await count()).toBe(0);
      // 적용 뒤 바뀐 것부터 알림이 생긴다
      await pg.exec(`update public.meeting_participants set status = 'confirmed' where user_id = '${guest}'`);
      expect(await count()).toBe(1);
    } finally {
      await pg.close();
    }
  }, 60_000);

  it('--after 인자 검증: 형식이 틀리면 실패, 이후 파일이 없으면 실패', () => {
    const bad = runBundle(['--after', '2026-11-24']);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('14자리');
    const none = runBundle(['--after', '99991231235959', join(tempDir, 'none.sql')]);
    expect(none.status).toBe(1);
    expect(none.stderr).toContain('이후의 마이그레이션 파일이 없습니다');
  });
});
