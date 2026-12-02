"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Monitor, Radio, ShieldAlert, Users } from "lucide-react";
import { AlertBadge } from "@/components/AlertBadge";
import { ConnectionPill } from "@/components/ConnectionPill";
import { DeckMapCanvas } from "@/components/DeckMapCanvas";
import { normalizeRoomCode } from "@/lib/session-storage";
import { isSupabaseConfigured } from "@/lib/supabase";
import { formatCountdown, useRoomSync } from "@/lib/use-room-sync";
import type { CrewStatus } from "@/types/mainframe";

function crewStatusBadge(status: CrewStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-[#33ff66]/55 bg-[#33ff66]/14 text-[#33ff66]";
    case "COMPROMISED":
      return "border-[#ffb000]/70 bg-[#ffb000]/16 text-[#ffb000]";
    case "MIA":
      return "border-[#ffb000]/50 bg-[#ffb000]/10 text-[#ffb000]/85";
    case "KIA":
      return "border-[#ff3333]/75 bg-[#ff3333]/18 text-[#ff3333]";
  }
}

function DisplayScreenInner() {
  const searchParams = useSearchParams();
  const urlRoom = normalizeRoomCode(searchParams.get("room") ?? "");

  const [roomId, setRoomId] = useState<string>(urlRoom);
  const [roomInput, setRoomInput] = useState<string>(urlRoom);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (urlRoom) {
      setRoomId(urlRoom);
      setRoomInput(urlRoom);
    }
  }, [urlRoom]);

  const {
    room,
    crew,
    transmissions,
    tokens,
    fogBlocks,
    loading,
    error,
    connectionState,
    manualResync,
  } = useRoomSync(roomId || null);

  useEffect(() => {
    if (!room?.countdown_end_at) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [room?.countdown_end_at]);

  const remainingSeconds = useMemo(() => {
    if (!room?.countdown_end_at) return 0;
    const end = new Date(room.countdown_end_at).getTime();
    if (Number.isNaN(end)) return 0;
    return Math.max(0, Math.ceil((end - nowMs) / 1000));
  }, [room?.countdown_end_at, nowMs]);

  const latestBroadcast = useMemo(
    () =>
      transmissions.find(
        (tx) => tx.target_crew_id === null || tx.category === "BROADCAST"
      ) ?? null,
    [transmissions]
  );

  // Room code entry screen if opened without ?room=XXXX
  if (!roomId) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-6 bg-[#0a0c0a]">
        <div className="w-full max-w-md crt-panel p-6 space-y-4">
          <header className="border-b border-[#33ff66]/30 pb-3 space-y-1">
            <div className="flex items-center justify-between text-[10px] tracking-[0.2em] text-[#33ff66]/65 uppercase">
              <span>CENTER-TABLE DISPLAY</span>
              <Link href="/" className="underline hover:text-[#33ff66]">
                LOBBY
              </Link>
            </div>
            <h1 className="text-base font-bold tracking-[0.16em] uppercase crt-glow flex items-center gap-2">
              <Monitor className="w-4 h-4" />
              CONNECT DECK DISPLAY
            </h1>
          </header>

          {!isSupabaseConfigured && (
            <div className="crt-panel-amber p-3 text-xs text-[#ffb000]">
              Supabase credentials missing. Configure environment variables.
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = normalizeRoomCode(roomInput);
              if (normalized.length === 4) {
                setRoomId(normalized);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label
                htmlFor="display-room-code"
                className="block text-[10px] tracking-widest uppercase text-[#33ff66]/75"
              >
                4-LETTER ROOM CODE
              </label>
              <input
                id="display-room-code"
                type="text"
                required
                maxLength={4}
                value={roomInput}
                onChange={(e) => setRoomInput(normalizeRoomCode(e.target.value))}
                placeholder="E.G. YP14"
                autoComplete="off"
                className="w-full min-h-[48px] border border-[#33ff66]/50 bg-[#0a0c0a] px-3 text-lg font-bold tracking-[0.32em] text-[#33ff66] uppercase focus:border-[#33ff66] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={roomInput.length !== 4 || !isSupabaseConfigured}
              className="crt-btn w-full min-h-[46px] border border-[#33ff66] bg-[#33ff66]/18 text-xs font-bold tracking-[0.18em] uppercase hover:bg-[#33ff66]/28 disabled:opacity-35"
            >
              OPEN READ-ONLY DISPLAY
            </button>
          </form>
        </div>
      </main>
    );
  }

  const alertStatus = room?.alert_status ?? "NORMAL";
  const isRedAlert = alertStatus === "RED";

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#0a0c0a] text-[#33ff66] flex flex-col">
      {/* Full-screen Red Alert Flash Overlay */}
      {isRedAlert && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 animate-red-alert-flash border-4 border-[#ff3333]/75"
        />
      )}

      {/* Top Display Telemetry Header */}
      <header
        className={`relative z-10 border-b px-4 py-2.5 flex items-center justify-between gap-4 bg-[#0e130e]/95 ${
          isRedAlert
            ? "border-[#ff3333]/75"
            : alertStatus === "AMBER"
              ? "border-[#ffb000]/55"
              : "border-[#33ff66]/35"
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Monitor className="w-4 h-4 shrink-0 text-[#33ff66]" />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-[0.16em] uppercase truncate crt-glow">
              {room?.ship_name ?? "SHIP DECK TELEMETRY"}
            </div>
            <div className="text-[10px] tracking-[0.2em] text-[#33ff66]/60 uppercase">
              ROOM {roomId} // READ-ONLY TABLE DISPLAY
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <ConnectionPill state={connectionState} onResync={manualResync} />
          <AlertBadge status={alertStatus} />
        </div>
      </header>

      {/* Main Split: Deck Plan Canvas + Crew Status Sidebar */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Deck Plan Viewport */}
        <div className="relative flex-1 min-h-0">
          {loading && !room ? (
            <div className="h-full flex items-center justify-center text-xs tracking-[0.2em] uppercase text-[#33ff66]/65 animate-crt-pulse">
              LOADING DECK PLAN TELEMETRY...
            </div>
          ) : error ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="crt-panel-red px-4 py-3 text-xs text-[#ff3333] uppercase">
                {error}
              </div>
            </div>
          ) : (
            <DeckMapCanvas
              mode="display"
              mapUrl={room?.active_map_url ?? null}
              tokens={tokens}
              fogBlocks={fogBlocks}
            />
          )}

          {/* Large Countdown Timer Overlay when active */}
          {remainingSeconds > 0 && (
            <div
              className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 border-2 px-6 py-3 text-center backdrop-blur-xs ${
                remainingSeconds <= 60 || isRedAlert
                  ? "border-[#ff3333] bg-[#0a0c0a]/90 text-[#ff3333] crt-glow-red"
                  : "border-[#ffb000] bg-[#0a0c0a]/90 text-[#ffb000] crt-glow-amber"
              }`}
            >
              <div className="text-[10px] font-bold tracking-[0.28em] uppercase opacity-85">
                CRITICAL COUNTDOWN
              </div>
              <div className="text-4xl sm:text-5xl font-bold tracking-[0.16em] tabular-nums leading-none mt-1">
                {formatCountdown(remainingSeconds)}
              </div>
            </div>
          )}

          {/* Red Alert Banner */}
          {isRedAlert && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-10 border border-[#ff3333] bg-[#0a0c0a]/92 px-5 py-2 text-xs sm:text-sm font-bold tracking-[0.24em] text-[#ff3333] crt-glow-red uppercase flex items-center gap-2.5">
              <ShieldAlert className="w-4 h-4 animate-crt-pulse shrink-0" />
              RED ALERT // ALL HANDS TO EMERGENCY STATIONS
            </div>
          )}
        </div>

        {/* Crew Status Sidebar */}
        <aside className="w-full md:w-72 lg:w-80 shrink-0 border-t md:border-t-0 md:border-l border-[#33ff66]/30 bg-[#0e130e] flex flex-col max-h-56 md:max-h-none">
          <div className="px-3.5 py-2.5 border-b border-[#33ff66]/25 flex items-center justify-between">
            <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
              <Users className="w-3.5 h-3.5" />
              CREW BIOMETRICS
            </h2>
            <span className="text-[10px] tabular-nums text-[#33ff66]/65 uppercase">
              {crew.length} ACTIVE
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {crew.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[#33ff66]/50 uppercase tracking-wider">
                AWAITING CREW TRANSPONDERS
              </div>
            ) : (
              crew.map((member) => (
                <div
                  key={member.id}
                  className="border border-[#33ff66]/22 bg-[#0a0c0a] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-bold tracking-wide uppercase truncate ${
                        member.status === "KIA"
                          ? "line-through text-[#ff3333]/75"
                          : "text-[#33ff66]"
                      }`}
                    >
                      {member.char_name}
                    </div>
                    <div className="text-[10px] tracking-wider text-[#33ff66]/55 uppercase truncate">
                      {member.role_title}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase border shrink-0 ${crewStatusBadge(
                      member.status
                    )}`}
                  >
                    {member.status}
                  </span>
                </div>
              ))
            )}
          </div>

          {/* Latest Shipwide Broadcast Ticker */}
          {latestBroadcast && (
            <div className="border-t border-[#ffb000]/40 bg-[#ffb000]/8 px-3.5 py-2.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase text-[#ffb000]">
                <Radio className="w-3 h-3 shrink-0" />
                LATEST BROADCAST
              </div>
              <div className="text-xs font-bold text-[#ffb000] uppercase truncate">
                {latestBroadcast.title}
              </div>
              <p className="text-[11px] leading-snug text-[#ffb000]/85 line-clamp-3">
                {latestBroadcast.body}
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function DisplayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#0a0c0a] text-xs uppercase tracking-widest text-[#33ff66]/70">
          BOOTING TABLE DISPLAY...
        </div>
      }
    >
      <DisplayScreenInner />
    </Suspense>
  );
}
