import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyOpenGraphOrigin, describeSiteOriginSkip, escapeHtmlAttribute, parseSiteOrigin } from './lib/open-graph.mjs';
import {
  ASSET_LINKS_PATH,
  ASSET_LINKS_RELATION,
  MAX_TWA_FINGERPRINTS,
  TwaConfigError,
  buildAssetLinks,
  parseTwaConfig,
  renderAssetLinks,
  validateAssetLinks,
} from './lib/twa.mjs';

/** 베타·앱 출시 준비(링크 미리보기 주소, 안드로이드 앱 연결 파일)의 순수 함수. 절차: docs/APP_RELEASE.md */

const INDEX_HTML = readFileSync(join(import.meta.dirname, '..', 'index.html'), 'utf8');
/** 예시 지문(실제 서명 키 지문이 아니다): 00:01:…:1F */
const FINGERPRINT = Array.from({ length: 32 }, (_, index) => index.toString(16).padStart(2, '0').toUpperCase()).join(':');
const FINGERPRINT_2 = FINGERPRINT.replace(/^00/, 'FF');

describe('parseSiteOrigin (VITE_SITE_URL → og:image·og:url origin)', () => {
  it('https origin만 쓴다(끝의 / 하나·앞뒤 공백·대문자 호스트 정리)', () => {
    expect(parseSiteOrigin(' https://Hanpan-Site.example/ ')).toEqual({ origin: 'https://hanpan-site.example', reason: null });
    expect(parseSiteOrigin('https://hanpan-site.example:8443')).toEqual({ origin: 'https://hanpan-site.example:8443', reason: null });
  });

  it('쓸 수 없으면 이유와 함께 null — 빌드는 멈추지 않는다', () => {
    expect(parseSiteOrigin(undefined)).toEqual({ origin: null, reason: 'unset' });
    expect(parseSiteOrigin('  ')).toEqual({ origin: null, reason: 'unset' });
    expect(parseSiteOrigin('http://localhost:5173')).toEqual({ origin: null, reason: 'not_https' });
    expect(parseSiteOrigin('javascript:alert(1)')).toEqual({ origin: null, reason: 'not_https' });
    expect(parseSiteOrigin('https://hanpan-site.example/app')).toEqual({ origin: null, reason: 'has_path' });
    expect(parseSiteOrigin('https://hanpan-site.example/?a=1')).toEqual({ origin: null, reason: 'has_path' });
    expect(parseSiteOrigin('https://hanpan-site.example/#x')).toEqual({ origin: null, reason: 'has_path' });
    for (const bad of ['hanpan-site.example', 'https://user:pass@hanpan-site.example', 'https://a b.example', 'https://x.example/"><script>', 'https://x.exa\nmple']) {
      expect(parseSiteOrigin(bad).origin, bad).toBeNull();
    }
    expect(parseSiteOrigin('https://x.example/"><script>').reason).toBe('format');
  });

  it('건너뛸 때의 빌드 로그 한 줄에는 입력값이 없다', () => {
    for (const reason of ['unset', 'not_https', 'has_path', 'format'] as const) {
      const line = describeSiteOriginSkip(reason);
      expect(line.startsWith('[og] VITE_SITE_URL')).toBe(true);
      expect(line).not.toContain('\n');
      expect(line).toContain('상대 주소');
    }
  });
});

