"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  ExternalLink,
  Heart,
  Lock,
  LogOut,
  Minus,
  Pause,
  Play,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  Users,
  Volume2,
  Zap,
} from "lucide-react";
import { AlertBadge } from "@/components/AlertBadge";
import { ConnectionPill } from "@/components/ConnectionPill";
import { RoomQrModal } from "@/components/RoomQrModal";
import { WardenMapPanel } from "@/components/WardenMapPanel";
import { WardenPrepPanel } from "@/components/WardenPrepPanel";
import { WardenSettingsModal } from "@/components/WardenSettingsModal";
import { playWardenSound } from "@/lib/local-audio";
import {
  clearWardenSession,
  loadWardenSession,
  normalizeRoomCode,
  saveWardenSession,
  type WardenSession,
} from "@/lib/session-storage";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  formatCountdown,
  formatTimeShort,
  useRoomSync,
  verifyWardenRoom,
} from "@/lib/use-room-sync";
import { CRT_THEME_LIST, normalizeTheme } from "@/lib/themes";
import {
  DEFAULT_WARDEN_AI_SETTINGS,
  loadWardenAiSettings,
  saveWardenAiSettings,
  streamAiDraft,
  type WardenAiSettings,
} from "@/lib/warden-ai";
import {
  SOUNDBOARD_CUES,
  WARDEN_MACROS,
  type AlertStatus,
  type CrewStatus,
  type TransmissionCategory,
} from "@/types/mainframe";

const CREW_STATUSES: CrewStatus[] = ["ACTIVE", "COMPROMISED", "MIA", "KIA"];
const ALERT_STATES: AlertStatus[] = ["NORMAL", "AMBER", "RED"];

function statusStyle(status: CrewStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-crt-primary/60 bg-crt-primary/14 text-crt-primary";
    case "COMPROMISED":
      return "border-[#ffb000]/75 bg-[#ffb000]/16 text-[#ffb000]";
    case "MIA":
      return "border-[#ffb000]/50 bg-[#ffb000]/8 text-[#ffb000]/85";
    case "KIA":
      return "border-[#ff3333]/75 bg-[#ff3333]/16 text-[#ff3333]";
  }
}

