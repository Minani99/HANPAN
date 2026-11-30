-- HANPAN 마이그레이션 10: 모임 후기·평점, 게임 정보 확장, 모임의 게임 연결 검증
-- 명세: docs/DB_SCHEMA.md §2.1(games)·§2.6(meeting_reviews)·§9.4(게임 검증)·§9.19~§9.22·§10·§12, docs/SECURITY.md §3.2
--
-- 이미 적용된 환경(개발 프로젝트: 마이그레이션 1~9)을 고려해 기존 파일은 고치지 않는다.
-- - 기존 함수를 바꿀 때는 create or replace로 본문 전체를 다시 쓴다(_meeting_input, admin_list_report_items).
--   원본과 다른 곳은 '-- (마이그레이션 10)' 주석이 붙은 줄뿐이다(DB 테스트가 원본 본문과 비교한다).
-- - enum 값을 추가하지 않는다(같은 트랜잭션에서 새 enum 값을 쓰면 실패하므로). 후기 신고는 기존 report_target 'user'로
--   접수하고, 어떤 후기에 대한 신고인지는 새 컬럼 reports.target_review_id에 남긴다.
-- - 이 파일 하나만 SQL Editor에서 실행해도, 마이그레이션 1~9 뒤에 한 트랜잭션으로 실행해도 성공해야 한다(DB 테스트로 확인).
--
-- 후기 테이블(meeting_reviews)은 RLS를 켜고 anon·authenticated에 어떤 권한도 주지 않는다. 읽기·쓰기는 모두
-- security definer RPC로만 하고, 공개 RPC 출력에는 작성자 id(reviewer_id)·사용자 id를 내보내지 않는다(닉네임만).

-- ===========================================================================
-- 1. games 확장: 스토리형 여부·설명 + 쓰기 보정 트리거
-- ===========================================================================
alter table public.games
  add column is_story boolean not null default false,
  add column description text not null default '';
alter table public.games
  add constraint games_description_length check (char_length(description) <= 300);