describe('applyOpenGraphOrigin (index.html og:image → 절대 주소, og:url 추가)', () => {
  it('index.html의 og:image(상대 주소 ?v=N)를 origin 기준으로 바꾸고 바로 위에 og:url을 넣는다 — 다른 줄은 그대로', () => {
    const relative = /<meta property="og:image" content="([^"]*)" \/>/.exec(INDEX_HTML)?.[1] ?? '';
    expect(relative).toMatch(/^\/og-image\.png\?v=\d+$/);
    const html = applyOpenGraphOrigin(INDEX_HTML, 'https://hanpan-site.example');
    expect(html).toContain(
      `    <meta property="og:url" content="https://hanpan-site.example/" />\n    <meta property="og:image" content="https://hanpan-site.example${relative}" />\n`,
    );
    expect(html.match(/<meta property="og:url"/g)).toHaveLength(1);
    expect(html.replace(/ {4}<meta property="og:url"[^\n]*\n/, '').replace(`https://hanpan-site.example${relative}`, relative)).toBe(INDEX_HTML);
  });

  it('속성 값은 이스케이프한다', () => {
    expect(escapeHtmlAttribute(`a&b<c>d"e'f`)).toBe('a&amp;b&lt;c&gt;d&quot;e&#39;f');
    const html = applyOpenGraphOrigin('<meta property="og:image" content="/og-image.png?v=1&x=&quot;" />', 'https://x.example');
    expect(html).toContain('content="https://x.example/og-image.png?v=1&amp;x=&amp;quot;"');
    expect(html).not.toMatch(/content="[^"]*[<>'][^"]*"/);
  });

  it('og:image가 없거나 상대 주소가 아니거나 og:url이 이미 있으면 예외(index.html을 고치다 조용히 빠지지 않게)', () => {
    expect(() => applyOpenGraphOrigin('<head></head>', 'https://x.example')).toThrow(/og:image/);
    expect(() => applyOpenGraphOrigin('<meta property="og:image" content="https://y.example/a.png" />', 'https://x.example')).toThrow(/상대 주소/);
    expect(() => applyOpenGraphOrigin('<meta property="og:image" content="//y.example/a.png" />', 'https://x.example')).toThrow(/상대 주소/);
    expect(() =>
      applyOpenGraphOrigin('<meta property="og:url" content="https://x.example/" />\n<meta property="og:image" content="/a.png" />', 'https://x.example'),
    ).toThrow(/og:url/);
  });
});

describe('parseTwaConfig (TWA_PACKAGE_NAME·TWA_SHA256_FINGERPRINTS)', () => {
  function reasonOf(env: Record<string, string>): string | null {
    try {
      parseTwaConfig(env);
      return null;
    } catch (error) {
      expect(error).toBeInstanceOf(TwaConfigError);
      return (error as TwaConfigError).reason;
    }
  }

  it('둘 다 비면 null(파일 없음)', () => {
    expect(parseTwaConfig({})).toBeNull();
    expect(parseTwaConfig({ TWA_PACKAGE_NAME: ' ', TWA_SHA256_FINGERPRINTS: '' })).toBeNull();
  });

  it('패키지 이름 + 지문(쉼표로 여러 개, 앞뒤 공백·소문자 정리, 중복 제거)', () => {
    expect(
      parseTwaConfig({
        TWA_PACKAGE_NAME: ' com.example.hanpan ',
        TWA_SHA256_FINGERPRINTS: ` ${FINGERPRINT.toLowerCase()} , ${FINGERPRINT_2},${FINGERPRINT} `,
      }),
    ).toEqual({ packageName: 'com.example.hanpan', fingerprints: [FINGERPRINT, FINGERPRINT_2] });
    expect(parseTwaConfig({ TWA_PACKAGE_NAME: 'kr.co.Example_1.app2', TWA_SHA256_FINGERPRINTS: FINGERPRINT })?.packageName).toBe('kr.co.Example_1.app2');
  });

  it('하나만 있으면 partial(빌드 실패)', () => {
    expect(reasonOf({ TWA_PACKAGE_NAME: 'com.example.hanpan' })).toBe('partial');
    expect(reasonOf({ TWA_SHA256_FINGERPRINTS: FINGERPRINT })).toBe('partial');
  });

  it('패키지 이름 형식 오류', () => {
    for (const bad of ['hanpan', 'com.', '.com.example', 'com..example', '1com.example', 'com.1example', 'com.example-app', 'com.example app', 'com/example', `com.${'a'.repeat(260)}`]) {
      expect(reasonOf({ TWA_PACKAGE_NAME: bad, TWA_SHA256_FINGERPRINTS: FINGERPRINT }), bad).toBe('package_name');
    }
  });

  it('지문 형식 오류: 31·33바이트, 콜론 없음, 16진수 아님, 빈 항목(끝의 쉼표), SHA-1 길이', () => {
    for (const bad of [
      FINGERPRINT.slice(0, -3),
      `${FINGERPRINT}:20`,
      FINGERPRINT.replace(/:/g, ''),
      FINGERPRINT.replace(/^00/, 'GG'),
      `${FINGERPRINT},`,
      FINGERPRINT.split(':').slice(0, 20).join(':'),
      `${FINGERPRINT}\n${FINGERPRINT_2}`,
    ]) {
      expect(reasonOf({ TWA_PACKAGE_NAME: 'com.example.hanpan', TWA_SHA256_FINGERPRINTS: bad }), bad).toBe('fingerprint');
    }
  });

  it(`지문은 ${MAX_TWA_FINGERPRINTS}개까지`, () => {
    const many = Array.from({ length: MAX_TWA_FINGERPRINTS + 1 }, (_, index) => FINGERPRINT.replace(/^00/, index.toString(16).padStart(2, '0').toUpperCase()));
    expect(reasonOf({ TWA_PACKAGE_NAME: 'com.example.hanpan', TWA_SHA256_FINGERPRINTS: many.join(',') })).toBe('too_many');
    expect(parseTwaConfig({ TWA_PACKAGE_NAME: 'com.example.hanpan', TWA_SHA256_FINGERPRINTS: many.slice(1).join(',') })?.fingerprints).toHaveLength(MAX_TWA_FINGERPRINTS);
  });

  it('오류 메시지에 입력값을 넣지 않는다', () => {
    const secretish = 'com.secret_value_123';
    for (const env of [
      { TWA_PACKAGE_NAME: `${secretish}-x`, TWA_SHA256_FINGERPRINTS: FINGERPRINT },
      { TWA_PACKAGE_NAME: secretish, TWA_SHA256_FINGERPRINTS: 'AB:CD:secret' },
      { TWA_PACKAGE_NAME: secretish },
    ]) {
      try {
        parseTwaConfig(env);
        expect.unreachable();
      } catch (error) {
        expect((error as Error).message).not.toContain('secret');
        expect((error as Error).message).not.toContain(FINGERPRINT);
      }
    }
  });
});

