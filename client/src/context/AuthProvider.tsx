import React, { useEffect, useState, useCallback, type ReactNode } from "react";
import { authApi } from "../api/authApi";
import { hasAuthSession } from "../api/client";
import { AuthContext } from "./AuthContext";
import type { UserSession } from "../types";

export interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState<boolean>(hasAuthSession());

  const loadSession = useCallback(async (isMounted: () => boolean = () => true) => {
    try {
      const result = await authApi.me();
      if (isMounted()) {
        setSession({ user: result.user, business: result.business });
      }
      return result;
    } catch {
      if (isMounted()) {
        setSession(null);
      }
      return null;
    } finally {
      if (isMounted()) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Check for an active session (stored JWT in Supabase mode, or CSRF cookie in Express mode).
    if (!hasAuthSession()) {
      setLoading(false);
      return;
    }

    Promise.resolve().then(() => {
      if (active) {
        loadSession(() => active);
      }
    });
    return () => {
      active = false;
    };
  }, [loadSession]);

  useEffect(() => {
    const handleUnauthorized = () => {
      setSession(null);
    };
    window.addEventListener("stockroom:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("stockroom:unauthorized", handleUnauthorized);
  }, []);

  const login = async (identifier: string, password: string) => {
    const result = await authApi.login({ email: identifier, password });
    setSession({ user: result.user, business: result.business });
    return result;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    } finally {
      setSession(null);
    }
  };

  const updateBusiness = (updatedBusiness: any) => {
    setSession((curr) => (curr ? { ...curr, business: updatedBusiness } : curr));
  };

  const updateSession = (newSession: any) => {
    setSession((curr) => {
      if (!curr) return newSession;
      return {
        ...curr,
        user: newSession.user || curr.user,
        business: newSession.business || curr.business,
      };
    });
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        account: session?.user || null,
        business: session?.business || null,
        loading,
        login,
        logout,
        updateBusiness,
        updateSession,
        refetchSession: loadSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
