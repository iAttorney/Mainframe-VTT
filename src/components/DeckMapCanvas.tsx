"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { CRT_THEMES, normalizeTheme, type CrtTheme } from "@/lib/themes";
import type { FogBlockRow, TokenRow } from "@/types/mainframe";

export type MapEditorTool = "MOVE" | "DRAW_FOG" | "DELETE_FOG";

export const MAP_WIDTH = 1200;
export const MAP_HEIGHT = 800;

interface DeckMapCanvasProps {
  mode: "display" | "warden";
  mapUrl: string | null;
  theme?: CrtTheme;
  tokens: TokenRow[];
  fogBlocks: FogBlockRow[];
  tool?: MapEditorTool;
  onMoveToken?: (tokenId: string, x: number, y: number) => void;
  onAddFogBlock?: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => void;
  onToggleFogBlock?: (fogId: string, nextRevealed: boolean) => void;
  onDeleteFogBlock?: (fogId: string) => void;
  className?: string;
}

function drawDefaultDeckSchematic(
  ctx: CanvasRenderingContext2D,
  rgb: string,
  bgHex: string
) {
  ctx.save();
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  // Subtle coordinate grid
  ctx.strokeStyle = `rgba(${rgb}, 0.08)`;
  ctx.lineWidth = 1;
  for (let x = 0; x <= MAP_WIDTH; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, MAP_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= MAP_HEIGHT; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(MAP_WIDTH, y);
    ctx.stroke();
  }

  // Outer hull wireframe
  ctx.strokeStyle = `rgba(${rgb}, 0.55)`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(150, 260);
  ctx.lineTo(290, 140);
  ctx.lineTo(940, 140);
  ctx.lineTo(1060, 230);
  ctx.lineTo(1060, 570);
  ctx.lineTo(940, 660);
  ctx.lineTo(290, 660);
  ctx.lineTo(150, 540);
  ctx.closePath();
  ctx.stroke();

  // Rooms
  const rooms = [
    { x: 185, y: 290, w: 150, h: 220, label: "BRIDGE" },
    { x: 365, y: 175, w: 220, h: 165, label: "CRYO BAY" },
    { x: 365, y: 460, w: 220, h: 165, label: "MEDBAY" },
    { x: 615, y: 175, w: 245, h: 165, label: "CARGO BAY 01" },
    { x: 615, y: 460, w: 245, h: 165, label: "GALLEY / MESS" },
    { x: 890, y: 230, w: 140, h: 340, label: "REACTOR CORE" },
  ];

  // Central spine corridor
  ctx.fillStyle = `rgba(${rgb}, 0.05)`;
  ctx.fillRect(335, 360, 555, 80);
  ctx.strokeStyle = `rgba(${rgb}, 0.45)`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(335, 360, 555, 80);

  ctx.font = "bold 12px monospace";
  ctx.fillStyle = `rgba(${rgb}, 0.48)`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("CENTRAL SPINE CORRIDOR // DECK B", 612, 400);

  // Airlocks
  ctx.strokeStyle = "rgba(255, 176, 0, 0.7)";
  ctx.strokeRect(560, 110, 80, 30);
  ctx.strokeRect(560, 660, 80, 30);
  ctx.fillStyle = "rgba(255, 176, 0, 0.85)";
  ctx.font = "bold 10px monospace";
  ctx.fillText("AIRLOCK 04", 600, 125);
  ctx.fillText("AIRLOCK 05", 600, 675);

  for (const r of rooms) {
    ctx.fillStyle = `rgba(${rgb}, 0.04)`;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = `rgba(${rgb}, 0.48)`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.fillStyle = `rgba(${rgb}, 0.72)`;
    ctx.font = "bold 13px monospace";
    ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h / 2);
  }

  ctx.restore();
}