export default function WardenPage() {
  const [session, setSession] = useState<WardenSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  // Passcode unlock gate state
  const [gateRoomCode, setGateRoomCode] = useState("");
  const [gatePasscode, setGatePasscode] = useState("");
  const [gateError, setGateError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Modals & local BYOK AI settings
  const [qrOpen, setQrOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lowerDeckTab, setLowerDeckTab] = useState<"MAP" | "PREP">("PREP");
  const [aiSettings, setAiSettings] = useState<WardenAiSettings>(
    DEFAULT_WARDEN_AI_SETTINGS
  );
  const [aiError, setAiError] = useState<string | null>(null);

  // Per-query draft response map & streaming tracker
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [streamingTarget, setStreamingTarget] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Transmission composer state
  const [txTarget, setTxTarget] = useState<string>("ALL");
  const [txCategory, setTxCategory] =
    useState<TransmissionCategory>("BROADCAST");
  const [txTitle, setTxTitle] = useState("");
  const [txBody, setTxBody] = useState("");
  const [sendingTx, setSendingTx] = useState(false);
  const [lastPlayedCue, setLastPlayedCue] = useState<string | null>(null);

  // Local 1s tick for synced countdown_end_at display
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [confirmRemoveCrewId, setConfirmRemoveCrewId] = useState<string | null>(
    null
  );

  useEffect(() => {
    setSession(loadWardenSession());
    setAiSettings(loadWardenAiSettings());
    setSessionChecked(true);
  }, []);

  const {
    room,
    crew,
    transmissions,
    queries,
    tokens,
    fogBlocks,
    npcs,
    handouts,
    loading,
    error,
    connectionState,
    setAlertStatus,
    setRoomTheme,
    setCountdownState,
    setActiveMapUrl,
    setCrewStatus,
    setCrewTerminalDisabled,
    updateCrewVitals,
    removeCrewMember,
    sendTransmission,
    resolveQuery,
    addToken,
    moveToken,
    deleteToken,
    addFogBlock,
    toggleFogBlock,
    deleteFogBlock,
    setAllFogRevealed,
    addNpc,
    updateNpc,
    updateNpcStatus,
    deleteNpc,
    addHandout,
    deleteHandout,
    dropHandout,
    importPrepPack,
    manualResync,
  } = useRoomSync(session?.roomId ?? null);

  const passcodeMismatch = Boolean(
    room && session && room.warden_passcode !== session.passcode
  );

  useEffect(() => {
    if (!room?.countdown_end_at) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [room?.countdown_end_at]);

  const isTimerPaused = Boolean(
    !room?.countdown_end_at && (room?.countdown_paused_remaining ?? 0) > 0
  );

  const remainingSeconds = useMemo(() => {
    if (room?.countdown_end_at) {
      const end = new Date(room.countdown_end_at).getTime();
      if (Number.isNaN(end)) return 0;
      return Math.max(0, Math.ceil((end - nowMs) / 1000));
    }
    if ((room?.countdown_paused_remaining ?? 0) > 0) {
      return room!.countdown_paused_remaining!;
    }
    return 0;
  }, [room?.countdown_end_at, room?.countdown_paused_remaining, nowMs]);

  const isTimerRunning = Boolean(room?.countdown_end_at && remainingSeconds > 0);

  const pendingQueries = useMemo(
    () =>
      queries
        .filter((q) => q.status === "PENDING")
        .sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        ),
    [queries]
  );

  const resolvedQueries = useMemo(
    () =>
      queries
        .filter((q) => q.status === "RESOLVED")
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
    [queries]
  );

  const crewNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of crew) {
      map.set(c.id, c.char_name);
    }
    return map;
  }, [crew]);

  const handleSaveAiSettings = (next: WardenAiSettings) => {
    saveWardenAiSettings(next);
    setAiSettings(loadWardenAiSettings());
    setAiError(null);
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamingTarget(null);
  };

  const handleAiDraftQuery = async (
    queryId: string,
    senderName: string,
    promptText: string
  ) => {
    setAiError(null);
    if (!aiSettings.apiKey.trim()) {
      setAiError("Add your BYOK API key in AI SETTINGS to enable AI Draft.");
      setSettingsOpen(true);
      return;
    }

    handleStopStream();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingTarget(queryId);
    setDrafts((prev) => ({ ...prev, [queryId]: "" }));

    const npcContextBlock =
      npcs.length > 0
        ? [
            "PRELOADED SHIP NPCS (HIDDEN CONTEXT):",
            ...npcs.map(
              (n) =>
                `- [${n.entity_type ?? "NPC"}] ${n.name} (${n.role}) | LOC: ${n.location} | STATUS: ${n.status} | HP: ${n.hp ?? 10}/${n.max_hp ?? 10}` +
                (n.public_notes ? ` | PUBLIC: ${n.public_notes}` : "") +
                (n.secret_notes ? ` | SECRET: ${n.secret_notes}` : "")
            ),
          ].join("\n")
        : "";

    const userPrompt = [
      `SHIP: ${room?.ship_name ?? "STATION MAINFRAME"}`,
      `ALERT CONDITION: ${room?.alert_status ?? "NORMAL"}`,
      npcContextBlock,
      `CREW SENDER: ${senderName}`,
      `TERMINAL QUERY: ${promptText}`,
      `Respond directly as the shipboard mainframe terminal.`,
    ]
      .filter(Boolean)
      .join("\n");

    const result = await streamAiDraft({
      settings: aiSettings,
      userPrompt,
      sessionId: session?.roomId,
      signal: controller.signal,
      onChunk: (acc) => {
        setDrafts((prev) => ({ ...prev, [queryId]: acc }));
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
      setStreamingTarget(null);
    }
    if (result.error && result.error !== "Draft cancelled.") {
      setAiError(result.error);
    }
  };

  const handleInsertRedacted = (queryId: string) => {
    setDrafts((prev) => ({
      ...prev,
      [queryId]: `${prev[queryId] ?? ""}${prev[queryId] ? " " : ""}[REDACTED]`,
    }));
  };

  const handlePushReply = async (queryId: string) => {
    const text = drafts[queryId]?.trim();
    if (!text) return;
    await resolveQuery(queryId, text);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[queryId];
      return next;
    });
  };

  const handleAiDraftTransmission = async () => {
    setAiError(null);
    if (!aiSettings.apiKey.trim()) {
      setAiError("Add your BYOK API key in AI SETTINGS to enable AI Draft.");
      setSettingsOpen(true);
      return;
    }

    handleStopStream();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreamingTarget("TX");

    const effectiveCategory = txTarget === "ALL" ? "BROADCAST" : txCategory;
    const recipientLabel =
      txTarget === "ALL"
        ? "ALL CREW"
        : crewNameById.get(txTarget) ?? "CREW MEMBER";

    const styleHint =
      effectiveCategory === "BROADCAST"
        ? "an urgent shipwide mainframe PA broadcast or system advisory"
        : effectiveCategory === "DIRECTIVE"
          ? "a classified corporate secret directive (Special Order / eyes-only objective)"
          : "an eerie, unsettling sanity whisper or corrupted private datapad log";

    const userPrompt = [
      `SHIP: ${room?.ship_name ?? "STATION MAINFRAME"}`,
      `ALERT CONDITION: ${room?.alert_status ?? "NORMAL"}`,
      `RECIPIENT: ${recipientLabel}`,
      `CLASS: ${effectiveCategory}`,
      txTitle.trim() ? `SUBJECT HINT: ${txTitle.trim()}` : "",
      `Draft ${styleHint}.`,
      `Format strictly as:`,
      `TITLE: <short uppercase header>`,
      `BODY: <concise 2-4 sentence message>`,
    ]
      .filter(Boolean)
      .join("\n");

    const result = await streamAiDraft({
      settings: aiSettings,
      userPrompt,
      sessionId: session?.roomId,
      signal: controller.signal,
      onChunk: (acc) => {
        const titleMatch = acc.match(/^TITLE:\s*(.+)$/im);
        const bodyIdx = acc.search(/^BODY:\s*/im);
        if (titleMatch) {
          setTxTitle(titleMatch[1].trim().toUpperCase());
        }
        if (bodyIdx !== -1) {
          const bodyPart = acc
            .slice(bodyIdx)
            .replace(/^BODY:\s*/i, "")
            .trimStart();
          setTxBody(bodyPart);
        } else if (!titleMatch) {
          setTxBody(acc);
        }
      },
    });

    if (abortRef.current === controller) {
      abortRef.current = null;
      setStreamingTarget(null);
    }
    if (result.error && result.error !== "Draft cancelled.") {
      setAiError(result.error);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setGateError(null);
    setUnlocking(true);
    const { room: verified, error: err } = await verifyWardenRoom(
      gateRoomCode,
      gatePasscode
    );
    setUnlocking(false);
    if (err || !verified) {
      setGateError(err ?? "Access denied.");
      return;
    }
    const nextSession: WardenSession = {
      roomId: verified.id,
      passcode: gatePasscode.trim(),
    };
    saveWardenSession(nextSession);
    setSession(nextSession);
  };

  const handleLogout = () => {
    clearWardenSession();
    setSession(null);
  };

  const handleStartCountdown = (minutes: number) => {
    const endIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    setNowMs(Date.now());
    void setCountdownState(endIso, null);
  };

  const handleTogglePauseCountdown = () => {
    if (isTimerRunning) {
      void setCountdownState(null, remainingSeconds);
    } else if (isTimerPaused && remainingSeconds > 0) {
      const endIso = new Date(Date.now() + remainingSeconds * 1000).toISOString();
      setNowMs(Date.now());
      void setCountdownState(endIso, null);
    }
  };

  const handleAddCountdownSeconds = (deltaSeconds: number) => {
    if (isTimerRunning && room?.countdown_end_at) {
      const currentEnd = new Date(room.countdown_end_at).getTime();
      const baseMs = Number.isNaN(currentEnd)
        ? Date.now()
        : Math.max(Date.now(), currentEnd);
      const endIso = new Date(baseMs + deltaSeconds * 1000).toISOString();
      setNowMs(Date.now());
      void setCountdownState(endIso, null);
      return;
    }
    const nextRemaining = Math.max(
      0,
      (room?.countdown_paused_remaining ?? 0) + deltaSeconds
    );
    void setCountdownState(null, nextRemaining);
  };

  const handleClearCountdown = () => {
    void setCountdownState(null, null);
  };

  const handleRemoveCrew = async (crewId: string) => {
    if (txTarget === crewId) {
      setTxTarget("ALL");
      setTxCategory("BROADCAST");
    }
    setConfirmRemoveCrewId(null);
    await removeCrewMember(crewId);
  };

  const handleSendTransmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txTitle.trim() || !txBody.trim()) return;
    setSendingTx(true);
    const effectiveCategory = txTarget === "ALL" ? "BROADCAST" : txCategory;
    await sendTransmission({
      target_crew_id: txTarget === "ALL" ? null : txTarget,
      category: effectiveCategory,
      title: txTitle,
      body: txBody,
    });
    setSendingTx(false);
    setTxTitle("");
    setTxBody("");
  };

  const handlePlayCue = (cueId: string) => {
    playWardenSound(cueId);
    setLastPlayedCue(cueId);
    window.setTimeout(() => {
      setLastPlayedCue((curr) => (curr === cueId ? null : curr));
    }, 650);
  };

  if (!sessionChecked) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-crt-bg text-xs uppercase tracking-widest text-crt-primary/70">
        VERIFYING WARDEN CLEARANCE...
      </div>
    );
  }

  // Passcode Gate when no valid Warden session exists
  if (!session || passcodeMismatch) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 bg-crt-bg">
        <div className="w-full max-w-md crt-panel border-[#ffb000]/50 p-6 space-y-4">
          <header className="border-b border-[#ffb000]/30 pb-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] tracking-[0.2em] text-[#ffb000]/80 uppercase">
              <span>WARDEN CLEARANCE GATE</span>
              <Link href="/" className="underline hover:text-[#ffb000]">
                CREATE ROOM
              </Link>
            </div>
            <h1 className="text-base font-bold tracking-[0.14em] uppercase text-[#ffb000] crt-glow-amber flex items-center gap-2">
              <Lock className="w-4 h-4" />
              UNLOCK COMMAND CONSOLE
            </h1>
          </header>

          {!isSupabaseConfigured && (
            <div className="crt-panel-amber p-3 text-xs text-[#ffb000]">
              Supabase credentials missing. Configure <code>.env.local</code>{" "}
              and run the SQL migration first.
            </div>
          )}

          {(gateError || passcodeMismatch) && (
            <div
              role="alert"
              className="crt-panel-red px-3 py-2 text-xs font-bold text-[#ff3333] uppercase"
            >
              {gateError ?? "SAVED PASSCODE INVALID. RE-AUTHENTICATE."}
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="gate-room-code"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                4-LETTER ROOM CODE
              </label>
              <input
                id="gate-room-code"
                type="text"
                required
                maxLength={4}
                value={gateRoomCode}
                onChange={(e) =>
                  setGateRoomCode(normalizeRoomCode(e.target.value))
                }
                placeholder="E.G. YP14"
                autoComplete="off"
                className="w-full min-h-[44px] border border-[#ffb000]/50 bg-crt-bg px-3 text-base font-bold tracking-[0.28em] text-[#ffb000] uppercase placeholder:text-crt-primary/30 placeholder:tracking-normal focus:border-[#ffb000] focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="gate-passcode"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                WARDEN PASSCODE
              </label>
              <input
                id="gate-passcode"
                type="password"
                required
                value={gatePasscode}
                onChange={(e) => setGatePasscode(e.target.value)}
                placeholder="ENTER ROOM PASSCODE"
                className="w-full min-h-[44px] border border-[#ffb000]/50 bg-crt-bg px-3 text-sm text-crt-primary placeholder:text-crt-primary/30 focus:border-[#ffb000] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={unlocking || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[44px] border border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000] text-xs font-bold tracking-[0.18em] uppercase hover:bg-[#ffb000]/28 disabled:opacity-40"
            >
              {unlocking ? "VERIFYING..." : "UNLOCK /WARDEN"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const hasApiKey = Boolean(
    aiSettings.apiKey.trim() &&
      aiSettings.baseUrl.trim() &&
      aiSettings.model.trim()
  );

  return (
    <div className="min-h-dvh bg-crt-bg text-crt-primary flex flex-col">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-10 border-b border-crt-primary/35 bg-crt-surface/95 backdrop-blur-xs px-4 py-2.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="border border-[#ffb000]/60 bg-[#ffb000]/12 px-2 py-1 text-xs font-bold tracking-[0.2em] text-[#ffb000] uppercase hover:bg-[#ffb000]/20"
            >
              WARDEN
            </Link>
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-wider uppercase truncate crt-glow">
                {room?.ship_name ?? "SYNCHRONIZING MAINFRAME..."}
              </div>
              <div className="text-[10px] tracking-[0.16em] text-crt-primary/65 uppercase flex items-center gap-2">
                <span>
                  ROOM CODE:{" "}
                  <strong className="text-[#ffb000] tracking-[0.2em]">
                    {session.roomId}
                  </strong>
                </span>
                <span>//</span>
                <span>SUPABASE REALTIME</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <ConnectionPill state={connectionState} onResync={manualResync} />
            <AlertBadge status={room?.alert_status ?? "NORMAL"} />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`crt-btn min-h-[36px] px-2.5 border text-xs font-bold tracking-wider uppercase inline-flex items-center gap-1.5 ${
                hasApiKey
                  ? "border-crt-primary/55 bg-crt-primary/10 text-crt-primary hover:bg-crt-primary/20"
                  : "border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000] hover:bg-[#ffb000]/22"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              AI SETTINGS
              <span
                className={`h-1.5 w-1.5 ${
                  hasApiKey ? "bg-crt-primary" : "bg-[#ffb000] animate-crt-pulse"
                }`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="crt-btn min-h-[36px] px-2.5 border border-[#ffb000]/70 bg-[#ffb000]/14 text-[#ffb000] text-xs font-bold tracking-wider uppercase hover:bg-[#ffb000]/24 inline-flex items-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5" />
              QR / INVITE
            </button>

            <Link
              href={`/play?room=${session.roomId}`}
              target="_blank"
              className="crt-btn min-h-[36px] px-2.5 border border-crt-primary/45 bg-crt-bg text-xs font-semibold tracking-wider uppercase hover:border-crt-primary hover:bg-crt-primary/10 inline-flex items-center gap-1.5"
            >
              /PLAY
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <Link
              href={`/display?room=${session.roomId}`}
              target="_blank"
              className="crt-btn min-h-[36px] px-2.5 border border-crt-primary/45 bg-crt-bg text-xs font-semibold tracking-wider uppercase hover:border-crt-primary hover:bg-crt-primary/10 inline-flex items-center gap-1.5"
            >
              /DISPLAY
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Lock Warden console"
              className="crt-btn min-h-[36px] px-2.5 border border-crt-primary/30 text-[11px] font-semibold tracking-wider uppercase text-crt-primary/70 hover:border-[#ff3333]/60 hover:text-[#ff3333] inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              LOCK
            </button>
          </div>
        </div>
      </header>

      {(error || aiError) && (
        <div className="max-w-[1600px] w-full mx-auto px-4 pt-3 space-y-2">
          {error && (
            <div className="crt-panel-red px-3 py-2 text-xs text-[#ff3333]">
              SYNC ERROR: {error}
            </div>
          )}
          {aiError && (
            <div className="crt-panel-amber px-3 py-2 text-xs text-[#ffb000] flex items-center justify-between gap-2">
              <span>AI PROXY: {aiError}</span>
              <button
                type="button"
                onClick={() => setAiError(null)}
                className="text-[10px] uppercase underline shrink-0"
              >
                DISMISS
              </button>
            </div>
          )}
        </div>
      )}

      {/* Multi-Column Command Dashboard */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN (3 cols): Live Crew Roster + Alert & Timer + Soundboard */}
        <section className="lg:col-span-3 space-y-4">
          <div className="crt-panel p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-crt-primary/25 pb-2">
              <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
                <Users className="w-3.5 h-3.5" />
                CREW ROSTER
              </h2>
              <span className="text-[11px] tabular-nums text-crt-primary/65">
                {crew.length} CONNECTED
              </span>
            </div>

            {loading && crew.length === 0 ? (
              <div className="py-4 text-center text-xs text-crt-primary/55 animate-crt-pulse">
                LOADING CREW...
              </div>
            ) : crew.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-4 text-center space-y-2">
                <p className="text-xs text-crt-primary/65 uppercase">
                  NO CREW CONNECTED YET
                </p>
                <button
                  type="button"
                  onClick={() => setQrOpen(true)}
                  className="crt-btn px-3 py-1.5 border border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000] text-[11px] font-bold tracking-wider uppercase inline-flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  SHOW JOIN QR CODE
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {crew.map((member) => {
                  const hp = member.hp ?? 10;
                  const maxHp = Math.max(1, member.max_hp ?? 10);
                  const stress = member.stress ?? 2;
                  const termDisabled = Boolean(member.terminal_disabled);
                  const hpPct = Math.min(100, Math.max(0, Math.round((hp / maxHp) * 100)));
                  const confirmingRemove = confirmRemoveCrewId === member.id;

                  return (
                    <div
                      key={member.id}
                      className={`border bg-crt-bg p-2.5 space-y-2 ${
                        termDisabled
                          ? "border-[#ff3333]/55"
                          : "border-crt-primary/22"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold tracking-wide uppercase truncate flex items-center gap-1.5">
                            <span className="truncate">{member.char_name}</span>
                            {termDisabled && (
                              <span className="px-1 py-0.25 text-[8px] font-bold border border-[#ff3333]/75 bg-[#ff3333]/18 text-[#ff3333] shrink-0">
                                TERM OFF
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] tracking-wider text-crt-primary/60 uppercase">
                            {member.role_title} // {member.player_name}
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold uppercase border shrink-0 ${statusStyle(
                            member.status
                          )}`}
                        >
                          {member.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        {CREW_STATUSES.map((st) => {
                          const active = member.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => void setCrewStatus(member.id, st)}
                              className={`crt-btn py-1 text-[9px] font-bold tracking-wider uppercase border ${
                                active
                                  ? statusStyle(st)
                                  : "border-crt-primary/20 text-crt-primary/50 hover:border-crt-primary/50 hover:text-crt-primary"
                              }`}
                            >
                              {st === "COMPROMISED" ? "COMP" : st}
                            </button>
                          );
                        })}
                      </div>

                      {/* Health & Stress Trackers */}
                      <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-crt-primary/15">
                        <div className="border border-crt-primary/20 bg-crt-surface/60 px-1.5 py-1 space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-bold tracking-wider uppercase text-crt-primary/70">
                            <span className="inline-flex items-center gap-1">
                              <Heart className="w-2.5 h-2.5 text-[#ff3333]" />
                              HP
                            </span>
                            <span className="tabular-nums text-[10px]">
                              <span
                                className={
                                  hp <= 0
                                    ? "text-[#ff3333]"
                                    : hp <= Math.ceil(maxHp * 0.35)
                                      ? "text-[#ffb000]"
                                      : "text-crt-primary"
                                }
                              >
                                {hp}
                              </span>
                              <span className="text-crt-primary/45">/</span>
                              <input
                                type="number"
                                min={1}
                                max={999}
                                value={maxHp}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  if (!Number.isNaN(val) && val >= 1) {
                                    void updateCrewVitals(member.id, {
                                      max_hp: val,
                                    });
                                  }
                                }}
                                aria-label={`Max HP for ${member.char_name}`}
                                className="w-8 bg-transparent text-right text-crt-primary/80 focus:text-crt-primary focus:outline-none border-b border-crt-primary/25 focus:border-crt-primary"
                              />
                            </span>
                          </div>
                          <div className="h-1 w-full bg-crt-bg overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                hp <= 0
                                  ? "bg-[#ff3333]"
                                  : hp <= Math.ceil(maxHp * 0.35)
                                    ? "bg-[#ffb000]"
                                    : "bg-crt-primary"
                              }`}
                              style={{ width: `${hpPct}%` }}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void updateCrewVitals(member.id, {
                                  hp: Math.max(0, hp - 1),
                                })
                              }
                              aria-label={`Decrease HP for ${member.char_name}`}
                              className="crt-btn py-0.5 border border-crt-primary/25 text-[10px] font-bold hover:border-[#ff3333]/60 hover:text-[#ff3333] flex items-center justify-center"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateCrewVitals(member.id, {
                                  hp: Math.min(maxHp, hp + 1),
                                })
                              }
                              aria-label={`Increase HP for ${member.char_name}`}
                              className="crt-btn py-0.5 border border-crt-primary/25 text-[10px] font-bold hover:border-crt-primary hover:text-crt-primary flex items-center justify-center"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>

                        <div className="border border-crt-primary/20 bg-crt-surface/60 px-1.5 py-1 flex flex-col justify-between space-y-1">
                          <div className="flex items-center justify-between text-[9px] font-bold tracking-wider uppercase text-crt-primary/70">
                            <span className="inline-flex items-center gap-1">
                              <Zap className="w-2.5 h-2.5 text-[#ffb000]" />
                              STRESS
                            </span>
                            <span
                              className={`tabular-nums text-[11px] font-bold ${
                                stress >= 12
                                  ? "text-[#ff3333]"
                                  : stress >= 6
                                    ? "text-[#ffb000]"
                                    : "text-crt-primary"
                              }`}
                            >
                              {stress}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                void updateCrewVitals(member.id, {
                                  stress: Math.max(0, stress - 1),
                                })
                              }
                              aria-label={`Decrease stress for ${member.char_name}`}
                              className="crt-btn py-0.5 border border-crt-primary/25 text-[10px] font-bold hover:border-crt-primary hover:text-crt-primary flex items-center justify-center"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateCrewVitals(member.id, {
                                  stress: stress + 1,
                                })
                              }
                              aria-label={`Increase stress for ${member.char_name}`}
                              className="crt-btn py-0.5 border border-crt-primary/25 text-[10px] font-bold hover:border-[#ffb000]/70 hover:text-[#ffb000] flex items-center justify-center"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Terminal Lockout & Remove Controls */}
                      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-crt-primary/15">
                        <button
                          type="button"
                          onClick={() =>
                            void setCrewTerminalDisabled(
                              member.id,
                              !termDisabled
                            )
                          }
                          className={`crt-btn flex-1 py-1 px-2 border text-[9px] font-bold tracking-wider uppercase inline-flex items-center justify-center gap-1 ${
                            termDisabled
                              ? "border-[#ff3333]/75 bg-[#ff3333]/18 text-[#ff3333] hover:bg-[#ff3333]/28"
                              : "border-crt-primary/25 text-crt-primary/70 hover:border-[#ffb000]/70 hover:text-[#ffb000]"
                          }`}
                        >
                          <Ban className="w-3 h-3 shrink-0" />
                          {termDisabled ? "ENABLE TERM" : "DISABLE TERM"}
                        </button>

                        {confirmingRemove ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleRemoveCrew(member.id)}
                              className="crt-btn py-1 px-2 border border-[#ff3333] bg-[#ff3333]/20 text-[#ff3333] text-[9px] font-bold uppercase hover:bg-[#ff3333]/30"
                            >
                              CONFIRM
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveCrewId(null)}
                              className="crt-btn py-1 px-1.5 border border-crt-primary/30 text-crt-primary/70 text-[9px] font-bold uppercase hover:border-crt-primary"
                            >
                              NO
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveCrewId(member.id)}
                            title={`Remove ${member.char_name}`}
                            aria-label={`Remove ${member.char_name}`}
                            className="crt-btn py-1 px-2 border border-crt-primary/25 text-crt-primary/55 hover:border-[#ff3333]/70 hover:text-[#ff3333] text-[9px] font-bold uppercase inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" />
                            KICK
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="crt-panel p-3 space-y-3">
            <div className="flex items-center justify-between border-b border-crt-primary/25 pb-2">
              <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5" />
                ALERT &amp; TIMER
              </h2>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] tracking-widest uppercase text-crt-primary/65">
                SHIP ALERT CONDITION (LIVE)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ALERT_STATES.map((al) => {
                  const selected = room?.alert_status === al;
                  const activeColors =
                    al === "RED"
                      ? "border-[#ff3333] bg-[#ff3333]/20 text-[#ff3333]"
                      : al === "AMBER"
                        ? "border-[#ffb000] bg-[#ffb000]/20 text-[#ffb000]"
                        : "border-crt-primary bg-crt-primary/20 text-crt-primary";
                  return (
                    <button
                      key={al}
                      type="button"
                      onClick={() => void setAlertStatus(al)}
                      className={`crt-btn min-h-[36px] text-[11px] font-bold tracking-wider uppercase border ${
                        selected
                          ? activeColors
                          : "border-crt-primary/25 text-crt-primary/55 hover:border-crt-primary/60 hover:text-crt-primary"
                      }`}
                    >
                      {al}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-crt-primary/20 pt-3 space-y-1.5">
              <div className="text-[10px] tracking-widest uppercase text-crt-primary/65">
                SESSION PHOSPHOR THEME
              </div>
              <div className="grid grid-cols-5 gap-1">
                {CRT_THEME_LIST.map((t) => {
                  const selected = normalizeTheme(room?.theme) === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void setRoomTheme(t.id)}
                      title={t.label}
                      className={`crt-btn py-1.5 border text-[9px] font-bold tracking-wider uppercase flex flex-col items-center gap-1 ${
                        selected
                          ? "border-white bg-crt-primary/18 text-crt-primary"
                          : "border-crt-primary/25 text-crt-primary/55 hover:border-crt-primary/65"
                      }`}
                    >
                      <span
                        className="w-3 h-1.5"
                        style={{ backgroundColor: t.swatch }}
                        aria-hidden="true"
                      />
                      <span>{t.id.slice(0, 3)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-crt-primary/20 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] tracking-widest uppercase text-crt-primary/65">
                  COUNTDOWN CLOCK
                </span>
                <span
                  className={`text-[10px] font-bold uppercase ${
                    isTimerRunning
                      ? "text-crt-primary"
                      : isTimerPaused
                        ? "text-[#ffb000]"
                        : "text-crt-primary/55"
                  }`}
                >
                  {isTimerRunning
                    ? "RUNNING"
                    : isTimerPaused
                      ? "PAUSED"
                      : "STANDBY"}
                </span>
              </div>
              <div
                className={`border bg-crt-bg py-2 text-center text-2xl font-bold tracking-[0.18em] tabular-nums ${
                  isTimerPaused
                    ? "border-[#ffb000]/75 text-[#ffb000] crt-glow-amber"
                    : "border-crt-primary/30 crt-glow"
                }`}
              >
                {formatCountdown(remainingSeconds)}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStartCountdown(5)}
                  className="crt-btn min-h-[34px] border border-crt-primary/55 bg-crt-primary/12 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/22 flex items-center justify-center gap-1"
                >
                  <Play className="w-3 h-3" /> 05:00
                </button>
                <button
                  type="button"
                  onClick={() => handleStartCountdown(15)}
                  className="crt-btn min-h-[34px] border border-crt-primary/55 bg-crt-primary/12 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/22 flex items-center justify-center gap-1"
                >
                  <Play className="w-3 h-3" /> 15:00
                </button>
                <button
                  type="button"
                  disabled={!isTimerRunning && !isTimerPaused}
                  onClick={handleTogglePauseCountdown}
                  className={`crt-btn min-h-[34px] border text-[10px] font-bold tracking-wider uppercase flex items-center justify-center gap-1 disabled:opacity-35 disabled:cursor-not-allowed ${
                    isTimerPaused
                      ? "border-crt-primary bg-crt-primary/20 text-crt-primary hover:bg-crt-primary/30"
                      : "border-[#ffb000]/70 bg-[#ffb000]/14 text-[#ffb000] hover:bg-[#ffb000]/24"
                  }`}
                >
                  {isTimerPaused ? (
                    <>
                      <Play className="w-3 h-3" /> GO
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3" /> PAUSE
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleClearCountdown}
                  className="crt-btn min-h-[34px] border border-crt-primary/30 text-[10px] font-bold tracking-wider uppercase text-crt-primary/80 hover:border-crt-primary/60 flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> CLR
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAddCountdownSeconds(5)}
                  className="crt-btn min-h-[32px] border border-crt-primary/40 bg-crt-bg text-[10px] font-bold tracking-wider uppercase hover:border-crt-primary hover:bg-crt-primary/12 flex items-center justify-center gap-1"
                >
                  <Plus className="w-3 h-3" /> 5 SEC
                </button>
                <button
                  type="button"
                  onClick={() => handleAddCountdownSeconds(30)}
                  className="crt-btn min-h-[32px] border border-crt-primary/40 bg-crt-bg text-[10px] font-bold tracking-wider uppercase hover:border-crt-primary hover:bg-crt-primary/12 flex items-center justify-center gap-1"
                >
                  <Plus className="w-3 h-3" /> 30 SEC
                </button>
              </div>
            </div>
          </div>

          <div className="crt-panel p-3 space-y-2.5">
            <div className="flex items-center justify-between border-b border-crt-primary/25 pb-2">
              <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
                <Volume2 className="w-3.5 h-3.5" />
                LOCAL SOUNDBOARD
              </h2>
              <span className="text-[10px] text-crt-primary/55 uppercase">
                GM ONLY
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {SOUNDBOARD_CUES.map((cue) => {
                const firing = lastPlayedCue === cue.id;
                return (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => handlePlayCue(cue.id)}
                    className={`crt-btn min-h-[42px] px-2 py-1.5 border text-left transition-colors ${
                      firing
                        ? "border-[#ffb000] bg-[#ffb000]/20 text-[#ffb000]"
                        : "border-crt-primary/30 bg-crt-bg hover:border-crt-primary hover:bg-crt-primary/10"
                    }`}
                  >
                    <div className="text-[9px] tracking-widest opacity-60">
                      {cue.code}
                    </div>
                    <div className="text-[11px] font-bold tracking-wider uppercase">
                      {cue.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CENTER COLUMN (5 cols): Live Warden-in-the-Middle Terminal Inbox */}
        <section className="lg:col-span-5 crt-panel p-3 space-y-4">
          <div className="flex items-center justify-between border-b border-crt-primary/25 pb-2">
            <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
              <TerminalIcon className="w-3.5 h-3.5" />
              MAINFRAME TERMINAL INBOX
            </h2>
            <span
              className={`px-2 py-0.5 text-[10px] font-bold uppercase tabular-nums border ${
                pendingQueries.length > 0
                  ? "border-[#ffb000] bg-[#ffb000]/15 text-[#ffb000] animate-crt-pulse"
                  : "border-crt-primary/40 text-crt-primary/70"
              }`}
            >
              {pendingQueries.length} PENDING
            </span>
          </div>

          <div className="space-y-3">
            {pendingQueries.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-5 text-center text-xs text-crt-primary/60 uppercase tracking-wider">
                NO PENDING CREW QUERIES. AWAITING UPLINK FROM /PLAY.
              </div>
            ) : (
              pendingQueries.map((query) => {
                const draftValue = drafts[query.id] ?? "";
                const isStreaming = streamingTarget === query.id;
                return (
                  <article
                    key={query.id}
                    className="crt-panel-amber p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#ffb000] text-crt-bg uppercase">
                          PENDING
                        </span>
                        <span className="font-bold text-[#ffb000] uppercase">
                          {query.sender_name}
                        </span>
                      </div>
                      <span className="tabular-nums text-[#ffb000]/75">
                        {formatTimeShort(query.created_at)}
                      </span>
                    </div>

                    <div className="border border-[#ffb000]/35 bg-crt-bg px-2.5 py-2 text-xs font-semibold text-crt-primary break-words">
                      <span className="text-crt-primary/55 mr-1.5">&gt;</span>
                      {query.prompt_text}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label
                          htmlFor={`reply-${query.id}`}
                          className="text-[10px] tracking-widest uppercase text-crt-primary/70"
                        >
                          MAINFRAME RESPONSE DRAFT
                        </label>
                        <div className="flex items-center gap-1.5">
                          {isStreaming ? (
                            <button
                              type="button"
                              onClick={handleStopStream}
                              className="crt-btn px-2 py-1 border border-[#ff3333]/70 bg-[#ff3333]/15 text-[10px] font-bold tracking-wider uppercase text-[#ff3333] inline-flex items-center gap-1"
                            >
                              <Square className="w-3 h-3" />
                              STOP
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void handleAiDraftQuery(
                                  query.id,
                                  query.sender_name,
                                  query.prompt_text
                                )
                              }
                              className="crt-btn px-2 py-1 border border-crt-primary/55 bg-crt-primary/10 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/20 inline-flex items-center gap-1"
                            >
                              <Sparkles className="w-3 h-3" />
                              AI DRAFT
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleInsertRedacted(query.id)}
                            className="crt-btn px-2 py-1 border border-[#ffb000]/50 text-[10px] font-bold tracking-wider uppercase text-[#ffb000] hover:bg-[#ffb000]/15"
                          >
                            +[REDACTED]
                          </button>
                        </div>
                      </div>

                      <textarea
                        id={`reply-${query.id}`}
                        rows={4}
                        value={draftValue}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [query.id]: e.target.value,
                          }))
                        }
                        placeholder="TYPE MAINFRAME REPLY OR CLICK AI DRAFT..."
                        className="w-full border border-crt-primary/35 bg-crt-bg p-2 text-xs leading-relaxed text-crt-primary placeholder:text-crt-primary/35 focus:border-crt-primary focus:outline-none resize-y"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="text-[10px] tracking-widest uppercase text-crt-primary/55">
                        1-CLICK MACROS (FIRE IMMEDIATELY)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WARDEN_MACROS.map((macro) => (
                          <button
                            key={macro.id}
                            type="button"
                            onClick={() => void resolveQuery(query.id, macro.body)}
                            className="crt-btn px-2 py-1 border border-[#ff3333]/55 bg-[#ff3333]/10 text-[10px] font-bold tracking-wider uppercase text-[#ff3333] hover:bg-[#ff3333]/20"
                          >
                            {macro.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={!draftValue.trim() || isStreaming}
                        onClick={() => void handlePushReply(query.id)}
                        className="crt-btn min-h-[38px] px-4 border border-crt-primary bg-crt-primary/18 text-xs font-bold tracking-[0.14em] uppercase hover:bg-crt-primary/30 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-2"
                      >
                        <Send className="w-3.5 h-3.5" />
                        PUSH REPLY
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {resolvedQueries.length > 0 && (
            <div className="border-t border-crt-primary/20 pt-3 space-y-2">
              <div className="text-[10px] tracking-[0.18em] uppercase text-crt-primary/60">
                RESOLVED LOG ({resolvedQueries.length})
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {resolvedQueries.map((q) => (
                  <div
                    key={q.id}
                    className="border border-crt-primary/20 bg-crt-bg p-2.5 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between text-[10px] text-crt-primary/60">
                      <span className="font-bold text-crt-primary/85 uppercase">
                        {q.sender_name}
                      </span>
                      <span className="tabular-nums">
                        {formatTimeShort(q.created_at)}
                      </span>
                    </div>
                    <div className="text-crt-primary/85">&gt; {q.prompt_text}</div>
                    <div className="border-l border-crt-primary/40 pl-2 text-[11px] text-crt-primary/70 whitespace-pre-wrap">
                      {q.response_text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN (4 cols): Live Targeted Transmission Panel + AI Draft */}
        <section className="lg:col-span-4 crt-panel p-3 space-y-4">
          <div className="flex items-center justify-between border-b border-crt-primary/25 pb-2">
            <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
              <Radio className="w-3.5 h-3.5" />
              TARGETED TRANSMISSIONS
            </h2>
          </div>

          <form onSubmit={handleSendTransmission} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="tx-target"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/70"
              >
                RECIPIENT
              </label>
              <select
                id="tx-target"
                value={txTarget}
                onChange={(e) => {
                  const val = e.target.value;
                  setTxTarget(val);
                  if (val === "ALL") {
                    setTxCategory("BROADCAST");
                  } else if (txCategory === "BROADCAST") {
                    setTxCategory("DIRECTIVE");
                  }
                }}
                className="w-full min-h-[38px] border border-crt-primary/40 bg-crt-bg px-2.5 text-xs text-crt-primary uppercase focus:border-crt-primary focus:outline-none"
              >
                <option value="ALL">ALL CREW (SHIPWIDE)</option>
                {crew.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.char_name} ({member.role_title})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] tracking-widest uppercase text-crt-primary/70">
                TRANSMISSION CLASS
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "BROADCAST", label: "BROADCAST" },
                    { id: "DIRECTIVE", label: "DIRECTIVE" },
                    { id: "WHISPER", label: "WHISPER" },
                  ] as const
                ).map((cat) => {
                  const disabled = txTarget === "ALL" && cat.id !== "BROADCAST";
                  const active = txCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setTxCategory(cat.id)}
                      className={`crt-btn min-h-[34px] text-[10px] font-bold tracking-wider uppercase border disabled:opacity-30 disabled:cursor-not-allowed ${
                        active
                          ? cat.id === "DIRECTIVE"
                            ? "border-[#ffb000] bg-[#ffb000]/20 text-[#ffb000]"
                            : "border-crt-primary bg-crt-primary/20 text-crt-primary"
                          : "border-crt-primary/25 text-crt-primary/60 hover:border-crt-primary/60"
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="tx-title"
                  className="text-[10px] tracking-widest uppercase text-crt-primary/70"
                >
                  HEADER / SUBJECT
                </label>
                {streamingTarget === "TX" ? (
                  <button
                    type="button"
                    onClick={handleStopStream}
                    className="crt-btn px-2 py-0.5 border border-[#ff3333]/70 bg-[#ff3333]/15 text-[10px] font-bold tracking-wider uppercase text-[#ff3333] inline-flex items-center gap-1"
                  >
                    <Square className="w-3 h-3" />
                    STOP
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleAiDraftTransmission()}
                    className="crt-btn px-2 py-0.5 border border-crt-primary/55 bg-crt-primary/10 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/20 inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    AI DRAFT
                  </button>
                )}
              </div>
              <input
                id="tx-title"
                type="text"
                value={txTitle}
                onChange={(e) => setTxTitle(e.target.value)}
                placeholder="E.G. SPECIAL ORDER 937"
                className="w-full min-h-[38px] border border-crt-primary/40 bg-crt-bg px-2.5 text-xs text-crt-primary placeholder:text-crt-primary/35 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="tx-body"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/70"
              >
                MESSAGE PAYLOAD
              </label>
              <textarea
                id="tx-body"
                rows={4}
                value={txBody}
                onChange={(e) => setTxBody(e.target.value)}
                placeholder="ENTER BROADCAST OR PRIVATE DIRECTIVE..."
                className="w-full border border-crt-primary/40 bg-crt-bg p-2.5 text-xs leading-relaxed text-crt-primary placeholder:text-crt-primary/35 focus:border-crt-primary focus:outline-none resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={
                sendingTx ||
                streamingTarget === "TX" ||
                !txTitle.trim() ||
                !txBody.trim()
              }
              className="crt-btn w-full min-h-[42px] border border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000] text-xs font-bold tracking-[0.16em] uppercase hover:bg-[#ffb000]/26 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTx ? "TRANSMITTING..." : "PUSH TRANSMISSION"}
            </button>
          </form>

          <div className="border-t border-crt-primary/20 pt-3 space-y-2">
            <div className="text-[10px] tracking-[0.18em] uppercase text-crt-primary/60">
              RECENT TRANSMISSIONS ({transmissions.length})
            </div>
            {transmissions.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-3 text-center text-[11px] text-crt-primary/55 uppercase">
                NO TRANSMISSIONS SENT YET
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {transmissions.map((tx) => {
                  const targetLabel = tx.target_crew_id
                    ? crewNameById.get(tx.target_crew_id) ?? "CREW"
                    : "ALL CREW";
                  return (
                    <div
                      key={tx.id}
                      className="border border-crt-primary/22 bg-crt-bg p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span
                          className={`font-bold uppercase ${
                            tx.category === "DIRECTIVE"
                              ? "text-[#ffb000]"
                              : "text-crt-primary"
                          }`}
                        >
                          {tx.category} &rarr; {targetLabel}
                        </span>
                        <span className="tabular-nums text-crt-primary/55">
                          {formatTimeShort(tx.created_at)}
                        </span>
                      </div>
                      <div className="text-xs font-bold uppercase text-crt-primary/90">
                        {tx.title}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10px] text-crt-primary/55">
                        <span className="truncate">{tx.body}</span>
                        {tx.target_crew_id && (
                          <span
                            className={`shrink-0 uppercase font-bold ${
                              tx.is_read ? "text-crt-primary/65" : "text-[#ffb000]"
                            }`}
                          >
                            {tx.is_read ? "READ" : "UNREAD"}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Lower Deck: Session Prep / NPCs / Handouts & Tactical Deck Map */}
      <div className="max-w-[1600px] w-full mx-auto px-4 pb-6 space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLowerDeckTab("PREP")}
            className={`crt-btn min-h-[36px] px-4 border text-xs font-bold tracking-[0.16em] uppercase ${
              lowerDeckTab === "PREP"
                ? "border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000]"
                : "border-crt-primary/30 text-crt-primary/65 hover:border-crt-primary"
            }`}
          >
            PREP, NPCS ({npcs.length}) &amp; HANDOUTS ({handouts.length})
          </button>
          <button
            type="button"
            onClick={() => setLowerDeckTab("MAP")}
            className={`crt-btn min-h-[36px] px-4 border text-xs font-bold tracking-[0.16em] uppercase ${
              lowerDeckTab === "MAP"
                ? "border-crt-primary bg-crt-primary/16 text-crt-primary crt-glow"
                : "border-crt-primary/30 text-crt-primary/65 hover:border-crt-primary"
            }`}
          >
            TACTICAL DECK MAP ({tokens.length} TOKENS)
          </button>
        </div>

        {lowerDeckTab === "PREP" ? (
          <WardenPrepPanel
            roomId={session.roomId}
            room={room}
            scenarioPrompt={aiSettings.scenarioPrompt}
            crew={crew}
            npcs={npcs}
            handouts={handouts}
            onAddNpc={addNpc}
            onUpdateNpc={updateNpc}
            onUpdateNpcStatus={updateNpcStatus}
            onDeleteNpc={deleteNpc}
            onSpawnNpcToken={async (npc) => {
              await addToken({
                label: npc.name,
                color: npc.token_color,
                x: 600 + Math.round((Math.random() - 0.5) * 140),
                y: 400 + Math.round((Math.random() - 0.5) * 100),
                radius: 20,
              });
              setLowerDeckTab("MAP");
            }}
            onAddHandout={addHandout}
            onDeleteHandout={deleteHandout}
            onDropHandout={dropHandout}
            onImportPrepPack={importPrepPack}
            onImportScenarioPrompt={(prompt) =>
              handleSaveAiSettings({ ...aiSettings, scenarioPrompt: prompt })
            }
          />
        ) : (
          <WardenMapPanel
            roomId={session.roomId}
            activeMapUrl={room?.active_map_url ?? null}
            theme={normalizeTheme(room?.theme)}
            tokens={tokens}
            fogBlocks={fogBlocks}
            onSetMapUrl={setActiveMapUrl}
            onAddToken={addToken}
            onMoveToken={moveToken}
            onDeleteToken={deleteToken}
            onAddFogBlock={addFogBlock}
            onToggleFogBlock={toggleFogBlock}
            onDeleteFogBlock={deleteFogBlock}
            onSetAllFogRevealed={setAllFogRevealed}
          />
        )}
      </div>

      <RoomQrModal
        roomId={session.roomId}
        shipName={room?.ship_name ?? "SHIP MAINFRAME"}
        open={qrOpen}
        onClose={() => setQrOpen(false)}
      />

      <WardenSettingsModal
        open={settingsOpen}
        settings={aiSettings}
        onSave={handleSaveAiSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
