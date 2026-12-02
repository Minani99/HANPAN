/**
 * 마이그레이션 12(대전 권역 4개 추가 — 월평·갈마, 도안, 용전·가양, 송촌·중리) — docs/DB_SCHEMA.md §3.
 * - 적용 후 regions 10행·정렬 순서, 프론트 상수(src/domain/regions.ts REGIONS)와 같다
 * - 멱등: 다시 실행해도 10행, 운영자가 바꾼 행(기존 6개·새 4개 모두)의 이름·정렬값·활성 여부를 덮어쓰지 않는다
 * - 마이그레이션 1~11만 적용한 DB(기존 모임·프로필·공간 있음)에 적용해도 기존 행은 그대로
 * - 새 권역으로 공간 등록·모임 생성·선호 권역 저장, 목록 필터·권역명 검색, 공간 목록의 권역 정렬
 * - 파일 내용: regions insert … on conflict (code) do nothing만(update·delete·DDL 없음)
 */
import { basename } from 'node:path';
import { PGlite, type PGliteInterface } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REGIONS } from '../../src/domain/regions';
import {
  SUPABASE_STUB_SQL,
  TestDb,
  createMeetingRpc,
  createTestDb,
  expectRpcError,
  migrationFiles,
  readSql,
} from './harness';

const REGIONS_V2_FILE = '20261203000100_regions_v2.sql';
/** 마이그레이션 12 직전(개발 프로젝트에 마이그레이션 11까지 적용한 상태) */
const APPLIED_UNTIL_V11 = '20261202000100';
const NEW_CODES = ['wolpyeong_galma', 'doan', 'yongjeon_gayang', 'songchon_jungni'] as const;
const OLD_CODES = ['dunsan_tanbang', 'gung_bongmyeong', 'eunhaeng_daeheung', 'noeun_jijok', 'gwanjeo_gasuwon', 'etc_daejeon'];

function regionsV2Sql(): string {
  const file = migrationFiles().find((path) => basename(path) === REGIONS_V2_FILE);
  if (!file) throw new Error(`${REGIONS_V2_FILE} 없음`);
  return readSql(file);
}

type RegionRow = { code: string; name: string; sort_order: number; is_active: boolean };

function regionRows(db: TestDb): Promise<RegionRow[]> {
  return db.asOwner((q) => q.query<RegionRow>('select code, name, sort_order, is_active from public.regions order by sort_order, code'));
}

describe('마이그레이션 12: 적용 결과', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await createTestDb();
  });
  afterEach(async () => {
    await db.close();
  });

  it('regions 10행이 정렬값 순서이고, 프론트 상수 REGIONS(코드·이름·정렬값)와 같다. 모두 활성', async () => {
    const rows = await regionRows(db);
    expect(rows).toHaveLength(10);
    expect(rows.map((row) => ({ code: row.code, name: row.name, sortOrder: row.sort_order }))).toEqual([...REGIONS]);
    expect(rows.every((row) => row.is_active)).toBe(true);
    // anon도 같은 순서로 읽는다(기준 데이터 select 권한)
    const anon = await db.asAnon((q) => q.query<{ code: string }>('select code from public.regions order by sort_order'));
    expect(anon.map((row) => row.code)).toEqual(REGIONS.map((region) => region.code));
  });

  it('다시 실행해도 10행(멱등), 운영자가 바꾼 이름·정렬값·활성 여부를 덮어쓰지 않는다', async () => {
    await db.asOwner((q) =>
      q.exec(`update public.regions set name = '월평·갈마·만년' where code = 'wolpyeong_galma';
              update public.regions set sort_order = 65 where code = 'doan';
              update public.regions set is_active = false where code = 'songchon_jungni';
              update public.regions set name = '둔산·탄방·삼천' where code = 'dunsan_tanbang';`),
    );
    const before = await regionRows(db);
    await db.pg.exec(regionsV2Sql());
    await db.pg.exec(regionsV2Sql());
    const after = await regionRows(db);
    expect(after).toEqual(before);
    expect(after).toHaveLength(10);
    expect(after.find((row) => row.code === 'wolpyeong_galma')).toMatchObject({ name: '월평·갈마·만년', sort_order: 15 });
    expect(after.find((row) => row.code === 'doan')).toMatchObject({ name: '도안', sort_order: 65 });
    expect(after.find((row) => row.code === 'songchon_jungni')).toMatchObject({ is_active: false });
    expect(after.find((row) => row.code === 'dunsan_tanbang')).toMatchObject({ name: '둔산·탄방·삼천', sort_order: 10 });
  });

  it('파일에는 regions insert … on conflict (code) do nothing 한 문장만 있다(update·delete·DDL 없음)', () => {
    const sql = regionsV2Sql();
    expect(sql.split('\n')[0]).toBe('-- HANPAN 마이그레이션 12: 대전 권역 4개 추가(월평·갈마, 도안, 용전·가양, 송촌·중리)');
    const statements = sql
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('--'))
      .join('\n')
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/^insert into public\.regions \(code, name, sort_order\) values/);
    expect(statements[0]).toMatch(/on conflict \(code\) do nothing$/);
    expect(statements[0]).not.toMatch(/\b(update|delete|alter|drop|create|grant|revoke)\b/i);
    for (const code of NEW_CODES) expect(statements[0]).toContain(`'${code}'`);
    for (const code of OLD_CODES) expect(statements[0]).not.toContain(`'${code}'`);
  });
});

