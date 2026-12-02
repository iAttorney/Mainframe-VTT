"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Eye,
  EyeOff,
  FileText,
  Lock,
  LogOut,
  Radio,
  Send,
  ShieldAlert,
  Terminal as TerminalIcon,
  X,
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
  formatTimeShort,
  joinRoomAsCrew,
  useRoomSync,
} from "@/lib/use-room-sync";
import { CREW_ROLES } from "@/types/mainframe";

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
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const existing = loadCrewSession();
    // If scanning a QR code for a different room, show quick-join pre-filled for that room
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

  const liveCrewMember = useMemo(
    () => crew.find((c) => c.id === session?.crewId) ?? null,
    [crew, session?.crewId]
  );

  // Public shipwide broadcasts, public handouts, and this crew member's terminal queries in chronological order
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

  // Private directives, whispers, and private handouts targeted to this crew member (newest first)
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
    if (activeTab === "TERMINAL") {
      logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [terminalFeed.length, activeTab]);

  // Auto-conceal directives when switching tabs
  useEffect(() => {
    setRevealedIds({});
  }, [activeTab]);

  const handleQuickJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    const { crew: joinedCrew, room: joinedRoom, error: err } =
      await joinRoomAsCrew({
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
    if (!session || !commandInput.trim() || sendingQuery) return;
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

  // Quick-join view when not connected (ideal for QR code scan on phones)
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

  return (
    <div className="min-h-dvh w-full bg-crt-bg flex justify-center">
      <div
        className={`relative flex flex-col w-full max-w-md min-h-dvh sm:border-x ${alertBorderClass} bg-crt-bg`}
      >
        {/* Top Compact Status Bar */}
        <header
          className={`sticky top-0 z-10 border-b ${alertBorderClass} bg-crt-surface/95 backdrop-blur-xs px-3 py-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] tracking-[0.16em] text-crt-primary/65 uppercase">
                <span>ROOM {session.roomId}</span>
                <span>//</span>
                <span className="truncate">{displayRole}</span>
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
              <div className="mt-0.5 text-sm font-bold tracking-wide text-crt-primary crt-glow uppercase truncate">
                {displayName}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5">
              <ConnectionPill state={connectionState} onResync={manualResync} />
              <AlertBadge status={alertStatus} compact />
              <button
                type="button"
                onClick={handleDisconnect}
                title="Disconnect datapad"
                aria-label="Disconnect datapad"
                className="crt-btn p-1.5 border border-crt-primary/25 text-crt-primary/65 hover:border-[#ff3333]/60 hover:text-[#ff3333]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {alertStatus === "RED" && (
            <div className="mt-2 border border-[#ff3333]/60 bg-[#ff3333]/12 px-2 py-1 text-[11px] font-bold tracking-wider text-[#ff3333] uppercase flex items-center justify-between">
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

        {/* Main Viewport */}
        <main className="flex-1 flex flex-col min-h-0">
          {loading && !room ? (
            <div className="flex-1 flex items-center justify-center p-6 text-xs uppercase tracking-widest text-crt-primary/65 animate-crt-pulse">
              SYNCHRONIZING WITH MAINFRAME...
            </div>
          ) : activeTab === "TERMINAL" ? (
            <>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
                <div className="border-b border-crt-primary/20 pb-2 text-[11px] text-crt-primary/65 space-y-0.5">
                  <div>{room?.ship_name ?? "SHIP MAINFRAME"}</div>
                  <div>
                    REALTIME UPLINK ACTIVE // AUTO-RECOVER ON WAKE ENABLED
                  </div>
                </div>

                {terminalFeed.length === 0 ? (
                  <div className="py-10 text-center text-xs text-crt-primary/55 uppercase tracking-wider">
                    NO TERMINAL TRAFFIC LOGGED. ENTER A QUERY BELOW.
                  </div>
                ) : (
                  terminalFeed.map((item) => {
                    if (item.kind === "HANDOUT") {
                      return (
                        <article
                          key={item.id}
                          className="border border-crt-primary/55 bg-crt-surface p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase text-crt-primary">
                            <span className="flex items-center gap-1.5 font-bold">
                              <FileText className="w-3 h-3 shrink-0" />
                              DATA HANDOUT
                            </span>
                            <span className="tabular-nums opacity-75">
                              {formatTimeShort(item.created_at)}
                            </span>
                          </div>
                          <h2 className="text-xs font-bold tracking-wide text-crt-primary crt-glow uppercase">
                            {item.title}
                          </h2>
                          {item.image_url && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  url: item.image_url!,
                                  title: item.title ?? "HANDOUT",
                                })
                              }
                              className="group relative block w-full border border-crt-primary/45 overflow-hidden bg-crt-bg text-left"
                            >
                              <img
                                src={item.image_url}
                                alt={item.title ?? "Handout attachment"}
                                className="w-full max-h-56 object-contain bg-crt-bg"
                              />
                              <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 text-[10px] font-bold uppercase bg-crt-bg/90 border border-crt-primary/60 text-crt-primary inline-flex items-center gap-1">
                                <ZoomIn className="w-3 h-3" />
                                TAP TO INSPECT
                              </span>
                            </button>
                          )}
                          {item.body && (
                            <p className="text-xs leading-relaxed text-crt-primary/90 whitespace-pre-wrap">
                              {item.body}
                            </p>
                          )}
                        </article>
                      );
                    }

                    if (item.kind === "BROADCAST") {
                      return (
                        <article
                          key={item.id}
                          className="border border-[#ffb000]/45 bg-[#ffb000]/7 p-2.5 space-y-1.5"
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
                          <h2 className="text-xs font-bold tracking-wide text-[#ffb000] crt-glow-amber uppercase">
                            {item.title}
                          </h2>
                          <p className="text-xs leading-relaxed text-[#ffb000]/90 whitespace-pre-wrap">
                            {item.body}
                          </p>
                        </article>
                      );
                    }

                    return (
                      <article key={item.id} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <div className="font-semibold text-crt-primary break-words">
                            <span className="text-crt-primary/60 mr-1.5">&gt;</span>
                            {item.prompt_text}
                          </div>
                          <span className="shrink-0 text-[10px] tabular-nums text-crt-primary/50">
                            {formatTimeShort(item.created_at)}
                          </span>
                        </div>

                        {item.status === "PENDING" ? (
                          <div className="border-l-2 border-[#ffb000]/70 bg-[#ffb000]/6 pl-2.5 pr-2 py-2 text-xs text-[#ffb000] flex items-center gap-2">
                            <span
                              className="inline-block w-2 h-2 bg-[#ffb000] animate-crt-pulse shrink-0"
                              aria-hidden="true"
                            />
                            <span className="animate-crt-pulse tracking-wider uppercase font-semibold">
                              AWAITING MAINFRAME RESPONSE...
                            </span>
                          </div>
                        ) : (
                          <div className="border-l-2 border-crt-primary/55 bg-crt-surface pl-2.5 pr-2 py-2 text-xs leading-relaxed text-crt-primary/92">
                            <div className="text-[10px] tracking-widest text-crt-primary/55 uppercase mb-1">
                              MAINFRAME // REPLY
                            </div>
                            <p className="whitespace-pre-wrap break-words">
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

              {/* Live Mainframe Command Input Bar */}
              <form
                onSubmit={handleSubmitQuery}
                className="sticky bottom-[56px] z-10 border-t border-crt-primary/30 bg-crt-surface px-2.5 py-2"
              >
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center border border-crt-primary/40 bg-crt-bg px-2.5 min-h-[44px] focus-within:border-crt-primary">
                    <span
                      className="text-sm font-bold text-crt-primary mr-2 select-none"
                      aria-hidden="true"
                    >
                      &gt;
                    </span>
                    <label htmlFor="terminal-command-input" className="sr-only">
                      Query ship mainframe
                    </label>
                    <input
                      id="terminal-command-input"
                      type="text"
                      value={commandInput}
                      onChange={(e) => setCommandInput(e.target.value)}
                      placeholder="QUERY MAINFRAME..."
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full bg-transparent text-sm text-crt-primary placeholder:text-crt-primary/40 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!commandInput.trim() || sendingQuery}
                    className="crt-btn min-h-[44px] min-w-[52px] px-3 border border-crt-primary bg-crt-primary/15 text-crt-primary hover:bg-crt-primary/25 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center"
                    aria-label="Send query to mainframe"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                {hasPendingQuery && (
                  <div className="mt-1.5 flex items-center justify-between text-[10px] tracking-wider text-[#ffb000]/90 uppercase">
                    <span>UPLINK QUEUED // STANDBY</span>
                    <span className="animate-crt-pulse">TX ACTIVE</span>
                  </div>
                )}
              </form>
            </>
          ) : (
            /* DIRECTIVES TAB */
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-crt-primary/25 pb-2">
                <div>
                  <h1 className="text-xs font-bold tracking-[0.16em] text-crt-primary uppercase">
                    ENCRYPTED DIRECTIVES
                  </h1>
                  <p className="text-[11px] text-crt-primary/60 mt-0.5">
                    EYES ONLY // TAP CARD TO DECLASSIFY
                  </p>
                </div>
                {anyRevealed && (
                  <button
                    type="button"
                    onClick={() => setRevealedIds({})}
                    className="crt-btn min-h-[36px] px-2.5 border border-[#ffb000]/70 bg-[#ffb000]/12 text-[#ffb000] text-[11px] font-bold tracking-wider uppercase flex items-center gap-1.5"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    CONCEAL ALL
                  </button>
                )}
              </div>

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
                        className={`crt-btn w-full min-h-[44px] px-3 text-xs font-bold tracking-[0.14em] uppercase flex items-center justify-center gap-2 border ${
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
          )}
        </main>

        {/* Bottom Thumb-Friendly Tab Bar */}
        <nav
          aria-label="Datapad views"
          className="sticky bottom-0 z-10 grid grid-cols-2 border-t border-crt-primary/35 bg-crt-surface pb-[env(safe-area-inset-bottom)]"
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
            className="fixed inset-0 z-40 bg-crt-bg/95 backdrop-blur-xs flex flex-col p-3"
            onClick={() => setLightboxImage(null)}
          >
            <div className="flex items-center justify-between gap-2 border-b border-crt-primary/35 pb-2 mb-2">
              <span className="text-xs font-bold tracking-wider uppercase text-crt-primary truncate">
                {lightboxImage.title}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image viewer"
                className="crt-btn min-h-[36px] px-2.5 border border-crt-primary/50 text-xs font-bold uppercase inline-flex items-center gap-1"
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
