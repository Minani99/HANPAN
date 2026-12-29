-- HANPAN 마이그레이션 14: 앱 안 알림과 켜기/끄기 설정 — notifications·notification_settings 테이블 + 트리거 2개 + RPC 5개
-- 명세: docs/DB_SCHEMA.md §2.8·§9.25, docs/SECURITY.md §3.4
--
-- 이미 적용된 환경(개발 프로젝트: 마이그레이션 1~13)을 고려해 기존 파일은 고치지 않는다. 기존 함수도 바꾸지 않는다.
-- - 알림은 참가 행·모임 행의 변화를 보고 트리거가 만든다. 그래서 신청·취소·승인·모임 취소·탈퇴 요청 등 어느 경로로 바뀌어도 빠지지 않는다.
-- - 꺼 둔 종류의 알림은 만들지 않는다(나중에 켜도 꺼 둔 동안의 일은 쌓여 있지 않다). 설정 행이 없으면 모두 켬이다.
-- - 두 테이블 모두 RLS를 켜고 anon·authenticated에 어떤 권한도 주지 않는다(의견·후기와 같다). 본인 것만 RPC로 읽고 바꾼다.
-- - 신청한 사람의 id(actor_id)는 같은 알림을 합치는 데만 쓰고 RPC로 내보내지 않는다. 신청 메시지·취소 사유도 담지 않는다.
-- - 이메일·푸시는 보내지 않는다.
-- - 이 파일 하나만 SQL Editor에서 실행해도, 마이그레이션 1~13 뒤에 한 트랜잭션으로 실행해도 성공해야 한다(DB 테스트로 확인).

-- ===========================================================================
-- 1. 테이블
-- ===========================================================================

-- 사용자별 설정. 행이 없으면 모두 켬(기본값)
create table public.notification_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- 전체 켜기/끄기. 끄면 아래 값과 관계없이 알림을 만들지 않는다(아래 값은 그대로 남는다)
  enabled boolean not null default true,
  -- 내가 연 모임의 새 신청·신청 취소
  applications boolean not null default true,
  -- 내 신청의 승인·거절
  decisions boolean not null default true,
  -- 신청한 모임의 일정·장소 변경, 모임 취소
  changes boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  -- 신청·신청 취소를 한 사람. 다른 종류는 null
  actor_id uuid references public.profiles (id) on delete cascade,
  -- meeting_updated에서 무엇이 바뀌었는지. 다른 종류는 null
  detail text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_kind_value check (kind in (
    'application_received', 'application_cancelled',
    'application_approved', 'application_rejected',
    'meeting_updated', 'meeting_cancelled'
  )),
  constraint notifications_actor_shape check (
    (kind in ('application_received', 'application_cancelled')) = (actor_id is not null)
  ),
  constraint notifications_detail_shape check (
    (kind = 'meeting_updated' and detail is not null and detail in ('time', 'place', 'both'))
    or (kind <> 'meeting_updated' and detail is null)
  )
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc, id);
create index notifications_meeting_idx on public.notifications (meeting_id);
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;
-- 아직 읽지 않은 같은 알림은 하나로 합친다(신청·취소 반복이나 잦은 수정으로 알림이 불어나지 않게)
create unique index notifications_unread_key
  on public.notifications (user_id, meeting_id, kind, (coalesce(actor_id, user_id)))
  where read_at is null;

alter table public.notification_settings enable row level security;
alter table public.notifications enable row level security;
-- 정책·권한 없음: anon·authenticated는 테이블을 직접 읽거나 쓸 수 없다(RPC만).
revoke all on public.notification_settings from anon, authenticated;
revoke all on public.notifications from anon, authenticated;

-- ===========================================================================
-- 2. 알림 만들기(내부)
-- ===========================================================================

