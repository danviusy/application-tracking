-- Editing an application renames its company instead of switching to another company.
--
--   new application  -> company found by name (ignoring case), or created
--   edit application -> the application's own company is updated, including its name.
--                       The rename applies everywhere (all seasons). If another company
--                       already has the new name, nothing is saved.

create or replace function public.save_application(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user     uuid := auth.uid();
  v_id       uuid := nullif(p->>'id', '')::uuid;
  v_name     text := nullif(btrim(p->>'company'), '');
  v_company  uuid;
  v_location uuid := nullif(p->>'location_id', '')::uuid;
  v_loc      jsonb := coalesce(p->'location', '{}'::jsonb);
begin
  if v_user is null then
    raise exception 'Not signed in';
  end if;
  if v_name is null then
    raise exception 'Company is required';
  end if;

  if v_id is null then
    -- New application: existing company with the same name, or a new one
    insert into public.companies (user_id, name, website_url, instagram, announced)
    values (
      v_user,
      v_name,
      nullif(btrim(p->>'website_url'), ''),
      nullif(btrim(p->>'instagram'), ''),
      coalesce((p->>'announced')::boolean, false)
    )
    on conflict (user_id, lower(name)) do update
      set website_url = excluded.website_url,
          instagram   = excluded.instagram,
          announced   = excluded.announced
    returning id into v_company;
  else
    -- Edit: update (and possibly rename) the application's own company
    select company_id into v_company from public.applications where id = v_id;
    if v_company is null then
      raise exception 'Application not found';
    end if;

    if exists (
      select 1 from public.companies
      where user_id = v_user and lower(name) = lower(v_name) and id <> v_company
    ) then
      raise exception 'Another company is already called "%"', v_name;
    end if;

    update public.companies
       set name        = v_name,
           website_url = nullif(btrim(p->>'website_url'), ''),
           instagram   = nullif(btrim(p->>'instagram'), ''),
           announced   = coalesce((p->>'announced')::boolean, false)
     where id = v_company;
  end if;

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
           location_id          = v_location,
           audition_url         = nullif(btrim(p->>'audition_url'), ''),
           application_deadline = nullif(p->>'application_deadline', '')::date,
           applied              = coalesce((p->>'applied')::boolean, false),
           applied_at           = nullif(p->>'applied_at', '')::date,
           notes                = nullif(btrim(p->>'notes'), '')
     where id = v_id;
  end if;

  return v_id;
end;
$$;