describe('마이그레이션 12: 1~11을 적용한 DB(기존 데이터 있음)에 적용', () => {
  let template: PGliteInterface | null = null;
  let db: TestDb;

  beforeEach(async () => {
    if (!template) {
      const pg = await PGlite.create();
      await pg.exec(SUPABASE_STUB_SQL);
      for (const file of migrationFiles().filter((path) => basename(path).slice(0, 14) <= APPLIED_UNTIL_V11)) await pg.exec(readSql(file));
      template = pg;
    }
    db = new TestDb(await template.clone());
  });
  afterEach(async () => {
    await db.close();
  });
  afterAll(async () => {
    await template?.close();
  });

  it('적용 전 6행 → 적용 후 10행. 기존 6행과 그 권역을 쓰는 모임·프로필·공간은 그대로', async () => {
    expect(await regionRows(db)).toHaveLength(6);
    const host = await db.createUser();
    await db.asUser(host, (q) => q.query(`select public.update_my_profile('{"region_code":"noeun_jijok"}'::jsonb)`));
    const venue = await db.asOwner((q) =>
      q.value<string>(
        `insert into public.venues (name, region_code, address, venue_type, is_public)
         values ('월평동 카페(둔산·탄방에 잘못 넣은 예)', 'dunsan_tanbang', '대전 서구 예시로 1 (가상 주소)', 'board_game_cafe', true) returning id`,
      ),
    );
    const meeting = await db.insertMeeting({ hostId: host, regionCode: 'dunsan_tanbang', venueId: venue });
    const snapshot = () =>
      db.asOwner((q) =>
        q.one(
          `select (select jsonb_agg(to_jsonb(r) order by r.code) from public.regions r where r.code = any($1::text[])) as regions,
                  (select to_jsonb(v) from public.venues v where v.id = $2) as venue,
                  (select to_jsonb(m) from public.meetings m where m.id = $3) as meeting,
                  (select to_jsonb(p) from public.profiles p where p.id = $4) as profile`,
          [OLD_CODES, venue, meeting, host],
        ),
      );
    const before = await snapshot();

    await db.pg.exec(regionsV2Sql());

    expect((await regionRows(db)).map((row) => row.code)).toEqual(REGIONS.map((region) => region.code));
    expect(await snapshot()).toEqual(before);
    // 잘못 넣은 공간은 자동으로 옮기지 않는다 — 운영자가 관리자 화면에서 권역을 고친다
    expect(await db.asOwner((q) => q.value('select region_code from public.venues where id = $1', [venue]))).toBe('dunsan_tanbang');
  });

  it('운영자가 SQL Editor로 같은 코드를 먼저 넣어 둔 경우 그 행은 그대로 두고 나머지만 넣는다', async () => {
    await db.asOwner((q) => q.exec(`insert into public.regions (code, name, sort_order) values ('doan', '도안신도시', 65)`));
    await db.pg.exec(regionsV2Sql());
    const rows = await regionRows(db);
    expect(rows).toHaveLength(10);
    expect(rows.find((row) => row.code === 'doan')).toMatchObject({ name: '도안신도시', sort_order: 65 });
    expect(rows.filter((row) => (NEW_CODES as readonly string[]).includes(row.code)).map((row) => row.code)).toEqual([
      'wolpyeong_galma',
      'doan',
      'yongjeon_gayang',
      'songchon_jungni',
    ]);
  });

  it('파일 그대로(트랜잭션 없이)·명시적 한 트랜잭션(begin … commit) 모두 성공한다', async () => {
    await db.pg.exec(`begin;\n${regionsV2Sql()}\ncommit;`);
    expect(await regionRows(db)).toHaveLength(10);
    await db.pg.exec(regionsV2Sql());
    expect(await regionRows(db)).toHaveLength(10);
  });
});