describe('assetlinks.json 만들기·점검', () => {
  const config = { packageName: 'com.example.hanpan', fingerprints: [FINGERPRINT, FINGERPRINT_2] };

  it('경로와 문장 구조(delegate_permission/common.handle_all_urls, android_app)', () => {
    expect(ASSET_LINKS_PATH).toBe('.well-known/assetlinks.json');
    expect(buildAssetLinks(config)).toEqual([
      {
        relation: [ASSET_LINKS_RELATION],
        target: { namespace: 'android_app', package_name: 'com.example.hanpan', sha256_cert_fingerprints: [FINGERPRINT, FINGERPRINT_2] },
      },
    ]);
    expect(ASSET_LINKS_RELATION).toBe('delegate_permission/common.handle_all_urls');
    const text = renderAssetLinks(config);
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(buildAssetLinks(config));
    expect(validateAssetLinks(JSON.parse(text))).toEqual([]);
  });

  it('validateAssetLinks: 구조가 틀리면 문제 목록', () => {
    expect(validateAssetLinks({})).toHaveLength(1);
    expect(validateAssetLinks([])).toHaveLength(1);
    const [statement] = buildAssetLinks(config);
    expect(validateAssetLinks([{ ...statement, relation: ['delegate_permission/common.get_login_creds'] }])).toEqual([
      expect.stringContaining('relation'),
    ]);
    expect(validateAssetLinks([{ ...statement, target: { ...statement!.target, namespace: 'web' } }])).toEqual([expect.stringContaining('namespace')]);
    expect(validateAssetLinks([{ ...statement, target: { ...statement!.target, package_name: 'bad' } }])).toEqual([expect.stringContaining('package_name')]);
    expect(validateAssetLinks([{ ...statement, target: { ...statement!.target, sha256_cert_fingerprints: [] } }])).toEqual([
      expect.stringContaining('sha256_cert_fingerprints'),
    ]);
    expect(validateAssetLinks([{ ...statement, target: { ...statement!.target, sha256_cert_fingerprints: [FINGERPRINT.toLowerCase()] } }])).toEqual([
      expect.stringContaining('sha256_cert_fingerprints'),
    ]);
  });
});
