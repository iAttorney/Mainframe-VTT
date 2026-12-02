-- Step 5 Migration: Preloaded NPCs, Handouts Staging Queue, Handout Images, and Supabase Storage Bucket
-- Run this in the Supabase SQL Editor on existing projects.

-- 1. Extend transmissions to support HANDOUT category and optional image_url (never Base64)
alter table public.transmissions
  add column if not exists image_url text;

alter table public.transmissions
  drop constraint if exists transmissions_category_check;

alter table public.transmissions
  add constraint transmissions_category_check
  check (category in ('BROADCAST', 'DIRECTIVE', 'WHISPER', 'HANDOUT'));

-- 2. npcs table (Warden-only preloaded NPCs; injected into AI context & 1-click map token spawn)
create table if not exists public.npcs (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  name text not null,
  role text not null default 'CREW',
  location text not null default 'UNKNOWN',
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'COMPROMISED', 'MIA', 'KIA')),
  public_notes text not null default '',
  secret_notes text not null default '',
  token_color text not null default '#ffb000',
  created_at timestamptz not null default now()
);

create index if not exists idx_npcs_room_id
  on public.npcs(room_id, created_at);

-- 3. handouts table (Warden's preloaded handout staging queue)
create table if not exists public.handouts (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  title text not null,
  body text not null default '',
  image_url text,
  category text not null default 'HANDOUT'
    check (category in ('HANDOUT', 'LOG', 'DOSSIER', 'SCHEMATIC')),
  is_dropped boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_handouts_room_id
  on public.handouts(room_id, created_at desc);

-- 4. Grants & RLS for npcs and handouts
grant select, insert, update, delete on table
  public.npcs,
  public.handouts
  to anon, authenticated;

alter table public.npcs enable row level security;
alter table public.handouts enable row level security;

drop policy if exists "Allow anon access to npcs" on public.npcs;
create policy "Allow anon access to npcs"
  on public.npcs for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon access to handouts" on public.handouts;
create policy "Allow anon access to handouts"
  on public.handouts for all to anon, authenticated
  using (true) with check (true);

-- 5. Realtime publication for npcs and handouts
alter table public.npcs replica identity full;
alter table public.handouts replica identity full;

do $$
declare
  tbl text;
begin
  foreach tbl in array array['npcs', 'handouts'] loop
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

-- 6. Supabase Storage bucket for direct Deck Map & Handout image uploads (public read, anon upload)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mainframe-assets',
  'mainframe-assets',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read mainframe-assets" on storage.objects;
create policy "Public read mainframe-assets"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'mainframe-assets');

drop policy if exists "Anon upload mainframe-assets" on storage.objects;
create policy "Anon upload mainframe-assets"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'mainframe-assets');

drop policy if exists "Anon delete mainframe-assets" on storage.objects;
create policy "Anon delete mainframe-assets"
  on storage.objects for delete to anon, authenticated
  using (bucket_id = 'mainframe-assets');
