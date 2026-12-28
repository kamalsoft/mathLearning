"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { PublicUser } from "@/lib/auth/userStore";
import { clearMirror } from "@/lib/localStorageAdapter";
import { applyUserTheme } from "@/lib/theme";

export type AuthStatus = "loading" | "anonymous" | "signedIn";

interface AuthCtx {
  user: PublicUser | null;
  status: AuthStatus;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

// Loads /api/auth/me once on mount. Forms call refresh() after sign-up or sign-in.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setStatus("anonymous");
        return;
      }
      const body = (await res.json()) as { user: PublicUser };
      setUser(body.user);
      setStatus("signedIn");
    } catch {
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => undefined);
    clearMirror();
    setUser(null);
    setStatus("anonymous");
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // The account's theme (demo always light) applies on every page, not only when Settings is open.
  useEffect(() => (user ? applyUserTheme(user) : undefined), [user]);

  const value = useMemo<AuthCtx>(() => ({ user, status, refresh, signOut }), [user, status, refresh, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
