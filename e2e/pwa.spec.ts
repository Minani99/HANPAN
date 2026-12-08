import { expect, test, type Page } from '@playwright/test';

/**
 * 홈 화면 앱(PWA): `npm run test:pwa` (test:csp에도 포함 — playwright.csp.config.ts의 pwa 프로젝트).
 * mock 빌드 미리보기(빌드 결과 + _headers)에서 서비스 워커를 허용해 확인한다. 규칙은 public/sw.js, 등록은 src/lib/pwa.ts.
 */

/** public/sw.js의 VERSION으로 만든 캐시 이름, 아이콘 주소의 버전(?v=N — manifest·index.html·sw.js가 같아야 한다) */
const OFFLINE_CACHE = 'hanpan-v2-offline';
const STATIC_CACHE = 'hanpan-v2-static';
const ICON_VERSION = '?v=2';

/** PNG 헤더(IHDR)의 픽셀 크기 */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** CSP 위반 콘솔 메시지(매니페스트·워커가 default-src 'none'에 막히면 여기 잡힌다) */
function watchCspConsole(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Refused to|Content Security Policy/i.test(message.text())) violations.push(message.text());
  });
  return violations;
}

test.describe('홈 화면 앱(PWA)', () => {
  test('매니페스트 링크·필수 값, 아이콘 4개가 200이고 실제 픽셀 크기가 맞다', async ({ page, request }) => {
    const violations = watchCspConsole(page);
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', `/icons/apple-touch-icon.png${ICON_VERSION}`);
    await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute('content', 'default');

    const response = await request.get('/manifest.webmanifest');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/manifest+json');
    const manifest = (await response.json()) as Record<string, unknown> & { icons: Array<Record<string, string>> };
    expect(manifest).toMatchObject({
      id: '/',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      lang: 'ko',
      dir: 'ltr',
      name: 'HANPAN. — 대전 보드게임 모임',
      short_name: 'HANPAN',
      description: await page.locator('meta[name="description"]').getAttribute('content'),
      background_color: '#ffffff',
      theme_color: '#ffffff',
      categories: ['social', 'entertainment'],
    });
    expect(manifest).not.toHaveProperty('orientation');
    expect(manifest.icons.map(({ src, sizes, purpose }) => `${src} ${sizes} ${purpose}`)).toEqual([
      `/icons/icon-192.png${ICON_VERSION} 192x192 any`,
      `/icons/icon-512.png${ICON_VERSION} 512x512 any`,
      `/icons/icon-maskable-512.png${ICON_VERSION} 512x512 maskable`,
    ]);
    // 바로가기(앱 아이콘을 길게 눌렀을 때): 모임 만들기·내 모임 — 아이콘은 위 192 아이콘을 같은 주소로 다시 쓴다(미리 받는 파일 그대로)
    const shortcuts = manifest.shortcuts as Array<{ name: string; url: string; icons: Array<{ src: string }> }>;
    expect(shortcuts.map(({ name, url }) => `${name} ${url}`)).toEqual(['모임 만들기 /meetings/new', '내 모임 /my/meetings']);
    for (const shortcut of shortcuts) expect(shortcut.icons.map(({ src }) => src)).toEqual([`/icons/icon-192.png${ICON_VERSION}`]);

    for (const [src, size] of [
      [`/icons/icon-192.png${ICON_VERSION}`, 192],
      [`/icons/icon-512.png${ICON_VERSION}`, 512],
      [`/icons/icon-maskable-512.png${ICON_VERSION}`, 512],
      [`/icons/apple-touch-icon.png${ICON_VERSION}`, 180],
    ] as const) {
      const icon = await request.get(src);
      expect(icon.status(), src).toBe(200);
      // ?v=N은 주소에만 붙는다 — 경로 규칙(/icons/* 7일 캐시)은 그대로 적용된다
      expect(icon.headers()['cache-control'], src).toBe('public, max-age=604800');
      expect(pngSize(await icon.body()), src).toEqual({ width: size, height: size });
    }
    expect(violations).toEqual([]);
  });

  test('링크 미리보기(Open Graph): 메타 태그가 있고 그림이 1200×630 PNG·일주일 캐시(미리보기 빌드는 VITE_SITE_URL을 비워 상대 주소)', async ({ page, request }) => {
    await page.goto('/');
    const meta = async (selector: string) => page.locator(selector).getAttribute('content');
    expect(await meta('meta[property="og:type"]')).toBe('website');
    expect(await meta('meta[property="og:title"]')).toBe(await page.title());
    expect(await meta('meta[property="og:description"]')).toBe(await meta('meta[name="description"]'));
    expect(await meta('meta[property="og:locale"]')).toBe('ko_KR');
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(await meta('meta[property="og:image:width"]')).toBe('1200');
    expect(await meta('meta[property="og:image:height"]')).toBe('630');
    const ogImage = (await meta('meta[property="og:image"]')) ?? '';
    expect(ogImage).toMatch(/^\/og-image\.png\?v=\d+$/);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);

    const image = await request.get(ogImage);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toContain('image/png');
    expect(image.headers()['cache-control']).toBe('public, max-age=604800');
    expect(pngSize(await image.body())).toEqual({ width: 1200, height: 630 });
    // 안드로이드 앱 연결 파일은 TWA_* env가 있는 빌드에만 있다 — 없는 빌드에서 그 주소는 SPA 폴백(HTML)이고 JSON 헤더가 붙지 않는다
    const assetLinks = await request.get('/.well-known/assetlinks.json');
    expect(assetLinks.headers()['content-type'] ?? '').not.toContain('application/json');
  });

  test('서비스 워커가 activated가 되고(예전 버전 캐시는 삭제), HTML은 캐시하지 않으며, 오프라인에서 새로고침하면 오프라인 화면이 나온다', async ({ page, context, request }) => {
    const violations = watchCspConsole(page);
    expect((await request.get('/sw.js')).headers()['cache-control']).toBe('no-cache');

    // 예전 버전(v1) 캐시가 남아 있던 기기: 앱을 띄우지 않는 같은 출처 파일에서 만들어 둔다 → 새 워커의 activate가 지워야 한다
    await page.goto('/favicon.svg');
    await page.evaluate(async () => {
      await (await caches.open('hanpan-v1-static')).put('/assets/old-build.js', new Response('old'));
      await caches.open('hanpan-v1-offline');
    });

    await page.goto('/');
    await expect(page.getByTestId('meeting-row').first()).toBeVisible();
    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, script: ready.active?.scriptURL ?? null };
    });
    expect(new URL(registration.scope).pathname).toBe('/');
    expect(new URL(registration.script ?? 'about:blank').pathname).toBe('/sw.js');
    // clients.claim()으로 이 페이지도 워커의 제어를 받는다
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state ?? null)).toBe('activated');

    // 워커가 제어하는 상태에서 한 번 더 열어 /assets/를 캐시에 담는다
    await page.reload();
    await expect(page.getByTestId('meeting-row').first()).toBeVisible();
    const cached = await page.evaluate(async () => {
      const result: Record<string, string[]> = {};
      for (const name of await caches.keys()) {
        result[name] = (await (await caches.open(name)).keys()).map((request) => request.url);
      }
      return result;
    });
    expect(Object.keys(cached).sort(), '예전 버전(v1) 캐시는 지워지고 현재 버전 캐시만 남는다').toEqual([OFFLINE_CACHE, STATIC_CACHE]);
    const urls = Object.values(cached).flat();
    const origin = new URL(page.url()).origin;
    expect(urls.every((url) => url.startsWith(origin)), '다른 출처(글꼴 CDN 등)는 캐시하지 않는다').toBe(true);
    const htmlUrls = urls.filter((url) => new URL(url).pathname === '/' || url.endsWith('.html'));
    expect(htmlUrls, '페이지 HTML은 캐시하지 않는다(오프라인 화면만)').toEqual([`${origin}/offline.html`]);
    expect(cached[STATIC_CACHE]?.some((url) => new URL(url).pathname.startsWith('/assets/'))).toBe(true);
    expect(cached[STATIC_CACHE]?.every((url) => new URL(url).pathname.startsWith('/assets/'))).toBe(true);
    // 미리 받은 아이콘은 버전이 붙은 주소(manifest·index.html과 같은 주소)
    const icons = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
    expect(cached[OFFLINE_CACHE]).toEqual(expect.arrayContaining(icons.map((name) => `${origin}/icons/${name}${ICON_VERSION}`)));
    // 배포 뒤 없어진 예전 해시 파일: Pages처럼 SPA 폴백 HTML(200)이 와도 /assets/ 키로 저장하지 않는다
    const stale = await page.evaluate(async (cacheName) => {
      const response = await fetch('/assets/old-build-0000.js');
      const kept = await (await caches.open(cacheName)).match('/assets/old-build-0000.js');
      return { status: response.status, type: response.headers.get('content-type') ?? '', kept: kept !== undefined };
    }, STATIC_CACHE);
    expect(stale).toMatchObject({ status: 200, kept: false });
    expect(stale.type).toContain('text/html');

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: '인터넷에 연결되어 있지 않아요' })).toBeVisible();
    await expect(page.getByText('연결을 확인한 뒤 다시 시도해 주세요.')).toBeVisible();
    const retry = page.getByRole('link', { name: '다시 시도' });
    await expect(retry).toHaveAttribute('href', '/');
    // 미리 받아 둔 offline.css가 적용된다(인라인 style 없이 — CSP)
    expect(await retry.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(25, 27, 30)');

    await context.setOffline(false);
    await retry.click();
    await expect(page.getByTestId('meeting-row').first()).toBeVisible();
    expect(violations).toEqual([]);
  });
});
