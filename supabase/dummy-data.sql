-- Dummy data for testing. Paste into Supabase > SQL Editor and run.
-- Safe to re-run: it first deletes the two "Dummy ..." seasons (and with them their
-- applications, auditions and history), then recreates everything.
--
-- All dates are relative to today, so every section of /home gets something:
--   upcoming auditions, the three columns, and past activity (missed / denied / past auditions).
--
-- Who gets the data: set your login email below. If left as is and there is exactly
-- one user in the project, that user is used.

do $$
declare
  v_email  text := 'you@example.com';   -- <- your Google login email
  v_user   uuid;
  v_season uuid;
  v_past   uuid;
  d        date := current_date;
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
  delete from public.seasons
  where user_id = v_user and title in ('Dummy 2026/27', 'Dummy 2025/26');

  -- Seasons: current one contains today; an older one to test the season picker
  insert into public.seasons (user_id, title, start_date, end_date)
  values (v_user, 'Dummy 2026/27', d - 120, d + 200)
  returning id into v_season;

  insert into public.seasons (user_id, title, start_date, end_date)
  values (v_user, 'Dummy 2025/26', d - 480, d - 160)
  returning id into v_past;

  -- Applications that are NOT accepted (accepted = null or false)
  insert into public.applications
    (user_id, season_id, company, country, city, lat, lng, application_deadline, notes, applied, announced, accepted)
  values
    -- Column 1: upcoming, not announced
    (v_user, v_season, 'Staatsballett Berlin',        'Germany',        'Berlin',     52.5200,  13.4050, null,   'Usually announces in spring', false, false, null),
    (v_user, v_season, 'Ballet Preljocaj',            'France',         'Aix-en-Provence', 43.5297, 5.4474, d + 60, null,                false, false, null),
    (v_user, v_season, 'Cullberg',                    'Sweden',         'Stockholm',  59.3293,  18.0686, d + 90, null,                          false, false, null),

    -- Column 2: upcoming, announced, not applied yet
    (v_user, v_season, 'Carte Blanche',               'Norway',         'Bergen',     60.3913,   5.3221, d + 10, 'Needs video + CV',            false, true,  null),
    (v_user, v_season, 'Tanztheater Wuppertal',       'Germany',        'Wuppertal',  51.2562,   7.1508, d + 25, null,                          false, true,  null),
    (v_user, v_season, 'Peeping Tom',                 'Belgium',        'Brussels',   50.8503,   4.3517, d + 45, null,                          false, true,  null),

    -- Column 3: applied, waiting for an answer
    (v_user, v_season, 'Rambert',                     'United Kingdom', 'London',     51.5072,  -0.1276, d - 5,  null,                          true,  true,  null),
    (v_user, v_season, 'GöteborgsOperans Danskompani','Sweden',         'Gothenburg', 57.7108,  11.9653, d + 5,  'Applied early',               true,  true,  null),
    (v_user, v_season, 'Hofesh Shechter Company',     'United Kingdom', 'Brighton',   50.8225,  -0.1372, d - 20, null,                          true,  true,  null),

    -- Past activity: missed (not applied, deadline passed)
    (v_user, v_season, 'Royal Danish Ballet',         'Denmark',        'Copenhagen', 55.6800,  12.5862, d - 15, null,                          false, true,  null),
    (v_user, v_season, 'Oslo Danse Ensemble',         'Norway',         'Oslo',       59.9139,  10.7522, d - 40, null,                          false, true,  null),

    -- Past activity: denied
    (v_user, v_season, 'Batsheva Dance Company',      'Israel',         'Tel Aviv',   32.0853,  34.7818, d - 60, null,                          true,  true,  false),
    (v_user, v_season, 'Akram Khan Company',          'United Kingdom', 'London',     51.5200,  -0.1000, d - 50, null,                          true,  true,  false),

    -- Older season
    (v_user, v_past,   'Skånes Dansteater',           'Sweden',         'Malmö',      55.6050,  13.0038, d - 300, null,                         true,  true,  false),
    (v_user, v_past,   'Scottish Dance Theatre',      'United Kingdom', 'Dundee',     56.4620,  -2.9707, d - 250, null,                         false, true,  null);

  -- Accepted applications + their auditions (upcoming and past)
  with accepted as (
    insert into public.applications
      (user_id, season_id, company, country, city, lat, lng, application_deadline, notes, applied, announced, accepted)
    values
      (v_user, v_season, 'Nederlands Dans Theater',           'Netherlands', 'The Hague', 52.0799,  4.3113, d - 45,  'Workshop audition',  true, true, true),
      (v_user, v_season, 'Nagelhus Schia Productions',        'Norway',      'Oslo',      59.9200, 10.7600, d - 30,  null,                 true, true, true),
      (v_user, v_season, 'Den Norske Opera & Ballett',        'Norway',      'Oslo',      59.9075, 10.7531, d - 100, null,                 true, true, true),
      (v_user, v_season, 'Kibbutz Contemporary Dance Company','Israel',      'Ga''aton',  33.0050, 35.2210, d - 90,  'Two-round audition', true, true, true)
    returning id, company
  )
  insert into public.auditions (user_id, application_id, date)
  select v_user, accepted.id, x.date
  from accepted
  join (values
    ('Nederlands Dans Theater',            d + 14),  -- upcoming
    ('Nagelhus Schia Productions',         d + 30),  -- upcoming
    ('Den Norske Opera & Ballett',         d - 70),  -- past
    ('Kibbutz Contemporary Dance Company', d - 60),  -- past (round 1)
    ('Kibbutz Contemporary Dance Company', d + 7)    -- upcoming (round 2)
  ) as x(company, date) on x.company = accepted.company;

  raise notice 'Dummy data created for user %', v_user;
end
$$;
