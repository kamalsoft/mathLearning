"use client";

import { useEffect, useState, type ReactNode } from "react";

export type SocialProvider = "google" | "github" | "apple" | "microsoft" | "discord";
type LiveProvider = "google" | "github";

// Placeholders for other providers: listed so the layout is ready, not yet wired to any OAuth app.
const PLACEHOLDERS: { id: SocialProvider; label: string }[] = [
  { id: "apple", label: "Apple" },
  { id: "microsoft", label: "Microsoft" },
  { id: "discord", label: "Discord" },
];

const NOT_SET_UP = "Social sign-in is not set up yet. Use email and password, or ask the administrator.";

// Friendly text for the ?auth_error= code the OAuth callback redirects with. Unknown codes get the generic line.
export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code === "pending") return "Your account is waiting for approval from the administrator.";
  if (code === "rejected") return "This account was not approved. Contact the administrator.";
  if (code === "paused") return "This account is paused. Contact the administrator.";
  if (code === "disabled") return "This account is disabled. Contact the administrator.";
  if (code === "email_in_use") return "That email already has an account. Sign in with your email and password, or contact the administrator.";
  return "Sign-in did not complete. Try again.";
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" className="shrink-0">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.4-1.6 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
      <path fill="#34A853" d="M3.9 7.4l3.2 2.4C8 7.7 9.8 6.3 12 6.3c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.4 2.5 5.3 4.5 3.9 7.4z" />
      <path fill="#FBBC05" d="M2.5 12c0 1.5.4 2.9 1.1 4.1l3.4-2.6c-.2-.5-.3-1-.3-1.5s.1-1 .3-1.5L3.6 7.9C2.9 9.1 2.5 10.5 2.5 12z" />
      <path fill="#4285F4" d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3.1-2.5c-.9.6-2 1-3.3 1-2.6 0-4.8-1.7-5.6-4.1l-3.3 2.6C5.3 19.5 8.4 21.5 12 21.5z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" className="shrink-0">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.16.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.73 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.59.23 2.76.11 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56C20.22 21.38 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

// Social sign-in buttons. Google and GitHub link to the OAuth start route when the server has both id and secret set.
export default function SocialButtons({ onSocial }: { onSocial?: (provider: SocialProvider) => void }) {
  const [note, setNote] = useState<string | null>(null);
  const [enabled, setEnabled] = useState<Record<LiveProvider, boolean> | null>(null);

  useEffect(() => {
    fetch("/api/auth/oauth/status")
      .then((r) => (r.ok ? (r.json() as Promise<Record<LiveProvider, boolean>>) : null))
      .then((s) => setEnabled(s ?? { google: false, github: false }))
      .catch(() => setEnabled({ google: false, github: false }));
  }, []);

  const handle = (provider: SocialProvider) => {
    if (onSocial) onSocial(provider);
    else setNote(NOT_SET_UP);
  };

  const live = (id: LiveProvider, label: string, mark: ReactNode) =>
    enabled?.[id] ? (
      <a key={id} href={`/api/auth/oauth/${id}/start`} className="auth-social-btn auth-social-live">
        {mark}
        <span>Continue with {label}</span>
      </a>
    ) : (
      <button key={id} type="button" aria-disabled="true" className="auth-social-btn" onClick={() => handle(id)}>
        {mark}
        <span>Continue with {label}</span>
        <span className="auth-chip">{enabled ? "Not set up yet" : "Checking…"}</span>
      </button>
    );

  return (
    <div className="space-y-3">
      <div className="auth-social">
        {live("google", "Google", <GoogleMark />)}
        {live("github", "GitHub", <GitHubMark />)}
      </div>
      <div className="auth-social auth-social-more" aria-label="More sign-in options">
        {PLACEHOLDERS.map((p) => (
          <button key={p.id} type="button" aria-disabled="true" className="auth-social-btn" onClick={() => handle(p.id)}>
            <span aria-hidden="true" className="auth-social-dot" />
            <span>Continue with {p.label}</span>
            <span className="auth-chip">Coming soon</span>
          </button>
        ))}
      </div>
      <p aria-live="polite" className={note ? "auth-note" : "sr-only"}>{note}</p>
      <div className="auth-divider" role="presentation"><span>or</span></div>
    </div>
  );
}
