/** scripts/lib/security-headers.mjs의 타입 선언(TypeScript 쪽: vite.config.ts, 단위 테스트) */

export interface HeaderRule {
  path: string;
  headers: Array<[string, string]>;
}

export declare const HEADERS_FILE_NAME: '_headers';
export declare const MAX_HEADERS_LINE_LENGTH: number;
export declare const FONT_CDN_SOURCE: string;
export declare const KAKAO_MAP_SCRIPT_SOURCES: readonly string[];
export declare const KAKAO_MAP_IMG_SOURCES: readonly string[];
export declare const KAKAO_MAP_CONNECT_SOURCES: readonly string[];

export type HeadersConfigErrorReason = 'not_https' | 'has_path' | 'format' | 'kakao_key_format';

export declare class HeadersConfigError extends Error {
  readonly reason: HeadersConfigErrorReason;
  constructor(message: string, reason: HeadersConfigErrorReason);
}

export interface CspOptions {
  /** VITE_KAKAO_MAP_JS_KEY가 있는 빌드: 카카오맵 SDK 출처를 더한다 */
  kakaoMap?: boolean;
}

export declare function parseSupabaseOrigin(raw: string | undefined | null): string | null;
export declare function parseKakaoMapKey(raw: string | undefined | null): boolean;
export declare function cspDirectives(supabaseOrigin: string | null, options?: CspOptions): Array<[string, string[], string]>;
export declare function buildCsp(supabaseOrigin: string | null, options?: CspOptions): string;
export declare const ASSET_CACHE_CONTROL: 'public, max-age=0, must-revalidate';
export declare const PUBLIC_FILE_CACHE_CONTROL: 'public, max-age=3600';
export declare const MAX_PUBLIC_FILE_MAX_AGE: number;
export declare function cacheControlProblem(value: string | undefined, limit: { maxAge: number }): string | null;
export declare const ASSET_LINKS_URL_PATH: '/.well-known/assetlinks.json';
export declare function buildHeaderRules(options: { supabaseOrigin: string | null; kakaoMap?: boolean; assetLinks?: boolean }): HeaderRule[];
export declare function renderHeadersFile(rules: HeaderRule[], comments?: string[]): string;
export declare function parseHeadersFile(text: string): HeaderRule[];
export declare function pathMatches(pattern: string, pathname: string): boolean;
export declare function headersForPath(rules: HeaderRule[], pathname: string): Record<string, string>;
export declare function parseCsp(csp: string): Record<string, string[]>;
