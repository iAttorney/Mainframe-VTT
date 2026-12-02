"use client";

import { RefreshCw } from "lucide-react";
import type { ConnectionState } from "@/lib/use-room-sync";

interface ConnectionPillProps {
  state: ConnectionState;
  onResync?: () => void;
}

export function ConnectionPill({ state, onResync }: ConnectionPillProps) {
  const isLive = state === "LIVE";
  const isError = state === "ERROR";

  const colorClasses = isError
    ? "border-[#ff3333]/65 bg-[#ff3333]/12 text-[#ff3333]"
    : isLive
      ? "border-crt-primary/45 bg-crt-primary/10 text-crt-primary"
      : "border-[#ffb000]/60 bg-[#ffb000]/12 text-[#ffb000]";

  const label =
    state === "LIVE"
      ? "LIVE"
      : state === "RECONNECTING"
        ? "SYNCING"
        : state === "CONNECTING"
          ? "LINKING"
          : state === "ERROR"
            ? "OFFLINE"
            : "IDLE";

  return (
    <button
      type="button"
      onClick={onResync}
      title="Tap to force resync with ship mainframe"
      className={`crt-btn inline-flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase ${colorClasses}`}
    >
      <span
        className={`h-1.5 w-1.5 ${
          isError
            ? "bg-[#ff3333]"
            : isLive
              ? "bg-crt-primary"
              : "bg-[#ffb000] animate-crt-pulse"
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
      {onResync && <RefreshCw className="w-2.5 h-2.5 opacity-75" />}
    </button>
  );
}
