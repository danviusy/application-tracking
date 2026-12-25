-- Companies, company locations, processed applications and applied_at.
--
-- New model:
--   companies               one per company per user, kept across seasons (name, links, announced)
--   company_locations       one or more per company (address + coordinates, used by the map)
--   applications            one per company per season (deadline, applied, applied_at, audition link, notes)
--   processed_applications  the answer for an application: accepted true/false (replaces
--                           applications.accepted and the application_events log)
--   auditions               unchanged, plus an optional location
--
-- Existing data is CONVERTED, not deleted:
--   * applications with the same company name (case-insensitive) share one company
--   * each distinct country/city/address of a company becomes a location
--   * accepted/denied become processed_applications rows
--   * applied rows get applied_at from the history log (or their last update)
-- The migration stops before changing anything if a company has two applications in one season.

-- 0. Preflight: one application per company per season ---------------------------------
do $$
declare
  v_duplicates text;
begin
  select string_agg(format('"%s" in "%s"', d.company, s.title), ', ')
    into v_duplicates
  from (
    select min(a.company) as company, a.season_id
    from public.applications a
    group by a.user_id, a.season_id, lower(btrim(a.company))
    having count(*) > 1
  ) d
  join public.seasons s on s.id = d.season_id;

  if v_duplicates is not null then
    raise exception 'A company can only have one application per season. Delete or rename the duplicates first: %',
      v_duplicates;
  end if;
end
$$;


-- 1. Companies ------------------------------------------------------------------------
create table public.companies (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (btrim(name) <> ''),
  website_url  text,
  instagram    text,
  notes        text,
  announced    boolean not null default false,  -- Utlyst
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint companies_id_user_id_key unique (id, user_id)
);

-- Same name (ignoring case) = same company
create unique index companies_user_name_key on public.companies (user_id, lower(name));

create trigger companies_set_updated_at
before update on public.companies
for each row execute function public.set_updated_at();

alter table public.companies enable row level security;

create policy "Users can view own companies" on public.companies
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own companies" on public.companies
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own companies" on public.companies
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own companies" on public.companies
  for delete to authenticated using ((select auth.uid()) = user_id);


-- 2. Company locations ----------------------------------------------------------------
create table public.company_locations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company_id  uuid not null,
  label       text,             -- optional name, e.g. "Main stage"
  country     text,             -- English name
  city        text,
  address     text,
  place_id    text,             -- Google place id
  lat         double precision,
  lng         double precision,
  location    extensions.geometry(Point, 4326)
    generated always as (
      case when lat is not null and lng is not null
        then extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)
      end
    ) stored,
  geohash     text
    generated always as (
      case when lat is not null and lng is not null
        then extensions.st_geohash(extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326), 12)
      end
    ) stored,
  created_at  timestamptz not null default now(),

  constraint company_locations_lat_range check (lat between -90 and 90),
  constraint company_locations_lng_range check (lng between -180 and 180),
  constraint company_locations_lat_lng_together check ((lat is null) = (lng is null)),
  constraint company_locations_company_fkey
    foreign key (company_id, user_id) references public.companies (id, user_id) on delete cascade,
  constraint company_locations_id_company_key unique (id, company_id),
  constraint company_locations_id_user_key unique (id, user_id)
);

create index company_locations_company_idx on public.company_locations (company_id);
create index company_locations_location_gist on public.company_locations using gist (location);
create index company_locations_user_geohash_idx
  on public.company_locations (user_id, geohash text_pattern_ops);

alter table public.company_locations enable row level security;

create policy "Users can view own locations" on public.company_locations
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own locations" on public.company_locations
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own locations" on public.company_locations
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own locations" on public.company_locations
  for delete to authenticated using ((select auth.uid()) = user_id);


-- 3. Processed applications (the answer) -----------------------------------------------
create table public.processed_applications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  application_id  uuid not null,
  accepted        boolean not null,      -- true = accepted to audition, false = denied
  processed_at    timestamptz not null default now(),
  notes           text,

  constraint processed_applications_application_key unique (application_id),
  constraint processed_applications_application_fkey
    foreign key (application_id, user_id) references public.applications (id, user_id) on delete cascade
);

alter table public.processed_applications enable row level security;

