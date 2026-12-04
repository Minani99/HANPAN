/**
 * 워드마크 "HANPAN." — 마침표만 브랜드 점 색(`--color-brand-dot`, 앱 아이콘·파비콘의 점과 같은 색).
 * 보이는 글자·읽히는 글자는 "HANPAN." 그대로다. 글꼴·크기·나머지 글자 색은 감싸는 요소가 정한다.
 */
export function BrandWordmark() {
  return (
    <>
      HANPAN<span className="text-brand-dot">.</span>
    </>
  );
}
