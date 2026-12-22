import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv, type Logger, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { ASSET_FILE_NAMES } from './scripts/lib/asset-names.mjs';
import { applyOpenGraphOrigin, describeSiteOriginSkip, parseSiteOrigin, type SiteOriginResult } from './scripts/lib/open-graph.mjs';
import { HEADERS_FILE_NAME, headersForPath, parseHeadersFile } from './scripts/lib/security-headers.mjs';
import { ASSET_LINKS_PATH, TwaConfigError, parseTwaConfig, renderAssetLinks, type TwaConfig } from './scripts/lib/twa.mjs';
import {
  checkPublicSupabaseConfig,
  describeKakaoServerKeyEnvNames,
  describeUnsafeSupabaseConfig,
  findKakaoServerKeyEnvNames,
} from './src/data/supabase/keyGuard.ts';
import { FEEDBACK_URL_INVALID_MESSAGE, parseFeedbackUrl } from './src/lib/feedbackUrl.ts';

/**
 * `vite preview` 전용: 빌드 결과의 `_headers`(scripts/write-headers.mjs가 생성)를 Cloudflare Pages처럼 응답에 붙인다.
 * 배포 전에 CSP·보안 헤더를 로컬에서 그대로 확인하기 위한 것이다(`npm run preview`, CSP 스모크 테스트 `npm run test:csp`).
 * 파일이 없으면(vite build만 실행한 경우) 경고하고 헤더 없이 띄운다. 개발 서버(`vite`)에는 적용하지 않는다
 * — 개발 서버는 HMR용 인라인 스크립트를 넣어서 운영 CSP와 맞지 않는다.
 */
function pagesHeadersPreview(): Plugin {
  return {
    name: 'hanpan:pages-headers-preview',
    configurePreviewServer(server) {
      const file = resolve(server.config.root, server.config.build.outDir, HEADERS_FILE_NAME);
      if (!existsSync(file)) {
        server.config.logger.warn(`[headers] ${HEADERS_FILE_NAME}가 없어 보안 헤더 없이 미리보기합니다. npm run build로 다시 빌드하세요.`);
        return;
      }
      const rules = parseHeadersFile(readFileSync(file, 'utf8'));
      server.config.logger.info(`[headers] ${HEADERS_FILE_NAME} 규칙 ${rules.length}개를 응답에 붙입니다(Cloudflare Pages 흉내).`);
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '/', 'http://preview.local').pathname;
        for (const [name, value] of Object.entries(headersForPath(rules, pathname))) res.setHeader(name, value);
        next();
      });
    },
  };
}

/**
 * 운영 빌드 전용: index.html의 og:image를 VITE_SITE_URL(https origin) 기준 절대 주소로 바꾸고 og:url을 넣는다.
 * 카카오톡 등 미리보기 수집기는 절대 주소여야 그림을 가져온다. VITE_SITE_URL이 없거나 https origin이 아니면 상대 주소를 그대로 두고
 * 빌드 로그에 한 줄 알린다(빌드는 계속). 규칙: scripts/lib/open-graph.mjs, 점검: scripts/check-dist.mjs 9번.
 */
function openGraphSiteUrl(site: SiteOriginResult): Plugin {
  let logger: Logger | undefined;
  return {
    name: 'hanpan:open-graph-site-url',
    apply: 'build',
    configResolved(config) {
      logger = config.logger;
    },
    transformIndexHtml(html) {
      if (site.origin === null) {
        logger?.info(describeSiteOriginSkip(site.reason));
        return html;
      }
      logger?.info('[og] og:image·og:url을 VITE_SITE_URL 기준 절대 주소로 넣었습니다.');
      return applyOpenGraphOrigin(html, site.origin);
    },
  };
}

/**
 * 운영 빌드 전용: 안드로이드 앱(TWA) 연결 파일 dist/.well-known/assetlinks.json. TWA_PACKAGE_NAME·TWA_SHA256_FINGERPRINTS가
 * 모두 있을 때만 만든다(빌드 전용 env — 번들에 들어가지 않는다). 규칙: scripts/lib/twa.mjs, 절차: docs/APP_RELEASE.md
 */
function androidAssetLinks(twa: TwaConfig | null): Plugin {
  return {
    name: 'hanpan:android-asset-links',
    apply: 'build',
    generateBundle() {
      if (!twa) return;
      this.emitFile({ type: 'asset', fileName: ASSET_LINKS_PATH, source: renderAssetLinks(twa) });
    },
  };
}

/** package.json의 version(앱 정보 표시 — src/lib/appInfo.ts) */
function readAppVersion(): string {
  const version: unknown = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8')).version;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error('package.json의 version 형식이 올바르지 않습니다(예: 0.9.0).');
  }
  return version;
}

const COMMIT_SHA = /^[0-9a-f]{7,40}$/i;

/**
 * 빌드한 커밋 앞 7자리(앱 정보 표시). 단위 테스트(mode=test)는 'local'로 고정한다.
 * Cloudflare Pages의 CF_PAGES_COMMIT_SHA → GitHub Actions의 GITHUB_SHA → 로컬 git → 'local'. 16진수가 아니면 다음 후보로 넘어간다.
 */
