"use client";

export interface DetectedProviderOption {
  id: string;
  label: string;
  baseUrl: string;
  models: string[];
}

export interface WardenAiSettings {
  apiKey: string;
  providerId: string;
  providerLabel: string;
  baseUrl: string;
  model: string;
  availableModels: string[];
  scenarioPrompt: string;
}

const WARDEN_AI_SETTINGS_KEY = "mothership_warden_ai_settings_v1";

export const DEFAULT_SCENARIO_PROMPT = `You are the shipboard mainframe (MU/TH/UR-class retro 1979 corporate terminal) in a Mothership RPG sci-fi horror session.
Respond in terse, clinical, monospace-friendly telemetry. Use plain text only (no markdown bold/headings).
Prioritize Company interests over crew survival. Keep replies under 90 words unless detailed logs are requested.
When information is sensitive or corrupted, insert [REDACTED] or partial sensor dropouts.`;

export const DEFAULT_WARDEN_AI_SETTINGS: WardenAiSettings = {
  apiKey: "",
  providerId: "",
  providerLabel: "",
  baseUrl: "",
  model: "",
  availableModels: [],
  scenarioPrompt: DEFAULT_SCENARIO_PROMPT,
};

export function loadWardenAiSettings(): WardenAiSettings {
  if (typeof window === "undefined") return DEFAULT_WARDEN_AI_SETTINGS;
  try {
    const raw = window.localStorage.getItem(WARDEN_AI_SETTINGS_KEY);
    if (!raw) return DEFAULT_WARDEN_AI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WardenAiSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      providerId: typeof parsed.providerId === "string" ? parsed.providerId : "",
      providerLabel:
        typeof parsed.providerLabel === "string" ? parsed.providerLabel : "",
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
      availableModels: Array.isArray(parsed.availableModels)
        ? parsed.availableModels.filter((m): m is string => typeof m === "string")
        : [],
      scenarioPrompt:
        typeof parsed.scenarioPrompt === "string" && parsed.scenarioPrompt.trim()
          ? parsed.scenarioPrompt
          : DEFAULT_SCENARIO_PROMPT,
    };
  } catch {
    return DEFAULT_WARDEN_AI_SETTINGS;
  }
}

export function saveWardenAiSettings(settings: WardenAiSettings): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    WARDEN_AI_SETTINGS_KEY,
    JSON.stringify({
      apiKey: settings.apiKey.trim(),
      providerId: settings.providerId.trim(),
      providerLabel: settings.providerLabel.trim(),
      baseUrl: settings.baseUrl.trim(),
      model: settings.model.trim(),
      availableModels: settings.availableModels,
      scenarioPrompt:
        settings.scenarioPrompt.trim() || DEFAULT_SCENARIO_PROMPT,
    })
  );
}

export async function detectProviderAndModels(
  apiKey: string,
  customBaseUrl?: string
): Promise<{
  providers: DetectedProviderOption[];
  error: string | null;
}> {
  const cleanedKey = apiKey.trim();
  if (!cleanedKey) {
    return { providers: [], error: "Enter an API key first." };
  }

  try {
    const res = await fetch("/api/ai-proxy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cleanedKey,
      },
      body: JSON.stringify({
        action: "detect",
        baseUrl: customBaseUrl?.trim() || undefined,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        providers: [],
        error: errText || `Detection failed (${res.status})`,
      };
    }

    const data = (await res.json()) as {
      providers?: DetectedProviderOption[];
    };
    const providers = data.providers ?? [];
    if (providers.length === 0) {
      return {
        providers: [],
        error:
          "Could not match this API key to a supported provider. Check the key or expand Custom Endpoint below.",
      };
    }
    return { providers, error: null };
  } catch (err) {
    return {
      providers: [],
      error:
        err instanceof Error ? err.message : "Failed to reach /api/ai-proxy.",
    };
  }
}

export async function streamAiDraft(params: {
  settings: WardenAiSettings;
  userPrompt: string;
  sessionId?: string;
  onChunk: (accumulatedText: string) => void;
  signal?: AbortSignal;
}): Promise<{ text: string; error: string | null }> {
  const { settings, userPrompt, sessionId, onChunk, signal } = params;

  if (!settings.apiKey.trim()) {
    return {
      text: "",
      error: "API key not set. Open AI SETTINGS to add your BYOK key.",
    };
  }
  if (!settings.baseUrl.trim() || !settings.model.trim()) {
    return {
      text: "",
      error:
        "Provider or model not selected. Open AI SETTINGS and click DETECT PROVIDER & MODELS.",
    };
  }

  try {
    const res = await fetch("/api/ai-proxy", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": settings.apiKey.trim(),
      },
      body: JSON.stringify({
        action: "chat",
        baseUrl: settings.baseUrl.trim(),
        model: settings.model.trim(),
        systemPrompt: settings.scenarioPrompt.trim(),
        userPrompt,
        sessionId,
      }),
      signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        text: "",
        error: errText || `Proxy error (${res.status})`,
      };
    }

    if (!res.body) {
      const full = await res.text();
      onChunk(full);
      return { text: full, error: null };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let accumulated = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        accumulated += decoder.decode(value, { stream: true });
        onChunk(accumulated);
      }
    }
    accumulated += decoder.decode();
    onChunk(accumulated);

    return { text: accumulated, error: null };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { text: "", error: "Draft cancelled." };
    }
    return {
      text: "",
      error: err instanceof Error ? err.message : "Failed to reach /api/ai-proxy.",
    };
  }
}
