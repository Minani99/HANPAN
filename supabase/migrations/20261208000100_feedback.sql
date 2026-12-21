-- HANPAN 마이그레이션 13: 앱 안 의견 보내기(베타 테스트) — feedback 테이블 + RPC 3개
-- 명세: docs/DB_SCHEMA.md §2.7·§9.23·§9.24, docs/SECURITY.md §3·§4(입력 검증)·§5(스팸 제한)
--
-- 이미 적용된 환경(개발 프로젝트: 마이그레이션 1~12)을 고려해 기존 파일은 고치지 않는다. 기존 함수도 바꾸지 않는다.
-- - 의견 테이블(feedback)은 RLS를 켜고 anon·authenticated에 어떤 권한도 주지 않는다(신고·후기와 같다).
--   쓰기는 submit_feedback, 읽기·처리는 관리자 RPC(admin_list_feedback·admin_update_feedback)로만 한다.
--   작성자 본인도 자기 의견을 다시 읽는 경로가 없다(필요해지면 RPC를 따로 만든다).
-- - 보낸 화면 경로(page_path)는 경로만 저장한다: 서버가 '?'·'#' 뒤를 잘라 낸다(OAuth code·검색어 같은 값이 남지 않게).
-- - 관리자 목록에는 작성자 닉네임만 내보낸다(이메일·사용자 id 없음, 탈퇴 요청 계정은 null).
-- - enum을 추가하지 않는다(같은 트랜잭션에서 새 enum 값을 쓰면 실패하므로). 종류·상태는 text + check 제약.
-- - 이 파일 하나만 SQL Editor에서 실행해도, 마이그레이션 1~12 뒤에 한 트랜잭션으로 실행해도 성공해야 한다(DB 테스트로 확인).

-- ===========================================================================
-- 1. feedback 테이블
-- ===========================================================================
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  -- 계정을 삭제하면(탈퇴 처리 완료) 의견도 함께 지운다
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  body text not null,
  -- 의견 보내기 대화상자를 연 화면의 경로('/'로 시작, 쿼리·해시 없음, 200자). 모르면 null
  page_path text,
  -- 앱 버전·빌드(예: '0.9.0 abc1234', 40자, 영문·숫자·'.'·'-'·공백·'·'만). 모르면 null
  app_version text,
  status text not null default 'new',
  admin_note text,
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null,
  constraint feedback_category_value check (category in ('bug', 'idea', 'other')),
  constraint feedback_body_length check (char_length(body) between 1 and 1000),
  constraint feedback_body_trimmed check (body !~ '^[[:space:]]|[[:space:]]$'),
  constraint feedback_page_path_format check (
    page_path is null or (
      char_length(page_path) between 1 and 200
      and left(page_path, 1) = '/'
      and page_path !~ '[?#[:space:][:cntrl:]]'
    )
  ),
  constraint feedback_app_version_format check (
    app_version is null or (
      char_length(app_version) between 1 and 40
      and app_version ~ '^[A-Za-z0-9.· -]+$'
      and app_version !~ '^[[:space:]]|[[:space:]]$'
    )
  ),
  constraint feedback_status_value check (status in ('new', 'read', 'done')),
  constraint feedback_admin_note_length check (admin_note is null or char_length(admin_note) between 1 and 200),
  -- 새 의견이면 처리 시각·처리자가 없고, 확인함·처리 완료면 처리 시각이 있다(처리자는 계정 삭제 시 null이 될 수 있다)
  constraint feedback_handled_consistency check (
    (status = 'new' and handled_at is null and handled_by is null)
    or (status <> 'new' and handled_at is not null)
  )
);

-- 관리자 목록(상태별 최신순), 하루 10건 제한(작성자별 최근 24시간)
create index feedback_status_created_idx on public.feedback (status, created_at desc);
create index feedback_user_created_idx on public.feedback (user_id, created_at);

alter table public.feedback enable row level security;
-- 정책·권한 없음: anon·authenticated는 테이블을 직접 읽거나 쓸 수 없다(RPC만).
revoke all on public.feedback from anon, authenticated;

-- ===========================================================================
-- 2. 의견 보내기 RPC
-- ===========================================================================

