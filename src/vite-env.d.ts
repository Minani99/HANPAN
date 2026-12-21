/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_AUTH_KAKAO_ENABLED?: string;
  readonly VITE_SITE_URL?: string;
  /** 카카오맵 JavaScript 키(공개용, 등록한 도메인에서만 동작). REST API 키·Admin 키 금지 */
  readonly VITE_KAKAO_MAP_JS_KEY?: string;
  /** 테스터끼리 이야기하는 외부 공간 주소(선택, https만 — 의견 보내기 대화상자 아래 링크) */
  readonly VITE_FEEDBACK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** vite.config.ts의 define으로 주입. 브라우저에 노출되는 VITE_ 환경 변수의 이름 목록(값은 넣지 않는다). */
declare const __HANPAN_PUBLIC_ENV_NAMES__: readonly string[];

/** vite.config.ts의 define으로 주입. package.json의 version(예: '0.9.0') — src/lib/appInfo.ts */
declare const __APP_VERSION__: string;
/** vite.config.ts의 define으로 주입. 빌드한 커밋 앞 7자리, 알 수 없으면 'local' — src/lib/appInfo.ts */
declare const __APP_COMMIT__: string;
