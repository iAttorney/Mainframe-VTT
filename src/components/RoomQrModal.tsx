"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, QrCode, X } from "lucide-react";

interface RoomQrModalProps {
  roomId: string;
  shipName: string;
  open: boolean;
  onClose: () => void;
}

export function RoomQrModal({
  roomId,
  shipName,
  open,
  onClose,
}: RoomQrModalProps) {
  const [joinUrl, setJoinUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setJoinUrl(`${window.location.origin}/play?room=${roomId}`);
    }
  }, [roomId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-crt-bg/85 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm crt-panel border-crt-primary/60 bg-crt-surface p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-crt-primary/30 pb-2.5">
          <h2
            id="qr-modal-title"
            className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2 crt-glow"
          >
            <QrCode className="w-4 h-4" />
            CREW UPLINK // QR CODE
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="crt-btn p-1 border border-crt-primary/35 hover:border-crt-primary text-crt-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-center space-y-1">
          <div className="text-[10px] tracking-[0.2em] uppercase text-crt-primary/65">
            {shipName}
          </div>
          <div className="text-3xl font-bold tracking-[0.35em] text-[#ffb000] crt-glow-amber tabular-nums pl-2">
            {roomId}
          </div>
          <p className="text-[11px] text-crt-primary/70">
            Scan with phone camera to open /play pre-filled with this room.
          </p>
        </div>

        {/* High-contrast QR block for reliable mobile camera scanning */}
        <div className="flex justify-center">
          <div className="bg-[#e8ffe8] p-3.5 border-2 border-crt-primary">
            {joinUrl ? (
              <QRCodeSVG
                value={joinUrl}
                size={208}
                bgColor="#e8ffe8"
                fgColor="#0a0c0a"
                level="M"
              />
            ) : (
              <div className="w-[208px] h-[208px] flex items-center justify-center text-xs text-crt-bg">
                GENERATING...
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="border border-crt-primary/30 bg-crt-bg px-2.5 py-2 text-[11px] text-crt-primary/85 break-all">
            {joinUrl}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="crt-btn w-full min-h-[40px] border border-crt-primary bg-crt-primary/15 text-xs font-bold tracking-[0.16em] uppercase hover:bg-crt-primary/25 flex items-center justify-center gap-2"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                LINK COPIED
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                COPY JOIN LINK
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
