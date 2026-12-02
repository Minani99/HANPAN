-- HANPAN 마이그레이션 11: 공간 대표 전화·좌표·지도 서비스 장소 링크
-- 명세: docs/DB_SCHEMA.md §2.3·§9.17·§9.18, docs/SECURITY.md §6(링크 접두사 목록)
--
-- 이미 적용된 환경(개발 프로젝트: 마이그레이션 1~10)을 고려해 기존 파일은 고치지 않는다.
-- - 운영자가 직접 확인한 사실 정보만 담는다: 대표 전화, 위도·경도, 네이버 지도·카카오맵의 해당 장소 링크.
--   지도 서비스의 사진·리뷰·별점·메뉴·영업시간 원문은 담지 않는다(컬럼도 없다).
-- - 링크는 정해진 접두사로 시작하는 https 주소만 받는다(지도 링크로 보이는 피싱 주소 방지 — 프론트 src/lib/externalUrl.ts와 같은 목록).
-- - 기존 함수를 바꿀 때는 create or replace로 본문 전체를 다시 쓴다(_venues_before_write, venue_to_json).
--   원본과 다른 곳은 '-- (마이그레이션 11)' 주석이 붙은 줄뿐이다(DB 테스트가 원본 본문과 비교한다).
-- - 감사 트리거(_audit_admin_table_change, 마이그레이션 7)는 바꾸지 않는다. 바뀐 컬럼 '이름'만 meta.fields에 남기므로
--   새 컬럼도 값 없이 이름만 기록된다(DB 테스트로 확인).
-- - 이 파일 하나만 SQL Editor에서 실행해도, 마이그레이션 1~10 뒤에 한 트랜잭션으로 실행해도 성공해야 한다(DB 테스트로 확인).

-- ===========================================================================
-- 1. venues 컬럼 + check 제약
-- ===========================================================================
-- phone: 숫자로 시작·끝, 하이픈은 숫자 사이에 하나씩(예: 042-000-0000), 숫자 9~12자리. 앞뒤 공백은 트리거가 지운다.
-- latitude·longitude: 둘 다 있거나 둘 다 없음, 대한민국 범위(위도 33~39, 경도 124~132). NaN·무한대는 범위 검사에서 거부된다.
-- naver_place_url·kakao_place_url: 아래 접두사로 시작하는 https 주소만, 500자 이하, 공백·제어 문자 없음.
alter table public.venues
  add column phone text,
  add column latitude double precision,
  add column longitude double precision,
  add column naver_place_url text,
  add column kakao_place_url text;

alter table public.venues
  add constraint venues_phone_format check (
    phone is null or (
      phone ~ '^[0-9]+(-[0-9]+)*$'
      and char_length(regexp_replace(phone, '[^0-9]', '', 'g')) between 9 and 12
    )
  ),
  add constraint venues_coordinates_pair check ((latitude is null) = (longitude is null)),
  add constraint venues_latitude_range check (latitude is null or latitude between 33 and 39),
  add constraint venues_longitude_range check (longitude is null or longitude between 124 and 132),
  add constraint venues_naver_place_url_format check (
    naver_place_url is null or (
      char_length(naver_place_url) <= 500
      and naver_place_url ~ '^https://(map\.naver\.com|m\.place\.naver\.com|pcmap\.place\.naver\.com|naver\.me)/'
      and naver_place_url !~ '[[:space:][:cntrl:]]'
    )
  ),
  add constraint venues_kakao_place_url_format check (
    kakao_place_url is null or (
      char_length(kakao_place_url) <= 500
      and kakao_place_url ~ '^https://(place\.map\.kakao\.com|map\.kakao\.com|kko\.to)/'
      and kakao_place_url !~ '[[:space:][:cntrl:]]'
    )
  );

-- ===========================================================================
-- 2. 공간 쓰기 보정 트리거 교체 — 마이그레이션 7의 _venues_before_write 본문 그대로 + '(마이그레이션 11)' 표시 줄만 추가.
--    새 텍스트 컬럼(phone·naver_place_url·kakao_place_url)도 앞뒤 공백을 지우고 빈 값은 null로 만든다.
-- ===========================================================================
create or replace function public._venues_before_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  new.name := coalesce(nullif(regexp_replace(new.name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), '');
  new.address := coalesce(nullif(regexp_replace(new.address, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), '');
  new.description := coalesce(nullif(regexp_replace(new.description, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), '');
  new.website_url := nullif(regexp_replace(new.website_url, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  new.booking_url := nullif(regexp_replace(new.booking_url, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  new.phone := nullif(regexp_replace(new.phone, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''); -- (마이그레이션 11)
  new.naver_place_url := nullif(regexp_replace(new.naver_place_url, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''); -- (마이그레이션 11)
  new.kakao_place_url := nullif(regexp_replace(new.kakao_place_url, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''); -- (마이그레이션 11)
  if tg_op = 'INSERT' then
    if v_uid is not null then
      new.created_by := v_uid;
    end if;
  else
    new.id := old.id;
    new.created_at := old.created_at;
    if v_uid is not null then
      new.created_by := old.created_by;
    end if;
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- 3. 공간 → 프론트 Venue 모양 교체 — 마이그레이션 6의 venue_to_json 본문 그대로 + '(마이그레이션 11)' 표시 줄만 추가.
--    기존 키는 그대로 두고 phone·latitude·longitude·naverPlaceUrl·kakaoPlaceUrl을 더한다.
--    list_public_venues·get_venue·admin_list_venues는 이 함수를 이름으로 부르므로 다시 만들 필요가 없다(공개 공간 필터도 그대로).
-- ===========================================================================
create or replace function public.venue_to_json(v public.venues)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
  select case when v.id is null then null else jsonb_build_object(
    'id', v.id,
    'name', v.name,
    'regionCode', v.region_code,
    'address', v.address,
    'venueType', v.venue_type,
    'websiteUrl', v.website_url,
    'bookingUrl', v.booking_url,
    'phone', v.phone, -- (마이그레이션 11)
    'latitude', v.latitude, -- (마이그레이션 11)
    'longitude', v.longitude, -- (마이그레이션 11)
    'naverPlaceUrl', v.naver_place_url, -- (마이그레이션 11)
    'kakaoPlaceUrl', v.kakao_place_url, -- (마이그레이션 11)
    'description', v.description,
    'isPublic', v.is_public,
    'infoVerifiedAt', v.info_verified_at,
    'createdAt', v.created_at,
    'updatedAt', v.updated_at
  ) end;
$$;

-- ===========================================================================
-- 4. EXECUTE 권한 — create or replace는 기존 권한을 유지하지만 마이그레이션 6·7과 같게 다시 명시한다
-- ===========================================================================
revoke all on function public.venue_to_json(public.venues) from public, anon, authenticated;
grant execute on function public.venue_to_json(public.venues) to anon, authenticated;
revoke all on function public._venues_before_write() from public, anon, authenticated;