create policy "Users can view own processed applications" on public.processed_applications
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can insert own processed applications" on public.processed_applications
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update own processed applications" on public.processed_applications
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete own processed applications" on public.processed_applications
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Convert accepted/denied (done before any other update touches updated_at)
insert into public.processed_applications (user_id, application_id, accepted, processed_at)
select
  a.user_id,
  a.id,
  a.accepted,
  coalesce(
    (select max(e.created_at) from public.application_events e
      where e.application_id = a.id and e.type in ('accepted', 'denied')),
    a.updated_at
  )
from public.applications a
where a.accepted is not null;


-- 4. applied_at -----------------------------------------------------------------------
alter table public.applications add column applied_at date;

update public.applications a
set applied_at = coalesce(
  (select max(e.created_at)::date from public.application_events e
    where e.application_id = a.id and e.type = 'applied'),
  a.updated_at::date
)
where a.applied;


-- 5. Convert companies + locations ----------------------------------------------------
insert into public.companies (user_id, name, website_url, instagram, announced, created_at)
select
  a.user_id,
  (array_agg(btrim(a.company) order by a.created_at desc))[1],
  (array_agg(a.website_url order by a.created_at desc) filter (where a.website_url is not null))[1],
  (array_agg(a.instagram order by a.created_at desc) filter (where a.instagram is not null))[1],
  (array_agg(a.announced order by a.created_at desc))[1],   -- latest season's value
  min(a.created_at)
from public.applications a
group by a.user_id, lower(btrim(a.company));

alter table public.applications
  add column company_id uuid,
  add column location_id uuid;

update public.applications a
set company_id = c.id
from public.companies c
where c.user_id = a.user_id and lower(c.name) = lower(btrim(a.company));

-- One location per distinct country/city/address of a company
insert into public.company_locations (user_id, company_id, country, city, address, place_id, lat, lng, created_at)
select distinct on (a.company_id, coalesce(lower(a.country), ''), coalesce(lower(a.city), ''), coalesce(lower(a.address), ''))
  a.user_id, a.company_id, a.country, a.city, a.address, a.place_id, a.lat, a.lng, a.created_at
from public.applications a
where coalesce(a.country, a.city, a.address) is not null or a.lat is not null
order by
  a.company_id,
  coalesce(lower(a.country), ''), coalesce(lower(a.city), ''), coalesce(lower(a.address), ''),
  (a.lat is null),        -- prefer a row that has coordinates
  a.created_at desc;

update public.applications a
set location_id = l.id
from public.company_locations l
where l.company_id = a.company_id
  and coalesce(lower(l.country), '') = coalesce(lower(a.country), '')
  and coalesce(lower(l.city), '') = coalesce(lower(a.city), '')
  and coalesce(lower(l.address), '') = coalesce(lower(a.address), '')
  and (coalesce(a.country, a.city, a.address) is not null or a.lat is not null);


-- 6. Remove what moved or was replaced -------------------------------------------------
drop trigger if exists applications_log_event on public.applications;
drop trigger if exists auditions_log_added on public.auditions;
drop function if exists public.log_application_event();
drop function if exists public.log_audition_added();
drop table if exists public.application_events;
drop type if exists public.application_event_type;

-- Generated columns first (they depend on lat/lng); their indexes go with them
alter table public.applications
  drop column location,
  drop column geohash;

alter table public.applications
  drop column accepted,
  drop column company,
  drop column country,
  drop column city,
  drop column address,
  drop column place_id,
  drop column lat,
  drop column lng,
  drop column website_url,
  drop column instagram,
  drop column announced;


-- 7. Application constraints ----------------------------------------------------------
alter table public.applications alter column company_id set not null;

alter table public.applications
  add constraint applications_company_fkey
    foreign key (company_id, user_id) references public.companies (id, user_id) on delete cascade,
  -- the location must belong to the application's company
  add constraint applications_location_fkey
    foreign key (location_id, company_id) references public.company_locations (id, company_id)
    on delete set null (location_id),
  add constraint applications_company_season_key unique (company_id, season_id);

create index applications_location_idx on public.applications (location_id);

-- applied_at: set to today when "applied" is ticked without a date, cleared when unticked
create or replace function public.set_applied_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.applied then
    new.applied_at := null;
  elsif new.applied_at is null then
    new.applied_at := current_date;
  end if;
  return new;
end;
$$;

create trigger applications_set_applied_at
before insert or update of applied, applied_at on public.applications
for each row execute function public.set_applied_at();


