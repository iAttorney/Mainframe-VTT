"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Map as MapIcon,
  Move,
  Plus,
  SquareDashed,
  Trash2,
  Upload,
} from "lucide-react";
import {
  DeckMapCanvas,
  type MapEditorTool,
} from "@/components/DeckMapCanvas";
import { uploadMainframeImage } from "@/lib/storage-upload";
import type { CrtTheme } from "@/lib/themes";
import type { FogBlockRow, TokenRow } from "@/types/mainframe";

const TOKEN_COLORS = [
  { id: "green", hex: "#33ff66", label: "CREW" },
  { id: "amber", hex: "#ffb000", label: "NPC" },
  { id: "red", hex: "#ff3333", label: "HOSTILE" },
  { id: "cyan", hex: "#38bdf8", label: "ANDROID" },
  { id: "white", hex: "#e5e7eb", label: "MARKER" },
] as const;

interface WardenMapPanelProps {
  roomId: string;
  activeMapUrl: string | null;
  theme?: CrtTheme;
  tokens: TokenRow[];
  fogBlocks: FogBlockRow[];
  onSetMapUrl: (url: string | null) => Promise<void>;
  onAddToken: (input: {
    label: string;
    color: string;
    x?: number;
    y?: number;
    radius?: number;
  }) => Promise<void>;
  onMoveToken: (tokenId: string, x: number, y: number) => Promise<void>;
  onDeleteToken: (tokenId: string) => Promise<void>;
  onAddFogBlock: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => Promise<void>;
  onToggleFogBlock: (fogId: string, isRevealed: boolean) => Promise<void>;
  onDeleteFogBlock: (fogId: string) => Promise<void>;
  onSetAllFogRevealed: (isRevealed: boolean) => Promise<void>;
}

