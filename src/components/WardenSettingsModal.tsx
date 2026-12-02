"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  KeyRound,
  Radar,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  DEFAULT_SCENARIO_PROMPT,
  detectProviderAndModels,
  type DetectedProviderOption,
  type WardenAiSettings,
} from "@/lib/warden-ai";

interface WardenSettingsModalProps {
  open: boolean;
  settings: WardenAiSettings;
  onSave: (next: WardenAiSettings) => void;
  onClose: () => void;
}

export function WardenSettingsModal({
  open,
  settings,
  onSave,
  onClose,
}: WardenSettingsModalProps) {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [providerId, setProviderId] = useState(settings.providerId);
  const [providerLabel, setProviderLabel] = useState(settings.providerLabel);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [availableModels, setAvailableModels] = useState<string[]>(
    settings.availableModels
  );
  const [scenarioPrompt, setScenarioPrompt] = useState(settings.scenarioPrompt);

  const [detectedOptions, setDetectedOptions] = useState<
    DetectedProviderOption[]
  >([]);
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState("");

  useEffect(() => {
    if (open) {
      setApiKey(settings.apiKey);
      setProviderId(settings.providerId);
      setProviderLabel(settings.providerLabel);
      setBaseUrl(settings.baseUrl);
      setModel(settings.model);
      setAvailableModels(settings.availableModels);
      setScenarioPrompt(settings.scenarioPrompt);
      setDetectedOptions([]);
      setDetectError(null);
      setShowKey(false);
      setShowAdvanced(false);
      setCustomUrlInput(settings.providerId === "custom" ? settings.baseUrl : "");
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectProviderOption = (opt: DetectedProviderOption) => {
    setProviderId(opt.id);
    setProviderLabel(opt.label);
    setBaseUrl(opt.baseUrl);
    setAvailableModels(opt.models);
    setModel((prev) => (opt.models.includes(prev) ? prev : opt.models[0] ?? ""));
  };

  const handleDetect = async (overrideCustomUrl?: string) => {
    setDetectError(null);
    setDetecting(true);
    const { providers, error } = await detectProviderAndModels(
      apiKey,
      overrideCustomUrl
    );
    setDetecting(false);

    if (error || providers.length === 0) {
      setDetectError(error ?? "Could not detect provider for this key.");
      return;
    }

    setDetectedOptions(providers);
    // Preserve current provider if still in matched list, otherwise pick top-ranked match
    const existing = providers.find((p) => p.id === providerId);
    selectProviderOption(existing ?? providers[0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      apiKey,
      providerId,
      providerLabel,
      baseUrl,
      model,
      availableModels,
      scenarioPrompt,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="warden-settings-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-crt-bg/85 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl crt-panel border-[#ffb000]/60 bg-crt-surface p-5 space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#ffb000]/35 pb-2.5">
          <h2
            id="warden-settings-title"
            className="text-xs font-bold tracking-[0.18em] uppercase text-[#ffb000] crt-glow-amber flex items-center gap-2"
          >
            <Settings className="w-4 h-4" />
            WARDEN AI SETTINGS // BYOK
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Warden AI settings"
            className="crt-btn p-1 border border-crt-primary/35 hover:border-crt-primary text-crt-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="border border-crt-primary/30 bg-crt-bg p-2.5 text-[11px] text-crt-primary/80 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-crt-primary shrink-0 mt-0.5" />
          <span>
            Stored <strong>only</strong> in this browser&apos;s{" "}
            <code>localStorage</code> and sent per-request via header to{" "}
            <code>/api/ai-proxy</code>. Never saved to Supabase or exposed to{" "}
            <code>/play</code>.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* API Key + Auto-Detect */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-api-key"
                className="text-[10px] tracking-widest uppercase text-crt-primary/75 flex items-center gap-1.5"
              >
                <KeyRound className="w-3 h-3" />
                API KEY (OPENCODE GO / DEEPSEEK / OPENROUTER / OPENAI / GEMINI / GROQ)
              </label>
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="text-[10px] uppercase tracking-wider text-[#ffb000] hover:underline"
              >
                {showKey ? "HIDE" : "SHOW"}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                id="byok-api-key"
                type={showKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste your API key..."
                autoComplete="off"
                spellCheck={false}
                className="flex-1 min-h-[40px] border border-[#ffb000]/50 bg-crt-bg px-3 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-[#ffb000] focus:outline-none"
              />
              <button
                type="button"
                disabled={detecting || !apiKey.trim()}
                onClick={() => void handleDetect()}
                className="crt-btn min-h-[40px] px-3 border border-crt-primary bg-crt-primary/15 text-xs font-bold tracking-wider uppercase hover:bg-crt-primary/25 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0"
              >
                <Radar className="w-3.5 h-3.5" />
                {detecting ? "SCANNING..." : "DETECT"}
              </button>
            </div>
          </div>

          {detectError && (
            <div
              role="alert"
              className="crt-panel-red px-3 py-2 text-xs text-[#ff3333]"
            >
              {detectError}
            </div>
          )}

          {/* Detected Provider & Model Dropdown */}
          <div className="border border-crt-primary/25 bg-crt-bg p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] tracking-widest uppercase text-crt-primary/70">
                DETECTED PROVIDER
              </span>
              {providerLabel ? (
                <span className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase border border-crt-primary/60 bg-crt-primary/14 text-crt-primary">
                  {providerLabel}
                </span>
              ) : (
                <span className="text-[10px] uppercase text-[#ffb000]/80">
                  PASTE KEY &amp; CLICK DETECT
                </span>
              )}
            </div>

            {detectedOptions.length > 1 && (
              <div className="space-y-1">
                <div className="text-[10px] tracking-wider uppercase text-crt-primary/60">
                  MULTIPLE PROVIDERS MATCHED (SELECT ONE):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {detectedOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => selectProviderOption(opt)}
                      className={`crt-btn px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase border ${
                        providerId === opt.id
                          ? "border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000]"
                          : "border-crt-primary/30 text-crt-primary/70 hover:border-crt-primary"
                      }`}
                    >
                      {opt.label} ({opt.models.length})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor="byok-model-select"
                className="block text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                MODEL ({availableModels.length} AVAILABLE)
              </label>
              {availableModels.length > 0 ? (
                <select
                  id="byok-model-select"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full min-h-[40px] border border-crt-primary/45 bg-crt-surface px-2.5 text-xs text-crt-primary focus:border-crt-primary focus:outline-none"
                >
                  {availableModels.map((m) => (
                    <option key={m} value={m} className="bg-crt-surface">
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="min-h-[40px] border border-crt-primary/20 bg-crt-surface px-3 flex items-center text-xs text-crt-primary/45">
                  Click DETECT to load available models for your key.
                </div>
              )}
            </div>
          </div>

          {/* Scenario System Prompt */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="byok-scenario-prompt"
                className="text-[10px] tracking-widest uppercase text-crt-primary/75"
              >
                SCENARIO SYSTEM PROMPT (HIDDEN FROM CREW)
              </label>
              <button
                type="button"
                onClick={() => setScenarioPrompt(DEFAULT_SCENARIO_PROMPT)}
                className="text-[10px] uppercase tracking-wider text-crt-primary/65 hover:text-crt-primary inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                DEFAULT
              </button>
            </div>
            <textarea
              id="byok-scenario-prompt"
              rows={5}
              value={scenarioPrompt}
              onChange={(e) => setScenarioPrompt(e.target.value)}
              placeholder="Paste ship secrets, module lore, NPC facts, and mainframe tone instructions..."
              className="w-full border border-crt-primary/40 bg-crt-bg p-2.5 text-xs leading-relaxed text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none resize-y"
            />
          </div>

          {/* Optional Advanced Custom Endpoint (collapsed by default) */}
          <div className="border-t border-crt-primary/20 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="text-[10px] tracking-widest uppercase text-crt-primary/60 hover:text-crt-primary inline-flex items-center gap-1"
            >
              {showAdvanced ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              ADVANCED: CUSTOM ENDPOINT OVERRIDE (SELF-HOSTED / LOCAL)
            </button>
            {showAdvanced && (
              <div className="mt-2 flex gap-2">
                <input
                  type="url"
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="https://custom-host/v1"
                  className="flex-1 min-h-[38px] border border-crt-primary/35 bg-crt-bg px-2.5 text-xs text-crt-primary placeholder:text-crt-primary/30 focus:border-crt-primary focus:outline-none"
                />
                <button
                  type="button"
                  disabled={detecting || !apiKey.trim() || !customUrlInput.trim()}
                  onClick={() => void handleDetect(customUrlInput)}
                  className="crt-btn px-3 border border-crt-primary/60 text-[10px] font-bold tracking-wider uppercase hover:bg-crt-primary/15 disabled:opacity-40"
                >
                  LOAD MODELS
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="crt-btn min-h-[40px] px-4 border border-crt-primary/35 text-xs font-bold tracking-wider uppercase text-crt-primary/75 hover:border-crt-primary"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={!apiKey.trim() || !baseUrl.trim() || !model.trim()}
              className="crt-btn min-h-[40px] px-4 border border-[#ffb000] bg-[#ffb000]/18 text-[#ffb000] text-xs font-bold tracking-[0.16em] uppercase hover:bg-[#ffb000]/28 disabled:opacity-35 inline-flex items-center gap-2"
            >
              <Save className="w-3.5 h-3.5" />
              SAVE LOCAL SETTINGS
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