describe('마이그레이션 12: 새 권역 사용', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await createTestDb();
  });
  afterEach(async () => {
    await db.close();
  });

  function insertVenue(name: string, regionCode: string): Promise<string> {
    return db.asOwner((q) =>
      q.value<string>(
        `insert into public.venues (name, region_code, address, venue_type, is_public)
         values ($1, $2, '대전 예시로 1 (가상 주소)', 'board_game_cafe', true) returning id`,
        [name, regionCode],
      ),
    );
  }

  it('관리자가 새 권역 공간을 등록하고, 그 공간으로 모임을 만들 수 있다. 권역 필터·권역명 검색에 나온다', async () => {
    const admin = await db.createUser({ admin: true });
    const venue = await db.asUser(admin, (q) =>
      q.value<string>(
        `insert into public.venues (name, region_code, address, venue_type, is_public)
         values ('월평 예시 카페', 'wolpyeong_galma', '대전 서구 예시로 2 (가상 주소)', 'board_game_cafe', true) returning id`,
      ),
    );
    const host = await db.createUser();
    const meeting = await createMeetingRpc(db, host, { region_code: 'wolpyeong_galma', venue_id: venue, title: '월평 보드게임 모임' });

    const detail = await db.rpc<{ regionCode: string; venueName: string }>(null, 'select public.get_meeting($1)', [meeting]);
    expect(detail).toMatchObject({ regionCode: 'wolpyeong_galma', venueName: '월평 예시 카페' });
    const byRegion = await db.rpc<{ items: Array<{ id: string }> }>(null, `select public.list_public_meetings(p_region => 'wolpyeong_galma')`);
    expect(byRegion.items.map((item) => item.id)).toEqual([meeting]);
    const byName = await db.rpc<{ items: Array<{ id: string }> }>(null, `select public.list_public_meetings(p_q => '월평·갈마')`);
    expect(byName.items.map((item) => item.id)).toEqual([meeting]);
    const venues = await db.rpc<Array<{ id: string }>>(null, `select public.list_public_venues(p_region => 'wolpyeong_galma')`);
    expect(venues.map((item) => item.id)).toEqual([venue]);

    // 권역이 다르면(새 권역끼리도) 기존 규칙대로 거부
    await expectRpcError(createMeetingRpc(db, host, { region_code: 'doan', venue_id: venue }), 'VALIDATION_FAILED', 'venue_id');
  });

  it('새 권역 4개 모두 모임 생성·선호 권역 저장이 된다', async () => {
    const host = await db.createUser();
    for (const code of NEW_CODES) {
      const id = await createMeetingRpc(db, host, { region_code: code, title: `${code} 모임` });
      expect(await db.asOwner((q) => q.value('select region_code from public.meetings where id = $1', [id]))).toBe(code);
      await db.rpc(host, 'select public.update_my_profile($1::jsonb)', [JSON.stringify({ region_code: code })]);
      expect(await db.rpc<{ regionCode: string }>(host, 'select public.get_my_profile()')).toMatchObject({ regionCode: code });
    }
  });

  it('공개·관리자 공간 목록은 권역 정렬값 순서(월평·갈마는 둔산·탄방과 궁동·봉명 사이)', async () => {
    const admin = await db.createUser({ admin: true });
    await insertVenue('그 외 공간', 'etc_daejeon');
    await insertVenue('송촌 공간', 'songchon_jungni');
    await insertVenue('궁동 공간', 'gung_bongmyeong');
    await insertVenue('월평 공간', 'wolpyeong_galma');
    await insertVenue('둔산 공간', 'dunsan_tanbang');
    await insertVenue('도안 공간', 'doan');
    const expected = ['둔산 공간', '월평 공간', '궁동 공간', '도안 공간', '송촌 공간', '그 외 공간'];
    const publicList = await db.rpc<Array<{ name: string }>>(null, 'select public.list_public_venues()');
    expect(publicList.map((venue) => venue.name)).toEqual(expected);
    const adminList = await db.rpc<Array<{ name: string }>>(admin, 'select public.admin_list_venues()');
    expect(adminList.map((venue) => venue.name)).toEqual(expected);
  });
});
