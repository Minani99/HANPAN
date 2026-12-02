import { describe, expect, it } from 'vitest';
import type { RegionCode } from '../data/types';
import { REGIONS, REGION_AREAS, REGION_CODES, getRegionAreas, getRegionName, isRegionCode, sortRegions } from './regions';

describe('권역 상수 (DB 기준 데이터 — 마이그레이션 4·12)', () => {
  it('10개 권역이 정렬값 순서로 배열에 있고, 기존 6개의 코드·이름·정렬값은 그대로다', () => {
    expect(REGIONS.map((region) => [region.code, region.name, region.sortOrder])).toEqual([
      ['dunsan_tanbang', '둔산·탄방', 10],
      ['wolpyeong_galma', '월평·갈마', 15],
      ['gung_bongmyeong', '궁동·봉명', 20],
      ['eunhaeng_daeheung', '은행·대흥', 30],
      ['noeun_jijok', '노은·지족', 40],
      ['gwanjeo_gasuwon', '관저·가수원', 50],
      ['doan', '도안', 60],
      ['yongjeon_gayang', '용전·가양', 70],
      ['songchon_jungni', '송촌·중리', 80],
      ['etc_daejeon', '그 외 대전', 90],
    ]);
    expect(sortRegions(REGIONS)).toEqual(REGIONS);
    expect(REGION_CODES).toEqual(REGIONS.map((region) => region.code));
    expect(new Set(REGIONS.map((region) => region.sortOrder)).size).toBe(REGIONS.length);
    // '그 외 대전'은 항상 맨 끝
    expect(REGIONS.at(-1)?.code).toBe('etc_daejeon');
  });

  it('isRegionCode·getRegionName: 새 코드도 알고, 모르는 값은 거부·코드 그대로', () => {
    for (const code of ['wolpyeong_galma', 'doan', 'yongjeon_gayang', 'songchon_jungni']) expect(isRegionCode(code)).toBe(true);
    for (const value of ['wolpyeong', '', null, 15, 'DOAN']) expect(isRegionCode(value)).toBe(false);
    expect(getRegionName('wolpyeong_galma')).toBe('월평·갈마');
    expect(getRegionName('unknown_region' as RegionCode)).toBe('unknown_region');
  });

  it('권역별 포함 동네: 모든 권역에 문구가 있고, 같은 동네가 두 권역에 겹치지 않는다', () => {
    expect(Object.keys(REGION_AREAS).sort()).toEqual([...REGION_CODES].sort());
    for (const code of REGION_CODES) expect(getRegionAreas(code).trim(), code).not.toBe('');
    expect(getRegionAreas('wolpyeong_galma')).toBe('월평동·갈마동·만년동');
    expect(getRegionAreas('dunsan_tanbang')).toBe('둔산동·탄방동·삼천동·용문동');
    expect(getRegionAreas('doan')).toBe('도안동·용계동·학하동');
    expect(getRegionAreas('yongjeon_gayang')).toBe('용전동·가양동·홍도동·성남동(복합터미널 주변)');
    expect(getRegionAreas('songchon_jungni')).toBe('송촌동·중리동·법동·오정동');
    expect(getRegionAreas('etc_daejeon')).toBe('위 권역에 없는 대전 지역');
    expect(getRegionAreas('unknown_region' as RegionCode)).toBe('');

    // '○○동' 이름만 뽑아 겹침 검사(괄호 안 설명·'주변' 문구는 제외)
    const seen = new Map<string, RegionCode>();
    for (const code of REGION_CODES) {
      const dongs = REGION_AREAS[code].replace(/\([^)]*\)/g, '').split('·').filter((part) => part.endsWith('동'));
      for (const dong of dongs) {
        expect(seen.get(dong), `${dong}: ${seen.get(dong)}·${code}`).toBeUndefined();
        seen.set(dong, code);
      }
    }
    // 월평동 카페가 둔산·탄방에 잘못 들어갔던 사례 — 이제 월평·갈마
    expect(seen.get('월평동')).toBe('wolpyeong_galma');
  });
});