-- 8. Auditions: optional location -----------------------------------------------------
alter table public.auditions
  add column location_id uuid,
  add constraint auditions_location_fkey
    foreign key (location_id, user_id) references public.company_locations (id, user_id)
    on delete set null (location_id);


-- 9. "Accepted to audition": answer + audition in one transaction ----------------------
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
  select user_id into v_user_id from public.applications where id = p_application_id;
  if v_user_id is null then
    raise exception 'Application not found';
  end if;

  insert into public.processed_applications as p (user_id, application_id, accepted)
  values (v_user_id, p_application_id, true)
  on conflict (application_id) do update
    set accepted = true,
        processed_at = case when p.accepted then p.processed_at else now() end;

  insert into public.auditions (user_id, application_id, date)
  values (v_user_id, p_application_id, p_date)
  returning id into v_audition_id;

  return v_audition_id;
end;
$$;


-- 10. Save an application from the form (company + location + application, atomically)
-- p: { id?, season_id, company, website_url, instagram, announced,
--      location_id?, location: { label, country, city, address, place_id, lat, lng },
--      audition_url, application_deadline, applied, applied_at, notes }
create or replace function public.save_application(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_id       uuid := nullif(p->>'id', '')::uuid;
  v_company  uuid;
  v_location uuid := nullif(p->>'location_id', '')::uuid;
  v_loc      jsonb := coalesce(p->'location', '{}'::jsonb);
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if nullif(btrim(p->>'company'), '') is null then
    raise exception 'Company is required';
  end if;

  -- Company: existing one with the same name (ignoring case), or a new one
  insert into public.companies as c (user_id, name, website_url, instagram, announced)
  values (
    v_user,
    btrim(p->>'company'),
    nullif(btrim(p->>'website_url'), ''),
    nullif(btrim(p->>'instagram'), ''),
    coalesce((p->>'announced')::boolean, false)
  )
  on conflict (user_id, lower(name)) do update
    set website_url = excluded.website_url,
        instagram   = excluded.instagram,
        announced   = excluded.announced
  returning id into v_company;

  -- Location: update the chosen one, or create one if any location field is filled in
  if v_location is not null then
    update public.company_locations
       set label    = nullif(btrim(v_loc->>'label'), ''),
           country  = nullif(btrim(v_loc->>'country'), ''),
           city     = nullif(btrim(v_loc->>'city'), ''),
           address  = nullif(btrim(v_loc->>'address'), ''),
           place_id = nullif(v_loc->>'place_id', ''),
           lat      = nullif(v_loc->>'lat', '')::double precision,
           lng      = nullif(v_loc->>'lng', '')::double precision
     where id = v_location and company_id = v_company;
    if not found then
      raise exception 'That location does not belong to this company';
    end if;
  elsif coalesce(
      nullif(btrim(v_loc->>'country'), ''),
      nullif(btrim(v_loc->>'city'), ''),
      nullif(btrim(v_loc->>'address'), ''),
      nullif(v_loc->>'lat', '')
    ) is not null then
    insert into public.company_locations
      (user_id, company_id, label, country, city, address, place_id, lat, lng)
    values (
      v_user, v_company,
      nullif(btrim(v_loc->>'label'), ''),
      nullif(btrim(v_loc->>'country'), ''),
      nullif(btrim(v_loc->>'city'), ''),
      nullif(btrim(v_loc->>'address'), ''),
      nullif(v_loc->>'place_id', ''),
      nullif(v_loc->>'lat', '')::double precision,
      nullif(v_loc->>'lng', '')::double precision
    )
    returning id into v_location;
  end if;

  -- Application
  if v_id is null then
    insert into public.applications
      (user_id, season_id, company_id, location_id, audition_url, application_deadline, applied, applied_at, notes)
    values (
      v_user,
      (p->>'season_id')::uuid,
      v_company,
      v_location,
      nullif(btrim(p->>'audition_url'), ''),
      nullif(p->>'application_deadline', '')::date,
      coalesce((p->>'applied')::boolean, false),
      nullif(p->>'applied_at', '')::date,
      nullif(btrim(p->>'notes'), '')
    )
    returning id into v_id;
  else
    update public.applications
       set season_id            = (p->>'season_id')::uuid,
           company_id           = v_company,
           location_id          = v_location,
           audition_url         = nullif(btrim(p->>'audition_url'), ''),
           application_deadline = nullif(p->>'application_deadline', '')::date,
           applied              = coalesce((p->>'applied')::boolean, false),
           applied_at           = nullif(p->>'applied_at', '')::date,
           notes                = nullif(btrim(p->>'notes'), '')
     where id = v_id;
    if not found then
      raise exception 'Application not found';
    end if;
  end if;

  return v_id;
end;
$$;

grant execute on function public.save_application(jsonb) to authenticated;


-- 11. Import many rows into one season (one transaction) --------------------------------
-- Rows whose company already has an application in the season are skipped (not changed).
-- Existing companies keep links that the file leaves empty.
-- Returns { imported: n, skipped: [company names] }.
create or replace function public.import_applications(p_season_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  r          jsonb;
  v_name     text;
  v_country  text;
  v_city     text;
  v_company  uuid;
  v_location uuid;
  v_imported integer := 0;
  v_skipped  text[] := '{}';
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if not exists (select 1 from public.seasons where id = p_season_id) then
    raise exception 'Season not found';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_name := nullif(btrim(r->>'company'), '');
    if v_name is null then
      continue;
    end if;
    v_country := nullif(btrim(r->>'country'), '');
    v_city := nullif(btrim(r->>'city'), '');

    select id into v_company
    from public.companies
    where user_id = v_user and lower(name) = lower(v_name);

    if v_company is not null and exists (
      select 1 from public.applications where company_id = v_company and season_id = p_season_id
    ) then
      v_skipped := v_skipped || v_name;
      continue;
    end if;

    if v_company is null then
      insert into public.companies (user_id, name, website_url, instagram, announced)
      values (
        v_user, v_name,
        nullif(btrim(r->>'website_url'), ''),
        nullif(btrim(r->>'instagram'), ''),
        coalesce((r->>'announced')::boolean, false)
      )
      returning id into v_company;
    else
      update public.companies
         set website_url = coalesce(nullif(btrim(r->>'website_url'), ''), website_url),
             instagram   = coalesce(nullif(btrim(r->>'instagram'), ''), instagram),
             announced   = coalesce((r->>'announced')::boolean, announced)
       where id = v_company;
    end if;

    -- Location: reuse the company's location in the same country + city, else create it
    v_location := null;
    if coalesce(v_country, v_city) is not null then
      select id into v_location
      from public.company_locations
      where company_id = v_company
        and coalesce(lower(country), '') = coalesce(lower(v_country), '')
        and coalesce(lower(city), '') = coalesce(lower(v_city), '')
      order by created_at
      limit 1;

      if v_location is null then
        insert into public.company_locations (user_id, company_id, country, city, lat, lng)
        values (
          v_user, v_company, v_country, v_city,
          nullif(r->>'lat', '')::double precision,
          nullif(r->>'lng', '')::double precision
        )
        returning id into v_location;
      end if;
    end if;

    insert into public.applications
      (user_id, season_id, company_id, location_id, audition_url, application_deadline, applied, notes)
    values (
      v_user, p_season_id, v_company, v_location,
      nullif(btrim(r->>'audition_url'), ''),
      nullif(r->>'application_deadline', '')::date,
      coalesce((r->>'applied')::boolean, false),
      nullif(btrim(r->>'notes'), '')
    );
    v_imported := v_imported + 1;
  end loop;

  return jsonb_build_object('imported', v_imported, 'skipped', to_jsonb(v_skipped));
end;
$$;

grant execute on function public.import_applications(uuid, jsonb) to authenticated;


-- 12. Map clusters: points now come from the application's company location -----------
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
    left(l.geohash, greatest(1, least(p_precision, 12)))       as cell,
    count(*)                                                   as total,
    avg(l.lat)                                                 as lat,
    avg(l.lng)                                                 as lng,
    case when count(*) = 1 then (array_agg(a.id))[1] end       as id,
    case when count(*) = 1 then (array_agg(c.name))[1] end     as company
  from public.applications a
  join public.company_locations l on l.id = a.location_id
  join public.companies c on c.id = a.company_id
  where a.season_id = p_season_id
    and l.location is not null
    and (
      (p_min_lng <= p_max_lng
        and l.location && st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326))
      or
      (p_min_lng > p_max_lng
        and (l.location && st_makeenvelope(p_min_lng, p_min_lat, 180, p_max_lat, 4326)
          or l.location && st_makeenvelope(-180, p_min_lat, p_max_lng, p_max_lat, 4326)))
    )
  group by 1
$$;
