-- Step 6 Migration: Pausable Countdown Timer, Crew Terminal Lockout & Vitals (HP/Stress), NPC/Monster Health
-- Run this in the Supabase SQL Editor on existing projects.

-- 1. rooms: support pausing the countdown timer by storing remaining seconds
alter table public.rooms
  add column if not exists countdown_paused_remaining integer;

-- 2. crew_members: support terminal lockout + player health & stress tracking
alter table public.crew_members
  add column if not exists terminal_disabled boolean not null default false;

alter table public.crew_members
  add column if not exists hp integer not null default 10;

alter table public.crew_members
  add column if not exists max_hp integer not null default 10;

alter table public.crew_members
  add column if not exists stress integer not null default 2;

-- 3. npcs: support NPC/MONSTER classification + health tracking
alter table public.npcs
  add column if not exists entity_type text not null default 'NPC';

alter table public.npcs
  drop constraint if exists npcs_entity_type_check;

alter table public.npcs
  add constraint npcs_entity_type_check
  check (entity_type in ('NPC', 'MONSTER'));

alter table public.npcs
  add column if not exists hp integer not null default 10;

alter table public.npcs
  add column if not exists max_hp integer not null default 10;
