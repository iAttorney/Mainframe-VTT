# Project: MOTHERSHIP — IN-PERSON SHIP MAINFRAME & DIRECTIVES TERMINAL

## Goal
Build a lightweight, retro-futuristic CRT-terminal companion app for **in-person** Mothership RPG sessions (designed to run alongside the official Mothership Companion App, so NO character sheets or dice rollers are needed). Players use their phones as in-universe datapads, the Warden uses a laptop behind the GM screen as the station mainframe, and an optional shared screen displays the ship deck plan and shipwide alerts.

## Tech Stack
- **Frontend:** Next.js (App Router) or Vite + React + TypeScript + Tailwind CSS
- **Backend / Realtime:** Supabase (Postgres + Realtime + Storage)
- **Hosting & Proxy:** Vercel (includes stateless serverless API route `/api/ai-proxy` for BYOK CORS handling)
- **Canvas (Step 4):** HTML5 Canvas or `react-konva`
- **Aesthetic:** Monochrome CRT terminal (`#0a0c0a` background, `#33ff66` phosphor green, `#ffb000` warning amber, `#ff3333` red alert, monospace font, subtle CSS scanline overlay).

## Strict Engineering Rules for the AI
1. **No giant JSON blobs:** Every crew member, transmission, terminal query, map token, and fog-of-war block MUST be its own database row so concurrent updates never overwrite each other.
2. **No Base64 images in Postgres:** Maps and handout images must use external URLs or Supabase Storage buckets.
3. **No full Auth system:** Use 4-letter Room Codes + Crew Callsign/Name stored in `localStorage`. Warden access is gated by a simple room passcode.
4. **Mobile Sleep Recovery:** Attach a `visibilitychange` listener on all views so whenever a player wakes their phone from sleep, the app immediately re-fetches current state and verifies its Supabase Realtime subscription.
5. **Warden-Only BYOK Security:** The Warden's OpenCode Go / DeepSeek API key is stored ONLY in the Warden's browser `localStorage` and passed via request header to a thin stateless serverless proxy (`/api/ai-proxy`). Never save API keys in Supabase or expose them to `/play`.
6. **Build in vertical slices:** Complete and verify one step at a time. Wait for user confirmation before starting the next step.

## App Architecture (3 Views)

### 1. `/play` (Mobile-First Player Datapad)
- Designed for vertical phone screens with a compact top status bar (Character Name, Ship Alert Status) and two thumb-friendly tabs:
  - **`TERMINAL` Tab:** Players type commands/queries to the ship or station mainframe (displays a pulsing `AWAITING MAINFRAME RESPONSE...` indicator while pending) and read mainframe replies and public broadcasts in a scrolling CRT log.
  - **`DIRECTIVES` Tab:** Displays pinned Warden-pushed private transmissions (secret employer objectives, corporate orders, sanity whispers). Private messages render **blurred/redacted by default** with a tap-to-reveal toggle so nearby players cannot accidentally read them. Unread private directives trigger a subtle pulsing amber badge—not a loud popup.

### 2. `/warden` (Desktop GM Command Center)
- Multi-column command dashboard behind the GM screen:
  - **Crew Roster:** Live list of connected players (Character Name, Role) with quick status toggles (`ACTIVE | COMPROMISED | MIA | KIA`) that reflect on `/display`.
  - **Warden-in-the-Middle Terminal Inbox:** Shows every incoming player terminal query in real time. For each query, the Warden can:
    - Click **AI Draft** (sends the query + hidden Scenario System Prompt to DeepSeek via `/api/ai-proxy`), edit or `[REDACTED]` the draft, then click **Push**.
    - Type a manual response directly.
    - Fire 1-click macros (`ERR 403: CLEARANCE REVOKED`, `SIGNAL CORRUPTED`, `CONNECTION TERMINATED`, `OVERRIDE REQUIRED`).
  - **Targeted Transmission Panel:** Push messages to `ALL CREW` or to a **single specific player** with category tags (`PUBLIC BROADCAST`, `SECRET DIRECTIVE`, `WHISPER`). Includes an **AI Draft** button for generating corporate-speak orders or corrupted datapad logs on the fly.
  - **Display & Alert Controls:** Toggle ship alert state (`NORMAL | AMBER | RED`), start/pause/reset a countdown timer, manage map tokens, and toggle Fog-of-War blocks.
  - **Local Soundboard:** Trigger CRT beeps, airlock hisses, and klaxon alarms that play **only** through the Warden's laptop/connected speaker (never synced to phones).

### 3. `/display` (Optional Center-Table Screen)
- Clean, read-only view for a TV, spare monitor, or tablet in the center of the table:
  - Pannable/zoomable ship deck plan with synced circular tokens and manual rectangular Fog-of-War blocks.
  - Large countdown timer overlay when active.
  - Crew status sidebar (`ACTIVE / MIA / KIA`) and full-screen Red Alert flash overlays.

## Database Schema (Supabase)
- `rooms`: `id` (text, 4-char code), `warden_passcode` (text), `ship_name` (text), `active_map_url` (text, nullable), `alert_status` (text: `NORMAL | AMBER | RED`), `countdown_end_at` (timestamptz, nullable), `created_at`
- `crew_members`: `id` (uuid), `room_id` (text), `player_name` (text), `char_name` (text), `role_title` (text), `status` (text: `ACTIVE | COMPROMISED | MIA | KIA`), `created_at`
- `transmissions`: `id` (uuid), `room_id` (text), `target_crew_id` (uuid, nullable — NULL means broadcast to all), `category` (text: `BROADCAST | DIRECTIVE | WHISPER`), `title` (text), `body` (text), `is_read` (bool), `created_at`
- `terminal_queries`: `id` (uuid), `room_id` (text), `crew_id` (uuid), `sender_name` (text), `prompt_text` (text), `response_text` (text, nullable), `status` (text: `PENDING | RESOLVED`), `created_at`
- `tokens`: `id` (uuid), `room_id` (text), `label` (text), `color` (text), `x` (float), `y` (float), `radius` (int)
- `fog_blocks`: `id` (uuid), `room_id` (text), `x` (float), `y` (float), `width` (float), `height` (float), `is_revealed` (bool)

## Phased Implementation Plan
- **Step 1 (Local CRT UI Prototype):** Scaffold the project with Tailwind and CRT styling. Build the mobile-first `/play` view (`TERMINAL` and `DIRECTIVES` tabs, including the blurred tap-to-reveal privacy shield) and the desktop `/warden` layout using local mock state. Verify phone responsiveness before touching the database.
- **Step 2 (Supabase Sync + Lobby + Secret Directives):** Generate Supabase SQL migrations with Realtime enabled on all tables. Build the Room Lobby (Create Room / Join by 4-letter code + scannable QR code on `/warden`). Wire up live Crew Roster, `visibilitychange` mobile sleep recovery, and the Targeted Transmission Panel (public broadcasts + private directives).
- **Step 3 (Warden-in-the-Middle Terminal + BYOK DeepSeek Proxy):** Wire up `terminal_queries` in real time. Add a Warden Settings modal storing API Key, Base URL, Model Name, and Scenario System Prompt in `localStorage`. Build `/api/ai-proxy` with streaming support so the Warden can AI-draft, edit, and push mainframe replies, macros, and on-the-fly handouts.
- **Step 4 (Table Display + Map, Fog-of-War & Soundboard):** Build `/display` with the synced deck plan canvas, draggable circular tokens, click-to-reveal rectangular Fog-of-War blocks, countdown timer, Red Alert screen flash, and the Warden's local soundboard.