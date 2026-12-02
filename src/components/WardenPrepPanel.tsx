"use client";

import { useRef, useState } from "react";
import {
  Download,
  FileText,
  Image as ImageIcon,
  MapPin,
  Plus,
  Send,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { uploadMainframeImage } from "@/lib/storage-upload";
import { normalizeTheme } from "@/lib/themes";
import type {
  CrewMember,
  CrewStatus,
  HandoutCategory,
  HandoutRow,
  NpcRow,
  PrepPackJson,
  RoomRow,
} from "@/types/mainframe";

const HANDOUT_CATEGORIES: HandoutCategory[] = [
  "HANDOUT",
  "LOG",
  "DOSSIER",
  "SCHEMATIC",
];

const NPC_COLORS = ["#ffb000", "#33ff66", "#ff3333", "#38bdf8", "#e5e7eb"];

interface WardenPrepPanelProps {
  roomId: string;
  room: RoomRow | null;
  scenarioPrompt: string;
  crew: CrewMember[];
  npcs: NpcRow[];
  handouts: HandoutRow[];
  onAddNpc: (input: {
    name: string;
    role: string;
    location: string;
    status?: CrewStatus;
    public_notes?: string;
    secret_notes?: string;
    token_color?: string;
  }) => Promise<void>;
  onUpdateNpcStatus: (npcId: string, status: CrewStatus) => Promise<void>;
  onDeleteNpc: (npcId: string) => Promise<void>;
  onSpawnNpcToken: (npc: NpcRow) => Promise<void>;
  onAddHandout: (input: {
    title: string;
    body: string;
    image_url?: string | null;
    category?: HandoutCategory;
  }) => Promise<void>;
  onDeleteHandout: (handoutId: string) => Promise<void>;
  onDropHandout: (
    handout: HandoutRow,
    targetCrewId: string | null
  ) => Promise<void>;
  onImportPrepPack: (pack: PrepPackJson) => Promise<void>;
  onImportScenarioPrompt: (prompt: string) => void;
}

export function WardenPrepPanel({
  roomId,
  room,
  scenarioPrompt,
  crew,
  npcs,
  handouts,
  onAddNpc,
  onUpdateNpcStatus,
  onDeleteNpc,
  onSpawnNpcToken,
  onAddHandout,
  onDeleteHandout,
  onDropHandout,
  onImportPrepPack,
  onImportScenarioPrompt,
}: WardenPrepPanelProps) {
  // NPC form state
  const [npcName, setNpcName] = useState("");
  const [npcRole, setNpcRole] = useState("");
  const [npcLocation, setNpcLocation] = useState("");
  const [npcPublicNotes, setNpcPublicNotes] = useState("");
  const [npcSecretNotes, setNpcSecretNotes] = useState("");
  const [npcColor, setNpcColor] = useState("#ffb000");

  // Handout form state
  const [handoutCategory, setHandoutCategory] =
    useState<HandoutCategory>("HANDOUT");
  const [handoutTitle, setHandoutTitle] = useState("");
  const [handoutBody, setHandoutBody] = useState("");
  const [handoutImageUrl, setHandoutImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dropTargets, setDropTargets] = useState<Record<string, string>>({});
  const [importStatus, setImportStatus] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const packInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddNpc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!npcName.trim()) return;
    await onAddNpc({
      name: npcName,
      role: npcRole || "CREW",
      location: npcLocation || "UNKNOWN",
      public_notes: npcPublicNotes,
      secret_notes: npcSecretNotes,
      token_color: npcColor,
    });
    setNpcName("");
    setNpcRole("");
    setNpcLocation("");
    setNpcPublicNotes("");
    setNpcSecretNotes("");
  };

  const handleUploadHandoutFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    setUploadingImage(true);
    const { url, error } = await uploadMainframeImage(roomId, "handouts", file);
    setUploadingImage(false);
    if (error || !url) {
      setUploadError(error ?? "Upload failed.");
      return;
    }
    setHandoutImageUrl(url);
  };

  const handleAddHandout = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!handoutTitle.trim() || (!handoutBody.trim() && !handoutImageUrl.trim())) {
      return;
    }
    if (handoutImageUrl.trim().toLowerCase().startsWith("data:")) {
      setUploadError("Base64 URLs are not allowed. Upload a file or paste an https:// URL.");
      return;
    }
    await onAddHandout({
      title: handoutTitle,
      body: handoutBody,
      image_url: handoutImageUrl.trim() || null,
      category: handoutCategory,
    });
    setHandoutTitle("");
    setHandoutBody("");
    setHandoutImageUrl("");
  };

  const handleExportPack = () => {
    const pack: PrepPackJson = {
      version: 1,
      ship_name: room?.ship_name,
      theme: normalizeTheme(room?.theme),
      active_map_url: room?.active_map_url ?? null,
      scenario_prompt: scenarioPrompt,
      npcs: npcs.map((n) => ({
        name: n.name,
        role: n.role,
        location: n.location,
        status: n.status,
        public_notes: n.public_notes,
        secret_notes: n.secret_notes,
        token_color: n.token_color,
      })),
      handouts: handouts.map((h) => ({
        title: h.title,
        body: h.body,
        image_url: h.image_url,
        category: h.category,
      })),
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mothership-prep-${roomId.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPackFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportStatus(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as PrepPackJson;
      if (!parsed || parsed.version !== 1) {
        setImportStatus("Invalid prep pack format (expected version: 1).");
        return;
      }
      if (parsed.scenario_prompt?.trim()) {
        onImportScenarioPrompt(parsed.scenario_prompt);
      }
      await onImportPrepPack(parsed);
      setImportStatus(
        `IMPORTED ${parsed.npcs?.length ?? 0} NPCS & ${parsed.handouts?.length ?? 0} HANDOUTS.`
      );
    } catch {
      setImportStatus("Could not parse JSON prep pack file.");
    }
  };

  return (
    <section className="crt-panel p-3 space-y-4">
      {/* Header + Export/Import Prep Pack */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-crt-primary/25 pb-2.5">
        <div>
          <h2 className="text-xs font-bold tracking-[0.18em] uppercase flex items-center gap-2">
            <FileText className="w-3.5 h-3.5" />
            SESSION PREP, NPCS &amp; HANDOUT QUEUE
          </h2>
          <p className="text-[10px] tracking-wider uppercase text-crt-primary/60 mt-0.5">
            PRELOADED NPCS AUTO-INJECT INTO AI MAINFRAME CONTEXT // HANDOUTS STAY HIDDEN UNTIL DROPPED
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            ref={packInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportPackFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => packInputRef.current?.click()}
            className="crt-btn min-h-[32px] px-2.5 border border-[#ffb000]/65 bg-[#ffb000]/12 text-[#ffb000] text-[10px] font-bold tracking-wider uppercase hover:bg-[#ffb000]/22 inline-flex items-center gap-1.5"
          >
            <Upload className="w-3 h-3" />
            IMPORT PREP (.JSON)
          </button>
          <button
            type="button"
            onClick={handleExportPack}
            className="crt-btn min-h-[32px] px-2.5 border border-crt-primary/50 bg-crt-primary/10 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/20 inline-flex items-center gap-1.5"
          >
            <Download className="w-3 h-3" />
            EXPORT PREP (.JSON)
          </button>
        </div>
      </div>

      {importStatus && (
        <div className="crt-panel-amber px-3 py-1.5 text-[11px] font-bold text-[#ffb000] uppercase flex items-center justify-between">
          <span>{importStatus}</span>
          <button
            type="button"
            onClick={() => setImportStatus(null)}
            className="underline text-[10px]"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* 2-Column Split: NPCs (Left) | Handout Staging & Drop Queue (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT (6 cols): Preloaded NPCs */}
        <div className="lg:col-span-6 space-y-3">
          <form
            onSubmit={handleAddNpc}
            className="border border-crt-primary/25 bg-crt-bg p-3 space-y-2.5"
          >
            <div className="text-[10px] font-bold tracking-widest uppercase text-crt-primary/80 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              PRELOAD NPC (GM + AI CONTEXT)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={npcName}
                onChange={(e) => setNpcName(e.target.value)}
                placeholder="NPC NAME (E.G. DR. CHEN)"
                className="min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
              <input
                type="text"
                value={npcRole}
                onChange={(e) => setNpcRole(e.target.value)}
                placeholder="ROLE (E.G. CHIEF MED)"
                className="min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
              <input
                type="text"
                value={npcLocation}
                onChange={(e) => setNpcLocation(e.target.value)}
                placeholder="LOCATION (E.G. MEDBAY)"
                className="min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <textarea
                rows={2}
                value={npcPublicNotes}
                onChange={(e) => setNpcPublicNotes(e.target.value)}
                placeholder="Public manifest notes (mainframe can share)..."
                className="border border-crt-primary/30 bg-crt-surface p-2 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none resize-y"
              />
              <textarea
                rows={2}
                value={npcSecretNotes}
                onChange={(e) => setNpcSecretNotes(e.target.value)}
                placeholder="Secret GM notes (infected, corporate spy, hidden agenda)..."
                className="border border-[#ffb000]/40 bg-crt-surface p-2 text-xs text-[#ffb000] placeholder:text-[#ffb000]/35 focus:border-[#ffb000] focus:outline-none resize-y"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase text-crt-primary/60 mr-1">
                  TOKEN:
                </span>
                {NPC_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNpcColor(hex)}
                    className={`w-5 h-5 border-2 ${
                      npcColor === hex ? "border-white scale-110" : "border-transparent opacity-70"
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`NPC token color ${hex}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                disabled={!npcName.trim()}
                className="crt-btn min-h-[34px] px-3 border border-crt-primary bg-crt-primary/15 text-[11px] font-bold tracking-wider uppercase hover:bg-crt-primary/25 disabled:opacity-35 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                ADD NPC
              </button>
            </div>
          </form>

          {/* NPC List */}
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {npcs.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-4 text-center text-[11px] text-crt-primary/50 uppercase">
                NO NPCS PRELOADED YET
              </div>
            ) : (
              npcs.map((npc) => (
                <div
                  key={npc.id}
                  className="border border-crt-primary/25 bg-crt-bg p-2.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 shrink-0"
                          style={{ backgroundColor: npc.token_color }}
                        />
                        <span className="text-xs font-bold uppercase truncate">
                          {npc.name}
                        </span>
                        <span className="text-[10px] text-crt-primary/60 uppercase">
                          // {npc.role}
                        </span>
                      </div>
                      <div className="text-[10px] text-crt-primary/65 uppercase flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {npc.location}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={npc.status}
                        onChange={(e) =>
                          void onUpdateNpcStatus(
                            npc.id,
                            e.target.value as CrewStatus
                          )
                        }
                        aria-label={`Status for ${npc.name}`}
                        className="border border-crt-primary/35 bg-crt-surface px-1.5 py-0.5 text-[10px] font-bold uppercase text-crt-primary"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="COMPROMISED">COMPROMISED</option>
                        <option value="MIA">MIA</option>
                        <option value="KIA">KIA</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void onSpawnNpcToken(npc)}
                        title="Spawn this NPC as a token on the Deck Map"
                        className="crt-btn px-2 py-1 border border-crt-primary/55 bg-crt-primary/12 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/22"
                      >
                        +TOKEN
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteNpc(npc.id)}
                        aria-label={`Delete ${npc.name}`}
                        className="p-1 text-crt-primary/50 hover:text-[#ff3333]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {npc.public_notes && (
                    <p className="text-[11px] text-crt-primary/80">
                      {npc.public_notes}
                    </p>
                  )}
                  {npc.secret_notes && (
                    <p className="text-[11px] text-[#ffb000]/90 border-l-2 border-[#ffb000]/60 pl-2">
                      SECRET: {npc.secret_notes}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT (6 cols): Preloaded Handouts Queue + Direct File Upload */}
        <div className="lg:col-span-6 space-y-3">
          <form
            onSubmit={handleAddHandout}
            className="border border-crt-primary/25 bg-crt-bg p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold tracking-widest uppercase text-crt-primary/80 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                STAGE HANDOUT (UPLOAD IMAGE OR TEXT)
              </span>
              <div className="flex gap-1">
                {HANDOUT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setHandoutCategory(cat)}
                    className={`crt-btn px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase border ${
                      handoutCategory === cat
                        ? "border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000]"
                        : "border-crt-primary/25 text-crt-primary/55"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              required
              value={handoutTitle}
              onChange={(e) => setHandoutTitle(e.target.value)}
              placeholder="HANDOUT TITLE (E.G. AUTOPSY REPORT // POD 09)"
              className="w-full min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2.5 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
            />

            <textarea
              rows={3}
              value={handoutBody}
              onChange={(e) => setHandoutBody(e.target.value)}
              placeholder="Handout text, terminal log, or caption (optional if attaching an image)..."
              className="w-full border border-crt-primary/35 bg-crt-surface p-2 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none resize-y"
            />

            {/* Direct File Upload (Priority) + URL fallback */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleUploadHandoutFile}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="crt-btn min-h-[36px] px-3 border border-crt-primary bg-crt-primary/15 text-[11px] font-bold tracking-wider uppercase hover:bg-crt-primary/25 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImage ? "UPLOADING..." : "UPLOAD IMAGE FILE"}
                </button>
                <input
                  type="url"
                  value={handoutImageUrl}
                  onChange={(e) => setHandoutImageUrl(e.target.value)}
                  placeholder="...or paste https:// image URL"
                  className="flex-1 min-w-[160px] min-h-[36px] border border-crt-primary/30 bg-crt-surface px-2 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
                />
              </div>

              {uploadError && (
                <div className="text-[11px] text-[#ff3333]">{uploadError}</div>
              )}

              {handoutImageUrl && (
                <div className="flex items-center gap-2 border border-crt-primary/30 bg-crt-surface p-1.5">
                  <img
                    src={handoutImageUrl}
                    alt="Handout preview"
                    className="h-12 w-16 object-cover border border-crt-primary/40"
                  />
                  <span className="text-[10px] text-crt-primary/70 truncate flex-1">
                    IMAGE ATTACHED
                  </span>
                  <button
                    type="button"
                    onClick={() => setHandoutImageUrl("")}
                    className="text-[10px] uppercase text-[#ff3333] px-1.5 hover:underline"
                  >
                    REMOVE
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  uploadingImage ||
                  !handoutTitle.trim() ||
                  (!handoutBody.trim() && !handoutImageUrl.trim())
                }
                className="crt-btn min-h-[36px] px-4 border border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000] text-[11px] font-bold tracking-wider uppercase hover:bg-[#ffb000]/26 disabled:opacity-35 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                STAGE HANDOUT
              </button>
            </div>
          </form>

          {/* Staged Handouts List with 1-Click Drop */}
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {handouts.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-4 text-center text-[11px] text-crt-primary/50 uppercase">
                NO HANDOUTS STAGED YET
              </div>
            ) : (
              handouts.map((h) => {
                const selectedTarget = dropTargets[h.id] ?? "ALL";
                return (
                  <div
                    key={h.id}
                    className="border border-crt-primary/25 bg-crt-bg p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {h.image_url && (
                          <img
                            src={h.image_url}
                            alt={h.title}
                            className="w-14 h-14 object-cover border border-crt-primary/35 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase border border-[#ffb000]/60 bg-[#ffb000]/12 text-[#ffb000]">
                              {h.category}
                            </span>
                            {h.is_dropped && (
                              <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase border border-crt-primary/50 bg-crt-primary/12 text-crt-primary">
                                DROPPED
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold uppercase mt-1 truncate">
                            {h.title}
                          </div>
                          {h.body && (
                            <p className="text-[11px] text-crt-primary/70 line-clamp-2 mt-0.5">
                              {h.body}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onDeleteHandout(h.id)}
                        aria-label={`Delete handout ${h.title}`}
                        className="p-1 text-crt-primary/50 hover:text-[#ff3333] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-crt-primary/15">
                      <select
                        value={selectedTarget}
                        onChange={(e) =>
                          setDropTargets((prev) => ({
                            ...prev,
                            [h.id]: e.target.value,
                          }))
                        }
                        aria-label={`Drop target for ${h.title}`}
                        className="flex-1 min-h-[32px] border border-crt-primary/35 bg-crt-surface px-2 text-[10px] uppercase text-crt-primary"
                      >
                        <option value="ALL">ALL CREW (TERMINAL)</option>
                        {crew.map((c) => (
                          <option key={c.id} value={c.id}>
                            PRIVATE: {c.char_name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void onDropHandout(
                            h,
                            selectedTarget === "ALL" ? null : selectedTarget
                          )
                        }
                        className="crt-btn min-h-[32px] px-3 border border-[#ffb000] bg-[#ffb000]/16 text-[#ffb000] text-[10px] font-bold tracking-wider uppercase hover:bg-[#ffb000]/26 inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        DROP NOW
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