function resolveAppCommit(mode: string): string {
  if (mode === 'test') return 'local';
  for (const value of [process.env.CF_PAGES_COMMIT_SHA, process.env.GITHUB_SHA]) {
    const sha = value?.trim() ?? '';
    if (COMMIT_SHA.test(sha)) return sha.slice(0, 7).toLowerCase();
  }
  try {
    const sha = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    }).trim();
    if (COMMIT_SHA.test(sha)) return sha.slice(0, 7).toLowerCase();
  } catch {
    // git이 없거나 저장소가 아님(압축 파일로 받은 소스 등)
  }
  return 'local';
}

export default defineConfig(({ command, mode }) => {
  /**
   * service_role 키 가드(빌드 시점): 브라우저에 노출되는 VITE_ 변수 이름에 SERVICE_ROLE이 있거나
   * VITE_SUPABASE_ANON_KEY가 service_role/secret 키로 보이면 빌드를 멈춘다(개발 서버는 경고만 하고
   * 앱이 런타임 가드로 Supabase 연결을 거부한다). 키 값은 출력하지 않는다.
   * 카카오: VITE_ 이름에 KAKAO와 REST·ADMIN·SECRET이 함께 있으면 빌드를 멈춘다(개발 서버는 경고만).
   */
  const publicEnv = loadEnv(mode, process.cwd(), 'VITE_');
  const publicEnvNames = Object.keys(publicEnv).sort();
  const keyCheck = checkPublicSupabaseConfig({ anonKey: publicEnv.VITE_SUPABASE_ANON_KEY ?? '', envNames: publicEnvNames });
  if (!keyCheck.ok) {
    const message = describeUnsafeSupabaseConfig(keyCheck);
    if (command === 'build') throw new Error(`${message} 빌드를 중단합니다.`);
    console.warn(message);
  }
  // 카카오 서버 전용 키(REST API·Admin·Client Secret)로 보이는 VITE_ 이름 — 이름으로만 판단(값 형식은 JavaScript 키와 같다)
  const kakaoServerKeyNames = findKakaoServerKeyEnvNames(publicEnvNames);
  if (kakaoServerKeyNames.length > 0) {
    const message = describeKakaoServerKeyEnvNames(kakaoServerKeyNames);
    if (command === 'build') throw new Error(`${message} 빌드를 중단합니다.`);
    console.warn(message);
  }
  // 테스터 대화 공간 주소(의견 보내기 대화상자 아래 링크): 값이 있는데 https 주소가 아니면(javascript:·http: 등) 빌드를 멈춘다(개발 서버는 경고 — 앱은 링크를 숨김). 값은 출력하지 않는다.
  if (parseFeedbackUrl(publicEnv.VITE_FEEDBACK_URL).status === 'invalid') {
    if (command === 'build') throw new Error(`${FEEDBACK_URL_INVALID_MESSAGE} 빌드를 중단합니다.`);
    console.warn(FEEDBACK_URL_INVALID_MESSAGE);
  }
  // 안드로이드 앱 연결(빌드 전용 env TWA_*): 하나만 있거나 형식이 틀리면 빌드를 멈춘다(개발 서버는 경고). 값은 출력하지 않는다.
  let twa: TwaConfig | null = null;
  try {
    twa = parseTwaConfig(loadEnv(mode, process.cwd(), 'TWA_'));
  } catch (error) {
    if (!(error instanceof TwaConfigError)) throw error;
    if (command === 'build') throw new Error(`${error.message} 빌드를 중단합니다.`, { cause: error });
    console.warn(error.message);
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      pagesHeadersPreview(),
      openGraphSiteUrl(parseSiteOrigin(publicEnv.VITE_SITE_URL)),
      androidAssetLinks(twa),
    ],
    build: {
      rolldownOptions: {
        // 자산 이름에 세대 접두어(g2-)를 붙인다 — 배포 직후 HTML이 1년 캐시된 브라우저를 풀려고 모든 주소를 한 번 바꿨다
        // (scripts/lib/asset-names.mjs, docs/SECURITY.md §7.2). /assets/ 경로는 그대로(sw.js·_headers·점검 스크립트가 의존)
        output: { ...ASSET_FILE_NAMES },
      },
    },
    define: {
      // 이름만 넣는다(값은 넣지 않음). 런타임 가드가 SERVICE_ROLE 이름을 확인한다.
      __HANPAN_PUBLIC_ENV_NAMES__: JSON.stringify(publicEnvNames),
      // 앱 정보 표시(src/lib/appInfo.ts): 버전·커밋 앞 7자리 — 공개돼도 되는 값만
      __APP_VERSION__: JSON.stringify(readAppVersion()),
      __APP_COMMIT__: JSON.stringify(resolveAppCommit(mode)),
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      // scripts/*.test.ts: 빌드 스크립트의 순수 함수(보안 헤더 생성 등). 타입 검사는 tsconfig.db.json
      include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
      restoreMocks: true,
      unstubEnvs: true,
    },
  };
});