-- 의견 보내기. 반환: 의견 id
-- 판단 순서: 계정(_require_actor(true, true): 로그인·프로필·탈퇴 요청 거부·최초 설정 — 이용 제한 계정은 신고처럼 허용)
--   → category → body(앞뒤 공백 제거 후 1~1000자) → page_path('?'·'#' 뒤를 잘라 낸 뒤 '/'로 시작·200자·공백/제어 문자 없음)
--   → app_version(40자, 허용 문자) → 하루 10건(최근 24시간, RATE_LIMITED feedback_24h)
-- 검증 실패는 VALIDATION_FAILED(detail = 필드 이름). page_path·app_version은 비어 있으면 null로 저장한다.
create or replace function public.submit_feedback(
  p_category text,
  p_body text,
  p_page_path text default null,
  p_app_version text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid;
  v_body text;
  v_path text;
  v_version text;
  v_id uuid;
begin
  v_uid := public._require_actor(true, true);
  if p_category is null or p_category not in ('bug', 'idea', 'other') then
    perform public._err('VALIDATION_FAILED', 'category');
  end if;
  v_body := public._clean_text(p_body);
  if v_body is null or char_length(v_body) > 1000 then
    perform public._err('VALIDATION_FAILED', 'body');
  end if;
  -- 경로만 남긴다: 첫 '?' 또는 '#'부터 끝까지 지운다
  v_path := public._clean_text(regexp_replace(coalesce(p_page_path, ''), '[?#].*$', ''));
  if v_path is not null and (
    char_length(v_path) > 200
    or left(v_path, 1) <> '/'
    or v_path ~ '[[:space:][:cntrl:]]'
  ) then
    perform public._err('VALIDATION_FAILED', 'page_path');
  end if;
  v_version := public._clean_text(p_app_version);
  if v_version is not null and (char_length(v_version) > 40 or v_version !~ '^[A-Za-z0-9.· -]+$') then
    perform public._err('VALIDATION_FAILED', 'app_version');
  end if;

  -- 같은 사용자의 동시 요청을 직렬화해 하루 10건 제한이 정확하게 걸리게 한다(신고와 같은 방식)
  perform pg_advisory_xact_lock(hashtext('hanpan.submit_feedback'), hashtext(v_uid::text));
  if (select count(*) from public.feedback f
      where f.user_id = v_uid and f.created_at > now() - interval '24 hours') >= 10 then
    perform public._err('RATE_LIMITED', 'feedback_24h');
  end if;

  insert into public.feedback (user_id, category, body, page_path, app_version)
  values (v_uid, p_category, v_body, v_path, v_version)
  returning id into v_id;
  return v_id;
end;
$$;

-- ===========================================================================
-- 3. 관리자 RPC (is_admin() 아니면 NOT_ADMIN)
-- ===========================================================================

-- 의견 목록. p_status: 'new'(기본)·'read'·'done'·'all'(전체). 최신순, limit 1~50.
-- 반환: { items: [{ id, category, body, pagePath, appVersion, status, adminNote, createdAt, handledAt, authorNickname }], total }
-- 작성자는 닉네임만(탈퇴 요청 계정·프로필 없음은 null). 이메일·사용자 id는 내보내지 않는다.
create or replace function public.admin_list_feedback(
  p_status text default 'new',
  p_limit int default 20,
  p_offset int default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
declare
  v_status text := coalesce(p_status, 'new');
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;
  if v_status not in ('new', 'read', 'done', 'all') then
    perform public._err('VALIDATION_FAILED', 'status');
  end if;
  with filtered as (
    select f.*
    from public.feedback f
    where v_status = 'all' or f.status = v_status
  ),
  page as (
    select fl.* from filtered fl
    order by fl.created_at desc, fl.id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pg.id,
        'category', pg.category,
        'body', pg.body,
        'pagePath', pg.page_path,
        'appVersion', pg.app_version,
        'status', pg.status,
        'adminNote', pg.admin_note,
        'createdAt', pg.created_at,
        'handledAt', pg.handled_at,
        'authorNickname', case when p.status = 'deletion_requested' then null else p.nickname end
      ) order by pg.created_at desc, pg.id)
      from page pg
      left join public.profiles p on p.id = pg.user_id
    ), '[]'::jsonb),
    'total', (select count(*) from filtered)
  )
  into v_result;
  return v_result;
end;
$$;

-- 의견 상태·메모 저장. p_status: 'new'|'read'|'done', p_note ≤200(앞뒤 공백 제거, 빈 값 null — 매번 덮어쓴다).
-- 확인함·처리 완료: handled_at = now(), handled_by = 처리한 관리자. 다시 새 의견으로: 둘 다 null.
-- 순서: NOT_ADMIN → status → note → 없음 NOT_FOUND. audit admin.feedback_status { from, to, note }(note는 관리자가 쓴 메모)
create or replace function public.admin_update_feedback(
  p_id uuid,
  p_status text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_note text;
  v_from text;
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;
  if p_status is null or p_status not in ('new', 'read', 'done') then
    perform public._err('VALIDATION_FAILED', 'status');
  end if;
  v_note := public._clean_text(p_note);
  if v_note is not null and char_length(v_note) > 200 then
    perform public._err('VALIDATION_FAILED', 'note');
  end if;
  select f.status into v_from from public.feedback f where f.id = p_id for update;
  if not found then
    perform public._err('NOT_FOUND');
  end if;

  update public.feedback
  set status = p_status,
      admin_note = v_note,
      handled_at = case when p_status = 'new' then null else now() end,
      handled_by = case when p_status = 'new' then null else v_uid end
  where id = p_id;

  perform public._audit(v_uid, 'admin.feedback_status', 'feedback', p_id::text,
    jsonb_build_object('from', v_from, 'to', p_status, 'note', v_note));
end;
$$;

-- ===========================================================================
-- 4. EXECUTE 권한 — 함수마다 회수 후 로그인 사용자에게만 준다(관리자 확인은 함수 안에서 is_admin()).
-- ===========================================================================
revoke all on function public.submit_feedback(text, text, text, text) from public, anon, authenticated;
revoke all on function public.admin_list_feedback(text, int, int) from public, anon, authenticated;
revoke all on function public.admin_update_feedback(uuid, text, text) from public, anon, authenticated;
grant execute on function public.submit_feedback(text, text, text, text) to authenticated;
grant execute on function public.admin_list_feedback(text, int, int) to authenticated;
grant execute on function public.admin_update_feedback(uuid, text, text) to authenticated;