export function DeckMapCanvas({
  mode,
  mapUrl,
  theme = "GREEN",
  tokens,
  fogBlocks,
  tool = "MOVE",
  onMoveToken,
  onAddFogBlock,
  onToggleFogBlock,
  onDeleteFogBlock,
  className = "",
}: DeckMapCanvasProps) {
  const palette = CRT_THEMES[normalizeTheme(theme)];
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [canvasSize, setCanvasSize] = useState({ width: 900, height: 600 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [imgError, setImgError] = useState(false);

  // Interactive drag state (local 60fps feedback before persisting)
  const [draggingToken, setDraggingToken] = useState<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [drawingRect, setDrawingRect] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  // Load external deck plan image when mapUrl changes
  useEffect(() => {
    if (!mapUrl) {
      setLoadedImg(null);
      setImgError(false);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!cancelled) {
        setLoadedImg(img);
        setImgError(false);
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setLoadedImg(null);
        setImgError(true);
      }
    };
    img.src = mapUrl;
    return () => {
      cancelled = true;
    };
  }, [mapUrl]);

  // Fit map cleanly into container
  const resetView = useCallback(
    (w = canvasSize.width, h = canvasSize.height) => {
      const scaleX = w / MAP_WIDTH;
      const scaleY = h / MAP_HEIGHT;
      const fitScale = Math.min(scaleX, scaleY) * 0.96;
      const clamped = Math.max(0.35, Math.min(2, fitScale));
      setZoom(clamped);
      setPan({
        x: (w - MAP_WIDTH * clamped) / 2,
        y: (h - MAP_HEIGHT * clamped) / 2,
      });
    },
    [canvasSize.width, canvasSize.height]
  );

  // Observe container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Auto-fit once on initial non-zero size
  const fittedOnceRef = useRef(false);
  useEffect(() => {
    if (!fittedOnceRef.current && canvasSize.width > 100) {
      fittedOnceRef.current = true;
      resetView(canvasSize.width, canvasSize.height);
    }
  }, [canvasSize.width, canvasSize.height, resetView]);

  const screenToMap = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - pan.x) / zoom,
        y: (sy - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom]
  );

  // Render canvas whenever state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(canvasSize.width * dpr);
    canvas.height = Math.floor(canvasSize.height * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background fill
    ctx.fillStyle = "#080a08";
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    // Apply pan & zoom transform
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // 1. Deck plan base layer
    if (loadedImg && !imgError) {
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
      const scale = Math.min(
        MAP_WIDTH / loadedImg.width,
        MAP_HEIGHT / loadedImg.height
      );
      const drawW = loadedImg.width * scale;
      const drawH = loadedImg.height * scale;
      ctx.drawImage(
        loadedImg,
        (MAP_WIDTH - drawW) / 2,
        (MAP_HEIGHT - drawH) / 2,
        drawW,
        drawH
      );
    } else {
      drawDefaultDeckSchematic(ctx, palette.primaryRgb, palette.bg);
    }

    // Outer frame border
    ctx.strokeStyle = `rgba(${palette.primaryRgb}, 0.35)`;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

    // Helper: check if a point is occluded by an unrevealed fog block
    const isOccludedOnDisplay = (x: number, y: number) =>
      fogBlocks.some(
        (f) =>
          !f.is_revealed &&
          x >= f.x &&
          x <= f.x + f.width &&
          y >= f.y &&
          y <= f.y + f.height
      );

    // 2. Tokens
    for (const token of tokens) {
      const tx =
        draggingToken && draggingToken.id === token.id
          ? draggingToken.x
          : token.x;
      const ty =
        draggingToken && draggingToken.id === token.id
          ? draggingToken.y
          : token.y;

      if (mode === "display" && isOccludedOnDisplay(tx, ty)) {
        continue;
      }

      const r = token.radius || 20;

      // Outer phosphor halo
      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = `${token.color}28`;
      ctx.fill();

      // Core token disc
      ctx.beginPath();
      ctx.arc(tx, ty, r, 0, Math.PI * 2);
      ctx.fillStyle = "#0a0c0a";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = token.color;
      ctx.stroke();

      // Center dot
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fillStyle = token.color;
      ctx.fill();

      // Label tag underneath
      ctx.font = "bold 12px monospace";
      const textWidth = ctx.measureText(token.label).width;
      const padX = 6;
      const boxW = textWidth + padX * 2;
      const boxH = 18;
      const boxX = tx - boxW / 2;
      const boxY = ty + r + 6;

      ctx.fillStyle = "rgba(10, 12, 10, 0.9)";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = token.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.fillStyle = token.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(token.label, tx, boxY + boxH / 2 + 0.5);
      ctx.restore();
    }

    // 3. Fog-of-War blocks
    for (const fog of fogBlocks) {
      if (mode === "display") {
        if (fog.is_revealed) continue;
        ctx.save();
        ctx.fillStyle = "#0a0c0a";
        ctx.fillRect(fog.x, fog.y, fog.width, fog.height);

        // Diagonal scanline hatch inside occluded block
        ctx.beginPath();
        ctx.rect(fog.x, fog.y, fog.width, fog.height);
        ctx.clip();
        ctx.strokeStyle = `rgba(${palette.primaryRgb}, 0.12)`;
        ctx.lineWidth = 1;
        for (
          let d = -fog.height;
          d < fog.width + fog.height;
          d += 18
        ) {
          ctx.beginPath();
          ctx.moveTo(fog.x + d, fog.y);
          ctx.lineTo(fog.x + d + fog.height, fog.y + fog.height);
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = `rgba(${palette.primaryRgb}, 0.38)`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(fog.x, fog.y, fog.width, fog.height);

        if (fog.width >= 90 && fog.height >= 40) {
          ctx.fillStyle = `rgba(${palette.primaryRgb}, 0.45)`;
          ctx.font = "bold 11px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(
            "SECTOR OCCLUDED",
            fog.x + fog.width / 2,
            fog.y + fog.height / 2
          );
        }
      } else {
        // Warden view: semi-transparent amber when hidden, faint dashed primary when revealed
        ctx.save();
        if (!fog.is_revealed) {
          ctx.fillStyle = "rgba(255, 176, 0, 0.22)";
          ctx.fillRect(fog.x, fog.y, fog.width, fog.height);
          ctx.strokeStyle = "rgba(255, 176, 0, 0.85)";
          ctx.lineWidth = 2;
          ctx.strokeRect(fog.x, fog.y, fog.width, fog.height);

          if (fog.width >= 70 && fog.height >= 28) {
            ctx.fillStyle = "#ffb000";
            ctx.font = "bold 11px monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
              "FOG (CLICK TO REVEAL)",
              fog.x + fog.width / 2,
              fog.y + fog.height / 2
            );
          }
        } else {
          ctx.setLineDash([6, 6]);
          ctx.strokeStyle = `rgba(${palette.primaryRgb}, 0.45)`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(fog.x, fog.y, fog.width, fog.height);
        }
        ctx.restore();
      }
    }

    // 4. Active Fog-of-War draw preview (Warden)
    if (drawingRect) {
      const rx = Math.min(drawingRect.startX, drawingRect.currX);
      const ry = Math.min(drawingRect.startY, drawingRect.currY);
      const rw = Math.abs(drawingRect.currX - drawingRect.startX);
      const rh = Math.abs(drawingRect.currY - drawingRect.startY);

      ctx.save();
      ctx.fillStyle = "rgba(255, 176, 0, 0.28)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#ffb000";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    ctx.restore();
  }, [
    canvasSize,
    pan,
    zoom,
    loadedImg,
    imgError,
    tokens,
    fogBlocks,
    mode,
    draggingToken,
    drawingRect,
    palette,
  ]);

  // Attach native non-passive wheel listener so zooming over the canvas NEVER scrolls the page
  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  useEffect(() => {
    zoomRef.current = zoom;
    panRef.current = pan;
  }, [zoom, pan]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const currZoom = zoomRef.current;
      const currPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.max(0.35, Math.min(3.0, currZoom * factor));
      const scaleRatio = nextZoom / currZoom;

      setZoom(nextZoom);
      setPan({
        x: mouseX - (mouseX - currPan.x) * scaleRatio,
        y: mouseY - (mouseY - currPan.y) * scaleRatio,
      });
    };

    canvas.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onNativeWheel);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = screenToMap(e.clientX, e.clientY);

    if (mode === "warden") {
      if (tool === "DRAW_FOG") {
        setDrawingRect({
          startX: pt.x,
          startY: pt.y,
          currX: pt.x,
          currY: pt.y,
        });
        return;
      }

      if (tool === "DELETE_FOG") {
        const hitFog = [...fogBlocks]
          .reverse()
          .find(
            (f) =>
              pt.x >= f.x &&
              pt.x <= f.x + f.width &&
              pt.y >= f.y &&
              pt.y <= f.y + f.height
          );
        if (hitFog) {
          onDeleteFogBlock?.(hitFog.id);
        }
        return;
      }

      // tool === "MOVE": Check token hit first
      const hitToken = [...tokens].reverse().find((t) => {
        const dist = Math.hypot(pt.x - t.x, pt.y - t.y);
        return dist <= (t.radius || 20) + 8;
      });
      if (hitToken) {
        setDraggingToken({ id: hitToken.id, x: hitToken.x, y: hitToken.y });
        return;
      }
    }

    // Start pan (and track whether it was a click for toggling fog in MOVE mode)
    panStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingToken) {
      const pt = screenToMap(e.clientX, e.clientY);
      setDraggingToken({
        id: draggingToken.id,
        x: Math.max(0, Math.min(MAP_WIDTH, pt.x)),
        y: Math.max(0, Math.min(MAP_HEIGHT, pt.y)),
      });
      return;
    }

    if (drawingRect) {
      const pt = screenToMap(e.clientX, e.clientY);
      setDrawingRect({
        ...drawingRect,
        currX: Math.max(0, Math.min(MAP_WIDTH, pt.x)),
        currY: Math.max(0, Math.min(MAP_HEIGHT, pt.y)),
      });
      return;
    }

    if (panStartRef.current) {
      const dx = e.clientX - panStartRef.current.clientX;
      const dy = e.clientY - panStartRef.current.clientY;
      if (Math.hypot(dx, dy) > 4) {
        panStartRef.current.moved = true;
      }
      setPan({
        x: panStartRef.current.panX + dx,
        y: panStartRef.current.panY + dy,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingToken) {
      onMoveToken?.(draggingToken.id, draggingToken.x, draggingToken.y);
      setDraggingToken(null);
      return;
    }

    if (drawingRect) {
      const x = Math.min(drawingRect.startX, drawingRect.currX);
      const y = Math.min(drawingRect.startY, drawingRect.currY);
      const width = Math.abs(drawingRect.currX - drawingRect.startX);
      const height = Math.abs(drawingRect.currY - drawingRect.startY);
      setDrawingRect(null);
      if (width >= 16 && height >= 16) {
        onAddFogBlock?.({ x, y, width, height });
      }
      return;
    }

    // Click (without dragging) on a fog block in Warden MOVE mode toggles reveal
    if (
      panStartRef.current &&
      !panStartRef.current.moved &&
      mode === "warden" &&
      tool === "MOVE"
    ) {
      const pt = screenToMap(e.clientX, e.clientY);
      const hitFog = [...fogBlocks]
        .reverse()
        .find(
          (f) =>
            pt.x >= f.x &&
            pt.x <= f.x + f.width &&
            pt.y >= f.y &&
            pt.y <= f.y + f.height
        );
      if (hitFog) {
        onToggleFogBlock?.(hitFog.id, !hitFog.is_revealed);
      }
    }

    panStartRef.current = null;
  };

  const zoomBy = (factor: number) => {
    const cx = canvasSize.width / 2;
    const cy = canvasSize.height / 2;
    const nextZoom = Math.max(0.35, Math.min(3.0, zoom * factor));
    const ratio = nextZoom / zoom;
    setZoom(nextZoom);
    setPan({
      x: cx - (cx - pan.x) * ratio,
      y: cy - (cy - pan.y) * ratio,
    });
  };

  const cursorClass =
    mode === "warden" && tool === "DRAW_FOG"
      ? "cursor-crosshair"
      : mode === "warden" && tool === "DELETE_FOG"
        ? "cursor-pointer"
        : draggingToken
          ? "cursor-grabbing"
          : "cursor-grab";

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-[#080a08] select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          setDraggingToken(null);
          setDrawingRect(null);
          panStartRef.current = null;
        }}
        className={`block w-full h-full touch-none ${cursorClass}`}
      />

      {/* Zoom Controls */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 border border-crt-primary/35 bg-crt-surface/90 p-1">
        <button
          type="button"
          onClick={() => zoomBy(1.2)}
          aria-label="Zoom in"
          className="crt-btn p-1.5 text-crt-primary hover:bg-crt-primary/15"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 text-[10px] tabular-nums text-crt-primary/80">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(0.84)}
          aria-label="Zoom out"
          className="crt-btn p-1.5 text-crt-primary hover:bg-crt-primary/15"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => resetView()}
          aria-label="Fit deck plan to screen"
          title="Fit deck plan"
          className="crt-btn p-1.5 border-l border-crt-primary/25 text-crt-primary hover:bg-crt-primary/15"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {imgError && mapUrl && (
        <div className="absolute top-3 left-3 z-10 border border-[#ffb000]/70 bg-crt-surface/90 px-2.5 py-1 text-[10px] uppercase text-[#ffb000]">
          MAP IMAGE FAILED TO LOAD // SHOWING DEFAULT DECK SCHEMATIC
        </div>
      )}
    </div>
  );
}
