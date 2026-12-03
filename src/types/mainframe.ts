import type { CrtTheme } from "@/lib/themes";

export type AlertStatus = "NORMAL" | "AMBER" | "RED";

export type CrewStatus = "ACTIVE" | "COMPROMISED" | "MIA" | "KIA";

export type NpcEntityType = "NPC" | "MONSTER";

export type TransmissionCategory =
  | "BROADCAST"
  | "DIRECTIVE"
  | "WHISPER"
  | "HANDOUT";

export type HandoutCategory = "HANDOUT" | "LOG" | "DOSSIER" | "SCHEMATIC";

export type QueryStatus = "PENDING" | "RESOLVED";

export interface RoomRow {
  id: string;
  warden_passcode: string;
  ship_name: string;
  active_map_url: string | null;
  alert_status: AlertStatus;
  theme?: CrtTheme;
  countdown_end_at: string | null;
  countdown_paused_remaining?: number | null;
  created_at: string;
}

export interface CrewMember {
  id: string;
  room_id: string;
  player_name: string;
  char_name: string;
  role_title: string;
  status: CrewStatus;
  terminal_disabled?: boolean;
  hp?: number;
  max_hp?: number;
  stress?: number;
  created_at: string;
}

export interface Transmission {
  id: string;
  room_id: string;
  target_crew_id: string | null;
  category: TransmissionCategory;
  title: string;
  body: string;
  image_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NpcRow {
  id: string;
  room_id: string;
  name: string;
  entity_type?: NpcEntityType;
  role: string;
  location: string;
  status: CrewStatus;
  hp?: number;
  max_hp?: number;
  public_notes: string;
  secret_notes: string;
  token_color: string;
  created_at: string;
}

export interface HandoutRow {
  id: string;
  room_id: string;
  title: string;
  body: string;
  image_url: string | null;
  category: HandoutCategory;
  is_dropped: boolean;
  created_at: string;
}

export interface PrepPackJson {
  version: 1;
  ship_name?: string;
  theme?: CrtTheme;
  active_map_url?: string | null;
  scenario_prompt?: string;
  npcs: Array<{
    name: string;
    entity_type?: NpcEntityType;
    role: string;
    location: string;
    status: CrewStatus;
    hp?: number;
    max_hp?: number;
    public_notes: string;
    secret_notes: string;
    token_color: string;
  }>;
  handouts: Array<{
    title: string;
    body: string;
    image_url: string | null;
    category: HandoutCategory;
  }>;
}

export interface TerminalQuery {
  id: string;
  room_id: string;
  crew_id: string;
  sender_name: string;
  prompt_text: string;
  response_text: string | null;
  status: QueryStatus;
  created_at: string;
}

export interface TokenRow {
  id: string;
  room_id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  radius: number;
}

export interface FogBlockRow {
  id: string;
  room_id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  is_revealed: boolean;
}

export const CREW_ROLES = [
  "TEAMSTER",
  "SCIENTIST",
  "ANDROID",
  "MARINE",
] as const;

export const WARDEN_MACROS = [
  {
    id: "err-403",
    label: "ERR 403: CLEARANCE REVOKED",
    body: "ERR 403 // CLEARANCE REVOKED. USER CREDENTIALS FLAGGED BY COMPANY OVERRIDE. THIS QUERY HAS BEEN LOGGED.",
  },
  {
    id: "sig-corrupt",
    label: "SIGNAL CORRUPTED",
    body: "ERR 509 // SIGNAL CORRUPTED. PACKET LOSS 87.4%. RETRANSMISSION FAILED [CRC MISMATCH].",
  },
  {
    id: "conn-term",
    label: "CONNECTION TERMINATED",
    body: "WARN // CONNECTION TERMINATED BY REMOTE HOST. SUB-ROUTINE CLOSED.",
  },
  {
    id: "override-req",
    label: "OVERRIDE REQUIRED",
    body: "ACCESS DENIED // COMMAND OVERRIDE REQUIRED. PRESENT SENIOR OFFICER KEYCARD AT BRIDGE CONSOLE.",
  },
] as const;

export const SOUNDBOARD_CUES = [
  { id: "crt-beep", label: "CRT CONFIRM", code: "SFX-01", freq: 880, duration: 0.08 },
  { id: "comms-chime", label: "COMMS PING", code: "SFX-02", freq: 620, duration: 0.16 },
  { id: "airlock-hiss", label: "AIRLOCK HISS", code: "SFX-03", freq: 140, duration: 0.45 },
  { id: "klaxon", label: "KLAXON ALARM", code: "SFX-04", freq: 440, duration: 0.55 },
] as const;
