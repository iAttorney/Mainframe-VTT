# MOTHERSHIP // Ship Mainframe & Directives Terminal

A retro-futuristic CRT-terminal companion web app built for **in-person** *Mothership RPG* sessions. Designed to run right alongside the official Mothership Companion App (no character sheets or dice rollers), it turns every player's phone into an in-universe datapad, the Warden's laptop into the station mainframe, and an optional spare monitor, TV, or tablet into the center-table deck display.

---

## Features

### 1. Player Datapad (`/play`) — Mobile-First
- **Instant Room Join**: Scan the Warden's QR code or enter a 4-letter Room Code—no accounts, passwords, or logins required.
- **Live Status Bar**: Shows your Character Callsign, Role, Crew Status (`ACTIVE`, `COMPROMISED`, `MIA`, `KIA`), Ship Alert Condition (`NORMAL`, `AMBER`, `RED`), and live connection badge.
- **`TERMINAL` Tab**: Type commands and queries to the ship or station mainframe (`AWAITING MAINFRAME RESPONSE...`) and read mainframe replies + shipwide broadcasts in a scrolling monochrome CRT log.
- **`DIRECTIVES` Tab (Privacy Shield)**: Receive secret employer objectives, corporate orders, and sanity whispers pushed privately by the Warden. Every private message renders **blurred and redacted by default** with a tap-to-reveal toggle and a 1-tap `CONCEAL ALL` button so nearby players at the table cannot accidentally read your screen. Unread directives trigger a subtle pulsing amber badge—never a loud popup.
- **Handout Lightbox Viewer**: Tap any dropped image handout (public in `TERMINAL`, or revealed in `DIRECTIVES`) to inspect it full-screen on your phone.
- **Mobile Sleep Recovery**: Automatically re-fetches state and verifies its live connection whenever you wake your phone from sleep.

### 2. Warden Command Center (`/warden`) — Desktop GM Screen
- **Room Creation & QR Invite**: Create a room with a custom ship/station designation and simple Warden passcode. Open **QR / INVITE** to display a scannable QR code and 4-letter room code for players.
- **Live Crew Roster**: See every connected player in real time and toggle their status (`ACTIVE | COMPROMISED | MIA | KIA`)—changes sync immediately to `/display` and `/play`.
- **Warden-in-the-Middle Terminal Inbox**: Every player terminal query lands in your inbox in real time. Respond by:
  - Clicking **AI DRAFT** to stream an in-universe mainframe reply using your hidden Scenario System Prompt, editing or inserting `+[REDACTED]`, then clicking **PUSH REPLY**.
  - Typing a manual reply directly.
  - Firing **1-click error macros** (`ERR 403: CLEARANCE REVOKED`, `SIGNAL CORRUPTED`, `CONNECTION TERMINATED`, `OVERRIDE REQUIRED`).
- **Targeted Transmissions**: Push `BROADCAST` (all crew), `DIRECTIVE` (eyes-only corporate order), or `WHISPER` (sanity/horror cue) to any specific player—with streaming **AI DRAFT** and live `UNREAD` -> `READ` status tracking when the player reveals it.
- **BYOK AI Settings (Warden-Only)**: Paste your own API key (OpenCode Go, OpenCode Zen, DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, or xAI), click **DETECT** to auto-identify your provider and populate the live model dropdown, and enter your hidden Scenario System Prompt. Your API key is stored **only** in your browser's `localStorage` and never saved to the database or exposed to players.
- **Session Prep, Preloaded NPCs & Handout Drops**: Preload NPCs (`Name`, `Role`, `Location`, `Public & Secret Notes`) before game night—they automatically feed into the AI Mainframe's hidden context and spawn onto the Deck Map with 1 click (`+TOKEN`). Stage text or image **Handouts** (direct file upload or `https://` URL) in a hidden queue and click **DROP NOW** to push straight into `ALL CREW` consoles or privately behind a player's blurred privacy shield. Export and import entire module **Prep Packs (`.json`)** to reuse setups across sessions.
- **Tactical Deck Plan & Fog-of-War**: Upload a deck map image file directly (or paste an `https://` URL, or use the built-in retro wireframe ship schematic), spawn and drag color-coded circular tokens, draw rectangular Fog-of-War blocks, and click any block to reveal or re-conceal it live on `/display`.
- **Alert, Theme, Countdown & Local Soundboard**: Toggle Ship Alert (`NORMAL | AMBER | RED`), pick the session's CRT phosphor theme (`GREEN` default, `YELLOW`, `PURPLE`, `BLUE`, or `RED`—synced live to all screens), run a synced countdown clock (`05:00` / `15:00`), and trigger local retro CRT beeps, comms pings, airlock hisses, and klaxon alarms directly through your laptop speaker (never played on players' phones).

