"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { generateRoomCode, normalizeRoomCode } from "@/lib/session-storage";
import {
  applyDocumentTheme,
  normalizeTheme,
  type CrtTheme,
} from "@/lib/themes";
import type {
  AlertStatus,
  CrewMember,
  CrewStatus,
  FogBlockRow,
  RoomRow,
  TerminalQuery,
  TokenRow,
  Transmission,
  TransmissionCategory,
} from "@/types/mainframe";

export type ConnectionState =
  | "IDLE"
  | "CONNECTING"
  | "LIVE"
  | "RECONNECTING"
  | "ERROR";

export function formatTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "--:--";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export async function createRoom(input: {
  shipName: string;
  wardenPasscode: string;
  theme?: CrtTheme;
}): Promise<{ room: RoomRow | null; error: string | null }> {
  if (!isSupabaseConfigured) {
    return {
      room: null,
      error: "Supabase is not configured. Check .env.local.",
    };
  }
  const supabase = getSupabaseClient();
  const ship_name = input.shipName.trim().toUpperCase();
  const warden_passcode = input.wardenPasscode.trim();
  const theme = normalizeTheme(input.theme);
  if (!ship_name || !warden_passcode) {
    return { room: null, error: "Ship name and Warden passcode are required." };
  }

  // Retry up to 5 times in case of a 4-char room code collision
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = generateRoomCode();
    const { data, error } = await supabase
      .from("rooms")
      .insert({
        id,
        ship_name,
        warden_passcode,
        alert_status: "NORMAL",
        theme,
      })
      .select()
      .single();

    if (!error && data) {
      return { room: data as RoomRow, error: null };
    }
    if (error && error.code !== "23505") {
      return { room: null, error: error.message };
    }
  }

  return { room: null, error: "Failed to allocate unique 4-letter room code." };
}

