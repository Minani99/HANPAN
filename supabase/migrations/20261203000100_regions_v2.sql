-- HANPAN 마이그레이션 12: 대전 권역 4개 추가(월평·갈마, 도안, 용전·가양, 송촌·중리)
-- 명세: docs/DB_SCHEMA.md §3(기준 데이터·권역별 포함 동네·추가 배포 순서). 프론트 src/domain/regions.ts(REGIONS)와 같은 값이어야 한다.
--
-- 이미 적용된 환경(개발 프로젝트)을 고려해 기존 파일(마이그레이션 4 포함)은 고치지 않는다.
-- - 새 권역 4행만 넣는다. 기존 6개 권역의 코드·이름·정렬값은 그대로다(모임·프로필·공간이 FK로 참조 중).
-- - 멱등: on conflict (code) do nothing — 다시 실행해도 행이 늘지 않고, 운영 중 이름·순서를 바꾼 행도 덮어쓰지 않는다.
-- - 행 추가만 하므로 먼저 적용해도 구 프론트는 깨지지 않는다(목록에서 모르는 코드를 빼고 경고만 한다).
--   새 코드를 쓰는 모임·프로필·공간 행은 새 프론트를 배포한 뒤에 만든다(docs/DB_SCHEMA.md §3).
-- - 이 파일 하나만 SQL Editor에서 실행해도, 마이그레이션 1~11 뒤에 한 트랜잭션으로 실행해도 성공해야 한다(DB 테스트로 확인).

insert into public.regions (code, name, sort_order) values
  ('wolpyeong_galma', '월평·갈마', 15),
  ('doan', '도안', 60),
  ('yongjeon_gayang', '용전·가양', 70),
  ('songchon_jungni', '송촌·중리', 80)
on conflict (code) do nothing;
