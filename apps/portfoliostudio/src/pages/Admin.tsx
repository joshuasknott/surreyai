import { useEffect, useState } from "react";
import {
  ArrowLeft,
  FloppyDisk,
  Plus,
  SlidersHorizontal,
  Trash,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { Header, Loading, Notice } from "../components/ui";
import { api, message } from "../lib/api";
import { useAuth } from "../lib/auth";
import "./settings.css";
import { zenModels, zenPrices } from "../../shared/opencode-zen";
import {
  poolSettingsSchema,
  routeLimitsSchema,
  poolPresets,
  providerNames,
  type PoolSettings,
  type RouteLimits,
} from "../../shared/ai-pool";

const supportedProviders = providerNames.map(([id, name]) => ({ id, name }));

type Provider = RouteLimits & {
  id: string;
  name: string;
  enabled: boolean;
  models: string[];
  reasoning: boolean;
  maxInputTokens: number;
  maxOutputTokens: number;
  dailyLimit: number;
  userDailyLimit: number;
  inputNeuronsPerMillion: number;
  outputNeuronsPerMillion: number;
  hasApiKey?: boolean;
  apiKey?: string;
  clearApiKey?: boolean;
};

const defaults = {
  maxInputTokens: 16_384,
  maxOutputTokens: 4_096,
  dailyLimit: 9_000,
  userDailyLimit: 1_500,
  inputNeuronsPerMillion: 4_119,
  outputNeuronsPerMillion: 34_868,
};

function normalizeProvider(provider: Partial<Provider>): Provider {
  return {
    ...defaults,
    ...routeLimitsSchema.parse(provider),
    id: provider.id || "openai",
    name:
      provider.name ||
      supportedProviders.find((item) => item.id === provider.id)?.name ||
      provider.id ||
      "Provider",
    enabled: provider.enabled === true,
    models: Array.isArray(provider.models)
      ? provider.models.map(String).filter(Boolean)
      : [],
    reasoning: provider.reasoning === true,
    maxInputTokens: Number(provider.maxInputTokens ?? defaults.maxInputTokens),
    maxOutputTokens: Number(
      provider.maxOutputTokens ?? defaults.maxOutputTokens,
    ),
    dailyLimit: Number(provider.dailyLimit ?? defaults.dailyLimit),
    userDailyLimit: Number(provider.userDailyLimit ?? defaults.userDailyLimit),
    inputNeuronsPerMillion: Number(
      provider.inputNeuronsPerMillion ?? defaults.inputNeuronsPerMillion,
    ),
    outputNeuronsPerMillion: Number(
      provider.outputNeuronsPerMillion ?? defaults.outputNeuronsPerMillion,
    ),
    hasApiKey: provider.hasApiKey,
    apiKey: provider.apiKey,
    clearApiKey: provider.clearApiKey,
  };
}

function supportsReasoning(
  provider: Pick<Provider, "id" | "provider" | "models">,
) {
  if ((provider.provider ?? provider.id) === "openai") {
    return provider.models.some((model) =>
      /^(?:o[1-9](?:-|$)|gpt-[56](?:[-.]|$))/i.test(model),
    );
  }
  if ((provider.provider ?? provider.id) === "gemini") {
    return provider.models.some((model) =>
      /^gemini-2\.5-(?:pro|flash|flash-lite)(?:-|$)/i.test(model),
    );
  }
  return false;
}

function blankProvider(): Provider {
  return normalizeProvider({
    id: `route-${crypto.randomUUID().slice(0, 8)}`,
    provider: "groq",
    name: "New provider",
    models: [],
    enabled: false,
  });
}

export function Admin() {
  const { user, loading: authLoading } = useAuth();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [pool, setPool] = useState<PoolSettings>(() =>
    poolSettingsSchema.parse({}),
  );
  const [usage, setUsage] = useState<{
    requests: { requests: number; active: number };
    paid: { money: number; totalMoney?: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (authLoading || !user?.isAdmin) {
      if (!authLoading) setLoading(false);
      return;
    }
    void api<{ config: { providers: Provider[]; pool?: PoolSettings } }>(
      "/admin/ai/config",
    )
      .then((result) => {
        setProviders(result.config.providers.map(normalizeProvider));
        setPool(poolSettingsSchema.parse(result.config.pool ?? {}));
        return api<{
          requests: { requests: number; active: number };
          paid: { money: number; totalMoney?: number };
        }>("/admin/ai/status");
      })
      .then(setUsage)
      .catch((e) => setError(message(e)))
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  const update = (id: string, change: Partial<Provider>) =>
    setProviders((current) =>
      current.map((provider) =>
        provider.id === id ? { ...provider, ...change } : provider,
      ),
    );

  const save = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const ids = providers.map((provider) => provider.id);
      const invalid = providers.find(
        (provider) =>
          !supportedProviders.some(
            (item) => item.id === (provider.provider ?? provider.id),
          ),
      );
      if (invalid)
        throw new Error(
          `“${invalid.id}” is not a supported provider. Choose one of the listed provider IDs.`,
        );
      if (new Set(ids).size !== ids.length)
        throw new Error("Each pool entry needs a unique ID.");
      const payload = providers.map((provider) => ({
        ...provider,
        models: provider.models.map((model) => model.trim()).filter(Boolean),
        reasoning: supportsReasoning(provider) && provider.reasoning,
        apiKey: provider.apiKey?.trim() || undefined,
        clearApiKey: provider.clearApiKey || undefined,
      }));
      const result = await api<{
        config: { providers: Provider[]; pool?: PoolSettings };
      }>("/admin/ai/config", {
        method: "PATCH",
        body: JSON.stringify({ providers: payload, pool }),
      });
      setProviders(result.config.providers.map(normalizeProvider));
      setPool(poolSettingsSchema.parse(result.config.pool ?? pool));
      setNotice("Society AI configuration saved.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  if (!authLoading && !user?.isAdmin)
    return (
      <>
        <Header />
        <main className="page settings-page">
          <Link className="back-link" to="/dashboard">
            <ArrowLeft />
            Back to portfolios
          </Link>
          <div className="page-intro">
            <span className="eyebrow">SOCIETY AI</span>
            <h1>Administration is restricted.</h1>
            <p>
              This area is only available to configured Portfolio Studio
              administrators.
            </p>
          </div>
          <Notice>
            Sign in with an administrator account to manage shared AI access.
          </Notice>
        </main>
      </>
    );

  return (
    <>
      <Header />
      <main className="page wide-page settings-page admin-page">
        <Link className="back-link" to="/dashboard">
          <ArrowLeft />
          Back to portfolios
        </Link>
        <div className="page-intro">
          <span className="eyebrow">SOCIETY AI ADMINISTRATION</span>
          <h1>Make the shared allowance useful.</h1>
          <p>
            Choose the preferred provider and automatic backups. Paid requests
            stay within the configured daily and total budgets.
          </p>
        </div>
        {loading ? (
          <Loading label="Loading provider configuration…" />
        ) : (
          <>
            {error && <Notice>{error}</Notice>}
            {notice && <Notice success>{notice}</Notice>}
            <section className="settings-card admin-intro-card">
              <div className="card-icon">
                <SlidersHorizontal size={22} />
              </div>
              <div>
                <span className="eyebrow">CONTROLLED ACCESS</span>
                <h2>Provider configuration</h2>
                <p className="card-lead">
                  API keys are stored encrypted by the server. Students see
                  enabled provider names and models only.
                </p>
              </div>
            </section>
            <section className="settings-card" aria-label="Pool allowances">
              <h2>Workshop allowance and fallback</h2>
              <p>
                Students can write their own prompts, with one request running
                per student at a time. Failed edits do not use their edit
                allowance. Daily allowances reset at midnight UTC; the total
                paid budget does not reset.
              </p>
              <div className="form-grid three">
                <label className="field-label">
                  Edits per student / day
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={pool.userDailyRequests}
                    onChange={(e) =>
                      setPool({
                        ...pool,
                        userDailyRequests: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  Total edits / day
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={pool.dailyRequests}
                    onChange={(e) =>
                      setPool({
                        ...pool,
                        dailyRequests: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  Paid budget / day (USD)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={pool.paidDailyBudgetMicros / 1_000_000}
                    onChange={(e) =>
                      setPool({
                        ...pool,
                        paidDailyBudgetMicros: Math.round(
                          Number(e.target.value) * 1_000_000,
                        ),
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  Total paid budget (USD, 0 = no extra cap)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={pool.paidTotalBudgetMicros / 1_000_000}
                    onChange={(e) =>
                      setPool({
                        ...pool,
                        paidTotalBudgetMicros: Math.round(
                          Number(e.target.value) * 1_000_000,
                        ),
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  Routing order
                  <select
                    value={pool.routingStrategy}
                    onChange={(e) =>
                      setPool({
                        ...pool,
                        routingStrategy: e.target
                          .value as PoolSettings["routingStrategy"],
                      })
                    }
                  >
                    <option value="free-first">Free providers first</option>
                    <option value="priority">
                      Provider priority (lowest number first)
                    </option>
                  </select>
                </label>
              </div>
              <label className="checkbox-line">
                <input
                  type="checkbox"
                  checked={pool.paidEnabled}
                  onChange={(e) =>
                    setPool({ ...pool, paidEnabled: e.target.checked })
                  }
                />{" "}
                Enable paid providers within the budget
              </label>
              {usage && (
                <p role="status">
                  Today: {usage.requests.requests} completed or reserved edits,{" "}
                  {usage.requests.active} running. Paid usage and reservations:
                  ${(usage.paid.money / 1_000_000).toFixed(4)} today, $
                  {(
                    (usage.paid.totalMoney ?? usage.paid.money) / 1_000_000
                  ).toFixed(4)}{" "}
                  total. Reload to refresh.
                </p>
              )}
              <p>
                Budgets include in-flight requests. Zen prices are set from the
                supported model catalogue and reconciled to the reported charge.
                Uncertain timeout charges retain their reservation. These
                budgets cover this app; keep automatic recharge off in your Zen
                account.
              </p>
            </section>
            <section className="settings-card" aria-label="Provider presets">
              <h2>Add a starting configuration</h2>
              <p>
                Presets start disabled. Verify account quotas and data terms,
                enter the key, then enable. A free label does not prevent a
                provider charging a billing-enabled account.
              </p>
              <div className="admin-actions">
                <button
                  className="button primary"
                  onClick={() => {
                    setPool({
                      ...pool,
                      routingStrategy: "priority",
                      paidEnabled: true,
                      paidDailyBudgetMicros: 9_000_000,
                      paidTotalBudgetMicros: 9_000_000,
                      queueWaitMs: 30_000,
                      dailyRequests: 3_000,
                    });
                    setProviders((current) => {
                      const ids = ["zen-primary", "groq-free"];
                      const workshop = ids.map(
                        (id) =>
                          current.find((p) => p.id === id) ??
                          normalizeProvider({
                            ...poolPresets.find((p) => p.id === id)!,
                            models: [
                              ...poolPresets.find((p) => p.id === id)!.models,
                            ],
                            enabled: false,
                          }),
                      );
                      return [
                        ...workshop,
                        ...current.filter((p) => !ids.includes(p.id)),
                      ];
                    });
                    setNotice(
                      "Workshop configuration prepared. Add the two keys, enable their entries, then save. The $9 total budget includes previous paid usage and will not reset overnight.",
                    );
                  }}
                >
                  Prepare $9 Zen workshop
                </button>
                {poolPresets.map((preset) => (
                  <button
                    key={preset.id}
                    className="button secondary"
                    disabled={providers.some((p) => p.id === preset.id)}
                    onClick={() =>
                      setProviders((current) => [
                        ...current,
                        normalizeProvider({
                          ...preset,
                          models: [...preset.models],
                          enabled: false,
                        }),
                      ])
                    }
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </section>
            <div className="admin-provider-list">
              {providers.map((provider) => {
                const reasoningAvailable = supportsReasoning(provider);
                return (
                  <article
                    id={provider.id}
                    className={`settings-card provider-card ${provider.enabled ? "provider-enabled" : ""}`}
                    key={provider.id}
                  >
                    <div className="provider-heading">
                      <div>
                        <input
                          className="provider-name-input"
                          value={provider.name}
                          onChange={(e) =>
                            update(provider.id, { name: e.target.value })
                          }
                          aria-label="Provider name"
                        />
                        <span className="provider-id">{provider.id}</span>
                      </div>
                      <label className="toggle-label">
                        <input
                          type="checkbox"
                          checked={provider.enabled}
                          onChange={(e) =>
                            update(provider.id, { enabled: e.target.checked })
                          }
                        />
                        <span className="toggle" />
                        {provider.enabled ? "Enabled" : "Disabled"}
                      </label>
                    </div>
                    <div className="form-grid">
                      <label className="field-label">
                        Provider
                        <select
                          value={provider.provider ?? provider.id}
                          onChange={(e) =>
                            update(provider.id, {
                              provider: e.target
                                .value as RouteLimits["provider"],
                              hasApiKey: false,
                              apiKey: "",
                              clearApiKey: true,
                              quotaGroup: undefined,
                            })
                          }
                        >
                          {supportedProviders.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field-label">
                        Models{" "}
                        <span className="optional">
                          {provider.provider === "opencode-zen"
                            ? "paid catalogue"
                            : "comma separated"}
                        </span>
                        {provider.provider === "opencode-zen" ? (
                          <select
                            value={provider.models[0] ?? "glm-5.3-flash"}
                            onChange={(e) =>
                              update(provider.id, {
                                models: [e.target.value],
                                ...zenPrices([e.target.value]),
                              })
                            }
                          >
                            {zenModels.map((model) => (
                              <option key={model.id} value={model.id}>
                                {model.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={provider.models.join(", ")}
                            onChange={(e) =>
                              update(provider.id, {
                                models: e.target.value.split(","),
                              })
                            }
                            placeholder="Model IDs enabled for students"
                          />
                        )}
                      </label>
                    </div>
                    <div className="form-grid three">
                      <label className="field-label">
                        Max input tokens
                        <input
                          type="number"
                          min={256}
                          max={200000}
                          value={provider.maxInputTokens}
                          onChange={(e) =>
                            update(provider.id, {
                              maxInputTokens: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      <label className="field-label">
                        Max output tokens
                        <input
                          type="number"
                          min={256}
                          max={100000}
                          value={provider.maxOutputTokens}
                          onChange={(e) =>
                            update(provider.id, {
                              maxOutputTokens: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="form-grid three">
                      <label className="field-label">
                        Usage tier
                        <select
                          value={provider.tier}
                          onChange={(e) =>
                            update(provider.id, {
                              tier: e.target.value as "free" | "paid",
                            })
                          }
                        >
                          <option value="free">Free allowance</option>
                          <option value="paid">Paid provider</option>
                        </select>
                      </label>
                      <label className="field-label">
                        Shared account quota group
                        <input
                          value={
                            provider.quotaGroup ??
                            provider.provider ??
                            provider.id
                          }
                          onChange={(e) =>
                            update(provider.id, { quotaGroup: e.target.value })
                          }
                        />
                      </label>
                      <label className="field-label">
                        Concurrent requests
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={provider.maxConcurrent}
                          onChange={(e) =>
                            update(provider.id, {
                              maxConcurrent: Number(e.target.value),
                            })
                          }
                        />
                      </label>
                      {(
                        [
                          ["priority", "Priority (lowest first)"],
                          ["requestsPerMinute", "Requests / minute"],
                          ["tokensPerMinute", "Tokens / minute"],
                          ["requestsPerDay", "Requests / day"],
                          ["tokensPerDay", "Tokens / day"],
                          ["totalTokens", "Lifetime token cap (0 = none)"],
                        ] as const
                      ).map(([key, label]) => (
                        <label className="field-label" key={key}>
                          {label}
                          <input
                            type="number"
                            min={
                              key === "totalTokens" || key === "priority"
                                ? 0
                                : 1
                            }
                            value={provider[key]}
                            onChange={(e) =>
                              update(provider.id, {
                                [key]: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                      {(provider.provider ?? provider.id) === "workers-ai" && (
                        <label className="field-label">
                          Cloudflare neurons / day
                          <input
                            type="number"
                            min={256}
                            value={provider.dailyLimit}
                            onChange={(e) =>
                              update(provider.id, {
                                dailyLimit: Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      )}
                      {provider.tier === "paid" &&
                        (
                          [
                            [
                              "inputCostMicrosPerMillion",
                              "Input USD / million tokens",
                            ],
                            [
                              "outputCostMicrosPerMillion",
                              "Output USD / million tokens",
                            ],
                          ] as const
                        ).map(([key, label]) => (
                          <label className="field-label" key={key}>
                            {label}
                            <input
                              type="number"
                              min={0.000001}
                              step={0.01}
                              value={provider[key] / 1_000_000}
                              onChange={(e) =>
                                update(provider.id, {
                                  [key]: Math.round(
                                    Number(e.target.value) * 1_000_000,
                                  ),
                                })
                              }
                            />
                          </label>
                        ))}
                    </div>
                    <p>
                      Keys from the same account must share a quota group. The
                      strictest limits in that group apply to every key. A
                      lifetime cap does not reset when you replace a key.
                    </p>
                    {provider.provider === "opencode-zen" ? (
                      <p>
                        GLM 5.3 Flash includes reasoning automatically. Selected
                        edits allow up to 8,192 output tokens including
                        reasoning. The primary waits briefly for capacity before
                        trying backups.
                      </p>
                    ) : (
                      <label className="checkbox-line">
                        <input
                          type="checkbox"
                          checked={reasoningAvailable && provider.reasoning}
                          disabled={!reasoningAvailable}
                          onChange={(e) =>
                            update(provider.id, { reasoning: e.target.checked })
                          }
                        />{" "}
                        {reasoningAvailable
                          ? "Allow deeper reasoning"
                          : "Deeper reasoning unavailable"}{" "}
                        <span className="optional">
                          {reasoningAvailable
                            ? "compatible models only"
                            : "add a supported OpenAI or Gemini model"}
                        </span>
                      </label>
                    )}
                    <div className="provider-secret">
                      <label className="field-label">
                        Provider API key{" "}
                        {provider.hasApiKey && (
                          <span className="optional">stored</span>
                        )}
                        <input
                          type="password"
                          autoComplete="off"
                          value={provider.apiKey || ""}
                          onChange={(e) =>
                            update(provider.id, { apiKey: e.target.value })
                          }
                          placeholder={
                            provider.hasApiKey
                              ? "Enter a new key to replace it"
                              : "Only required for hosted providers"
                          }
                        />
                      </label>
                      {provider.hasApiKey && (
                        <label className="checkbox-line">
                          <input
                            type="checkbox"
                            checked={provider.clearApiKey === true}
                            onChange={(e) =>
                              update(provider.id, {
                                clearApiKey: e.target.checked,
                              })
                            }
                          />{" "}
                          Remove stored key
                        </label>
                      )}
                    </div>
                    {provider.provider === "groq" && (
                      <p>
                        Create a free key at{" "}
                        <a
                          href="https://console.groq.com/keys"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Groq API Keys
                        </a>
                        . Use a Free-plan account for free capacity. GPT-OSS
                        120B's published free allowance is 8,000 tokens/minute
                        and 200,000/day; it is a limited backup for this
                        workshop.
                      </p>
                    )}
                    <button
                      className="text-button danger-text"
                      onClick={() =>
                        setProviders((current) =>
                          current.filter((item) => item !== provider),
                        )
                      }
                    >
                      <Trash />
                      Remove provider
                    </button>
                  </article>
                );
              })}
            </div>
            <div className="admin-actions">
              <button
                className="button secondary"
                onClick={() =>
                  setProviders((current) => [...current, blankProvider()])
                }
              >
                <Plus />
                Add provider
              </button>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void save()}
              >
                {busy ? "Saving…" : "Save configuration"} <FloppyDisk />
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}
