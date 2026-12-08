/** scripts/lib/open-graph.mjs의 타입 선언(TypeScript 쪽: vite.config.ts, 단위 테스트) */

export type SiteOriginSkipReason = 'unset' | 'not_https' | 'has_path' | 'format';

export type SiteOriginResult = { origin: string; reason: null } | { origin: null; reason: SiteOriginSkipReason };

export declare function parseSiteOrigin(raw: string | undefined | null): SiteOriginResult;
export declare function describeSiteOriginSkip(reason: SiteOriginSkipReason): string;
export declare function escapeHtmlAttribute(value: string): string;
export declare function applyOpenGraphOrigin(html: string, origin: string): string;
