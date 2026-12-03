"use client";

import { useRef, useState } from "react";
import {
  Check,
  Download,
  FileText,
  Heart,
  Image as ImageIcon,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Send,
  Skull,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { uploadMainframeImage } from "@/lib/storage-upload";
import { normalizeTheme } from "@/lib/themes";
import type {
  CrewMember,
  CrewStatus,
  HandoutCategory,
  HandoutRow,
  NpcEntityType,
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
    entity_type?: NpcEntityType;
    role: string;
    location: string;
    status?: CrewStatus;
    hp?: number;
    max_hp?: number;
    public_notes?: string;
    secret_notes?: string;
    token_color?: string;
  }) => Promise<void>;
  onUpdateNpc: (
    npcId: string,
    patch: Partial<
      Pick<
        NpcRow,
        | "name"
        | "entity_type"
        | "role"
        | "location"
        | "status"
        | "hp"
        | "max_hp"
        | "public_notes"
        | "secret_notes"
        | "token_color"
      >
    >
  ) => Promise<void>;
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
  onUpdateNpc,
  onUpdateNpcStatus,
  onDeleteNpc,
  onSpawnNpcToken,
  onAddHandout,
  onDeleteHandout,
  onDropHandout,
  onImportPrepPack,
  onImportScenarioPrompt,
}: WardenPrepPanelProps) {
  // NPC / Monster form state
  const [npcType, setNpcType] = useState<NpcEntityType>("NPC");
  const [npcName, setNpcName] = useState("");
  const [npcRole, setNpcRole] = useState("");
  const [npcLocation, setNpcLocation] = useState("");
  const [npcMaxHp, setNpcMaxHp] = useState("10");
  const [npcPublicNotes, setNpcPublicNotes] = useState("");
  const [npcSecretNotes, setNpcSecretNotes] = useState("");
  const [npcColor, setNpcColor] = useState("#ffb000");

  // Inline NPC / Monster notes editing state
  const [editingNpcId, setEditingNpcId] = useState<string | null>(null);
  const [editLocation, setEditLocation] = useState("");
  const [editPublicNotes, setEditPublicNotes] = useState("");
  const [editSecretNotes, setEditSecretNotes] = useState("");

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
    const parsedMaxHp = Math.max(1, parseInt(npcMaxHp, 10) || 10);
    await onAddNpc({
      name: npcName,
      entity_type: npcType,
      role: npcRole || (npcType === "MONSTER" ? "HOSTILE" : "CREW"),
      location: npcLocation || "UNKNOWN",
      hp: parsedMaxHp,
      max_hp: parsedMaxHp,
      public_notes: npcPublicNotes,
      secret_notes: npcSecretNotes,
      token_color: npcColor,
    });
    setNpcName("");
    setNpcRole("");
    setNpcLocation("");
    setNpcMaxHp(npcType === "MONSTER" ? "30" : "10");
    setNpcPublicNotes("");
    setNpcSecretNotes("");
  };

  const handleStartEditNpc = (npc: NpcRow) => {
    setEditingNpcId(npc.id);
    setEditLocation(npc.location);
    setEditPublicNotes(npc.public_notes);
    setEditSecretNotes(npc.secret_notes);
  };

  const handleSaveEditNpc = async (npcId: string) => {
    await onUpdateNpc(npcId, {
      location: editLocation || "UNKNOWN",
      public_notes: editPublicNotes.trim(),
      secret_notes: editSecretNotes.trim(),
    });
    setEditingNpcId(null);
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
        entity_type: n.entity_type ?? "NPC",
        role: n.role,
        location: n.location,
        status: n.status,
        hp: n.hp ?? 10,
        max_hp: n.max_hp ?? 10,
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
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[10px] font-bold tracking-widest uppercase text-crt-primary/80 flex items-center gap-1.5">
                {npcType === "MONSTER" ? (
                  <Skull className="w-3.5 h-3.5 text-[#ff3333]" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                PRELOAD NPC / MONSTER (GM + AI CONTEXT)
              </div>
              <div className="flex items-center gap-1">
                {(["NPC", "MONSTER"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setNpcType(kind);
                      if (kind === "MONSTER") {
                        setNpcColor("#ff3333");
                        if (npcMaxHp === "10") setNpcMaxHp("30");
                      } else {
                        setNpcColor("#ffb000");
                        if (npcMaxHp === "30") setNpcMaxHp("10");
                      }
                    }}
                    className={`crt-btn px-2 py-0.5 text-[9px] font-bold tracking-wider uppercase border ${
                      npcType === kind
                        ? kind === "MONSTER"
                          ? "border-[#ff3333] bg-[#ff3333]/18 text-[#ff3333]"
                          : "border-crt-primary bg-crt-primary/18 text-crt-primary"
                        : "border-crt-primary/25 text-crt-primary/55"
                    }`}
                  >
                    {kind}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                required
                value={npcName}
                onChange={(e) => setNpcName(e.target.value)}
                placeholder={
                  npcType === "MONSTER"
                    ? "NAME (E.G. CARCINOID)"
                    : "NPC NAME (E.G. DR. CHEN)"
                }
                className="sm:col-span-4 min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
              <input
                type="text"
                value={npcRole}
                onChange={(e) => setNpcRole(e.target.value)}
                placeholder={
                  npcType === "MONSTER"
                    ? "CLASS (E.G. APEX)"
                    : "ROLE (E.G. CHIEF MED)"
                }
                className="sm:col-span-3 min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
              <input
                type="text"
                value={npcLocation}
                onChange={(e) => setNpcLocation(e.target.value)}
                placeholder="LOCATION"
                className="sm:col-span-3 min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary uppercase placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
              />
              <input
                type="number"
                min={1}
                max={999}
                value={npcMaxHp}
                onChange={(e) => setNpcMaxHp(e.target.value)}
                title="Max HP"
                aria-label="Max HP"
                placeholder="HP"
                className="sm:col-span-2 min-h-[34px] border border-crt-primary/35 bg-crt-surface px-2 text-xs text-crt-primary tabular-nums placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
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
                ADD {npcType}
              </button>
            </div>
          </form>

          {/* NPC & Monster List */}
          <div className="space-y-2 max-h-[30rem] overflow-y-auto pr-1">
            {npcs.length === 0 ? (
              <div className="border border-crt-primary/20 bg-crt-bg p-4 text-center text-[11px] text-crt-primary/50 uppercase">
                NO NPCS OR MONSTERS PRELOADED YET
              </div>
            ) : (
              npcs.map((npc) => {
                const isMonster = npc.entity_type === "MONSTER";
                const hp = npc.hp ?? 10;
                const maxHp = Math.max(1, npc.max_hp ?? 10);
                const hpPct = Math.min(100, Math.max(0, Math.round((hp / maxHp) * 100)));
                const isEditing = editingNpcId === npc.id;

                return (
                  <div
                    key={npc.id}
                    className={`border bg-crt-bg p-2.5 space-y-2 ${
                      isMonster
                        ? "border-[#ff3333]/40"
                        : "border-crt-primary/25"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="w-2.5 h-2.5 shrink-0"
                            style={{ backgroundColor: npc.token_color }}
                          />
                          <span
                            className={`px-1 py-0.25 text-[8px] font-bold uppercase border shrink-0 ${
                              isMonster
                                ? "border-[#ff3333]/70 bg-[#ff3333]/16 text-[#ff3333]"
                                : "border-crt-primary/40 bg-crt-primary/10 text-crt-primary/80"
                            }`}
                          >
                            {isMonster ? "MONSTER" : "NPC"}
                          </span>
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
                          onClick={() =>
                            isEditing
                              ? setEditingNpcId(null)
                              : handleStartEditNpc(npc)
                          }
                          title="Edit notes"
                          className={`crt-btn px-1.5 py-1 border text-[10px] font-bold tracking-wider uppercase inline-flex items-center gap-1 ${
                            isEditing
                              ? "border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000]"
                              : "border-crt-primary/35 text-crt-primary/75 hover:border-crt-primary"
                          }`}
                        >
                          <Pencil className="w-3 h-3" />
                          NOTES
                        </button>
                        <button
                          type="button"
                          onClick={() => void onSpawnNpcToken(npc)}
                          title="Spawn as a token on the Deck Map"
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

                    {/* Health Tracker */}
                    <div className="border border-crt-primary/20 bg-crt-surface/60 px-2 py-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase">
                          <Heart className="w-3 h-3 text-[#ff3333]" />
                          <span className="text-crt-primary/70">HP</span>
                          <span className="tabular-nums text-xs">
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
                            <span className="text-crt-primary/45"> / </span>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={maxHp}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!Number.isNaN(val) && val >= 1) {
                                  void onUpdateNpc(npc.id, { max_hp: val });
                                }
                              }}
                              aria-label={`Max HP for ${npc.name}`}
                              className="w-10 bg-transparent text-crt-primary/85 focus:text-crt-primary focus:outline-none border-b border-crt-primary/25 focus:border-crt-primary"
                            />
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateNpc(npc.id, {
                                hp: Math.max(0, hp - 5),
                              })
                            }
                            className="crt-btn px-1.5 py-0.5 border border-crt-primary/25 text-[9px] font-bold hover:border-[#ff3333]/70 hover:text-[#ff3333]"
                          >
                            -5
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateNpc(npc.id, {
                                hp: Math.max(0, hp - 1),
                              })
                            }
                            aria-label={`Decrease HP for ${npc.name}`}
                            className="crt-btn px-1.5 py-0.5 border border-crt-primary/25 text-[9px] font-bold hover:border-[#ff3333]/70 hover:text-[#ff3333] inline-flex items-center"
                          >
                            <Minus className="w-2.5 h-2.5" />1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateNpc(npc.id, {
                                hp: Math.min(maxHp, hp + 1),
                              })
                            }
                            aria-label={`Increase HP for ${npc.name}`}
                            className="crt-btn px-1.5 py-0.5 border border-crt-primary/25 text-[9px] font-bold hover:border-crt-primary hover:text-crt-primary inline-flex items-center"
                          >
                            <Plus className="w-2.5 h-2.5" />1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateNpc(npc.id, {
                                hp: Math.min(maxHp, hp + 5),
                              })
                            }
                            className="crt-btn px-1.5 py-0.5 border border-crt-primary/25 text-[9px] font-bold hover:border-crt-primary hover:text-crt-primary"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                      <div className="h-1 w-full bg-crt-bg overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            hp <= 0
                              ? "bg-[#ff3333]"
                              : hp <= Math.ceil(maxHp * 0.35)
                                ? "bg-[#ffb000]"
                                : isMonster
                                  ? "bg-[#ff3333]/85"
                                  : "bg-crt-primary"
                          }`}
                          style={{ width: `${hpPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Inline Notes Editor or Read-Only Notes */}
                    {isEditing ? (
                      <div className="space-y-2 border-t border-crt-primary/20 pt-2">
                        <input
                          type="text"
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          placeholder="LOCATION"
                          className="w-full min-h-[30px] border border-crt-primary/35 bg-crt-surface px-2 text-[11px] text-crt-primary uppercase focus:border-crt-primary focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={editPublicNotes}
                          onChange={(e) => setEditPublicNotes(e.target.value)}
                          placeholder="Public manifest notes (mainframe can share)..."
                          className="w-full border border-crt-primary/30 bg-crt-surface p-1.5 text-[11px] text-crt-primary placeholder:text-crt-primary/35 focus:border-crt-primary focus:outline-none resize-y"
                        />
                        <textarea
                          rows={2}
                          value={editSecretNotes}
                          onChange={(e) => setEditSecretNotes(e.target.value)}
                          placeholder="Secret GM notes (stats, attacks, hidden agenda, weaknesses)..."
                          className="w-full border border-[#ffb000]/45 bg-crt-surface p-1.5 text-[11px] text-[#ffb000] placeholder:text-[#ffb000]/35 focus:border-[#ffb000] focus:outline-none resize-y"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingNpcId(null)}
                            className="crt-btn px-2 py-1 border border-crt-primary/30 text-[10px] font-bold uppercase text-crt-primary/70 inline-flex items-center gap-1"
                          >
                            <X className="w-3 h-3" />
                            CANCEL
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEditNpc(npc.id)}
                            className="crt-btn px-2.5 py-1 border border-crt-primary bg-crt-primary/18 text-[10px] font-bold uppercase text-crt-primary inline-flex items-center gap-1 hover:bg-crt-primary/28"
                          >
                            <Check className="w-3 h-3" />
                            SAVE NOTES
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {npc.public_notes && (
                          <p className="text-[11px] text-crt-primary/80 whitespace-pre-wrap">
                            {npc.public_notes}
                          </p>
                        )}
                        {npc.secret_notes && (
                          <p className="text-[11px] text-[#ffb000]/90 border-l-2 border-[#ffb000]/60 pl-2 whitespace-pre-wrap">
                            SECRET: {npc.secret_notes}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })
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
