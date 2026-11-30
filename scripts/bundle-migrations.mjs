#!/usr/bin/env node
/**
 * supabase/migrations/*.sql을 파일명 순서로 이어 붙여 한 파일로 만든다(Supabase CLI 없이 SQL Editor에 붙여 넣기용).
 *
 *   npm run db:bundle                                  → supabase/.bundle/all-migrations.sql (Git 제외)
 *   npm run db:bundle -- --after 20261124000900        → supabase/.bundle/migrations-after-20261124000900.sql
 *                                                        (그 타임스탬프보다 뒤의 파일만 — 이미 적용한 프로젝트용)
 *   node scripts/bundle-migrations.mjs [--after <14자리>] [<출력 경로>]
 *
 * - 개발용 seed(supabase/seed.sql)는 넣지 않는다. 마이그레이션 파일에 seed 마커가 있으면 실패한다.
 * - 파일 이름 형식(YYYYMMDDHHMMSS_name.sql)이 아닌 파일은 건너뛴다(테스트 하네스와 같은 규칙).
 * - 이미 적용한 마이그레이션을 다시 실행하면 실패할 수 있다(create table 등). 처음 설정하는 빈 프로젝트에만 통째로 쓰고,
 *   이후에는 --after로 새로 추가된 파일만 묶는다(docs/DEPLOYMENT.md §3.2).
 * - --after 묶음은 begin; … commit;으로 감싼다: 중간에 실패하면 전부 되돌아간다(새 마이그레이션들을 한 트랜잭션으로
 *   적용해도 성공하는지는 supabase/tests/bundle.test.ts가 확인한다).
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');
const migrationsDir = join(projectRoot, 'supabase', 'migrations');

const MIGRATION_NAME = /^\d{14}_[a-z0-9_]+\.sql$/;
const TIMESTAMP = /^\d{14}$/;
const SEED_MARKER = 'HANPAN_DEV_SEED_MARKER';

function fail(message) {
  console.error(`[db:bundle] ${message}`);
  process.exit(1);
}

/** 인자: [--after <ts> | --after=<ts>] [출력 경로] */
function parseArgs(argv) {
  let after = null;
  let output = null;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--after') {
      after = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--after=')) {
      after = arg.slice('--after='.length);
    } else if (arg.startsWith('--')) {
      fail(`알 수 없는 옵션입니다: ${arg} (사용법: npm run db:bundle -- --after 20261124000900)`);
    } else if (output === null) {
      output = arg;
    } else {
      fail(`출력 경로는 하나만 줄 수 있습니다: ${arg}`);
    }
  }
  if (after !== null && !TIMESTAMP.test(after)) {
    fail(`--after에는 마이그레이션 파일 이름 앞의 14자리 타임스탬프를 주세요(예: 20261124000900). 받은 값: '${after}'`);
  }
  return { after, output };
}

const { after, output } = parseArgs(process.argv.slice(2));
const defaultName = after ? `migrations-after-${after}.sql` : 'all-migrations.sql';
const outputFile = resolve(projectRoot, output ?? join('supabase', '.bundle', defaultName));

const allFiles = readdirSync(migrationsDir)
  .filter((name) => MIGRATION_NAME.test(name))
  .sort();

if (allFiles.length === 0) {
  fail(`마이그레이션 파일이 없습니다: ${relative(projectRoot, migrationsDir)}`);
}

const files = after ? allFiles.filter((name) => name.slice(0, 14) > after) : allFiles;
if (after && !allFiles.some((name) => name.slice(0, 14) === after)) {
  console.warn(`[db:bundle] 주의: ${after}로 시작하는 마이그레이션 파일이 없습니다. 타임스탬프를 다시 확인해 주세요.`);
}
if (files.length === 0) {
  fail(`${after} 이후의 마이그레이션 파일이 없습니다(이미 모두 적용된 상태일 수 있어요).`);
}

const parts = after
  ? [
      '-- HANPAN 마이그레이션 묶음 — 추가분 (scripts/bundle-migrations.mjs가 생성 — 직접 고치지 말 것)',
      `-- ${after} 이후 파일만 들어 있다. 마이그레이션 ${allFiles.filter((name) => name.slice(0, 14) <= after).length}개를 이미 적용한 프로젝트의 SQL Editor에서 한 번 실행한다.`,
      '-- 한 트랜잭션(begin … commit)으로 실행한다: 중간에 실패하면 전부 되돌아간다. 개발용 seed는 들어 있지 않다.',
      `-- 포함 파일(순서대로): ${files.join(', ')}`,
      '',
      'begin;',
      '',
    ]
  : [
      '-- HANPAN 마이그레이션 묶음 (scripts/bundle-migrations.mjs가 생성 — 직접 고치지 말 것)',
      '-- 빈 Supabase 프로젝트의 SQL Editor에서 한 번에 실행한다. 개발용 seed는 들어 있지 않다.',
      `-- 포함 파일(순서대로): ${files.join(', ')}`,
      '',
    ];

for (const name of files) {
  const sql = readFileSync(join(migrationsDir, name), 'utf8');
  if (sql.includes(SEED_MARKER)) {
    fail(`실패: ${name}에 개발용 seed 마커가 있습니다. seed는 마이그레이션에 넣지 않습니다.`);
  }
  parts.push(`-- ===========================================================================`);
  parts.push(`-- ${name}`);
  parts.push(`-- ===========================================================================`);
  parts.push(sql.trimEnd());
  parts.push('');
}
if (after) {
  parts.push('commit;');
}

mkdirSync(dirname(outputFile), { recursive: true });
writeFileSync(outputFile, `${parts.join('\n')}\n`, 'utf8');
console.log(`[db:bundle] ${files.length}개 파일${after ? ` (${after} 이후)` : ''} → ${relative(projectRoot, outputFile)}`);
for (const name of files) console.log(`  - ${name}`);
