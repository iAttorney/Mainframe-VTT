# MOTHERSHIP // Ship Mainframe & Directives Terminal

A retro-futuristic monochrome CRT companion app for **in-person** Mothership RPG sessions. Players use their phones as in-universe datapads (`/play`), while the Warden runs the station mainframe from a laptop behind the GM screen (`/warden`).

## Features (Steps 1–3)
- **Mobile-First Player Datapad (`/play`)**
  - Compact status bar with Character Callsign, live Ship Alert badge (`NORMAL | AMBER | RED`), and Realtime connection indicator with automatic `visibilitychange` mobile sleep recovery.
  - **`TERMINAL` Tab**: Send live queries to the ship mainframe (`AWAITING MAINFRAME RESPONSE...`) and read mainframe replies + shipwide broadcasts in a scrolling CRT log.
  - **`DIRECTIVES` Tab**: Receive Warden-pushed secret directives and sanity whispers, rendered **blurred/redacted by default** with a tap-to-reveal privacy shield and a subtle pulsing amber unread badge.
- **Desktop Warden Command Center (`/warden`)**
  - Passcode-gated room access + scannable **QR Code / Invite** modal (`/play?room=XXXX`).
  - **Live Crew Roster** with 1-click status toggles (`ACTIVE | COMPROMISED | MIA | KIA`).
  - **Warden-in-the-Middle Terminal Inbox** with streaming **AI Draft** (BYOK), `+[REDACTED]` quick-insert, manual replies, and 1-click error macros.
  - **Targeted Transmissions** (`ALL CREW` broadcast or single-player `DIRECTIVE` / `WHISPER`) with streaming AI Draft and live `UNREAD` -> `READ` tracking.
  - **Ship Alert & Countdown Clock** + **Local Web Audio Soundboard** (GM laptop only).
- **Warden-Only BYOK AI Proxy (`/api/ai-proxy`)**
  - Stateless serverless streaming proxy with automatic provider detection (OpenCode Go, OpenCode Zen, DeepSeek, OpenAI, OpenRouter, Google Gemini, Groq, xAI) and a live model dropdown.
  - Your AI API key is stored **only** in the Warden's browser `localStorage` and passed via request header—never stored in Supabase or exposed to `/play`.

---

## 1. Supabase Setup (Required Once)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open the **SQL Editor** in your Supabase dashboard, paste the contents of `supabase/migrations/001_initial_schema.sql`, and click **Run**.
3. Go to **Project Settings -> API** (or **Connect**) and copy:
   - **Project URL** (`NEXT_PUBLIC_SUPABASE_URL`)
   - **Publishable / Anon Key** (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## 2. Local Development

```bash
npm install
cp .env.local.example .env.local
# Edit .env.local with your Supabase URL and key
npm run dev
```

Open `http://localhost:3000` to create a room as the Warden or join as Crew.

---

## 3. Deploying to Vercel

1. Push this repository to **GitHub**.
2. Log in to [vercel.com](https://vercel.com) and click **Add New... -> Project**.
3. Import your GitHub repository (Vercel automatically detects **Next.js**—leave Build Command, Output Directory, and Install Command at their defaults).
4. Expand **Environment Variables** and add your two Supabase keys:
   - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable (or anon) key
   > **Note:** Do **not** add your DeepSeek / OpenCode AI API key to Vercel Environment Variables. The Warden enters it directly inside `/warden -> AI SETTINGS` so it stays in browser `localStorage` only.
5. Click **Deploy**.
6. Once deployed, open your live `https://<your-app>.vercel.app` URL:
   - Create a room as the Warden on your laptop.
   - Click **QR / INVITE** in `/warden` and scan the QR code with your phone to test `/play` live over HTTPS.
   - Open **AI SETTINGS** in `/warden`, paste your AI key, click **DETECT**, pick a model, and test **AI DRAFT**.
