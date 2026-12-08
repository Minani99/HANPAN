import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_COMMIT, APP_VERSION, APP_VERSION_LABEL, formatAppVersion } from './appInfo';

describe('lib/appInfo (앱 버전 표시)', () => {
  it('0.x 버전은 "베타"를 붙이고, 1.0.0부터는 붙이지 않는다', () => {
    expect(formatAppVersion('0.9.0', 'abc1234')).toBe('HANPAN 베타 0.9.0 · 빌드 abc1234');
    expect(formatAppVersion('1.0.0', 'abc1234')).toBe('HANPAN 1.0.0 · 빌드 abc1234');
  });

  it('버전은 package.json의 version, 단위 테스트의 빌드 값은 local(vite.config.ts define)', () => {
    const packageJson = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(packageJson.version);
    expect(APP_COMMIT).toBe('local');
    expect(APP_VERSION_LABEL).toBe(formatAppVersion(packageJson.version, 'local'));
  });
});