-- 받는 사람의 설정을 보고 알림을 만든다. 꺼져 있거나, 받는 사람이 없거나(탈퇴한 모임장), 탈퇴 요청 계정이면 아무 일도 하지 않는다.
-- 90일이 지난 그 사람의 알림은 이때 지운다(따로 도는 작업 없이 보관 기간을 지키려고).
create or replace function public._notify(
  p_user_id uuid,
  p_kind text,
  p_meeting_id uuid,
  p_actor_id uuid default null,
  p_detail text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.notification_settings;
begin
  if p_user_id is null or not exists (
    select 1 from public.profiles p where p.id = p_user_id and p.status <> 'deletion_requested'
  ) then
    return;
  end if;
  select * into v_settings from public.notification_settings s where s.user_id = p_user_id;
  if found and (
    not v_settings.enabled
    or not case
      when p_kind in ('application_received', 'application_cancelled') then v_settings.applications
      when p_kind in ('application_approved', 'application_rejected') then v_settings.decisions
      else v_settings.changes
    end
  ) then
    return;
  end if;

  delete from public.notifications n
  where n.user_id = p_user_id and n.created_at < now() - interval '90 days';

  insert into public.notifications as n (user_id, kind, meeting_id, actor_id, detail)
  values (p_user_id, p_kind, p_meeting_id, p_actor_id, p_detail)
  on conflict (user_id, meeting_id, kind, (coalesce(actor_id, user_id))) where read_at is null
  do update set
    created_at = excluded.created_at,
    detail = case when n.detail is distinct from excluded.detail then 'both' else n.detail end;
end;
$$;

-- 참가 행: 새 신청·재신청 → 모임장, 본인 취소 → 모임장, 승인·거절 → 신청자, 모임 취소 → 신청자
create or replace function public._notify_participant_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_was_active boolean := false;
  v_host uuid;
begin
  if new.role <> 'guest' then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if new.status = old.status then
      return null;
    end if;
    v_was_active := old.status in ('pending', 'confirmed', 'waitlisted');
  end if;

  if not v_was_active and new.status in ('pending', 'confirmed', 'waitlisted') then
    select m.host_id into v_host from public.meetings m where m.id = new.meeting_id;
    perform public._notify(v_host, 'application_received', new.meeting_id, new.user_id);
  elsif v_was_active and new.status = 'cancelled' then
    select m.host_id into v_host from public.meetings m where m.id = new.meeting_id;
    perform public._notify(v_host, 'application_cancelled', new.meeting_id, new.user_id);
  elsif v_was_active and new.status = 'confirmed' then
    perform public._notify(new.user_id, 'application_approved', new.meeting_id);
  elsif v_was_active and new.status = 'rejected' then
    perform public._notify(new.user_id, 'application_rejected', new.meeting_id);
  elsif v_was_active and new.status = 'meeting_cancelled' then
    perform public._notify(new.user_id, 'meeting_cancelled', new.meeting_id);
  end if;
  return null;
end;
$$;

create trigger meeting_participants_notify
  after insert or update of status on public.meeting_participants
  for each row execute function public._notify_participant_change();

-- 모임 행: 일정(시작·소요 시간)·장소(권역·공간·장소 메모)가 바뀌면 신청 중인 게스트 모두에게
create or replace function public._notify_meeting_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_time boolean := (new.start_at, new.duration_minutes) is distinct from (old.start_at, old.duration_minutes);
  v_place boolean := (new.region_code, new.venue_id, new.venue_note)
    is distinct from (old.region_code, old.venue_id, old.venue_note);
begin
  if new.status = 'cancelled' or not (v_time or v_place) then
    return null;
  end if;
  perform public._notify(
    mp.user_id, 'meeting_updated', new.id, null,
    case when v_time and v_place then 'both' when v_time then 'time' else 'place' end
  )
  from public.meeting_participants mp
  where mp.meeting_id = new.id
    and mp.role = 'guest'
    and mp.status in ('pending', 'confirmed', 'waitlisted');
  return null;
end;
$$;

create trigger meetings_notify
  after update of start_at, duration_minutes, region_code, venue_id, venue_note on public.meetings
  for each row execute function public._notify_meeting_change();

-- ===========================================================================
-- 3. 본인 RPC (계정: _require_actor(false, true) — 로그인·탈퇴 요청 거부, 이용 제한 계정은 허용)
-- ===========================================================================

-- 내 알림, 최신순, limit 1~50. 최근 90일만.
-- 반환: { items: [{ id, kind, detail, meetingId, meetingTitle, readAt, createdAt }], total, unread }
-- 숨김 모임은 모임장·관리자가 아니면 meetingId·meetingTitle이 null이다(모임 상세와 같은 규칙).
create or replace function public.list_my_notifications(p_limit int default 20, p_offset int default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
set timezone to 'UTC'
as $$
declare
  v_uid uuid := public._require_actor(false, true);
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_admin boolean := public.is_admin();
  v_result jsonb;
begin
  with mine as (
    select n.* from public.notifications n
    where n.user_id = v_uid and n.created_at >= now() - interval '90 days'
  ),
  page as (
    select mi.* from mine mi
    order by mi.created_at desc, mi.id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pg.id,
        'kind', pg.kind,
        'detail', pg.detail,
        'meetingId', case when v.visible then m.id end,
        'meetingTitle', case when v.visible then m.title end,
        'readAt', pg.read_at,
        'createdAt', pg.created_at
      ) order by pg.created_at desc, pg.id)
      from page pg
      join public.meetings m on m.id = pg.meeting_id
      cross join lateral (
        select (not m.is_hidden or m.host_id is not distinct from v_uid or v_admin) as visible
      ) v
    ), '[]'::jsonb),
    'total', (select count(*) from mine),
    'unread', (select count(*) from mine where read_at is null)
  )
  into v_result;
  return v_result;
