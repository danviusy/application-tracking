-- Seasons, auditions and application history.
--
-- Model:
--   seasons             a user's season (title, start_date, end_date)
--   applications        belongs to exactly one season; never moved/deleted when its status changes.
--                       Which column it shows in is derived from applied / announced / accepted / deadline.
--   auditions           one row per audition (allows several rounds); "Accepted to audition" creates one
--   application_events  append-only history log, written automatically by triggers
--
-- WARNING: this deletes ALL existing applications (as agreed), for every user.

-- 0. Start fresh -------------------------------------------------------------------------
delete from public.applications;

alter table public.applications drop column if exists audition_date;

-- null = no answer yet, true = accepted to audition, false = denied
alter table public.applications add column accepted boolean;

-- Lets other tables reference (id, user_id) so a child row can never point at another user's row
alter table public.applications
  add constraint applications_id_user_id_key unique (id, user_id);


-- 1. Seasons ---------------------------------------------------------------------------
create table public.seasons (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null,
  start_date  date not null,
  end_date    date not null,
  created_at  timestamptz not null default now(),

  constraint seasons_dates_order check (end_date >= start_date),
  constraint seasons_id_user_id_key unique (id, user_id)
);

create index seasons_user_start_idx on public.seasons (user_id, start_date desc);

alter table public.seasons enable row level security;

create policy "Users can view own seasons" on public.seasons
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own seasons" on public.seasons
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own seasons" on public.seasons
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own seasons" on public.seasons
  for delete to authenticated using ((select auth.uid()) = user_id);


-- 2. Every application belongs to exactly one season (of the same user) -----------------
alter table public.applications add column season_id uuid not null;

-- Deleting a season deletes its applications (which cascades to auditions + history)
alter table public.applications
  add constraint applications_season_fkey
  foreign key (season_id, user_id) references public.seasons (id, user_id) on delete cascade;

create index applications_season_idx on public.applications (season_id);


-- 3. Deadline must fall inside the season ------------------------------------------------
create or replace function public.check_deadline_in_season()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s record;
begin
  if new.application_deadline is null then
    return new;
  end if;

  select start_date, end_date into s from public.seasons where id = new.season_id;
  if not found then
    raise exception 'Season not found';
  end if;

  if new.application_deadline < s.start_date or new.application_deadline > s.end_date then
    raise exception 'Application deadline % must be within the season (% to %)',
      new.application_deadline, s.start_date, s.end_date
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger applications_check_deadline_in_season
before insert or update of application_deadline, season_id on public.applications
for each row execute function public.check_deadline_in_season();

-- ...and a season can't be shrunk so that existing deadlines fall outside it
create or replace function public.check_season_covers_deadlines()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.applications a
    where a.season_id = new.id
      and a.application_deadline is not null
      and (a.application_deadline < new.start_date or a.application_deadline > new.end_date)
  ) then
    raise exception 'Some applications in this season have deadlines outside % to %',
      new.start_date, new.end_date
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger seasons_check_covers_deadlines
before update of start_date, end_date on public.seasons
for each row execute function public.check_season_covers_deadlines();


-- 4. Auditions -------------------------------------------------------------------------
create table public.auditions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id  uuid not null,
  date            date not null,
  notes           text,
  created_at      timestamptz not null default now(),

  foreign key (application_id, user_id)
    references public.applications (id, user_id) on delete cascade
);

create index auditions_user_date_idx on public.auditions (user_id, date);
create index auditions_application_idx on public.auditions (application_id);

alter table public.auditions enable row level security;

create policy "Users can view own auditions" on public.auditions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own auditions" on public.auditions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own auditions" on public.auditions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own auditions" on public.auditions
  for delete to authenticated using ((select auth.uid()) = user_id);


-- 5. Application history (append-only) --------------------------------------------------
create type public.application_event_type as enum (
  'applied',         -- applied: false -> true
  'unapplied',       -- applied: true  -> false
  'accepted',        -- accepted -> true
  'denied',          -- accepted -> false
  'answer_reset',    -- accepted -> null
  'audition_added'   -- a row was added to auditions
);

