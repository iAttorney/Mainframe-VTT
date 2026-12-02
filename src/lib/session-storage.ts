export interface CrewSession {
  roomId: string;
  crewId: string;
  playerName: string;
  charName: string;
  roleTitle: string;
}

export interface WardenSession {
  roomId: string;
  passcode: string;
}

const CREW_SESSION_KEY = "mothership_crew_session_v1";
const WARDEN_SESSION_KEY = "mothership_warden_session_v1";

// Excludes ambiguous glyphs (I, O, 0, 1) for verbal readouts across the table
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * ROOM_ALPHABET.length);
    code += ROOM_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
}

export function loadCrewSession(): CrewSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CREW_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CrewSession;
    if (!parsed?.roomId || !parsed?.crewId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCrewSession(session: CrewSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CREW_SESSION_KEY, JSON.stringify(session));
}

export function clearCrewSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(CREW_SESSION_KEY);
}

export function loadWardenSession(): WardenSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(WARDEN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WardenSession;
    if (!parsed?.roomId || !parsed?.passcode) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveWardenSession(session: WardenSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(WARDEN_SESSION_KEY, JSON.stringify(session));
}

export function clearWardenSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(WARDEN_SESSION_KEY);
}
