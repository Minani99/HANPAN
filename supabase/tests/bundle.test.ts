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
/** 개발 프로젝트에 이미 적용된 마지막 마이그레이션(2026-11-26 기준) */
const APPLIED_UNTIL = '20261124000900';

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
      expect(result.rows[0]).toEqual({ regions: 6, categories: 6, relaxed: false, blocked: true, reviews: true });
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

  it('--after 인자 검증: 형식이 틀리면 실패, 이후 파일이 없으면 실패', () => {
    const bad = runBundle(['--after', '2026-11-24']);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain('14자리');
    const none = runBundle(['--after', '99991231235959', join(tempDir, 'none.sql')]);
    expect(none.status).toBe(1);
    expect(none.stderr).toContain('이후의 마이그레이션 파일이 없습니다');
  });
});
