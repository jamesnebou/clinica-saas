begin;

create table public.system_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 4 and 120),
  body text not null check (char_length(btrim(body)) between 10 and 3000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  archived_at timestamptz,
  constraint system_announcements_archive_after_publish check (archived_at is null or published_at is not null)
);

create index system_announcements_active_idx
  on public.system_announcements (published_at desc)
  where published_at is not null and archived_at is null;

create table public.system_announcement_reads (
  announcement_id uuid not null references public.system_announcements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  clinica_id uuid not null references public.clinicas(id) on delete cascade,
  confirmed_at timestamptz not null default now(),
  primary key (announcement_id, user_id, clinica_id)
);

create index system_announcement_reads_user_clinic_idx
  on public.system_announcement_reads (user_id, clinica_id);

alter table public.system_announcements enable row level security;
alter table public.system_announcement_reads enable row level security;

revoke all on public.system_announcements from public, anon, authenticated;
revoke all on public.system_announcement_reads from public, anon, authenticated;
grant select, insert, update on public.system_announcements to service_role;
grant select, insert on public.system_announcement_reads to service_role;

commit;
