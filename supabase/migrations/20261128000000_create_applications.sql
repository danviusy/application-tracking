-- Applications / auditions tracker
create table public.applications (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,

  company              text not null,        -- Kompani
  country              text,                 -- Land
  city                 text,                 -- By
  website_url          text,                 -- Link nettside
  audition_url         text,                 -- Link Audition
  instagram            text,                 -- Instagram
  application_deadline date,                 -- Søknadsfrist
  audition_date        date,                 -- Audition
  notes                text,                 -- Notat
  applied              boolean not null default false,  -- Søkt
  announced            boolean not null default false,  -- Utlyst

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index applications_user_id_idx on public.applications (user_id);
create index applications_deadline_idx on public.applications (application_deadline);

-- Keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

-- Row Level Security: each signed-in user only sees their own rows
alter table public.applications enable row level security;

create policy "Users can view own applications"
  on public.applications for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own applications"
  on public.applications for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own applications"
  on public.applications for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own applications"
  on public.applications for delete
  to authenticated
  using ((select auth.uid()) = user_id);
