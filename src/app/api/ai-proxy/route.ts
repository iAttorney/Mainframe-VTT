import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ProxyPayload {
  action?: "detect" | "chat";
  baseUrl?: string;
  model?: string;
  systemPrompt?: string;
  userPrompt?: string;
  sessionId?: string;
}

interface ProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  priority: number;
}

const PROVIDER_PRESETS: Record<string, ProviderPreset> = {
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    priority: 1,
  },
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    priority: 1,
  },
  groq: {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    priority: 1,
  },
  xai: {
    id: "xai",
    label: "xAI",
    baseUrl: "https://api.x.ai/v1",
    priority: 1,
  },
  deepseek: {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    priority: 2,
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    priority: 2,
  },
  "opencode-go": {
    id: "opencode-go",
    label: "OpenCode Go",
    baseUrl: "https://opencode.ai/zen/go/v1",
    priority: 3,
  },
  "opencode-zen": {
    id: "opencode-zen",
    label: "OpenCode Zen",
    baseUrl: "https://opencode.ai/zen/v1",
    priority: 4,
  },
};

function getCandidatesForKey(apiKey: string): ProviderPreset[] {
  if (apiKey.startsWith("sk-or-")) return [PROVIDER_PRESETS.openrouter];
  if (apiKey.startsWith("AIza")) return [PROVIDER_PRESETS.gemini];
  if (apiKey.startsWith("gsk_")) return [PROVIDER_PRESETS.groq];
  if (apiKey.startsWith("xai-")) return [PROVIDER_PRESETS.xai];
  if (apiKey.startsWith("sk-proj-") || apiKey.startsWith("sk-svcacct-")) {
    return [PROVIDER_PRESETS.openai];
  }
  // Ambiguous sk- keys (DeepSeek, OpenCode Go, OpenCode Zen, legacy OpenAI)
  return [
    PROVIDER_PRESETS.deepseek,
    PROVIDER_PRESETS.openai,
    PROVIDER_PRESETS["opencode-go"],
    PROVIDER_PRESETS["opencode-zen"],
  ];
}

function normalizeBaseUrl(rawBaseUrl: string): string | null {
  try {
    const trimmed = rawBaseUrl.trim().replace(/\/+$/, "");
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return trimmed
      .replace(/\/chat\/completions$/i, "")
      .replace(/\/models$/i, "");
  } catch {
    return null;
  }
}

async function fetchModelsForEndpoint(
  baseUrl: string,
  apiKey: string
): Promise<string[] | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ id?: string }>;
      models?: Array<{ id?: string; name?: string }>;
    };
    const rawList = Array.isArray(json.data)
      ? json.data.map((m) => m.id).filter((id): id is string => Boolean(id))
      : Array.isArray(json.models)
        ? json.models
            .map((m) => m.id ?? m.name)
            .filter((id): id is string => Boolean(id))
        : [];
    const unique = Array.from(new Set(rawList)).sort((a, b) =>
      a.localeCompare(b)
    );
    return unique.length > 0 ? unique : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function handleDetect(apiKey: string, customBaseUrl?: string) {
  if (customBaseUrl?.trim()) {
    const normalized = normalizeBaseUrl(customBaseUrl);
    if (!normalized) {
      return new Response("Invalid custom Base URL.", { status: 400 });
    }
    const models = await fetchModelsForEndpoint(normalized, apiKey);
    if (!models) {
      return new Response(
        `Could not fetch models from ${normalized}/models. Verify the URL and API key.`,
        { status: 400 }
      );
    }
    return Response.json({
      providers: [
        {
          id: "custom",
          label: "Custom Endpoint",
          baseUrl: normalized,
          models,
        },
      ],
    });
  }

  const candidates = getCandidatesForKey(apiKey);
  const results = await Promise.all(
    candidates.map(async (preset) => {
      const models = await fetchModelsForEndpoint(preset.baseUrl, apiKey);
      if (!models) return null;
      return {
        id: preset.id,
        label: preset.label,
        baseUrl: preset.baseUrl,
        models,
        priority: preset.priority,
      };
    })
  );

  const matched = results
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => a.priority - b.priority)
    .map(({ id, label, baseUrl, models }) => ({ id, label, baseUrl, models }));

  return Response.json({ providers: matched });
}

export async function POST(req: NextRequest) {
  // Strict Rule 5: API key is passed only via request header and never persisted or logged.
  const apiKey = req.headers.get("x-api-key")?.trim();
  if (!apiKey) {
    return new Response("Missing x-api-key header.", { status: 400 });
  }

  let body: ProxyPayload;
  try {
    body = (await req.json()) as ProxyPayload;
  } catch {
    return new Response("Invalid JSON payload.", { status: 400 });
  }

  if (body.action === "detect") {
    return handleDetect(apiKey, body.baseUrl);
  }

  const normalizedBase = normalizeBaseUrl(body.baseUrl ?? "");
  if (!normalizedBase) {
    return new Response(
      "Missing or invalid provider endpoint. Open AI SETTINGS and detect your provider first.",
      { status: 400 }
    );
  }

  const model = (body.model || "").trim();
  const systemPrompt = (body.systemPrompt || "").trim();
  const userPrompt = (body.userPrompt || "").trim();

  if (!model) {
    return new Response("Missing model selection.", { status: 400 });
  }
  if (!userPrompt) {
    return new Response("Missing userPrompt.", { status: 400 });
  }

  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: userPrompt });

  const endpoint = `${normalizedBase}/chat/completions`;
  const upstreamHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  // OpenCode Go/Zen requires a stable x-opencode-session header for prompt-cache routing
  if (normalizedBase.includes("opencode.ai")) {
    const rawSession = (body.sessionId || "default")
      .replace(/[^a-zA-Z0-9_-]/g, "")
      .slice(0, 48);
    upstreamHeaders["x-opencode-session"] = `ses_mothership_${rawSession || "default"}`;
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(endpoint, {
      method: "POST",
      headers: upstreamHeaders,
      body: JSON.stringify({
        model,
        messages,
        stream: true,
        temperature: 0.7,
      }),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to connect to upstream API.";
    return new Response(`Upstream connection failed: ${msg}`, { status: 502 });
  }

  if (!upstreamRes.ok) {
    const errBody = await upstreamRes.text().catch(() => "");
    return new Response(
      `Upstream API error (${upstreamRes.status} from ${endpoint}): ${errBody.slice(0, 400)}`,
      { status: upstreamRes.status }
    );
  }

  const contentType = upstreamRes.headers.get("content-type") ?? "";

  if (contentType.includes("application/json")) {
    try {
      const json = (await upstreamRes.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content ?? "";
      return new Response(text, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Failed to parse upstream JSON response.", {
        status: 502,
      });
    }
  }

  if (!upstreamRes.body) {
    return new Response("Empty upstream response stream.", { status: 502 });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstreamRes.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === "[DONE]") continue;
            try {
              const parsed = JSON.parse(dataStr) as {
                choices?: Array<{
                  delta?: { content?: string };
                  message?: { content?: string };
                }>;
              };
              const delta =
                parsed.choices?.[0]?.delta?.content ??
                parsed.choices?.[0]?.message?.content ??
                "";
              if (delta) {
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Ignore keepalive or partial lines
            }
          }
        }
      } catch (err) {
        controller.error(err);
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
