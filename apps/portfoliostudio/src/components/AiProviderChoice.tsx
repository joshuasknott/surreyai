import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Key,
  Users,
  ShieldCheck,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { api, message } from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  personalProviders,
  type AiChoice,
  type AiSettings,
} from "../lib/ai-choice";
import { Notice } from "./ui";
import "./AiProviderChoice.css";

type Capabilities = {
  societyAI: boolean;
  apiKeys: boolean;
};

export function AiProviderChoice({
  value,
  onChange,
  onComplete,
  onBack,
  onBusyChange,
}: {
  value: AiChoice | null;
  onChange: (choice: AiChoice) => void;
  onComplete: (mode: AiChoice["mode"]) => void | Promise<void>;
  onBack: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { user: sessionUser, loading: authLoading } = useAuth();
  const user = sessionUser?.guest ? null : sessionUser;
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [saved, setSaved] = useState<AiSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [apiKey, setApiKey] = useState("");
  const initial = useRef(value);
  const change = useRef(onChange);
  change.current = onChange;
  const choice = value || { mode: "society", provider: "openai", model: "" };
  const provider = personalProviders.find(
    (entry) => entry.id === choice.provider,
  );
  const existingKey = saved?.hasApiKey && saved.provider === choice.provider;

  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void Promise.all([
      api<{ capabilities: Capabilities }>("/config", {
        signal: controller.signal,
      }),
      user
        ? api<{ settings: AiSettings }>("/ai/settings", {
            signal: controller.signal,
          })
        : Promise.resolve(null),
    ])
      .then(([config, result]) => {
        if (controller.signal.aborted) return;
        setCapabilities(config.capabilities);
        setSaved(result?.settings || null);
        if (!initial.current) {
          const current = result?.settings;
          const providerId =
            current?.mode === "key" ? current.provider || "openai" : "openai";
          let model = "";
          try {
            model =
              localStorage.getItem(`portfolio-studio:ai-model:${providerId}`) ||
              "";
          } catch {
            /* optional */
          }
          change.current({
            mode: current?.mode === "key" ? "key" : "society",
            provider: providerId,
            model,
          });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user?.id, authLoading, attempt]);

  const submit = async () => {
    if (busy || loading) return;
    setError("");
    if (
      choice.mode === "key" &&
      (!user ||
        !capabilities?.apiKeys ||
        !provider ||
        (!existingKey && !apiKey.trim()))
    ) {
      setError(
        !user
          ? "Sign in to Portfolio Studio to store your key securely."
          : "Choose a provider and enter its API key before continuing.",
      );
      return;
    }
    setBusy(true);
    try {
      if (user) {
        const result = await api<{ settings: AiSettings }>("/ai/settings", {
          method: "PATCH",
          body: JSON.stringify({
            mode: choice.mode,
            provider: choice.mode === "key" ? choice.provider : null,
            ...(choice.mode === "key" && apiKey.trim()
              ? { apiKey: apiKey.trim() }
              : {}),
          }),
        });
        setSaved(result.settings);
      }
      if (choice.mode === "key") {
        try {
          localStorage.setItem(
            `portfolio-studio:ai-model:${choice.provider}`,
            choice.model.trim() || provider?.models[0] || "",
          );
        } catch {
          /* server has provider defaults */
        }
      }
      setApiKey("");
      await onComplete(choice.mode);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const select = (mode: AiChoice["mode"]) => {
    setApiKey("");
    setError("");
    onChange({ ...choice, mode });
  };
  return (
    <form
      className="provider-onboarding"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={busy || loading} className="provider-options">
        <legend className="sr-only">AI provider</legend>
        {(
          [
            {
              mode: "society",
              title: "Use Surrey AI",
              description:
                "Use the society’s shared AI allowance. No API key needed.",
              badge: "Recommended",
              Icon: Users,
            },
            {
              mode: "key",
              title: "Use an API key",
              description:
                "Connect your own provider and use your own allowance.",
              badge: "",
              Icon: Key,
            },
          ] as const
        ).map(({ mode, title, description, badge, Icon }) => (
          <label
            key={mode}
            className={`provider-option ${choice.mode === mode ? "selected" : ""}`}
          >
            <span className="provider-icon">
              <Icon size={28} aria-hidden="true" />
            </span>
            <span className="provider-option-copy">
              <span className="provider-option-title">
                {title}
                {badge && <span className="provider-badge">{badge}</span>}
              </span>
              <span className="provider-description">{description}</span>
            </span>
            <input
              type="radio"
              name="ai-provider"
              value={mode}
              checked={choice.mode === mode}
              onChange={() => select(mode)}
            />
          </label>
        ))}
      </fieldset>
      {loading && (
        <p role="status" className="provider-help">
          Checking your AI settings…
        </p>
      )}
      {!loading && choice.mode === "society" && (
        <p className="provider-help">
          {capabilities?.societyAI === false
            ? "Surrey AI is not available right now. You can still create and edit your portfolio, then use AI when it’s available."
            : user
              ? "Surrey AI switches between available society models automatically."
              : "Sign in to Portfolio Studio when you’re ready to use AI."}
        </p>
      )}
      {!loading && choice.mode === "key" && (
        <div className="provider-setup">
          {!user ? (
            <p>
              <Link to="/auth?next=/new">Sign in to Portfolio Studio</Link> to
              store your API key securely. Your onboarding details will be kept.
            </p>
          ) : !capabilities?.apiKeys ? (
            <p>
              API-key storage is not configured yet. Choose Surrey AI to
              continue.
            </p>
          ) : (
            <>
              <div className="provider-fields">
                <label>
                  Provider
                  <select
                    value={choice.provider}
                    disabled={busy}
                    onChange={(event) => {
                      setApiKey("");
                      onChange({
                        ...choice,
                        provider: event.target.value,
                        model: "",
                      });
                    }}
                  >
                    {personalProviders.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Model <span className="optional">optional</span>
                  <input
                    disabled={busy}
                    value={choice.model}
                    maxLength={120}
                    placeholder={provider?.models[0]}
                    list="onboarding-ai-models"
                    onChange={(event) =>
                      onChange({ ...choice, model: event.target.value })
                    }
                  />
                  <datalist id="onboarding-ai-models">
                    {provider?.models.map((model) => (
                      <option key={model} value={model} />
                    ))}
                  </datalist>
                </label>
              </div>
              <label>
                API key{" "}
                {existingKey && (
                  <span className="optional">stored securely</span>
                )}
                <input
                  type="password"
                  value={apiKey}
                  disabled={busy}
                  minLength={10}
                  maxLength={500}
                  required={!existingKey}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    existingKey
                      ? "Leave blank to use your saved key"
                      : "Enter your provider’s API key"
                  }
                  onChange={(event) => setApiKey(event.target.value)}
                />
              </label>
              <p className="provider-security">
                <ShieldCheck size={18} />
                Encrypted on the server; never included in portfolio exports.
                Your provider’s API charges apply.
              </p>
            </>
          )}
        </div>
      )}
      {error && (
        <Notice>
          {error}
          {!capabilities && (
            <button
              type="button"
              className="text-button"
              onClick={() => setAttempt((current) => current + 1)}
            >
              Try again
            </button>
          )}
        </Notice>
      )}
      <div className="onboarding-bottom">
        <button
          type="button"
          className="text-button"
          disabled={busy}
          onClick={onBack}
        >
          <ArrowLeft />
          Back
        </button>
        <div className="provider-continue">
          <button
            className="button primary"
            disabled={
              busy ||
              loading ||
              !capabilities ||
              (choice.mode === "key" && (!user || !capabilities.apiKeys))
            }
          >
            {busy ? "Saving…" : "Open my editor"}
            <ArrowRight />
          </button>
          <small>Your portfolio is editable without AI.</small>
        </div>
      </div>
    </form>
  );
}
