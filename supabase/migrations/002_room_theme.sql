-- Step 4 Polish Migration: Warden-selected CRT Phosphor Theme per room
-- Run this in the Supabase SQL Editor on existing projects.

alter table public.rooms
  add column if not exists theme text not null default 'GREEN'
  check (theme in ('GREEN', 'YELLOW', 'PURPLE', 'BLUE', 'RED'));
