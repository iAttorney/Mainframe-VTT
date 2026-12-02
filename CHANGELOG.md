# Changelog

All notable changes to **MOTHERSHIP // Ship Mainframe & Directives Terminal** are documented in this file.

## [0.5.1] — 2026-12-02

### Added
- **Widescreen Laptop Workstation Layout for `/play`**: On laptop/desktop viewports (`lg:` and up), `/play` now expands into a full-screen 2-column shipboard workstation (8-column **Mainframe Terminal Log & Public Feed** + 4-column **Encrypted Directives** sidebar with privacy shield + live **Crew Transponders** status footer + top countdown telemetry chip), while keeping the thumb-friendly mobile datapad layout on phones.

---

## [0.5.0] — 2026-12-02 (Step 5: Session Prep, Preloaded NPCs & Handout Drops)

### Added
- **Warden Prep, NPCs & Handouts Panel (`WardenPrepPanel`)**:
  - **Preloaded NPCs (`npcs` table)**: Stage NPCs before game night with Name, Role, Location, Status, Public Notes, Secret Notes, and Token Color. Includes **1-click `+TOKEN`** spawning directly onto the Deck Plan and automatic hidden injection into the AI Mainframe's prompt context.
  - **Preloaded Handout Queue (`handouts` table)**: Stage text logs, dossiers, schematics, and image handouts ahead of time without exposing them to players, then click **DROP NOW** to push to `ALL CREW` (appears in `/play` `TERMINAL`) or privately to a single player (lands behind the blurred privacy shield in `/play` `DIRECTIVES`).
  - **Export / Import Prep Packs (`.json`)**: Export your ship designation, CRT theme, map URL, Scenario System Prompt, NPCs, and staged Handouts to a reusable `.json` file and import into any room in 1 click.
- **Direct Image File Upload (Supabase Storage)**: Added `mainframe-assets` bucket migration (`003_prep_npcs_handouts_storage.sql`) and `uploadMainframeImage()` helper so Wardens can upload PNG/JPG/WEBP/GIF files directly from their laptop for both **Handouts** and **Deck Plan Maps**, while keeping `https://` image URLs supported as a fallback.
- **Mobile Handout Viewer (`/play`)**: Added CRT-framed Handout cards and a full-screen tap-to-inspect image lightbox on `/play` for both public and revealed private image handouts.

---

## [0.4.1] — 2026-12-02

### Added
- **Warden-Controlled Session CRT Themes**: Wardens can now choose from 5 monochrome CRT phosphor themes when creating a room or switch them live in `/warden` (`GREEN` default, `YELLOW`, `PURPLE` violet/pink, `BLUE` ice cyan, and `RED` crimson). Theme changes sync in real time to all connected `/play` datapads, `/display` table screens, and the deck plan wireframe schematic.
- **Database Migration (`002_room_theme.sql`)**: Added `theme` column to `public.rooms` (`GREEN | YELLOW | PURPLE | BLUE | RED`, default `GREEN`).
- **Documentation**: Rewrote `README.md` as a table-side feature list and How-to-Use guide for Wardens and Players, and added this `CHANGELOG.md`.

### Fixed
- **Deck Map Wheel Zoom Page Scroll**: Replaced React's passive `onWheel` handler on `DeckMapCanvas` with a native non-passive `wheel` event listener (`{ passive: false }`) so zooming in and out over the deck map never scrolls the underlying page.

---

## [0.4.0] — 2026-12-02 (Step 4: Table Display, Deck Plan & Fog-of-War)

### Added
- **Center-Table Display (`/display`)**: Read-only view for TVs, spare monitors, and tablets featuring a pannable/zoomable HTML5 Canvas deck plan, synced circular tokens, manual rectangular Fog-of-War occlusion (automatically hiding tokens inside unrevealed sectors), large countdown timer overlay, live Crew Biometrics sidebar, latest broadcast ticker, and full-screen pulsing Red Alert flash overlay.
- **Warden Tactical Map Controls (`WardenMapPanel`)**: Added external `https://` deck map URL support (with a built-in retro wireframe ship schematic fallback and strict Base64 rejection), color-coded token spawning/dragging/deletion, and interactive Fog-of-War drawing, click-to-reveal toggling, and bulk reveal/hide controls.
- **Realtime Map Sync**: Extended `useRoomSync` with live `postgres_changes` subscriptions and row-level mutations for `tokens`, `fog_blocks`, and `rooms.active_map_url`.

---

## [0.3.0] — 2026-12-02 (Step 3: Warden-in-the-Middle Terminal & BYOK AI Proxy)

### Added
- **Stateless Streaming AI Proxy (`/api/ai-proxy`)**: Serverless proxy reading the Warden's API key strictly from the `x-api-key` header (never logged or stored), supporting streaming chat completions and automatic provider detection (`OpenCode Go`, `OpenCode Zen`, `DeepSeek`, `OpenAI`, `OpenRouter`, `Google Gemini`, `Groq`, `xAI`) with live `/models` discovery and `x-opencode-session` routing support.
- **Warden AI Settings Modal**: Local-only (`localStorage`) BYOK configuration with 1-click **DETECT**, live model dropdown, and hidden Scenario System Prompt.
- **Live Terminal Queries**: Wired `terminal_queries` Realtime sync across `/play` (command input + pulsing `AWAITING MAINFRAME RESPONSE...`) and `/warden` (Mainframe Terminal Inbox with streaming **AI DRAFT**, `+[REDACTED]`, 1-click error macros, and **PUSH REPLY**).

---

## [0.2.0] — 2026-12-02 (Step 2: Supabase Realtime, Lobby & Secret Directives)

### Added
- **Supabase Schema (`001_initial_schema.sql`)**: Normalized row-level tables (`rooms`, `crew_members`, `transmissions`, `terminal_queries`, `tokens`, `fog_blocks`) with explicit `anon`/`authenticated` table grants, RLS policies, `REPLICA IDENTITY FULL`, and Realtime publication enrollment.
- **Room Lobby (`/`)**: 4-letter Room Code join flow for Crew, Create/Resume room flow for Wardens, and saved local uplink resume strip.
- **Scannable QR Invite Modal**: High-contrast QR code on `/warden` linking directly to `/play?room=XXXX`.
- **Mobile Sleep Recovery**: `visibilitychange` + `online` listeners across all views to re-fetch state and verify/reconnect Supabase Realtime subscriptions when phones wake from sleep.

---

## [0.1.0] — 2026-12-02 (Step 1: Local CRT UI Prototype)

### Added
- Initial Next.js 15 + TypeScript + Tailwind CSS v4 monochrome CRT prototype with scanline/vignette overlay, mobile-first `/play` datapad (blurred tap-to-reveal directives privacy shield), desktop `/warden` command center, and local Web Audio API soundboard.
