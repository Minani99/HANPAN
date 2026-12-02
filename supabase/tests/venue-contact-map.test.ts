/**
 * 마이그레이션 11(공간 대표 전화·좌표·지도 서비스 장소 링크) — docs/DB_SCHEMA.md §2.3·§9.17·§9.18, docs/SECURITY.md §6.
 * - check 제약: 전화 형식(숫자·하이픈, 숫자 9~12자리), 좌표 쌍·대한민국 범위, 지도 링크 허용 접두사 — 프론트 검증과 같은 결과
 * - 쓰기 보정 트리거: 새 텍스트 컬럼 앞뒤 공백 제거·빈 값 null(insert·update)
 * - 감사 로그: 바뀐 필드 이름만(값 없음)
 * - venue_to_json 새 키(get_venue·list_public_venues·admin_list_venues), 비공개 공간은 여전히 숨김
 * - 교체한 두 함수 = 원본 + '(마이그레이션 11)' 표시 줄, 권한 유지
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { normalizeVenuePhone, venueCoordinates } from '../../src/domain/venues';
import { safeKakaoPlaceUrl, safeNaverPlaceUrl } from '../../src/lib/externalUrl';
import { MIGRATIONS_DIR, createTestDb, expectSqlState, type TestDb } from './harness';

let db: TestDb;
beforeEach(async () => {
  db = await createTestDb();
});
afterEach(async () => {
  await db.close();
});

type VenueColumns = Partial<{
  phone: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  naver_place_url: string | null;
  kakao_place_url: string | null;
  is_public: boolean;
  name: string;
}>;

/** 소유자(SQL Editor와 같은 경로)로 공간 한 건 — 트리거·check 제약은 그대로 적용된다 */
function insertVenue(values: VenueColumns = {}): Promise<string> {
  return db.asOwner((q) =>
    q.value<string>(
      `insert into public.venues (name, region_code, address, venue_type, is_public, phone, latitude, longitude, naver_place_url, kakao_place_url)
       values ($1, 'dunsan_tanbang', '대전 서구 예시로 1 (가상 주소)', 'board_game_cafe', $2, $3, $4::double precision, $5::double precision, $6, $7)
       returning id`,
      [
        values.name ?? '공간',
        values.is_public ?? true,
        values.phone ?? null,
        values.latitude ?? null,
        values.longitude ?? null,
        values.naver_place_url ?? null,
        values.kakao_place_url ?? null,
      ],
    ),
  );
}

/** 넣어 보고 check 제약 위반이면 그 제약 이름, 통과하면 null */
async function violation(values: VenueColumns): Promise<string | null> {
  try {
    await insertVenue(values);
    return null;
  } catch (error) {
    const err = error as { code?: string; message?: string };
    if (err.code !== '23514') throw error;
    return /constraint "([a-z0-9_]+)"/.exec(err.message ?? '')?.[1] ?? 'unknown';
  }
}

