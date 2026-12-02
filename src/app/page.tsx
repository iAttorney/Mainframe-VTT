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
import {
  applyDocumentTheme,
  CRT_THEME_LIST,
  type CrtTheme,
} from "@/lib/themes";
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
  const [wardenTheme, setWardenTheme] = useState<CrtTheme>("GREEN");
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
        theme: wardenTheme,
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
    <main className="min-h-dvh flex items-center justify-center p-4 bg-crt-bg">
      <div className="w-full max-w-xl crt-panel p-5 sm:p-7 space-y-5">
        {/* Header */}
        <header className="border-b border-crt-primary/30 pb-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] tracking-[0.2em] text-crt-primary/65 uppercase">
            <span>MOTHERSHIP // OS v0.2</span>
            <span>SUPABASE REALTIME</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-bold tracking-[0.12em] uppercase crt-glow">
            SHIP MAINFRAME &amp; DIRECTIVES TERMINAL
          </h1>
          <p className="text-xs leading-relaxed text-crt-primary/70">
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
          <div className="border border-crt-primary/30 bg-crt-bg p-3 space-y-2">
            <div className="text-[10px] tracking-[0.18em] uppercase text-crt-primary/60">
              SAVED LOCAL UPLINKS
            </div>
            <div className="flex flex-wrap gap-2">
              {savedCrew && (
                <Link
                  href="/play"
                  className="crt-btn flex-1 min-w-[200px] min-h-[40px] px-3 border border-crt-primary/55 bg-crt-primary/10 hover:bg-crt-primary/20 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate">
                    <strong className="uppercase">{savedCrew.charName}</strong>{" "}
                    <span className="text-crt-primary/65">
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
        <div className="grid grid-cols-2 border border-crt-primary/35">
          <button
            type="button"
            onClick={() => {
              setActiveTab("CREW");
              setFormError(null);
            }}
            className={`crt-btn min-h-[46px] flex items-center justify-center gap-2 text-xs font-bold tracking-[0.14em] uppercase border-r border-crt-primary/30 ${
              activeTab === "CREW"
                ? "bg-crt-primary/16 text-crt-primary crt-glow"
                : "text-crt-primary/55 hover:text-crt-primary/85"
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
                : "text-crt-primary/55 hover:text-crt-primary/85"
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
                  className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                  className="w-full min-h-[44px] border border-crt-primary/45 bg-crt-bg px-3 text-base font-bold tracking-[0.28em] text-crt-primary uppercase placeholder:text-crt-primary/30 placeholder:tracking-normal focus:border-crt-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="lobby-player-name"
                  className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                  className="w-full min-h-[44px] border border-crt-primary/45 bg-crt-bg px-3 text-sm text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="lobby-char-name"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                className="w-full min-h-[44px] border border-crt-primary/45 bg-crt-bg px-3 text-sm text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lobby-role-title"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                        ? "border-crt-primary bg-crt-primary/18 text-crt-primary"
                        : "border-crt-primary/25 text-crt-primary/60 hover:border-crt-primary/60"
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
                className="w-full min-h-[38px] border border-crt-primary/30 bg-crt-bg px-3 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[46px] border border-crt-primary bg-crt-primary/18 text-xs font-bold tracking-[0.18em] uppercase hover:bg-crt-primary/28 disabled:opacity-40 disabled:cursor-not-allowed"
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
                    : "border-crt-primary/25 text-crt-primary/60 hover:border-crt-primary/55"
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
                    : "border-crt-primary/25 text-crt-primary/60 hover:border-crt-primary/55"
                }`}
              >
                RESUME EXISTING ROOM
              </button>
            </div>

            {wardenMode === "CREATE" ? (
              <>
                <div className="space-y-1">
                  <label
                    htmlFor="warden-ship-name"
                    className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                    className="w-full min-h-[44px] border border-[#ffb000]/50 bg-crt-bg px-3 text-sm text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-[#ffb000] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] tracking-widest uppercase text-crt-primary/75">
                    SESSION CRT PHOSPHOR THEME (WARDEN ONLY)
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {CRT_THEME_LIST.map((t) => {
                      const active = wardenTheme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setWardenTheme(t.id);
                            applyDocumentTheme(t.id);
                          }}
                          className={`crt-btn min-h-[38px] px-1.5 border text-[10px] font-bold tracking-wider uppercase flex flex-col items-center justify-center gap-1 ${
                            active
                              ? "border-white bg-crt-primary/18 text-crt-primary"
                              : "border-crt-primary/25 text-crt-primary/65 hover:border-crt-primary/70"
                          }`}
                        >
                          <span
                            className="w-3.5 h-2"
                            style={{ backgroundColor: t.swatch }}
                            aria-hidden="true"
                          />
                          <span>{t.id}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-1">
                <label
                  htmlFor="warden-room-code"
                  className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                  className="w-full min-h-[44px] border border-[#ffb000]/50 bg-crt-bg px-3 text-base font-bold tracking-[0.28em] text-[#ffb000] uppercase placeholder:text-crt-primary/30 placeholder:tracking-normal focus:border-[#ffb000] focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="warden-passcode"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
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
                className="w-full min-h-[44px] border border-[#ffb000]/50 bg-crt-bg px-3 text-sm text-crt-primary placeholder:text-crt-primary/30 focus:border-[#ffb000] focus:outline-none"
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

        <div className="border-t border-crt-primary/20 pt-3 flex items-center justify-between gap-3 text-[11px] text-crt-primary/70">
          <span className="flex items-center gap-2 uppercase tracking-wider">
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            CENTER-TABLE DISPLAY SCREEN
          </span>
          <Link
            href="/display"
            className="crt-btn text-[10px] font-bold uppercase tracking-widest border border-crt-primary/50 bg-crt-primary/10 px-2.5 py-1 text-crt-primary hover:bg-crt-primary/20 inline-flex items-center gap-1"
          >
            OPEN /DISPLAY
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </main>
  );
}
