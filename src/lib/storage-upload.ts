"use client";

import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

const BUCKET_NAME = "mainframe-assets";
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export async function uploadMainframeImage(
  roomId: string,
  folder: "maps" | "handouts",
  file: File
): Promise<{ url: string | null; error: string | null }> {
  if (!isSupabaseConfigured) {
    return { url: null, error: "Supabase is not configured." };
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return {
      url: null,
      error: "Unsupported file type. Upload PNG, JPG, WEBP, or GIF.",
    };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { url: null, error: "File exceeds 10 MB limit." };
  }

  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const safeBase = file.name
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 32);
  const path = `${roomId}/${folder}/${Date.now()}_${safeBase || "asset"}.${ext}`;

  const supabase = getSupabaseClient();
  const { error: uploadErr } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (uploadErr) {
    return {
      url: null,
      error: `Upload failed: ${uploadErr.message} (Run 003_prep_npcs_handouts_storage.sql in Supabase SQL Editor if bucket is missing.)`,
    };
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(path);
  return { url: data.publicUrl, error: null };
}