describe('venues check 제약 (마이그레이션 11)', () => {
  it('대표 전화: DB와 프론트 normalizeVenuePhone이 같은 결과(숫자로 시작·끝, 하이픈은 숫자 사이 하나씩, 숫자 9~12자리)', async () => {
    const cases = [
      '042-000-0000',
      '0420000000',
      '02-000-0000',
      '010-0000-0000',
      '0507-0000-0000',
      '  042-000-0000  ',
      '02-00-0000',
      '1588-0000',
      '0507-0000-00000',
      '042 000 0000',
      '042--000-0000',
      '-042-000-0000',
      '042-000-0000-',
      '(042)000-0000',
      '+82-42-000-0000',
      '042-000-000O',
      '042.000.0000',
      '０４２-000-0000',
    ];
    for (const phone of cases) {
      const dbOk = (await violation({ phone })) === null;
      expect(dbOk, `DB: ${JSON.stringify(phone)}`).toBe(normalizeVenuePhone(phone) !== null);
    }
    expect(await violation({ phone: '1588-0000' })).toBe('venues_phone_format');
  });

  it('좌표: 둘 다 있거나 둘 다 없음(venues_coordinates_pair), 위도 33~39·경도 124~132(경계 포함), NaN·무한대 거부 — 프론트 venueCoordinates와 같은 결과', async () => {
    expect(await violation({ latitude: 36.35, longitude: null })).toBe('venues_coordinates_pair');
    expect(await violation({ latitude: null, longitude: 127.38 })).toBe('venues_coordinates_pair');
    expect(await violation({ latitude: 40, longitude: 127 })).toBe('venues_latitude_range');
    expect(await violation({ latitude: 36, longitude: 123.9 })).toBe('venues_longitude_range');
    const cases: Array<[number | string, number | string]> = [
      [36.3504, 127.3845],
      [33, 124],
      [39, 132],
      [32.9999, 127],
      [39.0001, 127],
      [36, 123.9999],
      [36, 132.0001],
      ['NaN', 127],
      [36, 'Infinity'],
      ['-Infinity', 127],
    ];
    for (const [latitude, longitude] of cases) {
      const dbOk = (await violation({ latitude, longitude })) === null;
      const frontOk = venueCoordinates({ latitude: Number(latitude), longitude: Number(longitude) }) !== null;
      expect(dbOk, `${latitude},${longitude}`).toBe(frontOk);
    }
  });

  it('지도 링크: 허용 접두사로 시작하는 https만·500자·공백/제어 문자 없음 — 프론트 safeNaverPlaceUrl·safeKakaoPlaceUrl과 같은 결과', async () => {
    const naverCases = [
      'https://map.naver.com/p/entry/place/123',
      'https://m.place.naver.com/place/123/home',
      'https://pcmap.place.naver.com/place/123',
      'https://naver.me/AbCd',
      '  https://naver.me/AbCd  ',
      'https://map.naver.com/@evil.example',
      'https://map.naver.com.evil.example/place/1',
      'https://evil.example/https://map.naver.com/',
      'https://evilnaver.me/x',
      'http://map.naver.com/p/1',
      'https://user@map.naver.com/p/1',
      'https://map.naver.com:8443/p/1',
      'https://MAP.NAVER.COM/p/1',
      'https://map.naver.com',
      'https://map.naver.com/p/ 1',
      'https://map.naver.com/p\t/1',
      'https://place.map.kakao.com/1',
      `https://map.naver.com/${'a'.repeat(478)}`,
      `https://map.naver.com/${'a'.repeat(479)}`,
    ];
    for (const url of naverCases) {
      const dbOk = (await violation({ naver_place_url: url })) === null;
      expect(dbOk, `naver ${JSON.stringify(url.slice(0, 60))}`).toBe(safeNaverPlaceUrl(url) !== null);
    }
    const kakaoCases = [
      'https://place.map.kakao.com/123',
      'https://map.kakao.com/link/to/a,36.3,127.3',
      'https://kko.to/AbCd',
      'https://place.map.kakao.com.evil.example/1',
      'https://kko.to.evil.example/',
      'http://kko.to/a',
      'https://map.naver.com/1',
      'javascript:alert(1)//https://kko.to/',
    ];
    for (const url of kakaoCases) {
      const dbOk = (await violation({ kakao_place_url: url })) === null;
      expect(dbOk, `kakao ${url}`).toBe(safeKakaoPlaceUrl(url) !== null);
    }
    expect(await violation({ naver_place_url: 'https://map.kakao.com/1' })).toBe('venues_naver_place_url_format');
    expect(await violation({ kakao_place_url: 'https://naver.me/1' })).toBe('venues_kakao_place_url_format');
  });
});

