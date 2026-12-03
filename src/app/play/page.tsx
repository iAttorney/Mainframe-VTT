"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  Eye,
  EyeOff,
  FileText,
  Heart,
  Lock,
  LogOut,
  Radio,
  Send,
  ShieldAlert,
  Terminal as TerminalIcon,
  Users,
  X,
  Zap,
  ZoomIn,
} from "lucide-react";
import { AlertBadge } from "@/components/AlertBadge";
import { ConnectionPill } from "@/components/ConnectionPill";
import {
  clearCrewSession,
  loadCrewSession,
  normalizeRoomCode,
  saveCrewSession,
  type CrewSession,
} from "@/lib/session-storage";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  formatCountdown,
  formatTimeShort,
  joinRoomAsCrew,
  useRoomSync,
} from "@/lib/use-room-sync";
import { CREW_ROLES, type CrewStatus } from "@/types/mainframe";

type PlayTab = "TERMINAL" | "DIRECTIVES";

interface TerminalFeedItem {
  id: string;
  kind: "BROADCAST" | "HANDOUT" | "QUERY";
  created_at: string;
  title?: string;
  body?: string;
  image_url?: string | null;
  prompt_text?: string;
  response_text?: string | null;
  status?: "PENDING" | "RESOLVED";
}

function crewStatusBadge(status: CrewStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-crt-primary/50 bg-crt-primary/12 text-crt-primary";
    case "COMPROMISED":
      return "border-[#ffb000]/70 bg-[#ffb000]/16 text-[#ffb000]";
    case "MIA":
      return "border-[#ffb000]/50 bg-[#ffb000]/10 text-[#ffb000]/85";
    case "KIA":
      return "border-[#ff3333]/75 bg-[#ff3333]/18 text-[#ff3333]";
  }
}