create table public.application_events (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id  uuid not null,
  type            public.application_event_type not null,
  created_at      timestamptz not null default now(),

  foreign key (application_id, user_id)
    references public.applications (id, user_id) on delete cascade
);

create index application_events_application_idx
  on public.application_events (application_id, created_at);

alter table public.application_events enable row level security;

-- Read + insert only: no update/delete policies, so history can't be rewritten from the app
create policy "Users can view own events" on public.application_events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own events" on public.application_events
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- Log status changes on applications automatically
create or replace function public.log_application_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.applied then
      insert into public.application_events (user_id, application_id, type)
      values (new.user_id, new.id, 'applied');
    end if;
    if new.accepted is not null then
      insert into public.application_events (user_id, application_id, type)
      values (new.user_id, new.id,
        (case when new.accepted then 'accepted' else 'denied' end)::public.application_event_type);
    end if;
    return new;
  end if;

  if new.applied is distinct from old.applied then
    insert into public.application_events (user_id, application_id, type)
    values (new.user_id, new.id,
      (case when new.applied then 'applied' else 'unapplied' end)::public.application_event_type);
  end if;

  if new.accepted is distinct from old.accepted then
    insert into public.application_events (user_id, application_id, type)
    values (new.user_id, new.id,
      (case
        when new.accepted is null then 'answer_reset'
        when new.accepted then 'accepted'
        else 'denied'
      end)::public.application_event_type);
  end if;

  return new;
end;
$$;

create trigger applications_log_event
after insert or update of applied, accepted on public.applications
for each row execute function public.log_application_event();

create or replace function public.log_audition_added()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.application_events (user_id, application_id, type)
  values (new.user_id, new.application_id, 'audition_added');
  return new;
end;
$$;

create trigger auditions_log_added
after insert on public.auditions
for each row execute function public.log_audition_added();


-- 6. "Accepted to audition": set accepted = true + create the audition, in one transaction
create or replace function public.accept_to_audition(p_application_id uuid, p_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id     uuid;
  v_audition_id uuid;
begin
  update public.applications
     set accepted = true
   where id = p_application_id
  returning user_id into v_user_id;

  if v_user_id is null then
    raise exception 'Application not found';
  end if;

  insert into public.auditions (user_id, application_id, date)
  values (v_user_id, p_application_id, p_date)
  returning id into v_audition_id;

  return v_audition_id;
end;
$$;

grant execute on function public.accept_to_audition(uuid, date) to authenticated;


-- 7. Map clusters, now scoped to one season (all statuses in it) ------------------------
drop function if exists public.application_clusters(
  double precision, double precision, double precision, double precision, integer
);

create or replace function public.application_clusters(
  p_season_id uuid,
  p_min_lat   double precision,
  p_min_lng   double precision,
  p_max_lat   double precision,
  p_max_lng   double precision,
  p_precision integer
)
returns table (
  cell    text,
  total   bigint,
  lat     double precision,
  lng     double precision,
  id      uuid,
  company text
)
language sql
stable
security invoker
set search_path = extensions, public
as $$
  select
    left(a.geohash, greatest(1, least(p_precision, 12)))       as cell,
    count(*)                                                   as total,
    avg(a.lat)                                                 as lat,
    avg(a.lng)                                                 as lng,
    case when count(*) = 1 then (array_agg(a.id))[1] end       as id,
    case when count(*) = 1 then (array_agg(a.company))[1] end  as company
  from public.applications a
  where a.season_id = p_season_id
    and a.location is not null
    and (
      (p_min_lng <= p_max_lng
        and a.location && st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326))
      or
      (p_min_lng > p_max_lng
        and (a.location && st_makeenvelope(p_min_lng, p_min_lat, 180, p_max_lat, 4326)
          or a.location && st_makeenvelope(-180, p_min_lat, p_max_lng, p_max_lat, 4326)))
    )
  group by 1
$$;

grant execute on function public.application_clusters(
  uuid, double precision, double precision, double precision, double precision, integer
) to authenticated;
