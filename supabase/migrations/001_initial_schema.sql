-- MOTHERSHIP // Ship Mainframe & Directives Terminal
-- Step 2 Initial Schema Migration (All 6 tables + Realtime enabled)
-- Strict Rule: Every entity is its own row (no giant JSON blobs, no Base64 images).

create extension if not exists "pgcrypto";

-- 1. rooms
create table if not exists public.rooms (
  id text primary key check (char_length(id) = 4),
  warden_passcode text not null,
  ship_name text not null,
  active_map_url text,
  alert_status text not null default 'NORMAL'
    check (alert_status in ('NORMAL', 'AMBER', 'RED')),
  theme text not null default 'GREEN'
    check (theme in ('GREEN', 'YELLOW', 'PURPLE', 'BLUE', 'RED')),
  countdown_end_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. crew_members
create table if not exists public.crew_members (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  player_name text not null,
  char_name text not null,
  role_title text not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'COMPROMISED', 'MIA', 'KIA')),
  created_at timestamptz not null default now()
);

create index if not exists idx_crew_members_room_id
  on public.crew_members(room_id, created_at);

-- 3. transmissions
create table if not exists public.transmissions (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  target_crew_id uuid references public.crew_members(id) on delete cascade,
  category text not null
    check (category in ('BROADCAST', 'DIRECTIVE', 'WHISPER')),
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_transmissions_room_id
  on public.transmissions(room_id, created_at desc);

create index if not exists idx_transmissions_target_crew
  on public.transmissions(room_id, target_crew_id);

-- 4. terminal_queries
create table if not exists public.terminal_queries (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  crew_id uuid not null references public.crew_members(id) on delete cascade,
  sender_name text not null,
  prompt_text text not null,
  response_text text,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'RESOLVED')),
  created_at timestamptz not null default now()
);

create index if not exists idx_terminal_queries_room_id
  on public.terminal_queries(room_id, created_at);

-- 5. tokens (Step 4 map tokens)
create table if not exists public.tokens (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  label text not null,
  color text not null default '#33ff66',
  x double precision not null default 0,
  y double precision not null default 0,
  radius integer not null default 18
);

create index if not exists idx_tokens_room_id
  on public.tokens(room_id);

-- 6. fog_blocks (Step 4 manual fog-of-war rectangles)
create table if not exists public.fog_blocks (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  x double precision not null,
  y double precision not null,
  width double precision not null,
  height double precision not null,
  is_revealed boolean not null default false
);

create index if not exists idx_fog_blocks_room_id
  on public.fog_blocks(room_id);

-- Explicit table privileges for anon/authenticated roles (required alongside RLS in newer Supabase projects)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  public.rooms,
  public.crew_members,
  public.transmissions,
  public.terminal_queries,
  public.tokens,
  public.fog_blocks
  to anon, authenticated;

-- Row Level Security (In-person tabletop app: room code + warden passcode gated in app, no full auth)
alter table public.rooms enable row level security;
alter table public.crew_members enable row level security;
alter table public.transmissions enable row level security;
alter table public.terminal_queries enable row level security;
alter table public.tokens enable row level security;
alter table public.fog_blocks enable row level security;

drop policy if exists "Allow anon access to rooms" on public.rooms;
create policy "Allow anon access to rooms"
  on public.rooms for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to crew_members" on public.crew_members;
create policy "Allow anon access to crew_members"
  on public.crew_members for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to transmissions" on public.transmissions;
create policy "Allow anon access to transmissions"
  on public.transmissions for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to terminal_queries" on public.terminal_queries;
create policy "Allow anon access to terminal_queries"
  on public.terminal_queries for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to tokens" on public.tokens;
create policy "Allow anon access to tokens"
  on public.tokens for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to fog_blocks" on public.fog_blocks;
create policy "Allow anon access to fog_blocks"
  on public.fog_blocks for all to anon, authenticated
  using (true) with check (true);

-- Full replica identity so Realtime UPDATE/DELETE payloads include room_id and old row fields
alter table public.rooms replica identity full;
alter table public.crew_members replica identity full;
alter table public.transmissions replica identity full;
alter table public.terminal_queries replica identity full;
alter table public.tokens replica identity full;
alter table public.fog_blocks replica identity full;

-- Enable Supabase Realtime on all 6 tables (idempotent)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'rooms',
    'crew_members',
    'transmissions',
    'terminal_queries',
    'tokens',
    'fog_blocks'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
