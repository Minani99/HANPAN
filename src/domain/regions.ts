import type { Region, RegionCode } from '../data/types';

/**
 * 대전 권역 기준값. 코드·이름·정렬값은 DB 기준 데이터와 같다:
 * supabase/migrations/20261124000400_reference_data.sql(처음 6개)·20261203000100_regions_v2.sql(마이그레이션 12 — 4개 추가).
 * 추후 DB `regions`(또는 동등한 테이블)에서 내려오지만, 화면이 즉시 그려질 수 있도록 상수와 정렬 순서를 둔다.
 * 배열은 정렬값 순서로 둔다(목록·선택지가 이 순서를 그대로 쓴다).
 */
export const REGIONS: readonly Region[] = [
  { code: 'dunsan_tanbang', name: '둔산·탄방', sortOrder: 10 },
  { code: 'wolpyeong_galma', name: '월평·갈마', sortOrder: 15 },
  { code: 'gung_bongmyeong', name: '궁동·봉명', sortOrder: 20 },
  { code: 'eunhaeng_daeheung', name: '은행·대흥', sortOrder: 30 },
  { code: 'noeun_jijok', name: '노은·지족', sortOrder: 40 },
  { code: 'gwanjeo_gasuwon', name: '관저·가수원', sortOrder: 50 },
  { code: 'doan', name: '도안', sortOrder: 60 },
  { code: 'yongjeon_gayang', name: '용전·가양', sortOrder: 70 },
  { code: 'songchon_jungni', name: '송촌·중리', sortOrder: 80 },
  { code: 'etc_daejeon', name: '그 외 대전', sortOrder: 90 },
];

export const REGION_CODES: readonly RegionCode[] = REGIONS.map((region) => region.code);

/**
 * 권역별 포함 동네(관리자 안내용 문구 — 공간 등록 폼의 권역 도움말). 행정 경계가 아니라 고르는 기준이다.
 * 애매하면 도로명 주소의 법정동으로 고르고, 목록에 없으면 그 외 대전(docs/OPERATIONS.md §4.1 — 표를 바꾸면 함께 고친다).
 */
export const REGION_AREAS: Readonly<Record<RegionCode, string>> = {
  dunsan_tanbang: '둔산동·탄방동·삼천동·용문동',
  wolpyeong_galma: '월평동·갈마동·만년동',
  gung_bongmyeong: '궁동·봉명동·어은동·장대동(충남대·KAIST·유성온천 주변)',
  eunhaeng_daeheung: '은행동·대흥동·선화동·대전역 주변',
  noeun_jijok: '노은동·지족동·반석동·하기동',
  gwanjeo_gasuwon: '관저동·가수원동·정림동',
  doan: '도안동·용계동·학하동',
  yongjeon_gayang: '용전동·가양동·홍도동·성남동(복합터미널 주변)',
  songchon_jungni: '송촌동·중리동·법동·오정동',
  etc_daejeon: '위 권역에 없는 대전 지역',
};

const REGION_NAME = new Map<RegionCode, string>(REGIONS.map((r) => [r.code, r.name]));

export function isRegionCode(value: unknown): value is RegionCode {
  return typeof value === 'string' && REGION_NAME.has(value as RegionCode);
}

export function getRegionName(code: RegionCode): string {
  return REGION_NAME.get(code) ?? code;
}

/** 권역의 포함 동네 문구. 모르는 코드면 빈 문자열 */
export function getRegionAreas(code: RegionCode): string {
  return isRegionCode(code) ? REGION_AREAS[code] : '';
}

export function sortRegions(regions: readonly Region[]): Region[] {
  return [...regions].sort((a, b) => a.sortOrder - b.sortOrder);
}