describe('쓰기 보정 트리거·감사 로그 (마이그레이션 11)', () => {
  it('새 텍스트 컬럼도 앞뒤 공백 제거, 빈 값은 null(insert·관리자 update)', async () => {
    const id = await insertVenue({ phone: '  042-000-0000 ', naver_place_url: ' https://naver.me/a ', kakao_place_url: '   ' });
    const row = await db.asOwner((q) =>
      q.one<{ phone: string | null; naver_place_url: string | null; kakao_place_url: string | null }>(
        'select phone, naver_place_url, kakao_place_url from public.venues where id = $1',
        [id],
      ),
    );
    expect(row).toEqual({ phone: '042-000-0000', naver_place_url: 'https://naver.me/a', kakao_place_url: null });

    const admin = await db.createUser({ admin: true });
    await db.asUser(admin, (q) =>
      q.query(`update public.venues set phone = '  ', kakao_place_url = ' https://kko.to/b ', naver_place_url = '' where id = $1`, [id]),
    );
    const updated = await db.asOwner((q) =>
      q.one('select phone, naver_place_url, kakao_place_url from public.venues where id = $1', [id]),
    );
    expect(updated).toEqual({ phone: null, naver_place_url: null, kakao_place_url: 'https://kko.to/b' });
  });

  it('일반 사용자는 새 컬럼도 바꿀 수 없다(update 0행 — RLS)', async () => {
    const user = await db.createUser();
    const id = await insertVenue({ phone: '042-000-0000' });
    const rows = await db.asUser(user, (q) => q.query(`update public.venues set phone = '010-0000-0000' where id = $1 returning id`, [id]));
    expect(rows).toEqual([]);
    expect(await db.asOwner((q) => q.value('select phone from public.venues where id = $1', [id]))).toBe('042-000-0000');
  });

  it('감사 로그 meta에는 바뀐 필드 이름만 남고 전화·좌표·링크 값은 남지 않는다', async () => {
    const admin = await db.createUser({ admin: true });
    const id = await insertVenue();
    await db.asUser(admin, (q) =>
      q.query(
        `update public.venues set phone = '042-000-0000', latitude = 36.3504, longitude = 127.3845,
                naver_place_url = 'https://naver.me/hanpanAudit', kakao_place_url = 'https://kko.to/hanpanAudit'
         where id = $1`,
        [id],
      ),
    );
    const logs = await db.asOwner((q) =>
      q.query<{ actor_id: string; action: string; meta: Record<string, unknown> }>(
        `select actor_id, action, meta from public.audit_logs where target_id = $1 order by id`,
        [id],
      ),
    );
    expect(logs.at(-1)).toEqual({
      actor_id: admin,
      action: 'admin.venue_update',
      meta: { fields: ['kakao_place_url', 'latitude', 'longitude', 'naver_place_url', 'phone'], is_public: true },
    });
    const text = JSON.stringify(logs);
    for (const value of ['042-000-0000', '36.3504', '127.3845', 'hanpanAudit']) expect(text).not.toContain(value);
  });
});

