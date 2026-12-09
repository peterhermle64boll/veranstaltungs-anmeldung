-- In Supabase SQL Editor ausführen.
create extension if not exists pgcrypto;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  event_date date,
  slug text not null unique,
  is_open boolean not null default true,
  fields jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  quantity integer not null default 1 check (quantity between 1 and 99),
  answers jsonb not null default '{}'::jsonb,
  edit_token_hash text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists participants_event_id_idx on public.participants(event_id);
alter table public.events enable row level security;
alter table public.participants enable row level security;

drop policy if exists "Admins manage own events" on public.events;
create policy "Admins manage own events" on public.events
  for all to authenticated using (admin_id = auth.uid()) with check (admin_id = auth.uid());

drop policy if exists "Admins read participants of own events" on public.participants;
create policy "Admins read participants of own events" on public.participants
  for select to authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.admin_id = auth.uid())
  );

-- Kein Zugriff für anon auf Teilnehmer- oder Veranstaltungsdaten.
revoke all on public.events from anon;
revoke all on public.participants from anon;
grant select, insert, update, delete on public.events to authenticated;
grant select on public.participants to authenticated;

-- Optional: nur das Admin-Konto, das du in Supabase Auth angelegt hast, kann sich anmelden.
-- Öffentliche Registrierung in Supabase Auth deaktivieren.