export function WardenMapPanel({
  roomId,
  activeMapUrl,
  theme = "GREEN",
  tokens,
  fogBlocks,
  onSetMapUrl,
  onAddToken,
  onMoveToken,
  onDeleteToken,
  onAddFogBlock,
  onToggleFogBlock,
  onDeleteFogBlock,
  onSetAllFogRevealed,
}: WardenMapPanelProps) {
  const [tool, setTool] = useState<MapEditorTool>("MOVE");
  const [mapUrlInput, setMapUrlInput] = useState(activeMapUrl ?? "");
  const [uploadingMap, setUploadingMap] = useState(false);
  const [tokenLabel, setTokenLabel] = useState("");
  const [tokenColor, setTokenColor] = useState<string>("#33ff66");
  const [mapUrlError, setMapUrlError] = useState<string | null>(null);
  const mapFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMapUrlInput(activeMapUrl ?? "");
  }, [activeMapUrl]);

  const handleUploadMapFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMapUrlError(null);
    setUploadingMap(true);
    const { url, error } = await uploadMainframeImage(roomId, "maps", file);
    setUploadingMap(false);
    if (error || !url) {
      setMapUrlError(error ?? "Map upload failed.");
      return;
    }
    setMapUrlInput(url);
    await onSetMapUrl(url);
  };

  const handleApplyMapUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setMapUrlError(null);
    const cleaned = mapUrlInput.trim();
    if (!cleaned) {
      await onSetMapUrl(null);
      return;
    }
    if (cleaned.toLowerCase().startsWith("data:")) {
      setMapUrlError(
        "Base64 data URLs are disabled. Paste an https:// image URL instead."
      );
      return;
    }
    if (
      !cleaned.toLowerCase().startsWith("https://") &&
      !cleaned.toLowerCase().startsWith("http://")
    ) {
      setMapUrlError("Enter a valid http:// or https:// image URL.");
      return;
    }
    await onSetMapUrl(cleaned);
  };

  const handleAddToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenLabel.trim()) return;
    // Slight random offset near center so consecutive tokens don't stack identically
    const offsetX = Math.round((Math.random() - 0.5) * 140);
    const offsetY = Math.round((Math.random() - 0.5) * 100);
    await onAddToken({
      label: tokenLabel,
      color: tokenColor,
      x: 600 + offsetX,
      y: 400 + offsetY,
      radius: 20,
    });
    setTokenLabel("");
  };

  const hiddenFogCount = fogBlocks.filter((f) => !f.is_revealed).length;

  return (
    <section className="crt-panel p-3 space-y-3">
      {/* Header + Tool Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crt-primary/25 pb-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
            <MapIcon className="w-3.5 h-3.5" />
            TACTICAL DECK PLAN &amp; FOG-OF-WAR
          </h2>
          <span className="text-[10px] tabular-nums text-crt-primary/60 uppercase">
            {tokens.length} TOKENS // {hiddenFogCount}/{fogBlocks.length} FOG
            HIDDEN
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool("MOVE")}
            className={`crt-btn min-h-[32px] px-2.5 border text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1.5 ${
              tool === "MOVE"
                ? "border-crt-primary bg-crt-primary/18 text-crt-primary"
                : "border-crt-primary/30 text-crt-primary/65 hover:border-crt-primary"
            }`}
          >
            <Move className="w-3 h-3" />
            MOVE / TOGGLE FOG
          </button>

          <button
            type="button"
            onClick={() => setTool("DRAW_FOG")}
            className={`crt-btn min-h-[32px] px-2.5 border text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1.5 ${
              tool === "DRAW_FOG"
                ? "border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000]"
                : "border-crt-primary/30 text-crt-primary/65 hover:border-[#ffb000]"
            }`}
          >
            <SquareDashed className="w-3 h-3" />
            DRAW FOG
          </button>

          <button
            type="button"
            onClick={() => setTool("DELETE_FOG")}
            className={`crt-btn min-h-[32px] px-2.5 border text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1.5 ${
              tool === "DELETE_FOG"
                ? "border-[#ff3333] bg-[#ff3333]/18 text-[#ff3333]"
                : "border-crt-primary/30 text-crt-primary/65 hover:border-[#ff3333]"
            }`}
          >
            <Eraser className="w-3 h-3" />
            DELETE FOG
          </button>

          {fogBlocks.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void onSetAllFogRevealed(true)}
                className="crt-btn min-h-[32px] px-2 border border-crt-primary/35 text-[10px] font-bold tracking-wider uppercase text-crt-primary/80 hover:border-crt-primary inline-flex items-center gap-1"
              >
                <Eye className="w-3 h-3" />
                REVEAL ALL
              </button>
              <button
                type="button"
                onClick={() => void onSetAllFogRevealed(false)}
                className="crt-btn min-h-[32px] px-2 border border-[#ffb000]/45 text-[10px] font-bold tracking-wider uppercase text-[#ffb000]/85 hover:border-[#ffb000] inline-flex items-center gap-1"
              >
                <EyeOff className="w-3 h-3" />
                HIDE ALL
              </button>
            </>
          )}

          <Link
            href={`/display?room=${roomId}`}
            target="_blank"
            className="crt-btn min-h-[32px] px-2.5 border border-crt-primary/60 bg-crt-primary/12 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/22 inline-flex items-center gap-1.5"
          >
            OPEN /DISPLAY
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Main Split: Interactive Canvas + Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-9 border border-crt-primary/30 h-[420px] lg:h-[500px] relative">
          <DeckMapCanvas
            mode="warden"
            mapUrl={activeMapUrl}
            theme={theme}
            tokens={tokens}
            fogBlocks={fogBlocks}
            tool={tool}
            onMoveToken={(id, x, y) => void onMoveToken(id, x, y)}
            onAddFogBlock={(rect) => void onAddFogBlock(rect)}
            onToggleFogBlock={(id, next) => void onToggleFogBlock(id, next)}
            onDeleteFogBlock={(id) => void onDeleteFogBlock(id)}
          />
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 border border-crt-primary/35 bg-crt-surface/85 px-2 py-1 text-[10px] tracking-wider uppercase text-crt-primary/80">
            {tool === "MOVE"
              ? "DRAG TOKENS TO MOVE // CLICK FOG BLOCKS TO REVEAL OR HIDE // DRAG EMPTY SPACE TO PAN"
              : tool === "DRAW_FOG"
                ? "CLICK AND DRAG TO DRAW A NEW FOG-OF-WAR RECTANGLE"
                : "CLICK ANY FOG-OF-WAR BLOCK TO DELETE IT"}
          </div>
        </div>

        {/* Side Controls: Map URL + Tokens */}
        <div className="lg:col-span-3 space-y-3">
          {/* Direct Map Upload (Priority) + URL Fallback */}
          <form
            onSubmit={handleApplyMapUrl}
            className="border border-crt-primary/25 bg-crt-bg p-2.5 space-y-2"
          >
            <label
              htmlFor="warden-map-url"
              className="text-[10px] tracking-widest uppercase text-crt-primary/75 flex items-center gap-1.5"
            >
              <ImageIcon className="w-3 h-3" />
              DECK MAP IMAGE
            </label>

            <input
              ref={mapFileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleUploadMapFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingMap}
              onClick={() => mapFileRef.current?.click()}
              className="crt-btn w-full min-h-[34px] border border-crt-primary bg-crt-primary/15 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/25 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploadingMap ? "UPLOADING MAP..." : "UPLOAD MAP IMAGE"}
            </button>

            <input
              id="warden-map-url"
              type="url"
              value={mapUrlInput}
              onChange={(e) => setMapUrlInput(e.target.value)}
              placeholder="...or paste https:// URL"
              className="w-full min-h-[32px] border border-crt-primary/30 bg-crt-surface px-2 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
            />
            {mapUrlError && (
              <div className="text-[10px] text-[#ff3333]">{mapUrlError}</div>
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="submit"
                className="crt-btn min-h-[30px] border border-crt-primary/60 bg-crt-primary/12 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/22"
              >
                SET URL
              </button>
              <button
                type="button"
                onClick={() => {
                  setMapUrlInput("");
                  setMapUrlError(null);
                  void onSetMapUrl(null);
                }}
                className="crt-btn min-h-[30px] border border-crt-primary/25 text-[10px] font-bold tracking-wider uppercase text-crt-primary/70 hover:border-crt-primary"
              >
                DEFAULT
              </button>
            </div>
          </form>

          {/* Add Token */}
          <form
            onSubmit={handleAddToken}
            className="border border-crt-primary/25 bg-crt-bg p-2.5 space-y-2"
          >
            <label
              htmlFor="warden-token-label"
              className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
            >
              SPAWN MAP TOKEN
            </label>
            <input
              id="warden-token-label"
              type="text"
              value={tokenLabel}
              onChange={(e) => setTokenLabel(e.target.value)}
              placeholder="E.G. VASQUEZ / XENO"
              className="w-full min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
            />
            <div className="flex items-center gap-1.5">
              {TOKEN_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setTokenColor(c.hex)}
                  title={c.label}
                  aria-label={`Token color ${c.label}`}
                  className={`w-6 h-6 border-2 transition-transform ${
                    tokenColor === c.hex
                      ? "scale-110 border-white"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
            <button
              type="submit"
              disabled={!tokenLabel.trim()}
              className="crt-btn w-full min-h-[34px] border border-crt-primary/65 bg-crt-primary/14 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/24 disabled:opacity-35 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              ADD TOKEN
            </button>
          </form>

          {/* Token Roster */}
          <div className="border border-crt-primary/25 bg-crt-bg p-2.5 space-y-1.5">
            <div className="text-[10px] tracking-widest uppercase text-crt-primary/65">
              ACTIVE TOKENS ({tokens.length})
            </div>
            {tokens.length === 0 ? (
              <div className="text-[11px] text-crt-primary/45 py-2 text-center uppercase">
                NO TOKENS ON DECK
              </div>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {tokens.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 border border-crt-primary/20 bg-crt-surface px-2 py-1 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 shrink-0"
                        style={{ backgroundColor: t.color }}
                      />
                      <span className="truncate font-bold uppercase">
                        {t.label}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteToken(t.id)}
                      aria-label={`Delete token ${t.label}`}
                      className="text-crt-primary/55 hover:text-[#ff3333] p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
