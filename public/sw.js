/*
 * HANPAN 서비스 워커 — 홈 화면 앱(PWA)용. 의존성 없이 직접 작성했다(README "PWA(홈 화면 설치)").
 * 등록: src/lib/pwa.ts(운영 빌드에서만). 응답 헤더: /sw.js는 Cache-Control: no-cache(scripts/lib/security-headers.mjs)라
 * 배포하면 브라우저가 바로 새 워커를 받는다. 캐시 내용을 바꾸면 VERSION을 올린다(예전 캐시는 activate 때 지운다).
 * 아이콘을 바꾸면 아이콘 주소의 ?v=N도 manifest.webmanifest·index.html과 같이 올린다(이 워커가 주소 단위로 미리 받아 둔다 — check:dist가 세 곳을 비교).
 *
 * 규칙(같은 출처 GET만 다룬다 — 다른 출처(Supabase·카카오·글꼴 CDN)와 GET이 아닌 요청은 손대지 않고 그대로 통과)
 * - 페이지 이동(navigate): 항상 네트워크. HTML은 캐시에 저장하지 않는다(개인 정보·OAuth ?code= 콜백 보호).
 *   네트워크가 실패할 때만 미리 받아 둔 /offline.html을 보여 준다.
 * - /assets/*(Vite 해시 파일): 캐시 우선. 성공한 같은 출처 응답(200, basic, HTML 아님)만 저장하고 MAX_ASSETS개를 넘으면 오래된 것부터 지운다.
 *   받은 응답이 HTML이면 브라우저 HTTP 캐시를 건너뛰고(cache: 'reload') **한 번만** 다시 받는다 — 배포 직후 SPA 폴백 HTML이
 *   자산 주소로 HTTP 캐시에 남은 브라우저를 풀기 위해서(2026-12-22, docs/SECURITY.md §7). 그래도 HTML이면 그 응답을 그대로 돌려준다.
 * - 그 밖의 같은 출처 파일(/icons/, /manifest.webmanifest, /favicon.svg 등): 네트워크 우선, 실패하면 캐시.
 *   저장은 install 때 미리 받은 PRECACHE_URLS만 한다.
 */
// v3(2026-12-22): 자산 이름 세대 변경(assets/g2-…)으로 쓸모없어진 예전 이름 자산 캐시를 지운다, /assets/* HTML 응답 재시도
// v2(2026-12-04): 앱 아이콘 "H + 포인트 점"으로 교체
const VERSION = 'hanpan-v3';
const OFFLINE_CACHE = `${VERSION}-offline`;
const STATIC_CACHE = `${VERSION}-static`;
const MAX_ASSETS = 80;
const OFFLINE_URL = '/offline.html';
const PRECACHE_URLS = [
  OFFLINE_URL,
  '/offline.css',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/icons/icon-192.png?v=2',
  '/icons/icon-512.png?v=2',
  '/icons/icon-maskable-512.png?v=2',
  '/icons/apple-touch-icon.png?v=2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      // HTTP 캐시를 거치지 않고 새로 받는다(배포 직후 예전 파일이 섞이지 않게)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([OFFLINE_CACHE, STATIC_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkOrOffline(request));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});

/** 페이지 이동: 네트워크 응답을 그대로(저장하지 않음). 실패하면 오프라인 화면 */
async function networkOrOffline(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE });
    // 리디렉션을 거친 응답(예: 호스팅의 .html 생략 주소 이동)은 페이지 이동 응답으로 쓸 수 없어 본문·헤더만 옮겨 담는다
    if (!offline) return Response.error();
    return new Response(offline.body, { status: offline.status, statusText: offline.statusText, headers: offline.headers });
  }
}

/**
 * /assets/*: 캐시 우선, 없으면 받아서 저장(성공한 같은 출처 응답만), 개수 상한을 넘으면 오래된 것부터 지운다.
 * HTML 응답은 저장하지 않는다 — Cloudflare Pages는 SPA 폴백이라 배포 뒤 없어진 예전 해시 파일에도 index.html을 200으로
 * 돌려준다. 그 HTML이 /assets/xxx.js 키로 캐시에 남지 않게 한다(응답은 그대로 돌려준다).
 * HTML이 왔으면 HTTP 캐시를 건너뛰고 한 번만 다시 받는다: 배포가 엣지에 퍼지는 동안 받은 폴백 HTML이 브라우저 HTTP 캐시에
 * 남아 있을 수 있다(예전 /assets/* 규칙은 1년·immutable). 다시 받은 응답은 HTTP 캐시의 잘못된 사본도 덮는다.
 * 정말 없는 파일(오래 열어 둔 탭이 부르는 지난 배포의 청크)이면 다시 받아도 HTML이라 요청이 한 번 더 나갈 뿐이다.
 */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  let response = await fetch(request);
  if (isHtmlResponse(response)) {
    try {
      const retried = await fetch(new Request(request, { cache: 'reload' }));
      if (!isHtmlResponse(retried)) response = retried;
    } catch {
      // 다시 받기 실패(네트워크 오류 등): 처음 응답을 그대로 돌려준다
    }
  }
  if (response.status === 200 && response.type === 'basic' && !isHtmlResponse(response)) {
    try {
      await cache.put(request, response.clone());
      const keys = await cache.keys(); // 넣은 순서
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)));
    } catch {
      // 저장 공간 부족 등 — 캐시에 못 넣어도 응답은 그대로 준다
    }
  }
  return response;
}

function isHtmlResponse(response) {
  return (response.headers.get('Content-Type') ?? '').includes('text/html');
}

/** 그 밖의 같은 출처 파일: 네트워크 우선, 실패하면 install 때 받아 둔 사본 */
async function networkFirst(request) {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(request, { cacheName: OFFLINE_CACHE })) ?? Response.error();
  }
}
