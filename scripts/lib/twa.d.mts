/** scripts/lib/twa.mjs의 타입 선언(TypeScript 쪽: vite.config.ts, 단위 테스트) */

export declare const ASSET_LINKS_PATH: '.well-known/assetlinks.json';
export declare const ASSET_LINKS_RELATION: 'delegate_permission/common.handle_all_urls';
export declare const MAX_TWA_FINGERPRINTS: number;

export type TwaConfigErrorReason = 'partial' | 'package_name' | 'fingerprint' | 'too_many';

export declare class TwaConfigError extends Error {
  readonly reason: TwaConfigErrorReason;
  constructor(message: string, reason: TwaConfigErrorReason);
}

export interface TwaConfig {
  packageName: string;
  fingerprints: string[];
}

export interface AssetLinkStatement {
  relation: string[];
  target: { namespace: 'android_app'; package_name: string; sha256_cert_fingerprints: string[] };
}

export declare function parseTwaConfig(env: { TWA_PACKAGE_NAME?: string; TWA_SHA256_FINGERPRINTS?: string }): TwaConfig | null;
export declare function buildAssetLinks(config: TwaConfig): AssetLinkStatement[];
export declare function renderAssetLinks(config: TwaConfig): string;
export declare function validateAssetLinks(statements: unknown): string[];