-- 관리자 직접 쓰기 보정(before insert/update, security invoker — RLS가 먼저 거른다).
-- 이름·설명 앞뒤 공백 제거(설명 null → ''), 수정 때 id·created_at 유지. 형식·길이 위반은 check 제약(23514)이 거부한다.
-- 감사 기록은 마이그레이션 7의 games_audit(after) 트리거가 바뀐 컬럼 이름만 남긴다.
create or replace function public._games_before_write()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.name := coalesce(nullif(regexp_replace(new.name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''), '');
  new.description := coalesce(regexp_replace(coalesce(new.description, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g'), '');
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists games_before_write on public.games;
create trigger games_before_write
  before insert or update on public.games
  for each row execute function public._games_before_write();

-- ===========================================================================
-- 2. 모임장 칭찬 태그 허용 목록 (프론트 src/domain/reviews.ts의 HOST_PRAISE_TAGS와 같아야 한다 — DB 테스트가 비교)
--    긍정 태그만 둔다. 사람에게 숫자 평점을 매기지 않는다(docs/SECURITY.md §3.2).
-- ===========================================================================
create or replace function public._review_host_tags()
returns table (tag text, label text, sort_order int)
language sql
immutable
set search_path = public, pg_temp
as $$
  select * from (values
    ('punctual', '시간 약속을 잘 지켜요', 10),
    ('clear_rules', '룰 설명이 친절해요', 20),
    ('good_vibes', '분위기를 잘 이끌어요', 30),
    ('clear_notice', '공지가 명확해요', 40),
    ('newbie_friendly', '초보도 편하게 챙겨줘요', 50),
    ('want_again', '또 같이 하고 싶어요', 60)
  ) as t (tag, label, sort_order);
$$;

create or replace function public._review_host_tag_codes()
returns text[]
language sql
immutable
set search_path = public, pg_temp
as $$
  select array(select t.tag from public._review_host_tags() t order by t.sort_order);
$$;

-- 허용 목록 안, 중복 없음, 0~6개, null 원소 없음
create or replace function public._review_host_tags_valid(p_tags text[])
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_tags is not null
     and cardinality(p_tags) <= 6
     and array_position(p_tags, null) is null
     and p_tags <@ public._review_host_tag_codes()
     and cardinality(p_tags) = (select count(distinct u.tag) from unnest(p_tags) as u (tag));
$$;

-- ===========================================================================
-- 3. meeting_reviews: 후기 한 건 = 게임·시나리오 평가(공개) + 모임장 칭찬 태그(익명 집계)
-- ===========================================================================
create table public.meeting_reviews (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  -- 작성할 때 모임의 game_id를 복사한다. 게임이 삭제되면 연결만 끊긴다(집계·목록에서 빠진다).
  game_id uuid references public.games (id) on delete set null,
  game_rating smallint,
  difficulty text,
  comment text,
  has_spoiler boolean not null default false,
  host_tags text[] not null default '{}',
  is_hidden boolean not null default false,
  hidden_reason text,
  hidden_at timestamptz,
  hidden_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meeting_reviews_meeting_reviewer_key unique (meeting_id, reviewer_id),
  constraint meeting_reviews_game_rating_range check (game_rating is null or game_rating between 1 and 5),
  constraint meeting_reviews_difficulty_value check (difficulty is null or difficulty in ('easy', 'normal', 'hard')),
  constraint meeting_reviews_comment_length check (comment is null or char_length(comment) between 1 and 200),
  constraint meeting_reviews_comment_trimmed check (comment is null or comment !~ '^[[:space:]]|[[:space:]]$'),
  -- 난이도·한 줄 평·스포일러 표시는 별점이 있을 때만
  constraint meeting_reviews_rating_required check (
    game_rating is not null or (difficulty is null and comment is null and not has_spoiler)
  ),
  constraint meeting_reviews_spoiler_needs_comment check (not has_spoiler or comment is not null),
  constraint meeting_reviews_host_tags_valid check (public._review_host_tags_valid(host_tags)),
  -- 별점과 칭찬 태그 중 하나 이상
  constraint meeting_reviews_not_empty check (game_rating is not null or cardinality(host_tags) > 0),
  constraint meeting_reviews_hidden_reason_length check (hidden_reason is null or char_length(hidden_reason) between 1 and 200),
  constraint meeting_reviews_hidden_consistency check (
    (is_hidden and hidden_at is not null and hidden_reason is not null)
    or (not is_hidden and hidden_at is null and hidden_reason is null and hidden_by is null)
  )
);
-- "게임이 없는 모임이면 게임 필드는 모두 null"은 작성 시점의 모임 정보가 필요해 RPC가 강제한다
-- (game_id로 check를 걸면 게임 삭제 시 set null이 check에 걸린다).

-- 게임 페이지(목록·집계), 내 후기, 모임장 칭찬 집계, 관리자 목록
create index meeting_reviews_game_created_idx on public.meeting_reviews (game_id, created_at desc) where not is_hidden;
create index meeting_reviews_reviewer_idx on public.meeting_reviews (reviewer_id);
create index meeting_reviews_host_praise_idx on public.meeting_reviews (meeting_id)
  where not is_hidden and cardinality(host_tags) > 0;
create index meeting_reviews_created_idx on public.meeting_reviews (created_at desc, id);

create trigger meeting_reviews_set_updated_at before update on public.meeting_reviews
  for each row execute function public.set_updated_at();

alter table public.meeting_reviews enable row level security;
-- 정책·권한 없음: anon·authenticated는 테이블을 직접 읽거나 쓸 수 없다(RPC만).
revoke all on public.meeting_reviews from anon, authenticated;

-- ===========================================================================
-- 4. 후기 신고: 기존 'user' 신고 + 어떤 후기인지 참조(관리자 화면용). 신고자에게는 컬럼 grant를 주지 않는다.
-- ===========================================================================
alter table public.reports
  add column target_review_id uuid references public.meeting_reviews (id) on delete set null;
create index reports_target_review_idx on public.reports (target_review_id) where target_review_id is not null;

-- ===========================================================================
-- 5. 모임 입력 검증 교체: 게임은 활성이고 모임 카테고리와 같아야 한다
-- ===========================================================================
-- 마이그레이션 3의 _meeting_input 본문 그대로 + '(마이그레이션 10)' 표시 줄만 추가.
-- 카테고리 일치 검사는 생성, 또는 수정에서 게임이나 카테고리가 바뀐 경우에만 한다(둘 다 그대로면 기존 값 유지 허용 —
-- 비활성 게임·공간 규칙과 같은 원칙). create_meeting·update_meeting은 이 함수를 이름으로 부르므로 다시 만들지 않는다.
create or replace function public._meeting_input(p jsonb, p_current public.meetings)
returns public.meetings
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  r public.meetings;
  v_is_create boolean := (p_current.id is null);
  v_venue public.venues;
  v_text text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    perform public._err('VALIDATION_FAILED', 'input');
  end if;
  if not v_is_create then
    r := p_current;
  end if;

  -- 카테고리
  r.category_id := public._j_text(p, 'category_id');
  if r.category_id is null or not exists (
    select 1 from public.categories c
    where c.id = r.category_id
      and (c.is_active or (not v_is_create and c.id = p_current.category_id))
  ) then
    perform public._err('VALIDATION_FAILED', 'category_id');
  end if;

  -- 게임: game_id와 game_name은 동시에 지정할 수 없다
  r.game_id := public._j_uuid(p, 'game_id');
  r.game_name := public._j_text(p, 'game_name');
  if r.game_id is not null and r.game_name is not null then
    perform public._err('VALIDATION_FAILED', 'game');
  end if;
  if r.game_name is not null and char_length(r.game_name) > 40 then
    perform public._err('VALIDATION_FAILED', 'game_name');
  end if;
  if r.game_id is not null and not exists (
    select 1 from public.games g
    where g.id = r.game_id
      and (g.is_active or (not v_is_create and g.id is not distinct from p_current.game_id))
  ) then
    perform public._err('VALIDATION_FAILED', 'game_id');
  end if;
  if r.game_id is not null -- (마이그레이션 10) 게임 카테고리 = 모임 카테고리
     and (v_is_create or r.game_id is distinct from p_current.game_id or r.category_id is distinct from p_current.category_id) -- (마이그레이션 10)
     and not exists (select 1 from public.games g where g.id = r.game_id and g.category_id = r.category_id) -- (마이그레이션 10)
  then -- (마이그레이션 10)
    perform public._err('VALIDATION_FAILED', 'game_id'); -- (마이그레이션 10)
  end if; -- (마이그레이션 10)

  -- 제목·소개·유의사항
  r.title := public._j_text(p, 'title');
  if r.title is null or char_length(r.title) < 2 or char_length(r.title) > 60 then
    perform public._err('VALIDATION_FAILED', 'title');
  end if;
  r.description := coalesce(public._j_text(p, 'description'), '');
  if char_length(r.description) > 2000 then
    perform public._err('VALIDATION_FAILED', 'description');
  end if;
  r.notice := public._j_text(p, 'notice');
  if r.notice is not null and char_length(r.notice) > 1000 then
    perform public._err('VALIDATION_FAILED', 'notice');
  end if;

  -- 일시
  r.start_at := public._j_timestamptz(p, 'start_at');
  if r.start_at is null then
    perform public._err('VALIDATION_FAILED', 'start_at');
  end if;
  r.duration_minutes := public._j_int(p, 'duration_minutes');
  if r.duration_minutes is null or r.duration_minutes < 30 or r.duration_minutes > 720 then
    perform public._err('VALIDATION_FAILED', 'duration_minutes');
  end if;
  if v_is_create or r.start_at <> p_current.start_at then
    if r.start_at < now() + interval '30 minutes' or r.start_at > now() + interval '90 days' then
      perform public._err('VALIDATION_FAILED', 'start_at');
    end if;
  end if;
  r.end_at := r.start_at + make_interval(mins => r.duration_minutes);

  -- 권역·장소
  r.region_code := public._j_text(p, 'region_code');
  if r.region_code is null or not exists (
    select 1 from public.regions rg
    where rg.code = r.region_code
      and (rg.is_active or (not v_is_create and rg.code = p_current.region_code))
  ) then
    perform public._err('VALIDATION_FAILED', 'region_code');
  end if;
  r.venue_id := public._j_uuid(p, 'venue_id');
  if r.venue_id is not null then
    select * into v_venue from public.venues v where v.id = r.venue_id;
    if not found
      or (not v_venue.is_public and (v_is_create or r.venue_id is distinct from p_current.venue_id))
      or v_venue.region_code <> r.region_code
    then
      perform public._err('VALIDATION_FAILED', 'venue_id');
    end if;
  end if;
  r.venue_note := public._j_text(p, 'venue_note');
  if r.venue_note is not null and char_length(r.venue_note) > 60 then
    perform public._err('VALIDATION_FAILED', 'venue_note');
  end if;

  -- 인원 (모임장 포함)
  r.min_participants := public._j_int(p, 'min_participants');
  r.max_participants := public._j_int(p, 'max_participants');
  if r.min_participants is null or r.min_participants < 2 or r.min_participants > 30 then
    perform public._err('VALIDATION_FAILED', 'min_participants');
  end if;
  if r.max_participants is null or r.max_participants < 2 or r.max_participants > 30 then
    perform public._err('VALIDATION_FAILED', 'max_participants');
  end if;
  if r.min_participants > r.max_participants then
    perform public._err('VALIDATION_FAILED', 'min_participants');
  end if;

  -- 난이도·승인 방식·대기
  v_text := public._j_text(p, 'skill_level');
  if v_text is null or not (v_text = any (enum_range(null::public.skill_level)::text[])) then
    perform public._err('VALIDATION_FAILED', 'skill_level');
  end if;
  r.skill_level := v_text::public.skill_level;
  v_text := public._j_text(p, 'approval_mode');
  if v_text is null or not (v_text = any (enum_range(null::public.approval_mode)::text[])) then
    perform public._err('VALIDATION_FAILED', 'approval_mode');
  end if;
  r.approval_mode := v_text::public.approval_mode;
  r.allow_waitlist := coalesce(public._j_bool(p, 'allow_waitlist'), true);

  -- 홀덤(비금전) 동의: 생성 시 또는 홀덤으로 바꿀 때
  if r.category_id = 'holdem_social'
     and (v_is_create or p_current.category_id <> 'holdem_social')
     and coalesce(public._j_bool(p, 'holdem_policy_agreed'), false) = false
  then
    perform public._err('HOLDEM_AGREEMENT_REQUIRED');
  end if;

  return r;
end;
$$;

-- ===========================================================================
-- 6. 내부 보조: 게임 JSON·평점 요약, 후기 자격, 후기 JSON
-- ===========================================================================

-- 공개 집계: 숨긴 후기·숨긴 모임의 후기는 빼고, 별점이 있는 후기만. average는 소수 1자리(없으면 null).
create or replace function public._game_rating_summary(p_game_id uuid)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'average', case when count(*) = 0 then null else round(avg(r.game_rating)::numeric, 1) end,
    'count', count(*),
    'difficulty', jsonb_build_object(
      'easy', count(*) filter (where r.difficulty = 'easy'),
      'normal', count(*) filter (where r.difficulty = 'normal'),
      'hard', count(*) filter (where r.difficulty = 'hard')
    )
  )
  from public.meeting_reviews r
  join public.meetings m on m.id = r.meeting_id
  where r.game_id = p_game_id
    and r.game_rating is not null
    and not r.is_hidden
    and not m.is_hidden;
$$;

-- 게임 한 건 → 프론트 Game 모양. 공개·관리자 화면이 같이 쓴다(공개 RPC는 활성 게임만 넘긴다).
create or replace function public._game_json(g public.games)
returns jsonb
language sql
stable
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
  select case when g.id is null then null else jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'categoryId', g.category_id,
    'minPlayers', g.min_players,
    'maxPlayers', g.max_players,
    'playMinutes', g.play_minutes,
    'isStory', g.is_story,
    'description', g.description,
    'isActive', g.is_active,
    'createdAt', g.created_at,
    'ratingSummary', public._game_rating_summary(g.id)
  ) end;
$$;

-- 후기 자격(모임 기준). 계정 상태는 호출자가 먼저 확인한다. null이면 자격 있음.
-- 판단 순서: cancelled → hidden → not_participant(확정 참가 행 없음, 모임장 포함) → not_ended → window_closed(종료 14일 후) → absent
create or replace function public._review_ineligible_reason(p_meeting public.meetings, p_uid uuid)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_row public.meeting_participants;
begin
  if p_meeting.status = 'cancelled' then
    return 'cancelled';
  end if;
  if p_meeting.is_hidden then
    return 'hidden';
  end if;
  select * into v_row from public.meeting_participants mp
  where mp.meeting_id = p_meeting.id and mp.user_id = p_uid;
  if not found or v_row.status <> 'confirmed' then
    return 'not_participant';
  end if;
  if p_meeting.end_at > now() then
    return 'not_ended';
  end if;
  if now() > p_meeting.end_at + interval '14 days' then
    return 'window_closed';
  end if;
  if v_row.attendance = 'absent' then
    return 'absent';
  end if;
  return null;
end;
$$;

-- 숨긴 모임은 관련 있는 사람(모임장·관리자·참가 행이 있는 사람)에게만 존재를 알린다. 아니면 NOT_FOUND.
create or replace function public._review_meeting_visible(p_meeting public.meetings, p_uid uuid)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select not p_meeting.is_hidden
      or p_meeting.host_id is not distinct from p_uid
      or public.is_admin()
      or exists (select 1 from public.meeting_participants mp where mp.meeting_id = p_meeting.id and mp.user_id = p_uid);
$$;

-- 작성자 본인에게 보여 주는 후기(숨김 여부·사유 포함)
create or replace function public._review_json(r public.meeting_reviews)
returns jsonb
language sql
stable
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
  select case when r.id is null then null else jsonb_build_object(
    'id', r.id,
    'meetingId', r.meeting_id,
    'gameId', r.game_id,
    'gameRating', r.game_rating,
    'difficulty', r.difficulty,
    'comment', r.comment,
    'hasSpoiler', r.has_spoiler,
    'hostTags', to_jsonb(r.host_tags),
    'isHidden', r.is_hidden,
    'hiddenReason', r.hidden_reason,
    'createdAt', r.created_at,
    'updatedAt', r.updated_at
  ) end;
$$;

-- ===========================================================================
-- 7. 작성자 RPC
-- ===========================================================================

-- 후기 작성·수정(모임 하나·사람 하나에 1개). 키: game_rating?, difficulty?, comment?, has_spoiler?, host_tags?
-- 판단 순서: 계정(_require_actor: 로그인·프로필·탈퇴 요청·이용 제한·최초 설정) → 모임 없음/숨김(무관) NOT_FOUND
--   → 자격 REVIEW_NOT_ELIGIBLE(detail = cancelled|hidden|not_participant|not_ended|window_closed|absent) → 입력 VALIDATION_FAILED
-- 입력 검증 순서: game_rating → difficulty → comment → has_spoiler → host_tags → 게임 없는 모임의 게임 필드
--   → 별점 필수(난이도·한 줄 평) → 모임장 자기 칭찬·탈퇴한 모임장 → 빈 후기(empty)
create or replace function public.upsert_meeting_review(p_meeting_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid;
  v_meeting public.meetings;
  v_reason text;
  v_rating int;
  v_difficulty text;
  v_comment text;
  v_spoiler boolean;
  v_tags text[] := '{}';
  v_elem jsonb;
  v_existing public.meeting_reviews;
  v_id uuid;
  v_fields text[];
begin
  v_uid := public._require_actor(true, false);
  if p is null or jsonb_typeof(p) <> 'object' then
    perform public._err('VALIDATION_FAILED', 'input');
  end if;

  select * into v_meeting from public.meetings where id = p_meeting_id;
  if not found or not public._review_meeting_visible(v_meeting, v_uid) then
    perform public._err('NOT_FOUND');
  end if;
  v_reason := public._review_ineligible_reason(v_meeting, v_uid);
  if v_reason is not null then
    perform public._err('REVIEW_NOT_ELIGIBLE', v_reason);
  end if;

  -- 입력
  v_rating := public._j_int(p, 'game_rating');
  if v_rating is not null and (v_rating < 1 or v_rating > 5) then
    perform public._err('VALIDATION_FAILED', 'game_rating');
  end if;
  v_difficulty := public._j_text(p, 'difficulty');
  if v_difficulty is not null and v_difficulty not in ('easy', 'normal', 'hard') then
    perform public._err('VALIDATION_FAILED', 'difficulty');
  end if;
  v_comment := public._j_text(p, 'comment');
  if v_comment is not null and char_length(v_comment) > 200 then
    perform public._err('VALIDATION_FAILED', 'comment');
  end if;
  v_spoiler := coalesce(public._j_bool(p, 'has_spoiler'), false);
  if p ? 'host_tags' and jsonb_typeof(p -> 'host_tags') <> 'null' then
    if jsonb_typeof(p -> 'host_tags') <> 'array' then
      perform public._err('VALIDATION_FAILED', 'host_tags');
    end if;
    for v_elem in select value from jsonb_array_elements(p -> 'host_tags') loop
      if jsonb_typeof(v_elem) <> 'string'
        or not ((v_elem #>> '{}') = any (public._review_host_tag_codes()))
        or (v_elem #>> '{}') = any (v_tags)
      then
        perform public._err('VALIDATION_FAILED', 'host_tags');
      end if;
      v_tags := v_tags || (v_elem #>> '{}');
    end loop;
    if cardinality(v_tags) > 6 then
      perform public._err('VALIDATION_FAILED', 'host_tags');
    end if;
  end if;

  if v_meeting.game_id is null then
    -- 게임이 연결되지 않은 모임: 게임 필드는 모두 비어 있어야 한다
    if v_rating is not null then
      perform public._err('VALIDATION_FAILED', 'game_rating');
    end if;
    if v_difficulty is not null then
      perform public._err('VALIDATION_FAILED', 'difficulty');
    end if;
    if v_comment is not null then
      perform public._err('VALIDATION_FAILED', 'comment');
    end if;
    if v_spoiler then
      perform public._err('VALIDATION_FAILED', 'has_spoiler');
    end if;
  elsif v_rating is null and (v_difficulty is not null or v_comment is not null) then
    perform public._err('VALIDATION_FAILED', 'game_rating');
  end if;
  -- 스포일러 표시는 한 줄 평이 있을 때만 의미가 있다(한 줄 평 없이 보내면 false로 저장)
  v_spoiler := v_spoiler and v_comment is not null;

  if cardinality(v_tags) > 0 and (v_meeting.host_id is null or v_meeting.host_id = v_uid) then
    -- 모임장 자기 칭찬 금지, 탈퇴(계정 삭제)한 모임장은 칭찬할 수 없다
    perform public._err('VALIDATION_FAILED', 'host_tags');
  end if;
  if v_rating is null and cardinality(v_tags) = 0 then
    perform public._err('VALIDATION_FAILED', 'empty');
  end if;

  -- 같은 사용자의 같은 모임 후기 동시 저장을 직렬화(작성/수정 판단과 감사 기록이 어긋나지 않게)
  perform pg_advisory_xact_lock(hashtext('hanpan.meeting_review'), hashtext(v_uid::text || ':' || p_meeting_id::text));
  select * into v_existing from public.meeting_reviews
  where meeting_id = p_meeting_id and reviewer_id = v_uid
  for update;

  if not found then
    insert into public.meeting_reviews (
      meeting_id, reviewer_id, game_id, game_rating, difficulty, comment, has_spoiler, host_tags
    ) values (
      p_meeting_id, v_uid, v_meeting.game_id, v_rating, v_difficulty, v_comment, v_spoiler, v_tags
    )
    returning id into v_id;
    perform public._audit(v_uid, 'review.create', 'review', v_id::text,
      jsonb_build_object('meeting_id', p_meeting_id, 'has_rating', v_rating is not null, 'tag_count', cardinality(v_tags)));
    return v_id;
  end if;

  v_fields := array_remove(array[
    case when v_rating is distinct from v_existing.game_rating::int then 'game_rating' end,
    case when v_difficulty is distinct from v_existing.difficulty then 'difficulty' end,
    case when v_comment is distinct from v_existing.comment then 'comment' end,
    case when v_spoiler is distinct from v_existing.has_spoiler then 'has_spoiler' end,
    case when v_tags is distinct from v_existing.host_tags then 'host_tags' end
  ], null);
  update public.meeting_reviews
  set game_rating = v_rating,
      difficulty = v_difficulty,
      comment = v_comment,
      has_spoiler = v_spoiler,
      host_tags = v_tags
  where id = v_existing.id;
  perform public._audit(v_uid, 'review.update', 'review', v_existing.id::text,
    jsonb_build_object('meeting_id', p_meeting_id, 'fields', to_jsonb(v_fields)));
  return v_existing.id;
end;
$$;

-- 내 후기 삭제. 기간(종료 후 14일) 안에만. 이용 제한 계정도 자기 후기는 지울 수 있다(피해 축소).
-- 순서: 계정(_require_actor(false, true)) → 모임 없음 NOT_FOUND → 내 후기 없음 NOT_FOUND → 기간 지남 REVIEW_NOT_ELIGIBLE(window_closed)
create or replace function public.delete_my_meeting_review(p_meeting_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid;
  v_meeting public.meetings;
  v_review public.meeting_reviews;
begin
  v_uid := public._require_actor(false, true);
  select * into v_meeting from public.meetings where id = p_meeting_id;
  if not found then
    perform public._err('NOT_FOUND');
  end if;
  select * into v_review from public.meeting_reviews
  where meeting_id = p_meeting_id and reviewer_id = v_uid
  for update;
  if not found then
    perform public._err('NOT_FOUND');
  end if;
  if now() > v_meeting.end_at + interval '14 days' then
    perform public._err('REVIEW_NOT_ELIGIBLE', 'window_closed');
  end if;
  delete from public.meeting_reviews where id = v_review.id;
  perform public._audit(v_uid, 'review.delete', 'review', v_review.id::text,
    jsonb_build_object('meeting_id', p_meeting_id));
end;
$$;

-- 이 모임에 대한 내 후기와 자격. 반환: { review|null, eligibility: { canReview, reason, deadline }, meetingHasGame, isHost }
-- reason: upsert와 같은 순서 — 계정(account_deletion_requested|account_restricted|profile_incomplete) → 모임 기준 사유.
-- 모임이 없거나 볼 수 없으면 NOT_FOUND.
create or replace function public.get_my_meeting_review(p_meeting_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
declare
  v_uid uuid := auth.uid();
  v_meeting public.meetings;
  v_status public.account_status;
  v_terms timestamptz;
  v_reason text;
begin
  if v_uid is null then
    perform public._err('AUTH_REQUIRED');
  end if;
  select * into v_meeting from public.meetings where id = p_meeting_id;
  if not found or not public._review_meeting_visible(v_meeting, v_uid) then
    perform public._err('NOT_FOUND');
  end if;
  select p.status, up.terms_agreed_at into v_status, v_terms
  from public.profiles p left join public.user_private up on up.user_id = p.id
  where p.id = v_uid;
  if not found then
    v_reason := 'profile_incomplete';
  elsif v_status = 'deletion_requested' then
    v_reason := 'account_deletion_requested';
  elsif v_status = 'restricted' then
    v_reason := 'account_restricted';
  elsif v_terms is null then
    v_reason := 'profile_incomplete';
  else
    v_reason := public._review_ineligible_reason(v_meeting, v_uid);
  end if;
  return jsonb_build_object(
    'review', (
      select public._review_json(r) from public.meeting_reviews r
      where r.meeting_id = p_meeting_id and r.reviewer_id = v_uid
    ),
    'eligibility', jsonb_build_object(
      'canReview', v_reason is null,
      'reason', v_reason,
      'deadline', v_meeting.end_at + interval '14 days'
    ),
    'meetingHasGame', v_meeting.game_id is not null,
    'isHost', v_meeting.host_id is not distinct from v_uid
  );
end;
$$;

-- 내가 후기를 쓴 모임 id 목록(내 모임 '완료' 탭 배지용). 최근 500개.
create or replace function public.list_my_review_meeting_ids()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform public._err('AUTH_REQUIRED');
  end if;
  return coalesce((
    select jsonb_agg(s.meeting_id order by s.created_at desc, s.meeting_id)
    from (
      select r.meeting_id, r.created_at from public.meeting_reviews r
      where r.reviewer_id = v_uid
      order by r.created_at desc, r.meeting_id
      limit 500
    ) s
  ), '[]'::jsonb);
end;
$$;

-- 스토리형 게임 안내용: 로그인 사용자가 같은 게임의 끝난(취소 아님) 모임에 확정 참가했고 결석이 아니면 true
create or replace function public.has_played_game(p_game_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    perform public._err('AUTH_REQUIRED');
  end if;
  return exists (
    select 1
    from public.meeting_participants mp
    join public.meetings m on m.id = mp.meeting_id
    where mp.user_id = v_uid
      and mp.status = 'confirmed'
      and mp.attendance <> 'absent'
      and m.game_id = p_game_id
      and m.status <> 'cancelled'
      and m.end_at <= now()
  );
end;
$$;

-- 후기 작성자 신고: 공개 화면에는 작성자 id가 없으므로 후기 id로 받는다(docs/SECURITY.md §3.2).
-- 내부적으로 기존 submit_report('user', 작성자)를 호출해 같은 규칙(이용 제한 허용·자기 신고·하루 10건·중복)을 따르고,
-- 접수된 신고 행에 target_review_id를 남긴다. 숨긴 후기·숨긴 모임의 후기·한 줄 평이 없는 후기(공개되지 않음)는 NOT_FOUND.
-- 순서: 계정 → 인자(target_id·reason·body) → 후기 없음/비공개 NOT_FOUND → 자기 후기 CANNOT_REPORT_SELF → 하루 10건 → 중복
create or replace function public.submit_review_report(
  p_review_id uuid,
  p_reason public.report_reason,
  p_body text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid;
  v_body text;
  v_reviewer uuid;
  v_id uuid;
begin
  v_uid := public._require_actor(true, true);
  if p_review_id is null then
    perform public._err('VALIDATION_FAILED', 'target_id');
  end if;
  if p_reason is null then
    perform public._err('VALIDATION_FAILED', 'reason');
  end if;
  v_body := coalesce(public._clean_text(p_body), '');
  if char_length(v_body) > 1000 then
    perform public._err('VALIDATION_FAILED', 'body');
  end if;
  if p_reason = 'other' and v_body = '' then
    perform public._err('VALIDATION_FAILED', 'body');
  end if;

  select r.reviewer_id into v_reviewer
  from public.meeting_reviews r
  join public.meetings m on m.id = r.meeting_id
  where r.id = p_review_id and not r.is_hidden and not m.is_hidden and r.comment is not null;
  if not found then
    perform public._err('NOT_FOUND');
  end if;
  if v_reviewer = v_uid then
    perform public._err('CANNOT_REPORT_SELF');
  end if;

  v_id := public.submit_report('user'::public.report_target, v_reviewer, p_reason, p_body);
  update public.reports set target_review_id = p_review_id where id = v_id;
  return v_id;
end;
$$;

-- ===========================================================================
-- 8. 공개 조회 RPC (anon 가능). 후기 테이블에 직접 권한이 없으므로 security definer + 명시 필터.
--    출력에 reviewer_id·user id를 넣지 않는다(작성자 닉네임만).
-- ===========================================================================

-- 활성 게임 한 건(+ 평점 요약). 없거나 비활성이면 null.
create or replace function public.get_game(p_game_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public._game_json(g) from public.games g where g.id = p_game_id and g.is_active;
$$;

-- 모임 폼·게임 선택용 활성 게임 목록(+ 평점 요약). 카테고리 정렬 → 이름 순, 최대 100.
-- p_q: 이름 부분 일치(앞뒤 공백 제거, 50자, LIKE 메타문자 이스케이프). 모르는 카테고리는 0건.
create or replace function public.list_public_games(p_q text default null, p_category text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_q text := left(public._clean_text(p_q), 50);
  v_pattern text;
begin
  if v_q is not null then
    v_pattern := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;
  return coalesce((
    select jsonb_agg(public._game_json(s.grow) order by s.category_order, s.name, s.id)
    from (
      select g as grow, c.sort_order as category_order, g.name, g.id
      from public.games g
      join public.categories c on c.id = g.category_id
      where g.is_active
        and (p_category is null or g.category_id = p_category)
        and (v_pattern is null or g.name ilike v_pattern escape '\')
      order by c.sort_order, g.name, g.id
      limit 100
    ) s
  ), '[]'::jsonb);
end;
$$;

-- 게임 페이지 후기 목록: 숨긴 후기·숨긴 모임의 후기 제외, 한 줄 평이 있는 후기만. 최신순, limit 1~50.
-- 반환: { items: [{ id, gameRating, difficulty, comment, hasSpoiler, authorNickname, createdAt }], total }
-- 비활성·없는 게임이면 빈 목록.
create or replace function public.list_game_reviews(p_game_id uuid, p_limit int default 20, p_offset int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  with visible as (
    select r.id, r.game_rating, r.difficulty, r.comment, r.has_spoiler, r.created_at, p.nickname
    from public.meeting_reviews r
    join public.meetings m on m.id = r.meeting_id
    join public.games g on g.id = r.game_id
    left join public.profiles p on p.id = r.reviewer_id
    where r.game_id = p_game_id
      and g.is_active
      and not r.is_hidden
      and not m.is_hidden
      and r.comment is not null
  ),
  page as (
    select * from visible v
    order by v.created_at desc, v.id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pg.id,
        'gameRating', pg.game_rating,
        'difficulty', pg.difficulty,
        'comment', pg.comment,
        'hasSpoiler', pg.has_spoiler,
        'authorNickname', coalesce(pg.nickname, '탈퇴한 사용자'),
        'createdAt', pg.created_at
      ) order by pg.created_at desc, pg.id)
      from page pg
    ), '[]'::jsonb),
    'total', (select count(*) from visible)
  )
  into v_result;
  return v_result;
end;
$$;

-- 모임장 칭찬(익명 집계): 숨긴 후기·숨긴 모임 제외, 작성자 ≠ 모임장. 누가 남겼는지는 내보내지 않는다.
-- 반환: { total(칭찬 태그를 1개 이상 남긴 후기 수), tags: [{ tag, count }](많은 순 → 허용 목록 순, 0건 제외) }
create or replace function public.get_host_praise(p_host_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with praised as (
    select r.host_tags
    from public.meeting_reviews r
    join public.meetings m on m.id = r.meeting_id
    where m.host_id = p_host_id
      and r.reviewer_id <> p_host_id
      and not r.is_hidden
      and not m.is_hidden
      and cardinality(r.host_tags) > 0
  ),
  counted as (
    select d.tag, d.sort_order, count(*)::int as cnt
    from praised pr
    cross join lateral unnest(pr.host_tags) as u (tag)
    join public._review_host_tags() d on d.tag = u.tag
    group by d.tag, d.sort_order
  )
  select jsonb_build_object(
    'total', (select count(*) from praised),
    'tags', coalesce((
      select jsonb_agg(jsonb_build_object('tag', c.tag, 'count', c.cnt) order by c.cnt desc, c.sort_order)
      from counted c
    ), '[]'::jsonb)
  );
$$;

-- ===========================================================================
-- 9. 관리자 RPC (is_admin() 아니면 NOT_ADMIN)
-- ===========================================================================

-- 후기 목록(숨김 포함). 반환: { items: AdminReview[], total }. 최신순, limit 1~50.
create or replace function public.admin_list_reviews(
  p_hidden_only boolean default false,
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
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;
  with filtered as (
    select r.*
    from public.meeting_reviews r
    where not coalesce(p_hidden_only, false) or r.is_hidden
  ),
  page as (
    select f.* from filtered f
    order by f.created_at desc, f.id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'meetingId', p.meeting_id,
        'meetingTitle', m.title,
        'gameId', p.game_id,
        'gameName', g.name,
        'reviewerId', p.reviewer_id,
        'reviewerNickname', rp.nickname,
        'gameRating', p.game_rating,
        'difficulty', p.difficulty,
        'comment', p.comment,
        'hasSpoiler', p.has_spoiler,
        'hostTags', to_jsonb(p.host_tags),
        'isHidden', p.is_hidden,
        'hiddenReason', p.hidden_reason,
        'hiddenAt', p.hidden_at,
        'createdAt', p.created_at,
        'updatedAt', p.updated_at
      ) order by p.created_at desc, p.id)
      from page p
      join public.meetings m on m.id = p.meeting_id
      left join public.games g on g.id = p.game_id
      left join public.profiles rp on rp.id = p.reviewer_id
    ), '[]'::jsonb),
    'total', (select count(*) from filtered)
  )
  into v_result;
  return v_result;
end;
$$;

-- 후기 숨김/해제. 숨길 때 사유 필수(≤200), 해제 시 사유·시각·처리자 null. audit admin.review_hidden(hidden)
create or replace function public.admin_set_review_hidden(
  p_review_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_reason text;
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;
  if p_hidden is null then
    perform public._err('VALIDATION_FAILED', 'hidden');
  end if;
  v_reason := public._clean_text(p_reason);
  if p_hidden and (v_reason is null or char_length(v_reason) > 200) then
    perform public._err('VALIDATION_FAILED', 'reason');
  end if;
  perform 1 from public.meeting_reviews where id = p_review_id for update;
  if not found then
    perform public._err('NOT_FOUND');
  end if;

  update public.meeting_reviews
  set is_hidden = p_hidden,
      hidden_reason = case when p_hidden then v_reason end,
      hidden_at = case when p_hidden then now() end,
      hidden_by = case when p_hidden then v_uid end
  where id = p_review_id;

  perform public._audit(v_uid, 'admin.review_hidden', 'review', p_review_id::text,
    jsonb_build_object('hidden', p_hidden));
end;
$$;

-- 게임 목록(비활성 포함, 평점 요약 포함). 카테고리 정렬 → 이름 순, 최대 500.
create or replace function public.admin_list_games()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;
  return coalesce((
    select jsonb_agg(public._game_json(s.grow) order by s.category_order, s.name, s.id)
    from (
      select g as grow, c.sort_order as category_order, g.name, g.id
      from public.games g
      join public.categories c on c.id = g.category_id
      order by c.sort_order, g.name, g.id
      limit 500
    ) s
  ), '[]'::jsonb);
end;
$$;

-- 관리자 신고 목록 교체: 후기 신고면 reviewId·reviewComment를 함께 준다.
-- 마이그레이션 7의 admin_list_report_items 본문 그대로 + '(마이그레이션 10)' 표시 줄만 추가.
create or replace function public.admin_list_report_items(
  p_status public.report_status default null,
  p_limit int default 50,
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
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  if not public.is_admin() then
    perform public._err('NOT_ADMIN');
  end if;

  with filtered as (
    select r.*
    from public.reports r
    where p_status is null or r.status = p_status
  ),
  page as (
    select f.* from filtered f
    order by f.created_at desc, f.id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'targetType', p.target_type,
          'targetId', coalesce(p.target_meeting_id, p.target_user_id),
          'targetLabel', case when p.target_type = 'meeting' then m.title else tp.nickname end,
          'targetHidden', case when p.target_type = 'meeting' then m.is_hidden end,
          'reason', p.reason,
          'body', p.body,
          'status', p.status,
          'adminNote', p.admin_note,
          'reporterId', p.reporter_id,
          'reporterNickname', rp.nickname,
          'handledAt', p.handled_at,
          'createdAt', p.created_at
        )
        || jsonb_build_object('reviewId', p.target_review_id, 'reviewComment', rv.comment) -- (마이그레이션 10)
        order by p.created_at desc, p.id
      )
      from page p
      left join public.meetings m on m.id = p.target_meeting_id
      left join public.profiles tp on tp.id = p.target_user_id
      left join public.profiles rp on rp.id = p.reporter_id
      left join public.meeting_reviews rv on rv.id = p.target_review_id -- (마이그레이션 10)
    ), '[]'::jsonb),
    'total', (select count(*) from filtered)
  )
  into v_result;
  return v_result;
end;
$$;

-- ===========================================================================
-- 10. EXECUTE 권한 — 함수마다 회수 후 필요한 역할에만 다시 준다.
-- ===========================================================================

-- 내부용(트리거·보조): 누구에게도 주지 않는다.
revoke all on function public._games_before_write() from public, anon, authenticated;
revoke all on function public._review_host_tags() from public, anon, authenticated;
revoke all on function public._review_host_tag_codes() from public, anon, authenticated;
revoke all on function public._review_host_tags_valid(text[]) from public, anon, authenticated;
revoke all on function public._meeting_input(jsonb, public.meetings) from public, anon, authenticated;
revoke all on function public._game_rating_summary(uuid) from public, anon, authenticated;
revoke all on function public._game_json(public.games) from public, anon, authenticated;
revoke all on function public._review_ineligible_reason(public.meetings, uuid) from public, anon, authenticated;
revoke all on function public._review_meeting_visible(public.meetings, uuid) from public, anon, authenticated;
revoke all on function public._review_json(public.meeting_reviews) from public, anon, authenticated;

-- 공개 조회(anon 포함)
revoke all on function public.get_game(uuid) from public, anon, authenticated;
revoke all on function public.list_public_games(text, text) from public, anon, authenticated;
revoke all on function public.list_game_reviews(uuid, int, int) from public, anon, authenticated;
revoke all on function public.get_host_praise(uuid) from public, anon, authenticated;
grant execute on function public.get_game(uuid) to anon, authenticated;
grant execute on function public.list_public_games(text, text) to anon, authenticated;
grant execute on function public.list_game_reviews(uuid, int, int) to anon, authenticated;
grant execute on function public.get_host_praise(uuid) to anon, authenticated;

-- 로그인 사용자 전용(관리자 RPC 포함 — 관리자 확인은 함수 안에서 is_admin())
revoke all on function public.upsert_meeting_review(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.delete_my_meeting_review(uuid) from public, anon, authenticated;
revoke all on function public.get_my_meeting_review(uuid) from public, anon, authenticated;
revoke all on function public.list_my_review_meeting_ids() from public, anon, authenticated;
revoke all on function public.has_played_game(uuid) from public, anon, authenticated;
revoke all on function public.submit_review_report(uuid, public.report_reason, text) from public, anon, authenticated;
revoke all on function public.admin_list_reviews(boolean, int, int) from public, anon, authenticated;
revoke all on function public.admin_set_review_hidden(uuid, boolean, text) from public, anon, authenticated;
revoke all on function public.admin_list_games() from public, anon, authenticated;
revoke all on function public.admin_list_report_items(public.report_status, int, int) from public, anon, authenticated;
grant execute on function public.upsert_meeting_review(uuid, jsonb) to authenticated;
grant execute on function public.delete_my_meeting_review(uuid) to authenticated;
grant execute on function public.get_my_meeting_review(uuid) to authenticated;
grant execute on function public.list_my_review_meeting_ids() to authenticated;
grant execute on function public.has_played_game(uuid) to authenticated;
grant execute on function public.submit_review_report(uuid, public.report_reason, text) to authenticated;
grant execute on function public.admin_list_reviews(boolean, int, int) to authenticated;
grant execute on function public.admin_set_review_hidden(uuid, boolean, text) to authenticated;
grant execute on function public.admin_list_games() to authenticated;
grant execute on function public.admin_list_report_items(public.report_status, int, int) to authenticated;