export async function verifyWardenRoom(
  rawRoomId: string,
  passcode: string
): Promise<{ room: RoomRow | null; error: string | null }> {
  if (!isSupabaseConfigured) {
    return { room: null, error: "Supabase is not configured." };
  }
  const roomId = normalizeRoomCode(rawRoomId);
  if (roomId.length !== 4) {
    return { room: null, error: "Enter a 4-character room code." };
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (error) {
    return { room: null, error: error.message };
  }
  if (!data) {
    return { room: null, error: `ROOM ${roomId} NOT FOUND.` };
  }
  const room = data as RoomRow;
  if (room.warden_passcode !== passcode.trim()) {
    return { room: null, error: "ERR 403 // INVALID WARDEN PASSCODE." };
  }
  return { room, error: null };
}

export async function joinRoomAsCrew(input: {
  roomId: string;
  playerName: string;
  charName: string;
  roleTitle: string;
}): Promise<{ crew: CrewMember | null; room: RoomRow | null; error: string | null }> {
  if (!isSupabaseConfigured) {
    return {
      crew: null,
      room: null,
      error: "Supabase is not configured. Check .env.local.",
    };
  }
  const roomId = normalizeRoomCode(input.roomId);
  if (roomId.length !== 4) {
    return { crew: null, room: null, error: "Enter a 4-character room code." };
  }

  const player_name = input.playerName.trim();
  const char_name = input.charName.trim().toUpperCase();
  const role_title = input.roleTitle.trim().toUpperCase() || "CREW";
  if (!player_name || !char_name) {
    return {
      crew: null,
      room: null,
      error: "Player name and Character callsign are required.",
    };
  }

  const supabase = getSupabaseClient();
  const { data: roomData, error: roomErr } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (roomErr) {
    return { crew: null, room: null, error: roomErr.message };
  }
  if (!roomData) {
    return {
      crew: null,
      room: null,
      error: `ROOM ${roomId} NOT FOUND. CHECK CODE WITH WARDEN.`,
    };
  }

  const { data: crewData, error: crewErr } = await supabase
    .from("crew_members")
    .insert({
      room_id: roomId,
      player_name,
      char_name,
      role_title,
      status: "ACTIVE",
    })
    .select()
    .single();

  if (crewErr || !crewData) {
    return {
      crew: null,
      room: null,
      error: crewErr?.message ?? "Could not register crew member.",
    };
  }

  return {
    crew: crewData as CrewMember,
    room: roomData as RoomRow,
    error: null,
  };
}

export function useRoomSync(roomId: string | null) {
  const [room, setRoom] = useState<RoomRow | null>(null);
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [transmissions, setTransmissions] = useState<Transmission[]>([]);
  const [queries, setQueries] = useState<TerminalQuery[]>([]);
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [fogBlocks, setFogBlocks] = useState<FogBlockRow[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(roomId));
  const [error, setError] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    roomId ? "CONNECTING" : "IDLE"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelStatusRef = useRef<string>("CLOSED");

  // Keep document-level CRT phosphor theme synced with the active room
  useEffect(() => {
    applyDocumentTheme(normalizeTheme(room?.theme));
  }, [room?.theme]);

  const fetchRoomState = useCallback(async () => {
    if (!roomId || !isSupabaseConfigured) return;
    const supabase = getSupabaseClient();

    const [roomRes, crewRes, txRes, queryRes, tokenRes, fogRes] =
      await Promise.all([
        supabase.from("rooms").select("*").eq("id", roomId).maybeSingle(),
        supabase
          .from("crew_members")
          .select("*")
          .eq("room_id", roomId)
          .order("created_at", { ascending: true }),
        supabase
          .from("transmissions")
          .select("*")
          .eq("room_id", roomId)
          .order("created_at", { ascending: false }),
        supabase
          .from("terminal_queries")
          .select("*")
          .eq("room_id", roomId)
          .order("created_at", { ascending: true }),
        supabase.from("tokens").select("*").eq("room_id", roomId),
        supabase.from("fog_blocks").select("*").eq("room_id", roomId),
      ]);

    if (roomRes.error) {
      setError(roomRes.error.message);
      setLoading(false);
      return;
    }
    if (!roomRes.data) {
      setError(`ROOM ${roomId} NOT FOUND.`);
      setRoom(null);
      setLoading(false);
      return;
    }

    setRoom(roomRes.data as RoomRow);
    if (!crewRes.error && crewRes.data) {
      setCrew(crewRes.data as CrewMember[]);
    }
    if (!txRes.error && txRes.data) {
      setTransmissions(txRes.data as Transmission[]);
    }
    if (!queryRes.error && queryRes.data) {
      setQueries(queryRes.data as TerminalQuery[]);
    }
    if (!tokenRes.error && tokenRes.data) {
      setTokens(tokenRes.data as TokenRow[]);
    }
    if (!fogRes.error && fogRes.data) {
      setFogBlocks(fogRes.data as FogBlockRow[]);
    }
    setError(null);
    setLoading(false);
    setLastSyncedAt(new Date().toISOString());
  }, [roomId]);

  const subscribeChannel = useCallback(() => {
    if (!roomId || !isSupabaseConfigured) return;
    const supabase = getSupabaseClient();

    if (channelRef.current) {
      void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    setConnectionState("CONNECTING");

    const channel = supabase
      .channel(`room-sync-${roomId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rooms",
          filter: `id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "UPDATE" || payload.eventType === "INSERT") {
            setRoom(payload.new as RoomRow);
            setLastSyncedAt(new Date().toISOString());
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "crew_members",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as CrewMember;
            setCrew((prev) =>
              prev.some((c) => c.id === incoming.id)
                ? prev.map((c) => (c.id === incoming.id ? incoming : c))
                : [...prev, incoming]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as CrewMember;
            setCrew((prev) =>
              prev.map((c) => (c.id === updated.id ? updated : c))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setCrew((prev) => prev.filter((c) => c.id !== removed.id));
            }
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "transmissions",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as Transmission;
            setTransmissions((prev) =>
              prev.some((tx) => tx.id === incoming.id)
                ? prev.map((tx) => (tx.id === incoming.id ? incoming : tx))
                : [incoming, ...prev]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Transmission;
            setTransmissions((prev) =>
              prev.map((tx) => (tx.id === updated.id ? updated : tx))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setTransmissions((prev) =>
                prev.filter((tx) => tx.id !== removed.id)
              );
            }
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "terminal_queries",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as TerminalQuery;
            setQueries((prev) =>
              prev.some((q) => q.id === incoming.id)
                ? prev.map((q) => (q.id === incoming.id ? incoming : q))
                : [...prev, incoming]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as TerminalQuery;
            setQueries((prev) =>
              prev.map((q) => (q.id === updated.id ? updated : q))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setQueries((prev) => prev.filter((q) => q.id !== removed.id));
            }
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tokens",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as TokenRow;
            setTokens((prev) =>
              prev.some((t) => t.id === incoming.id)
                ? prev.map((t) => (t.id === incoming.id ? incoming : t))
                : [...prev, incoming]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as TokenRow;
            setTokens((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setTokens((prev) => prev.filter((t) => t.id !== removed.id));
            }
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "fog_blocks",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as FogBlockRow;
            setFogBlocks((prev) =>
              prev.some((f) => f.id === incoming.id)
                ? prev.map((f) => (f.id === incoming.id ? incoming : f))
                : [...prev, incoming]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as FogBlockRow;
            setFogBlocks((prev) =>
              prev.map((f) => (f.id === updated.id ? updated : f))
            );
          } else if (payload.eventType === "DELETE") {
            const removed = payload.old as { id?: string };
            if (removed.id) {
              setFogBlocks((prev) => prev.filter((f) => f.id !== removed.id));
            }
          }
          setLastSyncedAt(new Date().toISOString());
        }
      )
      .subscribe((status) => {
        channelStatusRef.current = status;
        if (status === "SUBSCRIBED") {
          setConnectionState("LIVE");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionState("ERROR");
        } else if (status === "CLOSED") {
          setConnectionState("RECONNECTING");
        }
      });

    channelRef.current = channel;
  }, [roomId]);

  useEffect(() => {
    if (!roomId || !isSupabaseConfigured) {
      setLoading(false);
      setConnectionState("IDLE");
      return;
    }

    setLoading(true);
    void fetchRoomState();
    subscribeChannel();

    // Strict Rule 4: Mobile Sleep Recovery via visibilitychange + online
    const handleWakeRecovery = () => {
      if (document.visibilityState === "visible") {
        setConnectionState("RECONNECTING");
        void fetchRoomState();
        if (
          !channelRef.current ||
          channelStatusRef.current !== "SUBSCRIBED"
        ) {
          subscribeChannel();
        } else {
          setConnectionState("LIVE");
        }
      }
    };

    const handleOnline = () => {
      setConnectionState("RECONNECTING");
      void fetchRoomState();
      subscribeChannel();
    };

    document.addEventListener("visibilitychange", handleWakeRecovery);
    window.addEventListener("online", handleOnline);

    return () => {
      document.removeEventListener("visibilitychange", handleWakeRecovery);
      window.removeEventListener("online", handleOnline);
      if (channelRef.current) {
        const supabase = getSupabaseClient();
        void supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [roomId, fetchRoomState, subscribeChannel]);

  const setAlertStatus = useCallback(
    async (alert_status: AlertStatus) => {
      if (!roomId) return;
      // Optimistic local update
      setRoom((prev) => (prev ? { ...prev, alert_status } : prev));
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("rooms")
        .update({ alert_status })
        .eq("id", roomId);
      if (err) setError(err.message);
    },
    [roomId]
  );

  const setRoomTheme = useCallback(
    async (theme: CrtTheme) => {
      if (!roomId) return;
      setRoom((prev) => (prev ? { ...prev, theme } : prev));
      applyDocumentTheme(theme);
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("rooms")
        .update({ theme })
        .eq("id", roomId);
      if (err) setError(err.message);
    },
    [roomId]
  );

  const setCountdownEndAt = useCallback(
    async (countdown_end_at: string | null) => {
      if (!roomId) return;
      setRoom((prev) => (prev ? { ...prev, countdown_end_at } : prev));
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("rooms")
        .update({ countdown_end_at })
        .eq("id", roomId);
      if (err) setError(err.message);
    },
    [roomId]
  );

  const setActiveMapUrl = useCallback(
    async (rawUrl: string | null) => {
      if (!roomId) return;
      const cleaned = rawUrl?.trim() || null;
      // Strict Rule 2: Never store Base64 data URIs in Postgres
      if (cleaned && cleaned.toLowerCase().startsWith("data:")) {
        setError("Base64 images are not allowed. Use an https:// image URL.");
        return;
      }
      setRoom((prev) => (prev ? { ...prev, active_map_url: cleaned } : prev));
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("rooms")
        .update({ active_map_url: cleaned })
        .eq("id", roomId);
      if (err) setError(err.message);
    },
    [roomId]
  );

  const addToken = useCallback(
    async (input: {
      label: string;
      color: string;
      x?: number;
      y?: number;
      radius?: number;
    }) => {
      if (!roomId) return;
      const label = input.label.trim().toUpperCase();
      if (!label) return;
      const supabase = getSupabaseClient();
      const { data, error: err } = await supabase
        .from("tokens")
        .insert({
          room_id: roomId,
          label,
          color: input.color || "#33ff66",
          x: input.x ?? 600,
          y: input.y ?? 400,
          radius: input.radius ?? 20,
        })
        .select()
        .single();
      if (err) {
        setError(err.message);
        return;
      }
      if (data) {
        const created = data as TokenRow;
        setTokens((prev) =>
          prev.some((t) => t.id === created.id) ? prev : [...prev, created]
        );
      }
    },
    [roomId]
  );

  const moveToken = useCallback(
    async (tokenId: string, x: number, y: number) => {
      const rx = Math.round(x);
      const ry = Math.round(y);
      setTokens((prev) =>
        prev.map((t) => (t.id === tokenId ? { ...t, x: rx, y: ry } : t))
      );
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("tokens")
        .update({ x: rx, y: ry })
        .eq("id", tokenId);
      if (err) setError(err.message);
    },
    []
  );

  const deleteToken = useCallback(async (tokenId: string) => {
    setTokens((prev) => prev.filter((t) => t.id !== tokenId));
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("tokens")
      .delete()
      .eq("id", tokenId);
    if (err) setError(err.message);
  }, []);

  const addFogBlock = useCallback(
    async (input: { x: number; y: number; width: number; height: number }) => {
      if (!roomId) return;
      const width = Math.round(Math.abs(input.width));
      const height = Math.round(Math.abs(input.height));
      if (width < 12 || height < 12) return;
      const supabase = getSupabaseClient();
      const { data, error: err } = await supabase
        .from("fog_blocks")
        .insert({
          room_id: roomId,
          x: Math.round(input.x),
          y: Math.round(input.y),
          width,
          height,
          is_revealed: false,
        })
        .select()
        .single();
      if (err) {
        setError(err.message);
        return;
      }
      if (data) {
        const created = data as FogBlockRow;
        setFogBlocks((prev) =>
          prev.some((f) => f.id === created.id) ? prev : [...prev, created]
        );
      }
    },
    [roomId]
  );

  const toggleFogBlock = useCallback(
    async (fogId: string, isRevealed: boolean) => {
      setFogBlocks((prev) =>
        prev.map((f) =>
          f.id === fogId ? { ...f, is_revealed: isRevealed } : f
        )
      );
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("fog_blocks")
        .update({ is_revealed: isRevealed })
        .eq("id", fogId);
      if (err) setError(err.message);
    },
    []
  );

  const deleteFogBlock = useCallback(async (fogId: string) => {
    setFogBlocks((prev) => prev.filter((f) => f.id !== fogId));
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("fog_blocks")
      .delete()
      .eq("id", fogId);
    if (err) setError(err.message);
  }, []);

  const setAllFogRevealed = useCallback(
    async (isRevealed: boolean) => {
      if (!roomId) return;
      setFogBlocks((prev) =>
        prev.map((f) => ({ ...f, is_revealed: isRevealed }))
      );
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("fog_blocks")
        .update({ is_revealed: isRevealed })
        .eq("room_id", roomId);
      if (err) setError(err.message);
    },
    [roomId]
  );

  const setCrewStatus = useCallback(
    async (crewId: string, status: CrewStatus) => {
      setCrew((prev) =>
        prev.map((member) =>
          member.id === crewId ? { ...member, status } : member
        )
      );
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("crew_members")
        .update({ status })
        .eq("id", crewId);
      if (err) setError(err.message);
    },
    []
  );

  const sendTransmission = useCallback(
    async (input: {
      target_crew_id: string | null;
      category: TransmissionCategory;
      title: string;
      body: string;
    }) => {
      if (!roomId) return;
      const title = input.title.trim();
      const body = input.body.trim();
      if (!title || !body) return;

      const supabase = getSupabaseClient();
      const { error: err } = await supabase.from("transmissions").insert({
        room_id: roomId,
        target_crew_id: input.target_crew_id,
        category: input.category,
        title,
        body,
        is_read: false,
      });
      if (err) setError(err.message);
    },
    [roomId]
  );

  const markTransmissionRead = useCallback(async (txId: string) => {
    setTransmissions((prev) =>
      prev.map((tx) => (tx.id === txId ? { ...tx, is_read: true } : tx))
    );
    const supabase = getSupabaseClient();
    const { error: err } = await supabase
      .from("transmissions")
      .update({ is_read: true })
      .eq("id", txId);
    if (err) setError(err.message);
  }, []);

  const submitQuery = useCallback(
    async (crewId: string, senderName: string, promptText: string) => {
      if (!roomId) return;
      const cleaned = promptText.trim();
      if (!cleaned) return;
      const supabase = getSupabaseClient();
      const { data, error: err } = await supabase
        .from("terminal_queries")
        .insert({
          room_id: roomId,
          crew_id: crewId,
          sender_name: senderName,
          prompt_text: cleaned,
          status: "PENDING",
        })
        .select()
        .single();
      if (err) {
        setError(err.message);
        return;
      }
      if (data) {
        const created = data as TerminalQuery;
        setQueries((prev) =>
          prev.some((q) => q.id === created.id) ? prev : [...prev, created]
        );
      }
    },
    [roomId]
  );

  const resolveQuery = useCallback(
    async (queryId: string, responseText: string) => {
      const cleaned = responseText.trim();
      if (!cleaned) return;
      setQueries((prev) =>
        prev.map((q) =>
          q.id === queryId
            ? { ...q, response_text: cleaned, status: "RESOLVED" }
            : q
        )
      );
      const supabase = getSupabaseClient();
      const { error: err } = await supabase
        .from("terminal_queries")
        .update({ response_text: cleaned, status: "RESOLVED" })
        .eq("id", queryId);
      if (err) setError(err.message);
    },
    []
  );

  const manualResync = useCallback(() => {
    setConnectionState("RECONNECTING");
    void fetchRoomState();
    subscribeChannel();
  }, [fetchRoomState, subscribeChannel]);

  return {
    room,
    crew,
    transmissions,
    queries,
    tokens,
    fogBlocks,
    loading,
    error,
    connectionState,
    lastSyncedAt,
    setAlertStatus,
    setRoomTheme,
    setCountdownEndAt,
    setActiveMapUrl,
    setCrewStatus,
    sendTransmission,
    markTransmissionRead,
    submitQuery,
    resolveQuery,
    addToken,
    moveToken,
    deleteToken,
    addFogBlock,
    toggleFogBlock,
    deleteFogBlock,
    setAllFogRevealed,
    manualResync,
  };
}