function PlayDatapadInner() {
  const searchParams = useSearchParams();
  const qrRoomParam = normalizeRoomCode(searchParams.get("room") ?? "");

  const [session, setSession] = useState<CrewSession | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  // Inline quick-join state (when landing via QR code or without session)
  const [joinRoomCode, setJoinRoomCode] = useState(qrRoomParam);
  const [playerName, setPlayerName] = useState("");
  const [charName, setCharName] = useState("");
  const [roleTitle, setRoleTitle] = useState<string>("TEAMSTER");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [activeTab, setActiveTab] = useState<PlayTab>("TERMINAL");
  const [commandInput, setCommandInput] = useState("");
  const [sendingQuery, setSendingQuery] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const existing = loadCrewSession();
    if (qrRoomParam && (!existing || existing.roomId !== qrRoomParam)) {
      setJoinRoomCode(qrRoomParam);
      setSession(null);
    } else {
      setSession(existing);
    }
    setSessionLoaded(true);
  }, [qrRoomParam]);

  const {
    room,
    crew,
    transmissions,
    queries,
    loading,
    error,
    connectionState,
    markTransmissionRead,
    submitQuery,
    manualResync,
  } = useRoomSync(session?.roomId ?? null);

  useEffect(() => {
    if (!room?.countdown_end_at) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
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

  const liveCrewMember = useMemo(
    () => crew.find((c) => c.id === session?.crewId) ?? null,
    [crew, session?.crewId]
  );

  const isTerminalDisabled = Boolean(liveCrewMember?.terminal_disabled);
  const wasRemovedByWarden = Boolean(!loading && room && session && !liveCrewMember);

  // Public shipwide broadcasts, public handouts, and this crew member's terminal queries
  const terminalFeed = useMemo<TerminalFeedItem[]>(() => {
    const publicItems: TerminalFeedItem[] = transmissions
      .filter(
        (tx) =>
          tx.target_crew_id === null &&
          (tx.category === "BROADCAST" || tx.category === "HANDOUT")
      )
      .map((tx) => ({
        id: tx.id,
        kind: tx.category === "HANDOUT" ? "HANDOUT" : "BROADCAST",
        created_at: tx.created_at,
        title: tx.title,
        body: tx.body,
        image_url: tx.image_url,
      }));

    const myQueries: TerminalFeedItem[] = queries
      .filter((q) => q.crew_id === session?.crewId)
      .map((q) => ({
        id: q.id,
        kind: "QUERY",
        created_at: q.created_at,
        prompt_text: q.prompt_text,
        response_text: q.response_text,
        status: q.status,
      }));

    return [...publicItems, ...myQueries].sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );
  }, [transmissions, queries, session?.crewId]);

  const hasPendingQuery = useMemo(
    () =>
      queries.some(
        (q) => q.crew_id === session?.crewId && q.status === "PENDING"
      ),
    [queries, session?.crewId]
  );

  // Private directives, whispers, and private handouts targeted to this crew member
  const privateDirectives = useMemo(
    () =>
      transmissions
        .filter(
          (tx) =>
            tx.target_crew_id === session?.crewId &&
            (tx.category === "DIRECTIVE" ||
              tx.category === "WHISPER" ||
              tx.category === "HANDOUT")
        )
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        ),
    [transmissions, session?.crewId]
  );

  const unreadCount = useMemo(
    () => privateDirectives.filter((tx) => !tx.is_read).length,
    [privateDirectives]
  );

  const anyRevealed = useMemo(
    () => privateDirectives.some((tx) => revealedIds[tx.id]),
    [privateDirectives, revealedIds]
  );

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalFeed.length, activeTab]);

  // Auto-conceal directives when switching tabs on mobile
  useEffect(() => {
    setRevealedIds({});
  }, [activeTab]);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    const {
      crew: joinedCrew,
      room: joinedRoom,
      error: err,
    } = await joinRoomAsCrew({
      roomId: joinRoomCode,
      playerName,
      charName,
      roleTitle,
    });
    setJoining(false);

    if (err || !joinedCrew || !joinedRoom) {
      setJoinError(err ?? "Could not connect datapad.");
      return;
    }

    const nextSession: CrewSession = {
      roomId: joinedRoom.id,
      crewId: joinedCrew.id,
      playerName: joinedCrew.player_name,
      charName: joinedCrew.char_name,
      roleTitle: joinedCrew.role_title,
    };
    saveCrewSession(nextSession);
    setSession(nextSession);
  };

  const handleDisconnect = () => {
    clearCrewSession();
    setSession(null);
    setRevealedIds({});
  };

  const handleSubmitQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !commandInput.trim() || sendingQuery || isTerminalDisabled) {
      return;
    }
    const senderName = liveCrewMember?.char_name ?? session.charName;
    const prompt = commandInput;
    setCommandInput("");
    setSendingQuery(true);
    await submitQuery(session.crewId, senderName, prompt);
    setSendingQuery(false);
  };

  const toggleReveal = (txId: string, isRead: boolean) => {
    setRevealedIds((prev) => {
      const nextValue = !prev[txId];
      if (nextValue && !isRead) {
        void markTransmissionRead(txId);
      }
      return { ...prev, [txId]: nextValue };
    });
  };

  if (!sessionLoaded) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-crt-bg text-xs uppercase tracking-widest text-crt-primary/70">
        INITIALIZING DATAPAD...
      </div>
    );
  }

  // Quick-join view when not connected (ideal for QR code scan on phones or direct /play visits)
  if (!session) {
    return (
      <div className="min-h-dvh w-full bg-crt-bg flex items-center justify-center p-4">
        <div className="w-full max-w-md crt-panel p-5 space-y-4">
          <header className="border-b border-crt-primary/30 pb-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] tracking-[0.2em] text-crt-primary/65 uppercase">
              <span>CREW DATAPAD // UPLINK</span>
              <Link href="/" className="hover:text-crt-primary underline">
                LOBBY
              </Link>
            </div>
            <h1 className="text-base font-bold tracking-[0.14em] uppercase crt-glow">
              CONNECT TO SHIP MAINFRAME
            </h1>
          </header>

          {!isSupabaseConfigured && (
            <div className="crt-panel-amber p-3 text-xs text-[#ffb000]">
              Supabase credentials missing. Configure <code>.env.local</code>{" "}
              first.
            </div>
          )}

          {joinError && (
            <div
              role="alert"
              className="crt-panel-red px-3 py-2 text-xs font-bold text-[#ff3333] uppercase"
            >
              {joinError}
            </div>
          )}

          <form onSubmit={handleQuickJoin} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="play-join-room"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                4-LETTER ROOM CODE
              </label>
              <input
                id="play-join-room"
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
                htmlFor="play-join-player"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                PLAYER NAME
              </label>
              <input
                id="play-join-player"
                type="text"
                required
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="YOUR NAME"
                className="w-full min-h-[44px] border border-crt-primary/45 bg-crt-bg px-3 text-sm text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="play-join-char"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                CHARACTER CALLSIGN
              </label>
              <input
                id="play-join-char"
                type="text"
                required
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                placeholder="E.G. VASQUEZ, M."
                className="w-full min-h-[44px] border border-crt-primary/45 bg-crt-bg px-3 text-sm text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] tracking-widest uppercase text-crt-primary/75">
                CREW ROLE
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CREW_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setRoleTitle(role)}
                    className={`crt-btn min-h-[40px] border text-[11px] font-bold tracking-wider uppercase ${
                      roleTitle === role
                        ? "border-crt-primary bg-crt-primary/18 text-crt-primary"
                        : "border-crt-primary/25 text-crt-primary/60"
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={joining || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[46px] border border-crt-primary bg-crt-primary/18 text-xs font-bold tracking-[0.18em] uppercase hover:bg-crt-primary/28 disabled:opacity-40"
            >
              {joining ? "ESTABLISHING UPLINK..." : "ENTER MAINFRAME"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (wasRemovedByWarden) {
    return (
      <div className="min-h-dvh w-full bg-crt-bg flex items-center justify-center p-4">
        <div className="w-full max-w-md crt-panel-red p-6 space-y-4 text-center">
          <Ban className="w-8 h-8 mx-auto text-[#ff3333]" />
          <div className="space-y-1">
            <div className="text-[10px] tracking-[0.22em] text-[#ff3333]/80 uppercase">
              ERR 410 // UPLINK REVOKED
            </div>
            <h1 className="text-base font-bold tracking-[0.14em] uppercase text-[#ff3333] crt-glow-red">
              REMOVED FROM CREW MANIFEST
            </h1>
          </div>
          <p className="text-xs text-crt-primary/80 leading-relaxed">
            Your datapad session has been terminated by the Warden. Return to
            the uplink screen to reconnect.
          </p>
          <button
            type="button"
            onClick={handleDisconnect}
            className="crt-btn w-full min-h-[44px] border border-[#ff3333] bg-[#ff3333]/18 text-[#ff3333] text-xs font-bold tracking-[0.16em] uppercase hover:bg-[#ff3333]/28"
          >
            RETURN TO UPLINK SCREEN
          </button>
        </div>
      </div>
    );
  }

  const alertStatus = room?.alert_status ?? "NORMAL";
  const alertBorderClass =
    alertStatus === "RED"
      ? "border-[#ff3333]/60"
      : alertStatus === "AMBER"
        ? "border-[#ffb000]/45"
        : "border-crt-primary/30";

  const displayName = liveCrewMember?.char_name ?? session.charName;
  const displayRole = liveCrewMember?.role_title ?? session.roleTitle;
  const displayStatus = liveCrewMember?.status ?? "ACTIVE";
  const displayHp = liveCrewMember?.hp ?? 10;
  const displayMaxHp = Math.max(1, liveCrewMember?.max_hp ?? 10);
  const displayStress = liveCrewMember?.stress ?? 2;

  return (
    <div className="min-h-dvh lg:h-dvh w-full bg-crt-bg flex justify-center lg:overflow-hidden">
      {/* Responsive Shell: Mobile vertical datapad (< lg) -> Widescreen Shipboard Workstation (lg+) */}
      <div
        className={`relative flex flex-col w-full max-w-md lg:max-w-[1600px] min-h-dvh lg:min-h-0 lg:h-full sm:border-x lg:border-x ${alertBorderClass} bg-crt-bg`}
      >
        {/* Top Status Bar (Compact on mobile, rich workstation telemetry bar on laptop) */}
        <header
          className={`sticky top-0 z-10 shrink-0 border-b ${alertBorderClass} bg-crt-surface/95 backdrop-blur-xs px-3 lg:px-5 py-2.5`}
        >
          <div className="flex items-center justify-between gap-2 lg:gap-4">
            <div className="min-w-0 flex-1 flex items-center gap-3">
              <div className="hidden lg:flex items-center justify-center border border-crt-primary/50 bg-crt-primary/12 px-2 py-1 text-xs font-bold tracking-[0.2em] uppercase shrink-0">
                DATAPAD
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] tracking-[0.16em] text-crt-primary/65 uppercase flex-wrap">
                  <span>ROOM {session.roomId}</span>
                  <span>//</span>
                  <span className="truncate">{displayRole}</span>
                  <span className="hidden lg:inline">//</span>
                  <span className="hidden lg:inline truncate text-crt-primary/80">
                    {room?.ship_name ?? "SHIP MAINFRAME"}
                  </span>
                  {displayStatus !== "ACTIVE" && (
                    <span
                      className={`px-1 font-bold ${
                        displayStatus === "KIA"
                          ? "bg-[#ff3333]/20 text-[#ff3333]"
                          : "bg-[#ffb000]/20 text-[#ffb000]"
                      }`}
                    >
                      {displayStatus}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                  <span className="text-sm lg:text-base font-bold tracking-wide text-crt-primary crt-glow uppercase truncate">
                    {displayName}
                  </span>
                  <span className="inline-flex items-center gap-2 text-[10px] font-bold tracking-wider uppercase tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 border ${
                        displayHp <= 0
                          ? "border-[#ff3333]/70 bg-[#ff3333]/15 text-[#ff3333]"
                          : displayHp <= Math.ceil(displayMaxHp * 0.35)
                            ? "border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000]"
                            : "border-crt-primary/35 bg-crt-bg text-crt-primary/90"
                      }`}
                    >
                      <Heart className="w-2.5 h-2.5 text-[#ff3333]" />
                      {displayHp}/{displayMaxHp}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 border ${
                        displayStress >= 12
                          ? "border-[#ff3333]/70 bg-[#ff3333]/15 text-[#ff3333]"
                          : displayStress >= 6
                            ? "border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000]"
                            : "border-crt-primary/35 bg-crt-bg text-crt-primary/90"
                      }`}
                    >
                      <Zap className="w-2.5 h-2.5 text-[#ffb000]" />
                      STR {displayStress}
                    </span>
                  </span>
                  {isTerminalDisabled && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase border border-[#ff3333]/75 bg-[#ff3333]/18 text-[#ff3333] inline-flex items-center gap-1">
                      <Ban className="w-2.5 h-2.5" />
                      TERM LOCKED
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5 lg:gap-2.5">
              {remainingSeconds > 0 && (
                <span
                  className={`hidden sm:inline-flex items-center border px-2 py-0.5 text-xs font-bold tracking-widest tabular-nums ${
                    isTimerPaused
                      ? "border-[#ffb000]/75 bg-[#ffb000]/12 text-[#ffb000]"
                      : remainingSeconds <= 60 || alertStatus === "RED"
                        ? "border-[#ff3333] bg-[#ff3333]/15 text-[#ff3333] animate-crt-pulse"
                        : "border-[#ffb000]/75 bg-[#ffb000]/12 text-[#ffb000]"
                  }`}
                >
                  {isTimerPaused ? "PAUSED " : "T-"}
                  {formatCountdown(remainingSeconds)}
                </span>
              )}
              <ConnectionPill state={connectionState} onResync={manualResync} />
              <AlertBadge status={alertStatus} compact />
              <button
                type="button"
                onClick={handleDisconnect}
                title="Disconnect datapad"
                aria-label="Disconnect datapad"
                className="crt-btn p-1.5 lg:px-2.5 lg:py-1 border border-crt-primary/25 text-crt-primary/65 hover:border-[#ff3333]/60 hover:text-[#ff3333] inline-flex items-center gap-1.5 text-[11px] font-bold uppercase"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">DISCONNECT</span>
              </button>
            </div>
          </div>

          {alertStatus === "RED" && (
            <div className="mt-2 border border-[#ff3333]/60 bg-[#ff3333]/12 px-2.5 py-1 text-[11px] font-bold tracking-wider text-[#ff3333] uppercase flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                SHIPWIDE EMERGENCY IN EFFECT
              </span>
              <span className="animate-crt-pulse">ACTIVE</span>
            </div>
          )}

          {error && (
            <div className="mt-2 border border-[#ff3333]/60 bg-[#ff3333]/12 px-2 py-1 text-[11px] text-[#ff3333]">
              {error}
            </div>
          )}
        </header>

        {/* Main Body: Single-pane tabs on Mobile (< lg), Split-Screen Workstation on Laptop (lg+) */}
        {loading && !room ? (
          <div className="flex-1 flex items-center justify-center p-6 text-xs uppercase tracking-widest text-crt-primary/65 animate-crt-pulse">
            SYNCHRONIZING WITH MAINFRAME...
          </div>
        ) : (
          <main className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12">
            {/* LEFT / MAIN PANE: TERMINAL LOG + COMMAND INPUT */}
            <section
              className={`${
                activeTab === "TERMINAL" ? "flex" : "hidden lg:flex"
              } flex-1 min-h-0 flex-col lg:col-span-8 lg:border-r lg:border-crt-primary/30`}
            >
              {/* Desktop Pane Header */}
              <div className="hidden lg:flex items-center justify-between border-b border-crt-primary/25 bg-crt-surface/60 px-5 py-2 text-[11px] font-bold tracking-[0.18em] uppercase">
                <span className="flex items-center gap-2">
                  <TerminalIcon className="w-3.5 h-3.5" />
                  MAINFRAME TERMINAL LOG &amp; PUBLIC FEED
                </span>
                <span className="text-[10px] font-normal text-crt-primary/60">
                  {terminalFeed.length} ENTRIES // AUTO-RECOVER ENABLED
                </span>
              </div>

              {/* Scrollable Feed */}
              <div className="flex-1 overflow-y-auto px-3 lg:px-5 py-3 lg:py-4 space-y-3 lg:space-y-4">
                <div className="lg:hidden border-b border-crt-primary/20 pb-2 text-[11px] text-crt-primary/65 space-y-0.5">
                  <div>{room?.ship_name ?? "SHIP MAINFRAME"}</div>
                  <div>
                    REALTIME UPLINK ACTIVE // AUTO-RECOVER ON WAKE ENABLED
                  </div>
                </div>

                {terminalFeed.length === 0 ? (
                  <div className="py-12 text-center text-xs text-crt-primary/55 uppercase tracking-wider">
                    NO TERMINAL TRAFFIC LOGGED. ENTER A QUERY BELOW.
                  </div>
                ) : (
                  terminalFeed.map((item) => {
                    if (item.kind === "HANDOUT") {
                      return (
                        <article
                          key={item.id}
                          className="border border-crt-primary/55 bg-crt-surface p-3 lg:p-4 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase text-crt-primary">
                            <span className="flex items-center gap-1.5 font-bold">
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              DATA HANDOUT
                            </span>
                            <span className="tabular-nums opacity-75">
                              {formatTimeShort(item.created_at)}
                            </span>
                          </div>
                          <h2 className="text-xs lg:text-sm font-bold tracking-wide text-crt-primary crt-glow uppercase">
                            {item.title}
                          </h2>
                          <div className="flex flex-col lg:flex-row gap-3 items-start">
                            {item.image_url && (
                              <button
                                type="button"
                                onClick={() =>
                                  setLightboxImage({
                                    url: item.image_url!,
                                    title: item.title ?? "HANDOUT",
                                  })
                                }
                                className="group relative block w-full lg:w-64 shrink-0 border border-crt-primary/45 overflow-hidden bg-crt-bg text-left"
                              >
                                <img
                                  src={item.image_url}
                                  alt={item.title ?? "Handout attachment"}
                                  className="w-full max-h-56 object-contain bg-crt-bg"
                                />
                                <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 text-[10px] font-bold uppercase bg-crt-bg/90 border border-crt-primary/60 text-crt-primary inline-flex items-center gap-1">
                                  <ZoomIn className="w-3 h-3" />
                                  INSPECT
                                </span>
                              </button>
                            )}
                            {item.body && (
                              <p className="text-xs lg:text-[13px] leading-relaxed text-crt-primary/90 whitespace-pre-wrap max-w-[70ch]">
                                {item.body}
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    }

                    if (item.kind === "BROADCAST") {
                      return (
                        <article
                          key={item.id}
                          className="border border-[#ffb000]/45 bg-[#ffb000]/7 p-2.5 lg:p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase text-[#ffb000]">
                            <span className="flex items-center gap-1.5 font-bold">
                              <Radio className="w-3 h-3 shrink-0" />
                              SHIPWIDE BROADCAST
                            </span>
                            <span className="tabular-nums opacity-80">
                              {formatTimeShort(item.created_at)}
                            </span>
                          </div>
                          <h2 className="text-xs lg:text-sm font-bold tracking-wide text-[#ffb000] crt-glow-amber uppercase">
                            {item.title}
                          </h2>
                          <p className="text-xs lg:text-[13px] leading-relaxed text-[#ffb000]/90 whitespace-pre-wrap max-w-[72ch]">
                            {item.body}
                          </p>
                        </article>
                      );
                    }

                    return (
                      <article key={item.id} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs lg:text-[13px]">
                          <div className="font-semibold text-crt-primary break-words">
                            <span className="text-crt-primary/60 mr-1.5">&gt;</span>
                            {item.prompt_text}
                          </div>
                          <span className="shrink-0 text-[10px] tabular-nums text-crt-primary/50">
                            {formatTimeShort(item.created_at)}
                          </span>
                        </div>

                        {item.status === "PENDING" ? (
                          <div className="border-l-2 border-[#ffb000]/70 bg-[#ffb000]/6 pl-3 pr-2 py-2 text-xs text-[#ffb000] flex items-center gap-2">
                            <span
                              className="inline-block w-2 h-2 bg-[#ffb000] animate-crt-pulse shrink-0"
                              aria-hidden="true"
                            />
                            <span className="animate-crt-pulse tracking-wider uppercase font-semibold">
                              AWAITING MAINFRAME RESPONSE...
                            </span>
                          </div>
                        ) : (
                          <div className="border-l-2 border-crt-primary/55 bg-crt-surface pl-3 pr-3 py-2.5 text-xs lg:text-[13px] leading-relaxed text-crt-primary/92">
                            <div className="text-[10px] tracking-widest text-crt-primary/55 uppercase mb-1">
                              MAINFRAME // REPLY
                            </div>
                            <p className="whitespace-pre-wrap break-words max-w-[72ch]">
                              {item.response_text}
                            </p>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}

                <div ref={logEndRef} />
              </div>

              {/* Command Input Bar */}
              <form
                onSubmit={handleSubmitQuery}
                className="sticky bottom-[56px] lg:static z-10 shrink-0 border-t border-crt-primary/30 bg-crt-surface px-2.5 lg:px-5 py-2 lg:py-3"
              >
                {isTerminalDisabled ? (
                  <div
                    role="alert"
                    className="border border-[#ff3333]/70 bg-[#ff3333]/12 px-3 py-2.5 text-xs font-bold tracking-wider text-[#ff3333] uppercase flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2">
                      <Ban className="w-4 h-4 shrink-0" />
                      ERR 403 // TERMINAL UPLINK DISABLED BY MAINFRAME OVERRIDE
                    </span>
                    <span className="text-[10px] shrink-0">LOCKED</span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 flex items-center border border-crt-primary/40 bg-crt-bg px-2.5 lg:px-3 min-h-[44px] focus-within:border-crt-primary">
                        <span
                          className="text-sm font-bold text-crt-primary mr-2 select-none"
                          aria-hidden="true"
                        >
                          &gt;
                        </span>
                        <label
                          htmlFor="terminal-command-input"
                          className="sr-only"
                        >
                          Query ship mainframe
                        </label>
                        <input
                          id="terminal-command-input"
                          type="text"
                          value={commandInput}
                          onChange={(e) => setCommandInput(e.target.value)}
                          placeholder="QUERY MAINFRAME (E.G. DIAGNOSTIC AIRLOCK_04)..."
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full bg-transparent text-sm text-crt-primary placeholder:text-crt-primary/40 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={!commandInput.trim() || sendingQuery}
                        className="crt-btn min-h-[44px] min-w-[52px] lg:px-5 border border-crt-primary bg-crt-primary/15 text-crt-primary hover:bg-crt-primary/25 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-xs font-bold tracking-wider uppercase"
                        aria-label="Send query to mainframe"
                      >
                        <Send className="w-4 h-4" />
                        <span className="hidden lg:inline">TRANSMIT</span>
                      </button>
                    </div>
                    {hasPendingQuery && (
                      <div className="mt-1.5 flex items-center justify-between text-[10px] tracking-wider text-[#ffb000]/90 uppercase">
                        <span>
                          UPLINK QUEUED // STANDBY FOR MAINFRAME REPLY
                        </span>
                        <span className="animate-crt-pulse">TX ACTIVE</span>
                      </div>
                    )}
                  </>
                )}
              </form>
            </section>

            {/* RIGHT SIDEBAR (Laptop) / DIRECTIVES TAB (Mobile): ENCRYPTED DIRECTIVES + CREW STATUS */}
            <aside
              className={`${
                activeTab === "DIRECTIVES" ? "flex" : "hidden lg:flex"
              } flex-1 min-h-0 flex-col lg:col-span-4 bg-crt-bg`}
            >
              {/* Directives Header */}
              <div className="shrink-0 flex items-center justify-between gap-2 border-b border-crt-primary/25 bg-crt-surface/60 px-3 lg:px-4 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-[#ffb000] shrink-0" />
                  <div className="min-w-0">
                    <h1 className="text-xs font-bold tracking-[0.16em] text-crt-primary uppercase flex items-center gap-2">
                      <span>ENCRYPTED DIRECTIVES</span>
                      {unreadCount > 0 && (
                        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold bg-[#ffb000] text-crt-bg animate-crt-pulse tabular-nums">
                          {unreadCount}
                        </span>
                      )}
                    </h1>
                    <p className="text-[10px] text-crt-primary/60 uppercase">
                      EYES ONLY // PRIVACY SHIELD ACTIVE
                    </p>
                  </div>
                </div>
                {anyRevealed && (
                  <button
                    type="button"
                    onClick={() => setRevealedIds({})}
                    className="crt-btn min-h-[34px] px-2.5 border border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000] text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5 shrink-0"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    CONCEAL ALL
                  </button>
                )}
              </div>

              {/* Scrollable Private Directives */}
              <div className="flex-1 overflow-y-auto px-3 lg:px-4 py-3 space-y-3">
                {privateDirectives.length === 0 ? (
                  <div className="crt-panel p-6 text-center space-y-2">
                    <Lock className="w-5 h-5 mx-auto text-crt-primary/45" />
                    <p className="text-xs text-crt-primary/65 uppercase tracking-wider">
                      NO PRIVATE DIRECTIVES ON FILE
                    </p>
                  </div>
                ) : (
                  privateDirectives.map((tx) => {
                    const isRevealed = Boolean(revealedIds[tx.id]);
                    const isWhisper = tx.category === "WHISPER";
                    const isPrivateHandout = tx.category === "HANDOUT";

                    return (
                      <article
                        key={tx.id}
                        className={`border ${
                          isWhisper
                            ? "border-crt-primary/45 bg-crt-surface"
                            : "border-[#ffb000]/55 bg-[#ffb000]/5"
                        } p-3 space-y-2.5`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase border ${
                                isWhisper
                                  ? "border-crt-primary/50 text-crt-primary bg-crt-primary/10"
                                  : "border-[#ffb000]/60 text-[#ffb000] bg-[#ffb000]/12"
                              }`}
                            >
                              {isWhisper
                                ? "WHISPER"
                                : isPrivateHandout
                                  ? "PRIVATE HANDOUT"
                                  : "SECRET DIRECTIVE"}
                            </span>
                            {!tx.is_read && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#ffb000] uppercase animate-crt-pulse">
                                <span className="h-1.5 w-1.5 bg-[#ffb000]" />
                                NEW
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] tabular-nums text-crt-primary/55 shrink-0">
                            {formatTimeShort(tx.created_at)}
                          </span>
                        </div>

                        <div className="relative overflow-hidden border border-crt-primary/20 bg-crt-bg p-3">
                          <div
                            className={
                              isRevealed
                                ? "directive-revealed"
                                : "directive-redacted"
                            }
                            aria-hidden={!isRevealed}
                          >
                            <h2
                              className={`text-xs font-bold tracking-wide uppercase mb-1.5 ${
                                isWhisper ? "text-crt-primary" : "text-[#ffb000]"
                              }`}
                            >
                              {tx.title}
                            </h2>
                            {tx.image_url && (
                              <button
                                type="button"
                                disabled={!isRevealed}
                                onClick={() =>
                                  setLightboxImage({
                                    url: tx.image_url!,
                                    title: tx.title,
                                  })
                                }
                                className="relative block w-full mb-2 border border-crt-primary/40 overflow-hidden bg-crt-bg"
                              >
                                <img
                                  src={tx.image_url}
                                  alt={tx.title}
                                  className="w-full max-h-52 object-contain bg-crt-bg"
                                />
                                {isRevealed && (
                                  <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 text-[10px] font-bold uppercase bg-crt-bg/90 border border-crt-primary/60 text-crt-primary inline-flex items-center gap-1">
                                    <ZoomIn className="w-3 h-3" />
                                    ZOOM
                                  </span>
                                )}
                              </button>
                            )}
                            {tx.body && (
                              <p className="text-xs leading-relaxed text-crt-primary/92 whitespace-pre-wrap">
                                {tx.body}
                              </p>
                            )}
                          </div>

                          {!isRevealed && (
                            <div className="redacted-hatch absolute inset-0 flex flex-col items-center justify-center p-3 text-center">
                              <Lock className="w-4 h-4 text-[#ffb000] mb-1" />
                              <span className="text-[11px] font-bold tracking-[0.18em] text-[#ffb000] uppercase">
                                [ REDACTED // SHIELD ACTIVE ]
                              </span>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleReveal(tx.id, tx.is_read)}
                          aria-expanded={isRevealed}
                          className={`crt-btn w-full min-h-[42px] px-3 text-xs font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 border ${
                            isRevealed
                              ? "border-crt-primary/60 bg-crt-primary/10 text-crt-primary hover:bg-crt-primary/18"
                              : "border-[#ffb000]/75 bg-[#ffb000]/14 text-[#ffb000] hover:bg-[#ffb000]/22"
                          }`}
                        >
                          {isRevealed ? (
                            <>
                              <EyeOff className="w-4 h-4" />
                              CONCEAL DIRECTIVE
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4" />
                              TAP TO REVEAL
                            </>
                          )}
                        </button>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Desktop-only Crew Transponder Status Footer */}
              <div className="hidden lg:block shrink-0 border-t border-crt-primary/25 bg-crt-surface px-4 py-2.5 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.18em] uppercase text-crt-primary/70">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3 h-3" />
                    CREW TRANSPONDERS
                  </span>
                  <span className="tabular-nums">{crew.length} ONLINE</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                  {crew.map((member) => (
                    <div
                      key={member.id}
                      className="border border-crt-primary/20 bg-crt-bg px-2 py-1 flex items-center justify-between gap-1.5 text-[10px]"
                    >
                      <span
                        className={`truncate font-bold uppercase ${
                          member.status === "KIA"
                            ? "line-through text-[#ff3333]/75"
                            : "text-crt-primary/90"
                        }`}
                      >
                        {member.char_name}
                      </span>
                      <span
                        className={`px-1 py-0.5 text-[9px] font-bold uppercase border shrink-0 ${crewStatusBadge(
                          member.status
                        )}`}
                      >
                        {member.status === "COMPROMISED"
                          ? "COMP"
                          : member.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </main>
        )}

        {/* Bottom Thumb-Friendly Tab Bar (Mobile only; hidden on lg+ laptop split-screen) */}
        <nav
          aria-label="Datapad views"
          className="lg:hidden sticky bottom-0 z-10 grid grid-cols-2 border-t border-crt-primary/35 bg-crt-surface pb-[env(safe-area-inset-bottom)]"
        >
          <button
            type="button"
            onClick={() => setActiveTab("TERMINAL")}
            className={`crt-btn min-h-[56px] flex items-center justify-center gap-2 text-xs font-bold tracking-[0.16em] uppercase border-r border-crt-primary/25 ${
              activeTab === "TERMINAL"
                ? "bg-crt-primary/15 text-crt-primary crt-glow border-t-2 border-t-crt-primary"
                : "text-crt-primary/55 hover:text-crt-primary/85"
            }`}
          >
            <TerminalIcon className="w-4 h-4" />
            <span>TERMINAL</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("DIRECTIVES")}
            className={`crt-btn relative min-h-[56px] flex items-center justify-center gap-2 text-xs font-bold tracking-[0.16em] uppercase ${
              activeTab === "DIRECTIVES"
                ? "bg-[#ffb000]/12 text-[#ffb000] crt-glow-amber border-t-2 border-t-[#ffb000]"
                : "text-crt-primary/55 hover:text-crt-primary/85"
            }`}
          >
            <Lock className="w-4 h-4" />
            <span>DIRECTIVES</span>
            {unreadCount > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 text-[10px] font-bold bg-[#ffb000] text-crt-bg animate-crt-pulse tabular-nums"
                aria-label={`${unreadCount} unread private directives`}
              >
                {unreadCount}
              </span>
            )}
          </button>
        </nav>

        {/* Full-screen Handout Image Lightbox */}
        {lightboxImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={lightboxImage.title}
            className="fixed inset-0 z-40 bg-crt-bg/95 backdrop-blur-xs flex flex-col p-3 lg:p-6"
            onClick={() => setLightboxImage(null)}
          >
            <div className="flex items-center justify-between gap-2 border-b border-crt-primary/35 pb-2 mb-3">
              <span className="text-xs lg:text-sm font-bold tracking-wider uppercase text-crt-primary truncate">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image viewer"
                className="crt-btn min-h-[36px] px-3 border border-crt-primary/50 text-xs font-bold uppercase inline-flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                CLOSE
              </button>
            </div>
            <div
              className="flex-1 min-h-0 flex items-center justify-center overflow-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="max-w-full max-h-full object-contain border border-crt-primary/35"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-crt-bg text-xs uppercase tracking-widest text-crt-primary/70">
          BOOTING DATAPAD...
        </div>
      }
    >
      <PlayDatapadInner />
    </Suspense>
  );
}
