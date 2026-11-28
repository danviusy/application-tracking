-- Location support for applications: address + coordinates + spatial indexes
-- + a clustering RPC for the map view.
--
-- Design:
--   lat / lng  -> the source of truth the app writes (plain numbers, easy to read/write)
--   location   -> PostGIS point GENERATED from lat/lng, GIST-indexed for viewport (bbox) queries
--   geohash    -> GENERATED from lat/lng; a prefix of length N = a grid cell, used to cluster
--                 points server-side (shorter prefix = bigger cells = more zoomed out)

create extension if not exists postgis with schema extensions;

alter table public.applications
  add column if not exists address  text,   -- human-readable, e.g. "Rosenkrantz' gate 1, 0159 Oslo, Norway"
  add column if not exists place_id text,   -- Google place id (lets you re-fetch details later)
  add column if not exists lat      double precision,
  add column if not exists lng      double precision;

alter table public.applications
  add constraint applications_lat_range check (lat between -90 and 90),
  add constraint applications_lng_range check (lng between -180 and 180),
  add constraint applications_lat_lng_together check ((lat is null) = (lng is null));

alter table public.applications
  add column location extensions.geometry(Point, 4326)
    generated always as (
      case when lat is not null and lng is not null
        then extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)
      end
    ) stored,
  add column geohash text
    generated always as (
      case when lat is not null and lng is not null
        then extensions.st_geohash(extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326), 12)
      end
    ) stored;

-- Viewport queries ("which points are inside this rectangle?")
create index if not exists applications_location_gist
  on public.applications using gist (location);

-- Geohash prefix lookups (geohash like 'u4xs%') scoped per user
create index if not exists applications_user_geohash_idx
  on public.applications (user_id, geohash text_pattern_ops);

-- Stable ordering for list pagination
create index if not exists applications_user_deadline_idx
  on public.applications (user_id, application_deadline, created_at, id);


-- Map clusters inside a viewport.
-- Groups points by the first `p_precision` geohash characters.
-- A cell with total = 1 returns that application's id + company so the map can show a real marker.
-- SECURITY INVOKER (default) => RLS applies, so users only ever get their own rows.
create or replace function public.application_clusters(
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
    left(a.geohash, greatest(1, least(p_precision, 12)))  as cell,
    count(*)                                              as total,
    avg(a.lat)                                            as lat,
    avg(a.lng)                                            as lng,
    case when count(*) = 1 then (array_agg(a.id))[1] end       as id,
    case when count(*) = 1 then (array_agg(a.company))[1] end  as company
  from public.applications a
  where a.location is not null
    and (
      -- normal viewport
      (p_min_lng <= p_max_lng
        and a.location && st_makeenvelope(p_min_lng, p_min_lat, p_max_lng, p_max_lat, 4326))
      or
      -- viewport crosses the antimeridian (e.g. over the Pacific): split into two boxes
      (p_min_lng > p_max_lng
        and (a.location && st_makeenvelope(p_min_lng, p_min_lat, 180, p_max_lat, 4326)
          or a.location && st_makeenvelope(-180, p_min_lat, p_max_lng, p_max_lat, 4326)))
    )
  group by 1
$$;

grant execute on function public.application_clusters(
  double precision, double precision, double precision, double precision, integer
) to authenticated;