### 3. Center-Table Display (`/display`) — Optional Shared Screen
- **Read-Only Tactical Map**: Pannable, zoomable deck plan synced in real time with the Warden's tokens and Fog-of-War blocks (tokens inside unrevealed fog remain completely hidden from players).
- **Large Countdown Overlay**: Displays a prominent critical countdown timer whenever active.
- **Crew Biometrics Sidebar**: Live `ACTIVE / COMPROMISED / MIA / KIA` roster plus a ticker for the latest shipwide broadcast.
- **Red Alert Mode**: Full-screen pulsing crimson perimeter flash and emergency banner when the Warden triggers `RED` alert.

---

## How to Use at the Table

### For the Warden (GM)
1. Open the app URL on your laptop and select the **WARDEN ACCESS** tab.
2. Enter your **Ship or Station Designation** (e.g., `USCSS HARBINGER // DECK B`), pick a **Session CRT Phosphor Theme** (default `GREEN`, or `YELLOW`, `PURPLE`, `BLUE`, `RED`), choose a simple **Warden Passcode**, and click **INITIALIZE MAINFRAME ROOM**.
3. Click **QR / INVITE** in the top bar and hold up or share the QR code (or read out the 4-letter Room Code) so players can join on their phones.
4. *(Optional — AI Drafting)* Click **AI SETTINGS**, paste your AI API key, click **DETECT**, choose a model from the dropdown, customize your **Scenario System Prompt** with your module's secrets, and click **SAVE LOCAL SETTINGS**.
5. *(Optional — Table Screen)* Click **/DISPLAY** in the top bar (or open `/display` on a spare monitor/tablet and enter the 4-letter Room Code) to put the live deck plan, crew biometrics, and alerts in the center of the table.
6. Run the session: answer incoming player queries in the **Mainframe Terminal Inbox**, push secret **Directives** or **Whispers** to individual players, move tokens and click-to-reveal **Fog-of-War** blocks as the crew explores, and trigger alerts or soundboard cues as tension rises.

### For Players
1. Scan the Warden's QR code with your phone camera (or open the app URL and enter the 4-letter Room Code).
2. Enter your **Player Name**, **Character Callsign**, and **Crew Class**, then tap **CONNECT DATAPAD**.
3. Use the **TERMINAL** tab to query the ship mainframe and read public shipwide broadcasts.
4. Watch the **DIRECTIVES** tab for a pulsing amber badge—tap a redacted card to reveal your private orders, and tap **CONCEAL DIRECTIVE** (or **CONCEAL ALL**) when finished.

---

## Optional: Self-Hosting (Developers)

If you want to host your own private instance on Supabase + Vercel:
1. Create a free [Supabase](https://supabase.com) project and run `supabase/migrations/001_initial_schema.sql` in the SQL Editor.
2. Fork or clone this repository, import it into [Vercel](https://vercel.com), and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) in Project Environment Variables.
3. For local dev, copy `.env.local.example` to `.env.local`, fill in those two keys, and run `npm install && npm run dev`.
