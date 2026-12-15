import { useEffect, useRef, useState } from "react";
import type { User } from "../../shared/portfolio";
import { api, ApiError, message } from "../lib/api";
import { Notice } from "./ui";
import "./GoogleSignIn.css";

type GoogleAccounts = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    auto_select: boolean;
    callback: (result: { credential: string }) => void;
  }) => void;
  renderButton: (
    element: HTMLElement,
    options: {
      type: "standard";
      theme: "outline";
      size: "large";
      text: "continue_with";
      shape: "rectangular";
      width: number;
    },
  ) => void;
};
const accounts = () =>
  (
    window as Window & {
      google?: { accounts: { id: GoogleAccounts } };
    }
  ).google?.accounts.id;
let scriptPromise: Promise<GoogleAccounts> | undefined;
function loadGoogle(): Promise<GoogleAccounts> {
  const loaded = accounts();
  if (loaded) return Promise.resolve(loaded);
  if (!scriptPromise) {
    scriptPromise = new Promise<GoogleAccounts>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      const timeout = window.setTimeout(fail, 15_000);
      function fail() {
        window.clearTimeout(timeout);
        script.remove();
        reject(
          new Error(
            "Google sign-in could not load. Try again or use email and password.",
          ),
        );
      }
      script.onerror = fail;
      script.onload = () => {
        window.clearTimeout(timeout);
        const google = accounts();
        if (google) resolve(google);
        else fail();
      };
      document.head.append(script);
    }).catch((error: unknown) => {
      scriptPromise = undefined;
      throw error;
    });
  }
  return scriptPromise;
}

export function GoogleSignIn({
  disabled,
  onSuccess,
  onBusyChange,
  onLinkChange,
}: {
  disabled: boolean;
  onSuccess: (user: User) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  onLinkChange: (linking: boolean) => void;
}) {
  const button = useRef<HTMLDivElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const callbacks = useRef({ disabled, onSuccess, onBusyChange, onLinkChange });
  callbacks.current = { disabled, onSuccess, onBusyChange, onLinkChange };
  const active = useRef(true);
  const submitting = useRef(false);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [credential, setCredential] = useState("");
  const [password, setPassword] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [retryIn, setRetryIn] = useState(0);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (!retryIn) return;
    const timer = window.setTimeout(
      () => setRetryIn((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [retryIn]);
  useEffect(() => {
    if (credential) passwordInput.current?.focus();
  }, [credential]);

  async function submit(token: string, existingPassword?: string) {
    if (submitting.current || callbacks.current.disabled || retryIn) return;
    submitting.current = true;
    callbacks.current.onBusyChange(true);
    setError("");
    try {
      const result = await api<{ user: User }>("/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential: token, password: existingPassword }),
      });
      if (active.current) await callbacks.current.onSuccess(result.user);
    } catch (e) {
      if (!active.current) return;
      if (
        e instanceof ApiError &&
        ["google_password_required", "google_password_incorrect"].includes(
          e.code,
        )
      ) {
        setCredential(token);
        callbacks.current.onLinkChange(true);
      } else if (!(e instanceof ApiError && e.status === 429)) {
        setCredential("");
        setPassword("");
        setReady(false);
        callbacks.current.onLinkChange(false);
      }
      if (e instanceof ApiError && e.status === 429)
        setRetryIn(Math.min(60, e.retryAfter || 60));
      setError(message(e));
    } finally {
      submitting.current = false;
      if (active.current) callbacks.current.onBusyChange(false);
    }
  }
  // Keep the Google callback current without reinitializing its global client
  // whenever a password field or parent form changes.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    setReady(false);
    void (async () => {
      try {
        const { clientId } = await api<{ clientId: string | null }>(
          "/auth/google/config",
        );
        if (cancelled || !clientId) return;
        setEnabled(true);
        const google = await loadGoogle();
        if (cancelled) return;
        const { nonce } = await api<{ nonce: string }>(
          "/auth/google/challenge",
          { method: "POST" },
        );
        if (cancelled || !button.current) return;
        google.initialize({
          client_id: clientId,
          nonce,
          auto_select: false,
          callback: (result) => {
            if (!cancelled) void submitRef.current(result.credential);
          },
        });
        let previousWidth = 0;
        const render = () => {
          if (!button.current || cancelled) return;
          const width = Math.floor(
            Math.min(400, button.current.parentElement!.clientWidth),
          );
          if (width < 200 || width === previousWidth) return;
          previousWidth = width;
          button.current.replaceChildren();
          google.renderButton(button.current, {
            type: "standard",
            theme: "outline",
            size: "large",
            text: "continue_with",
            shape: "rectangular",
            width,
          });
        };
        render();
        observer = new ResizeObserver(render);
        observer.observe(button.current.parentElement!);
        setReady(true);
      } catch (e) {
        if (!cancelled) {
          setEnabled(true);
          setError(message(e));
        }
      }
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      button.current?.replaceChildren();
    };
  }, [attempt]);

  function restart() {
    setCredential("");
    setPassword("");
    setError("");
    callbacks.current.onLinkChange(false);
    setAttempt((value) => value + 1);
  }
  return (
    <div className="google-sign-in" hidden={!enabled}>
      {error && <Notice>{error}</Notice>}
      <div
        ref={button}
        className="google-sign-in-button"
        hidden={!!credential || !ready}
        inert={disabled || retryIn > 0}
      />
      {credential ? (
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(credential, password);
          }}
        >
          <label>
            Existing account password
            <input
              ref={passwordInput}
              type="password"
              autoComplete="current-password"
              required
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button
            className="button primary"
            disabled={disabled || retryIn > 0}
            type="submit"
          >
            {disabled
              ? "Connecting…"
              : retryIn
                ? `Try again in ${retryIn}s`
                : "Connect Google and continue"}
          </button>
          <button
            type="button"
            className="text-button centered"
            onClick={restart}
            disabled={disabled}
          >
            Use another sign-in method
          </button>
        </form>
      ) : !ready ? (
        error ? (
          <button
            type="button"
            className="button secondary"
            onClick={restart}
            disabled={disabled || retryIn > 0}
          >
            {retryIn ? `Try again in ${retryIn}s` : "Try Google again"}
          </button>
        ) : (
          <p role="status">Loading Google sign-in…</p>
        )
      ) : retryIn > 0 ? (
        <p role="status">Try again in {retryIn}s</p>
      ) : null}
      {!credential && (
        <div className="auth-divider">
          <span>or use email</span>
        </div>
      )}
    </div>
  );
}
