-- Dummy data for testing. Paste into Supabase > SQL Editor and run.
-- Needs migration 20261225000000_companies_locations_processed.sql.
--
-- Safe to re-run: it first deletes the two "Dummy ..." seasons (and with them their
-- applications, answers and auditions) and the dummy companies, then recreates everything.
--
-- All dates are relative to today, so every section of /home gets something.
-- Who gets the data: set your login email below. If left as is and there is exactly
-- one user in the project, that user is used.

do $$
declare
  v_email   text := 'you@example.com';   -- <- your Google login email
  v_user    uuid;
  v_season  uuid;
  v_past    uuid;
  v_company uuid;
  v_loc     uuid;
  v_app     uuid;
  d         date := current_date;
  r         record;
begin
  select id into v_user from auth.users where email = v_email;
  if v_user is null then
    if (select count(*) from auth.users) = 1 then
      select id into v_user from auth.users;
    else
      raise exception 'Set v_email at the top of this script to your login email';
    end if;
  end if;

  -- Clean up a previous run
  delete from public.seasons where user_id = v_user and title in ('Dummy 2026/27', 'Dummy 2025/26');
  delete from public.companies where user_id = v_user and notes = 'dummy';

  insert into public.seasons (user_id, title, start_date, end_date)
  values (v_user, 'Dummy 2026/27', d - 120, d + 200) returning id into v_season;
  insert into public.seasons (user_id, title, start_date, end_date)
  values (v_user, 'Dummy 2025/26', d - 480, d - 160) returning id into v_past;

  -- season: 'now' or 'past'
  -- answer: null = no answer, true = accepted, false = denied
  -- audition1/2: days from today (null = none)
  for r in
    select * from (values
      -- company,                         country,          city,              lat,      lng,     announced, season, deadline, applied, answer, audition1, audition2
      -- Column 1: upcoming, not announced
      ('Staatsballett Berlin',            'Germany',        'Berlin',          52.5200,  13.4050, false, 'now',  null::int, false, null::boolean, null::int, null::int),
      ('Ballet Preljocaj',                'France',         'Aix-en-Provence', 43.5297,   5.4474, false, 'now',  60,   false, null, null, null),
      ('Cullberg',                        'Sweden',         'Stockholm',       59.3293,  18.0686, false, 'now',  90,   false, null, null, null),
      -- Column 2: upcoming, announced, not applied
      ('Carte Blanche',                   'Norway',         'Bergen',          60.3913,   5.3221, true,  'now',  10,   false, null, null, null),
      ('Tanztheater Wuppertal',           'Germany',        'Wuppertal',       51.2562,   7.1508, true,  'now',  25,   false, null, null, null),
      ('Peeping Tom',                     'Belgium',        'Brussels',        50.8503,   4.3517, true,  'now',  45,   false, null, null, null),
      -- Column 3: applied, waiting
      ('Rambert',                         'United Kingdom', 'London',          51.5072,  -0.1276, true,  'now',  -5,   true,  null, null, null),
      ('GöteborgsOperans Danskompani',    'Sweden',         'Gothenburg',      57.7108,  11.9653, true,  'now',  5,    true,  null, null, null),
      ('Hofesh Shechter Company',         'United Kingdom', 'Brighton',        50.8225,  -0.1372, true,  'now',  -20,  true,  null, null, null),
      -- Past activity: missed
      ('Royal Danish Ballet',             'Denmark',        'Copenhagen',      55.6800,  12.5862, true,  'now',  -15,  false, null, null, null),
      ('Oslo Danse Ensemble',             'Norway',         'Oslo',            59.9139,  10.7522, true,  'now',  -40,  false, null, null, null),
      -- Past activity: denied
      ('Batsheva Dance Company',          'Israel',         'Tel Aviv',        32.0853,  34.7818, true,  'now',  -60,  true,  false, null, null),
      ('Akram Khan Company',              'United Kingdom', 'London',          51.5200,  -0.1000, true,  'now',  -50,  true,  false, null, null),
      -- Accepted, with auditions (upcoming and past)
      ('Nederlands Dans Theater',         'Netherlands',    'The Hague',       52.0799,   4.3113, true,  'now',  -45,  true,  true,  14,   null),
      ('Nagelhus Schia Productions',      'Norway',         'Oslo',            59.9200,  10.7600, true,  'now',  -30,  true,  true,  30,   null),
      ('Den Norske Opera & Ballett',      'Norway',         'Oslo',            59.9075,  10.7531, true,  'now',  -100, true,  true,  -70,  null),
      ('Kibbutz Contemporary Dance Company','Israel',       'Ga''aton',        33.0050,  35.2210, true,  'now',  -90,  true,  true,  -60,  7),
      -- Older season
      ('Skånes Dansteater',               'Sweden',         'Malmö',           55.6050,  13.0038, true,  'past', -300, true,  false, null, null),
      ('Scottish Dance Theatre',          'United Kingdom', 'Dundee',          56.4620,  -2.9707, true,  'past', -250, false, null, null, null),
      -- Same company in the older season too (companies are shared between seasons)
      ('Carte Blanche',                   'Norway',         'Bergen',          60.3913,   5.3221, true,  'past', -280, true,  false, null, null)
    ) as t(company, country, city, lat, lng, announced, season, deadline, applied, answer, audition1, audition2)
  loop
    -- Company (once) + its location (once)
    select id into v_company from public.companies
    where user_id = v_user and lower(name) = lower(r.company);
    if v_company is null then
      insert into public.companies (user_id, name, announced, notes)
      values (v_user, r.company, r.announced, 'dummy')
      returning id into v_company;
    end if;

    select id into v_loc from public.company_locations
    where company_id = v_company and city = r.city;
    if v_loc is null then
      insert into public.company_locations (user_id, company_id, country, city, lat, lng)
      values (v_user, v_company, r.country, r.city, r.lat, r.lng)
      returning id into v_loc;
    end if;

    insert into public.applications (user_id, season_id, company_id, location_id, application_deadline, applied)
    values (
      v_user,
      case r.season when 'now' then v_season else v_past end,
      v_company, v_loc,
      d + r.deadline,
      r.applied
    )
    returning id into v_app;

    if r.answer is not null then
      insert into public.processed_applications (user_id, application_id, accepted)
      values (v_user, v_app, r.answer);
    end if;
    if r.audition1 is not null then
      insert into public.auditions (user_id, application_id, date) values (v_user, v_app, d + r.audition1);
    end if;
    if r.audition2 is not null then
      insert into public.auditions (user_id, application_id, date) values (v_user, v_app, d + r.audition2);
    end if;
  end loop;

  -- A company with two locations, to try the location dropdown
  select id into v_company from public.companies where user_id = v_user and name = 'Rambert';
  insert into public.company_locations (user_id, company_id, label, country, city, lat, lng)
  values (v_user, v_company, 'Rambert School', 'United Kingdom', 'London', 51.4442, -0.3373);

  raise notice 'Dummy data created for user %', v_user;
end
$$;