end;
$$;

-- 읽지 않은 알림 수(헤더 종 모양 버튼)
create or replace function public.count_my_unread_notifications()
returns int
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_actor(false, true);
begin
  return (
    select count(*)::int from public.notifications n
    where n.user_id = v_uid and n.read_at is null and n.created_at >= now() - interval '90 days'
  );
end;
$$;

-- 읽음 표시. p_id가 null이면 내 알림 전부. 남의 알림·없는 알림·이미 읽은 알림은 조용히 넘어간다(존재를 알리지 않는다)
create or replace function public.mark_my_notifications_read(p_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_actor(false, true);
begin
  update public.notifications n
  set read_at = now()
  where n.user_id = v_uid and n.read_at is null and (p_id is null or n.id = p_id);
end;
$$;

-- 내 설정. 저장한 적이 없으면 모두 켬
create or replace function public.get_my_notification_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_actor(false, true);
  v_row public.notification_settings;
begin
  select * into v_row from public.notification_settings s where s.user_id = v_uid;
  return jsonb_build_object(
    'enabled', coalesce(v_row.enabled, true),
    'applications', coalesce(v_row.applications, true),
    'decisions', coalesce(v_row.decisions, true),
    'changes', coalesce(v_row.changes, true)
  );
end;
$$;

-- 설정 저장(네 값 모두). null이면 VALIDATION_FAILED(detail = 필드 이름)
create or replace function public.update_my_notification_settings(
  p_enabled boolean,
  p_applications boolean,
  p_decisions boolean,
  p_changes boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_actor(false, true);
begin
  if p_enabled is null then
    perform public._err('VALIDATION_FAILED', 'enabled');
  end if;
  if p_applications is null then
    perform public._err('VALIDATION_FAILED', 'applications');
  end if;
  if p_decisions is null then
    perform public._err('VALIDATION_FAILED', 'decisions');
  end if;
  if p_changes is null then
    perform public._err('VALIDATION_FAILED', 'changes');
  end if;
  insert into public.notification_settings (user_id, enabled, applications, decisions, changes)
  values (v_uid, p_enabled, p_applications, p_decisions, p_changes)
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    applications = excluded.applications,
    decisions = excluded.decisions,
    changes = excluded.changes,
    updated_at = now();
end;
$$;

-- ===========================================================================
-- 4. EXECUTE 권한 — 내부 함수는 회수만, RPC는 로그인 사용자에게만
-- ===========================================================================
revoke all on function public._notify(uuid, text, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public._notify_participant_change() from public, anon, authenticated;
revoke all on function public._notify_meeting_change() from public, anon, authenticated;
revoke all on function public.list_my_notifications(int, int) from public, anon, authenticated;
revoke all on function public.count_my_unread_notifications() from public, anon, authenticated;
revoke all on function public.mark_my_notifications_read(uuid) from public, anon, authenticated;
revoke all on function public.get_my_notification_settings() from public, anon, authenticated;
revoke all on function public.update_my_notification_settings(boolean, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function public.list_my_notifications(int, int) to authenticated;
grant execute on function public.count_my_unread_notifications() to authenticated;
grant execute on function public.mark_my_notifications_read(uuid) to authenticated;
grant execute on function public.get_my_notification_settings() to authenticated;
grant execute on function public.update_my_notification_settings(boolean, boolean, boolean, boolean) to authenticated;
