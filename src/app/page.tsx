"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Monitor,
  Shield,
  Smartphone,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  loadCrewSession,
  loadWardenSession,
  normalizeRoomCode,
  saveCrewSession,
  saveWardenSession,
  type CrewSession,
  type WardenSession,
} from "@/lib/session-storage";
import {
  createRoom,
  joinRoomAsCrew,
  verifyWardenRoom,
} from "@/lib/use-room-sync";
import { CREW_ROLES } from "@/types/mainframe";

type LobbyTab = "CREW" | "WARDEN";
type WardenMode = "CREATE" | "RESUME";

export default function LobbyPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LobbyTab>("CREW");
  const [wardenMode, setWardenMode] = useState<WardenMode>("CREATE");

  const [savedCrew, setSavedCrew] = useState<CrewSession | null>(null);
  const [savedWarden, setSavedWarden] = useState<WardenSession | null>(null);

  // Crew join form
  const [joinRoomCode, setJoinRoomCode] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [charName, setCharName] = useState("");
  const [roleTitle, setRoleTitle] = useState<string>("TEAMSTER");

  // Warden create / resume form
  const [shipName, setShipName] = useState("USCSS HARBINGER // DECK B");
  const [wardenRoomCode, setWardenRoomCode] = useState("");
  const [wardenPasscode, setWardenPasscode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setSavedCrew(loadCrewSession());
    setSavedWarden(loadWardenSession());
  }, []);

  const handleCrewJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const { crew, room, error } = await joinRoomAsCrew({
      roomId: joinRoomCode,
      playerName,
      charName,
      roleTitle,
    });
    setSubmitting(false);

    if (error || !crew || !room) {
      setFormError(error ?? "Unable to join room.");
      return;
    }

    saveCrewSession({
      roomId: room.id,
      crewId: crew.id,
      playerName: crew.player_name,
      charName: crew.char_name,
      roleTitle: crew.role_title,
    });
    router.push("/play");
  };

  const handleWardenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    if (wardenMode === "CREATE") {
      const { room, error } = await createRoom({
        shipName,
        wardenPasscode,
      });
      setSubmitting(false);
      if (error || !room) {
        setFormError(error ?? "Unable to create room.");
        return;
      }
      saveWardenSession({
        roomId: room.id,
        passcode: wardenPasscode.trim(),
      });
      router.push("/warden");
      return;
    }

    const { room, error } = await verifyWardenRoom(
      wardenRoomCode,
      wardenPasscode
    );
    setSubmitting(false);
    if (error || !room) {
      setFormError(error ?? "Unable to verify Warden access.");
      return;
    }
    saveWardenSession({
      roomId: room.id,
      passcode: wardenPasscode.trim(),
    });
    router.push("/warden");
  };

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 bg-[#0a0c0a]">
      <div className="w-full max-w-xl crt-panel p-5 sm:p-7 space-y-5">
        {/* Header */}
        <header className="border-b border-[#33ff66]/30 pb-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tracking-[0.2em] text-[#33ff66]/65 uppercase">
            <span>MOTHERSHIP // OS v0.2</span>
            <span>SUPABASE REALTIME</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-[0.12em] uppercase crt-glow">
            SHIP MAINFRAME &amp; DIRECTIVES TERMINAL
          </h1>
          <p className="text-xs leading-relaxed text-[#33ff66]/70">
            Create a station mainframe room behind the GM screen, or join your
            crew with a 4-letter room code.
          </p>
        </header>

        {/* Missing env warning */}
        {!isSupabaseConfigured && (
          <div className="crt-panel-amber p-3 space-y-1.5 text-xs text-[#ffb000]">
            <div className="font-bold uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              SUPABASE CREDENTIALS NOT DETECTED
            </div>
            <p className="text-[11px] leading-relaxed text-[#ffb000]/90">
              Copy <code className="underline">.env.local.example</code> to{" "}
              <code className="underline">.env.local</code>, add your Supabase
              URL and anon key, run{" "}
              <code className="underline">
                supabase/migrations/001_initial_schema.sql
              </code>{" "}
              in the Supabase SQL Editor, and restart the dev server.
            </p>
          </div>
        )}

        {/* Quick Resume Active Session Strip */}
        {(savedCrew || savedWarden) && (
          <div className="border border-[#33ff66]/30 bg-[#0a0c0a] p-3 space-y-2">
            <div className="text-[10px] tracking-[0.18em] uppercase text-[#33ff66]/60">
              SAVED LOCAL UPLINKS
            </div>
            <div className="flex flex-wrap gap-2">
              {savedCrew && (
                <Link
                  href="/play"
                  className="crt-btn flex-1 min-w-[200px] min-h-[40px] px-3 border border-[#33ff66]/55 bg-[#33ff66]/10 hover:bg-[#33ff66]/20 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate">
                    <strong className="uppercase">{savedCrew.charName}</strong>{" "}
                    <span className="text-[#33ff66]/65">
                      ({savedCrew.roomId})
                    </span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
              )}
              {savedWarden && (
                <Link
                  href="/warden"
                  className="crt-btn flex-1 min-w-[200px] min-h-[40px] px-3 border border-[#ffb000]/60 bg-[#ffb000]/10 text-[#ffb000] hover:bg-[#ffb000]/20 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate">
                    <strong className="uppercase">WARDEN</strong>{" "}
                    <span className="opacity-75">({savedWarden.roomId})</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 border border-[#33ff66]/35">
          <button
            type="button"
            onClick={() => {
              setActiveTab("CREW");
              setFormError(null);
            }}
            className={`crt-btn min-h-[46px] flex items-center justify-center gap-2 text-xs font-bold tracking-[0.14em] uppercase border-r border-[#33ff66]/30 ${
              activeTab === "CREW"
                ? "bg-[#33ff66]/16 text-[#33ff66] crt-glow"
                : "text-[#33ff66]/55 hover:text-[#33ff66]/85"
            }`}
          >
            <Smartphone className="w-4 h-4" />
            JOIN AS CREW
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("WARDEN");
              setFormError(null);
            }}
            className={`crt-btn min-h-[46px] flex items-center justify-center gap-2 text-xs font-bold tracking-[0.14em] uppercase ${
              activeTab === "WARDEN"
                ? "bg-[#ffb000]/16 text-[#ffb000] crt-glow-amber"
                : "text-[#33ff66]/55 hover:text-[#33ff66]/85"
            }`}
          >
            <Shield className="w-4 h-4" />
            WARDEN ACCESS
          </button>
        </div>

        {/* Form Error */}
        {formError && (
          <div
            role="alert"
            className="crt-panel-red px-3 py-2 text-xs font-bold text-[#ff3333] uppercase tracking-wider"
          >
            {formError}
          </div>
        )}

        {/* CREW JOIN FORM */}
        {activeTab === "CREW" ? (
          <form onSubmit={handleCrewJoin} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="lobby-room-code"
                  className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
                >
                  4-LETTER ROOM CODE
                </label>
                <input
                  id="lobby-room-code"
                  type="text"
                  required
                  maxLength={4}
                  value={joinRoomCode}
                  onChange={(e) =>
                    setJoinRoomCode(normalizeRoomCode(e.target.value))
                  }
                  placeholder="E.G. YP14"
                  autoComplete="off"
                  className="w-full min-h-[44px] border border-[#33ff66]/45 bg-[#0a0c0a] px-3 text-base font-bold tracking-[0.28em] text-[#33ff66] uppercase placeholder:text-[#33ff66]/30 placeholder:tracking-normal focus:border-[#33ff66] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="lobby-player-name"
                  className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
                >
                  PLAYER NAME
                </label>
                <input
                  id="lobby-player-name"
                  type="text"
                  required
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="YOUR REAL NAME"
                  className="w-full min-h-[44px] border border-[#33ff66]/45 bg-[#0a0c0a] px-3 text-sm text-[#33ff66] placeholder:text-[#33ff66]/30 focus:border-[#33ff66] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="lobby-char-name"
                className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
              >
                CHARACTER CALLSIGN / NAME
              </label>
              <input
                id="lobby-char-name"
                type="text"
                required
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                placeholder="E.G. VASQUEZ, M."
                className="w-full min-h-[44px] border border-[#33ff66]/45 bg-[#0a0c0a] px-3 text-sm text-[#33ff66] uppercase placeholder:text-[#33ff66]/30 focus:border-[#33ff66] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lobby-role-title"
                className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
              >
                CREW CLASS / ROLE
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CREW_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setRoleTitle(role)}
                    className={`crt-btn min-h-[38px] border text-[11px] font-bold tracking-wider uppercase ${
                      roleTitle === role
                        ? "border-[#33ff66] bg-[#33ff66]/18 text-[#33ff66]"
                        : "border-[#33ff66]/25 text-[#33ff66]/60 hover:border-[#33ff66]/60"
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
              <input
                id="lobby-role-title"
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="OR ENTER CUSTOM ROLE"
                className="w-full min-h-[38px] border border-[#33ff66]/30 bg-[#0a0c0a] px-3 text-xs text-[#33ff66] uppercase placeholder:text-[#33ff66]/30 focus:border-[#33ff66] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[46px] border border-[#33ff66] bg-[#33ff66]/18 text-xs font-bold tracking-[0.18em] uppercase hover:bg-[#33ff66]/28 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? "ESTABLISHING UPLINK..." : "CONNECT DATAPAD"}
            </button>
          </form>
        ) : (
          /* WARDEN CREATE / RESUME FORM */
          <form onSubmit={handleWardenSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setWardenMode("CREATE");
                  setFormError(null);
                }}
                className={`crt-btn min-h-[38px] border text-[11px] font-bold tracking-wider uppercase ${
                  wardenMode === "CREATE"
                    ? "border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000]"
                    : "border-[#33ff66]/25 text-[#33ff66]/60 hover:border-[#33ff66]/55"
                }`}
              >
                CREATE NEW ROOM
              </button>
              <button
                type="button"
                onClick={() => {
                  setWardenMode("RESUME");
                  setFormError(null);
                }}
                className={`crt-btn min-h-[38px] border text-[11px] font-bold tracking-wider uppercase ${
                  wardenMode === "RESUME"
                    ? "border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000]"
                    : "border-[#33ff66]/25 text-[#33ff66]/60 hover:border-[#33ff66]/55"
                }`}
              >
                RESUME EXISTING ROOM
              </button>
            </div>

            {wardenMode === "CREATE" ? (
              <div className="space-y-1">
                <label
                  htmlFor="warden-ship-name"
                  className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
                >
                  SHIP OR STATION DESIGNATION
                </label>
                <input
                  id="warden-ship-name"
                  type="text"
                  required
                  value={shipName}
                  onChange={(e) => setShipName(e.target.value)}
                  placeholder="E.G. USCSS HARBINGER // DECK B"
                  className="w-full min-h-[44px] border border-[#ffb000]/50 bg-[#0a0c0a] px-3 text-sm text-[#33ff66] uppercase placeholder:text-[#33ff66]/30 focus:border-[#ffb000] focus:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label
                  htmlFor="warden-room-code"
                  className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
                >
                  EXISTING 4-LETTER ROOM CODE
                </label>
                <input
                  id="warden-room-code"
                  type="text"
                  required
                  maxLength={4}
                  value={wardenRoomCode}
                  onChange={(e) =>
                    setWardenRoomCode(normalizeRoomCode(e.target.value))
                  }
                  placeholder="E.G. YP14"
                  autoComplete="off"
                  className="w-full min-h-[44px] border border-[#ffb000]/50 bg-[#0a0c0a] px-3 text-base font-bold tracking-[0.28em] text-[#ffb000] uppercase placeholder:text-[#33ff66]/30 placeholder:tracking-normal focus:border-[#ffb000] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="warden-passcode"
                className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
              >
                WARDEN PASSCODE
              </label>
              <input
                id="warden-passcode"
                type="password"
                required
                value={wardenPasscode}
                onChange={(e) => setWardenPasscode(e.target.value)}
                placeholder="SIMPLE PASSCODE TO GATE /WARDEN"
                className="w-full min-h-[44px] border border-[#ffb000]/50 bg-[#0a0c0a] px-3 text-sm text-[#33ff66] placeholder:text-[#33ff66]/30 focus:border-[#ffb000] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[46px] border border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000] text-xs font-bold tracking-[0.18em] uppercase hover:bg-[#ffb000]/28 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting
                ? "INITIALIZING MAINFRAME..."
                : wardenMode === "CREATE"
                  ? "INITIALIZE MAINFRAME ROOM"
                  : "UNLOCK WARDEN CONSOLE"}
            </button>
          </form>
        )}

        <div className="border-t border-[#33ff66]/20 pt-3 flex items-center justify-between gap-3 text-[11px] text-[#33ff66]/70">
          <span className="flex items-center gap-2 uppercase tracking-wider">
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            CENTER-TABLE DISPLAY SCREEN
          </span>
          <Link
            href="/display"
            className="crt-btn text-[10px] font-bold uppercase tracking-widest border border-[#33ff66]/50 bg-[#33ff66]/10 px-2.5 py-1 text-[#33ff66] hover:bg-[#33ff66]/20 inline-flex items-center gap-1"
          >
            OPEN /DISPLAY
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </main>
  );
}
