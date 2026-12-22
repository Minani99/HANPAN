/** scripts/lib/asset-names.mjs의 타입 선언(TypeScript 쪽: vite.config.ts, 단위 테스트) */

export declare const ASSET_NAME_PREFIX: string;

export declare const ASSET_FILE_NAMES: Readonly<{
  entryFileNames: string;
  chunkFileNames: string;
  assetFileNames: string;
}>;

export declare function hasAssetNamePrefix(fileName: string): boolean;

export declare function isBuiltAssetOf(fileName: string, stem: string, extension: string): boolean;