describe('공간 응답의 새 키 (venue_to_json)', () => {
  it('get_venue·list_public_venues·admin_list_venues에 phone·latitude·longitude·naverPlaceUrl·kakaoPlaceUrl(좌표는 숫자)', async () => {
    const admin = await db.createUser({ admin: true });
    const user = await db.createUser();
    const id = await insertVenue({
      name: '연락처 공간',
      phone: '042-000-0000',
      latitude: 36.3504,
      longitude: 127.3845,
      naver_place_url: 'https://map.naver.com/p/entry/place/hanpan-db',
      kakao_place_url: 'https://place.map.kakao.com/hanpan-db',
    });
    const empty = await insertVenue({ name: '빈 공간' });
    const expected = {
      phone: '042-000-0000',
      latitude: 36.3504,
      longitude: 127.3845,
      naverPlaceUrl: 'https://map.naver.com/p/entry/place/hanpan-db',
      kakaoPlaceUrl: 'https://place.map.kakao.com/hanpan-db',
    };
    for (const viewer of [null, user, admin]) {
      expect(await db.rpc(viewer, 'select public.get_venue($1)', [id])).toMatchObject(expected);
      const list = await db.rpc<Array<Record<string, unknown>>>(viewer, 'select public.list_public_venues()');
      expect(list.find((venue) => venue.id === id)).toMatchObject(expected);
      expect(list.find((venue) => venue.id === empty)).toMatchObject({
        phone: null,
        latitude: null,
        longitude: null,
        naverPlaceUrl: null,
        kakaoPlaceUrl: null,
      });
    }
    const adminList = await db.rpc<Array<Record<string, unknown>>>(admin, 'select public.admin_list_venues()');
    expect(adminList.find((venue) => venue.id === id)).toMatchObject(expected);
    const venue = await db.rpc<Record<string, unknown>>(null, 'select public.get_venue($1)', [id]);
    expect(typeof venue.latitude).toBe('number');
    expect(typeof venue.longitude).toBe('number');
  });

  it('비공개 공간은 새 키가 있어도 여전히 공개 조회에서 숨는다(관리자 목록에만)', async () => {
    const admin = await db.createUser({ admin: true });
    const user = await db.createUser();
    const hidden = await insertVenue({ name: '비공개 연락처 공간', is_public: false, phone: '042-000-0000', latitude: 36.35, longitude: 127.38 });
    for (const viewer of [null, user, admin]) {
      expect(await db.rpc(viewer, 'select public.get_venue($1)', [hidden])).toBeNull();
      const list = await db.rpc<Array<{ id: string }>>(viewer, 'select public.list_public_venues()');
      expect(list.map((venue) => venue.id)).not.toContain(hidden);
    }
    expect(await db.asAnon((q) => q.query('select phone from public.venues where id = $1', [hidden]))).toEqual([]);
    const adminList = await db.rpc<Array<{ id: string; phone: string | null }>>(admin, 'select public.admin_list_venues()');
    expect(adminList.find((venue) => venue.id === hidden)).toMatchObject({ phone: '042-000-0000' });
  });

  it('잘못된 값은 제약이 막으므로 응답에 나오지 않는다(23514)', async () => {
    await expectSqlState(insertVenue({ latitude: 36.35 }), '23514');
    await expectSqlState(insertVenue({ naver_place_url: 'javascript:alert(1)' }), '23514');
  });
});

describe('교체한 함수 본문 = 원본 + 표시 줄, 권한 유지 (마이그레이션 11)', () => {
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
      .filter((line) => !line.includes('(마이그레이션 11)'))
      .join('\n');

  it.each([
    ['_venues_before_write', '20261124000700_admin_tools.sql', 3],
    ['venue_to_json', '20261124000600_venues_read.sql', 5],
  ])('%s: 마이그레이션 11의 본문에서 표시 줄을 빼면 %s의 원본과 같다(표시 줄 %i개)', (name, original, marked) => {
    const replaced = functionBlock('20261202000100_venue_contact_map.sql', name);
    expect(replaced.split('\n').filter((line) => line.includes('(마이그레이션 11)'))).toHaveLength(marked);
    expect(stripMarked(replaced)).toBe(functionBlock(original, name));
  });

  it('venue_to_json은 anon·authenticated 실행 가능, 트리거 함수는 실행 권한 없음(마이그레이션 6·7과 같다)', async () => {
    const rows = await db.asOwner((q) =>
      q.query<{ fn: string; anon: boolean; auth: boolean; invoker: boolean }>(
        `select p.proname as fn,
                has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
                has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth,
                not p.prosecdef as invoker
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('venue_to_json', '_venues_before_write')
         order by p.proname`,
      ),
    );
    expect(rows).toEqual([
      { fn: '_venues_before_write', anon: false, auth: false, invoker: true },
      { fn: 'venue_to_json', anon: true, auth: true, invoker: true },
    ]);
  });
});
