import type { AlertStatus } from "@/types/mainframe";

interface AlertBadgeProps {
  status: AlertStatus;
  compact?: boolean;
}

export function AlertBadge({ status, compact = false }: AlertBadgeProps) {
  if (status === "RED") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 border border-[#ff3333] bg-[#ff3333]/15 text-[#ff3333] crt-glow-red font-bold uppercase tracking-wider ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
        }`}
      >
        <span className="h-2 w-2 bg-[#ff3333] animate-crt-pulse" aria-hidden="true" />
        RED ALERT
      </span>
    );
  }

  if (status === "AMBER") {
    return (
      <span
        className={`inline-flex items-center gap-1.5 border border-[#ffb000]/80 bg-[#ffb000]/12 text-[#ffb000] crt-glow-amber font-bold uppercase tracking-wider ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
        }`}
      >
        <span className="h-2 w-2 bg-[#ffb000] animate-crt-pulse" aria-hidden="true" />
        AMBER
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 border border-crt-primary/50 bg-crt-primary/10 text-crt-primary font-semibold uppercase tracking-wider ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <span className="h-2 w-2 bg-crt-primary" aria-hidden="true" />
      NORMAL
    </span>
  );
}
