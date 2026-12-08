/**
 * 안드로이드 앱(TWA — Trusted Web Activity) 연결 파일 `/.well-known/assetlinks.json` — 순수 함수만 둔다(파일·환경 변수 접근 없음).
 *
 * 쓰는 곳
 * - vite.config.ts: 운영 빌드 때 두 값이 모두 있으면 dist/.well-known/assetlinks.json을 만든다(없으면 만들지 않음).
 * - scripts/write-headers.mjs: 파일이 있으면 `_headers`에 Content-Type·짧은 캐시 규칙을 더한다.
 * - scripts/check-dist.mjs: 빌드 결과 점검. scripts/app-release.test.ts: 단위 테스트.
 *
 * 값은 빌드 전용 환경 변수다(VITE_가 아니라 번들에 들어가지 않는다). 지문은 저장소에 적지 않고 Cloudflare Pages 환경 변수에만 둔다.
 * - TWA_PACKAGE_NAME: 안드로이드 패키지 이름(예: com.example.app). 스토어에 올린 뒤에는 바꿀 수 없다.
 * - TWA_SHA256_FINGERPRINTS: 앱 서명 인증서의 SHA-256 지문(AA:BB:…, 콜론으로 이은 32바이트). 여러 개면 쉼표로
 *   (Play 앱 서명 키 + 직접 설치용 업로드 키 등).
 * 둘 다 비우면 파일 없음. 하나만 있거나 형식이 틀리면 빌드 실패(입력값은 메시지에 넣지 않는다). 절차: docs/APP_RELEASE.md
 */

export const ASSET_LINKS_PATH = '.well-known/assetlinks.json';
export const ASSET_LINKS_RELATION = 'delegate_permission/common.handle_all_urls';
/** 지문 개수 상한(앱 서명 키·업로드 키·디버그 키 정도면 충분하다 — 잘못 붙여 넣은 긴 값을 막는다) */
export const MAX_TWA_FINGERPRINTS = 10;

// 안드로이드 applicationId 규칙: 점으로 나눈 두 마디 이상, 마디는 영문으로 시작하고 영문·숫자·_만
const PACKAGE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
const PACKAGE_NAME_MAX_LENGTH = 255;
const FINGERPRINT_PATTERN = /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/;

export class TwaConfigError extends Error {
  /**
   * @param {string} message 사람이 읽을 안내(입력값은 넣지 않는다)
   * @param {'partial' | 'package_name' | 'fingerprint' | 'too_many'} reason
   */
  constructor(message, reason) {
    super(message);
    this.name = 'TwaConfigError';
    this.reason = reason;
  }
}

/**
 * TWA_PACKAGE_NAME·TWA_SHA256_FINGERPRINTS → 앱 연결 설정. 둘 다 비면 null.
 * 지문은 앞뒤 공백을 지우고 대문자로 맞춘 뒤 중복을 뺀다(소문자로 붙여 넣어도 된다). 빈 항목(끝의 쉼표 등)은 형식 오류.
 * @param {{ TWA_PACKAGE_NAME?: string, TWA_SHA256_FINGERPRINTS?: string }} env
 * @returns {{ packageName: string, fingerprints: string[] } | null}
 * @throws {TwaConfigError}
 */
export function parseTwaConfig(env) {
  const packageName = typeof env.TWA_PACKAGE_NAME === 'string' ? env.TWA_PACKAGE_NAME.trim() : '';
  const rawFingerprints = typeof env.TWA_SHA256_FINGERPRINTS === 'string' ? env.TWA_SHA256_FINGERPRINTS.trim() : '';
  if (packageName === '' && rawFingerprints === '') return null;
  if (packageName === '' || rawFingerprints === '') {
    throw new TwaConfigError(
      'TWA_PACKAGE_NAME과 TWA_SHA256_FINGERPRINTS는 함께 넣어야 합니다(둘 다 비우면 안드로이드 앱 연결 파일을 만들지 않습니다).',
      'partial',
    );
  }
  if (packageName.length > PACKAGE_NAME_MAX_LENGTH || !PACKAGE_NAME_PATTERN.test(packageName)) {
    throw new TwaConfigError(
      'TWA_PACKAGE_NAME 형식이 올바르지 않습니다. 예: com.example.app(점으로 나눈 두 마디 이상, 마디는 영문으로 시작하고 영문·숫자·_만).',
      'package_name',
    );
  }
  const fingerprints = rawFingerprints.split(',').map((item) => item.trim().toUpperCase());
  if (fingerprints.some((item) => !FINGERPRINT_PATTERN.test(item))) {
    throw new TwaConfigError(
      'TWA_SHA256_FINGERPRINTS 형식이 올바르지 않습니다. SHA-256 지문(AA:BB:…:FF — 콜론으로 이은 32바이트)을 쉼표로 구분해 넣어 주세요.',
      'fingerprint',
    );
  }
  const unique = [...new Set(fingerprints)];
  if (unique.length > MAX_TWA_FINGERPRINTS) {
    throw new TwaConfigError(`TWA_SHA256_FINGERPRINTS는 ${MAX_TWA_FINGERPRINTS}개까지 넣을 수 있습니다.`, 'too_many');
  }
  return { packageName, fingerprints: unique };
}

/**
 * Digital Asset Links 문장 목록(이 사이트의 모든 주소를 그 앱이 열어도 된다는 선언).
 * @param {{ packageName: string, fingerprints: string[] }} config
 */
export function buildAssetLinks(config) {
  return [
    {
      relation: [ASSET_LINKS_RELATION],
      target: {
        namespace: 'android_app',
        package_name: config.packageName,
        sha256_cert_fingerprints: [...config.fingerprints],
      },
    },
  ];
}

/** @param {{ packageName: string, fingerprints: string[] }} config */
export function renderAssetLinks(config) {
  return `${JSON.stringify(buildAssetLinks(config), null, 2)}\n`;
}

/**
 * 빌드 결과의 assetlinks.json 구조 점검(check:dist). 문제 목록을 돌려준다(없으면 빈 배열). 값은 메시지에 넣지 않는다.
 * @param {unknown} statements JSON.parse 결과
 * @returns {string[]}
 */
export function validateAssetLinks(statements) {
  if (!Array.isArray(statements) || statements.length === 0) return ['최상위가 비어 있지 않은 배열이어야 합니다.'];
  const problems = [];
  statements.forEach((statement, index) => {
    const at = `${index + 1}번째 문장`;
    const relation = statement?.relation;
    if (!Array.isArray(relation) || !relation.includes(ASSET_LINKS_RELATION)) problems.push(`${at}: relation에 ${ASSET_LINKS_RELATION}가 없습니다.`);
    const target = statement?.target;
    if (target?.namespace !== 'android_app') problems.push(`${at}: target.namespace가 android_app이 아닙니다.`);
    if (typeof target?.package_name !== 'string' || !PACKAGE_NAME_PATTERN.test(target.package_name)) {
      problems.push(`${at}: target.package_name 형식이 올바르지 않습니다.`);
    }
    const fingerprints = target?.sha256_cert_fingerprints;
    if (!Array.isArray(fingerprints) || fingerprints.length === 0 || fingerprints.some((item) => typeof item !== 'string' || !FINGERPRINT_PATTERN.test(item))) {
      problems.push(`${at}: target.sha256_cert_fingerprints가 SHA-256 지문(대문자 AA:BB:…) 목록이 아닙니다.`);
    }
  });
  return problems;
}
