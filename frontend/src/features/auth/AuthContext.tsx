import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, tokenStore, UNAUTHORIZED_EVENT } from "../../lib/api";
import type { TokenResponse, User } from "../../lib/types";
import { Loading } from "../../components/ui/primitives";

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (t: TokenResponse) => void;
  signOut: () => void;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [hasToken, setHasToken] = useState(() => !!tokenStore.get());
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, enabled: hasToken, retry: false, staleTime: 5 * 60_000 });

  const signOut = useCallback(() => {
    tokenStore.clear();
    setHasToken(false);
    qc.clear();
  }, [qc]);

  const signIn = useCallback((t: TokenResponse) => {
    tokenStore.set(t.access_token);
    qc.setQueryData(["me"], t.user);
    setHasToken(true);
  }, [qc]);

  const setUser = useCallback((u: User) => qc.setQueryData(["me"], u), [qc]);

  // The API client fires this when a stored token is rejected (expired or revoked).
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, signOut);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, signOut);
  }, [signOut]);

  const value = useMemo<AuthState>(() => ({ user: hasToken ? me.data ?? null : null, loading: hasToken && me.isPending, signIn, signOut, setUser }),
    [hasToken, me.data, me.isPending, signIn, signOut, setUser]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-dvh place-items-center"><Loading label="Checking session" /></div>;
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}
