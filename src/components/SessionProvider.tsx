"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { AdRewardStatus } from "@/lib/game";
import type { SerializedParcel } from "@/lib/portfolio";

export interface SessionUser {
  id: string;
  username: string;
  bucks: number;
}

interface SessionState {
  user: SessionUser | null;
  parcels: SerializedParcel[];
  pendingRent: number;
  portfolioValue: number;
  adReward: AdRewardStatus;
  loading: boolean;
  refresh: () => Promise<void>;
  collectRent: () => Promise<number>;
  claimAdReward: () => Promise<{ ok: boolean; reward: number; error?: string }>;
  logout: () => Promise<void>;
}

const LOCKED_AD_REWARD: AdRewardStatus = {
  available: false,
  secondsRemaining: 0,
  nextAvailableAt: null,
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [parcels, setParcels] = useState<SerializedParcel[]>([]);
  const [pendingRent, setPendingRent] = useState(0);
  const [portfolioValue, setPortfolioValue] = useState(0);
  const [adReward, setAdReward] = useState<AdRewardStatus>(LOCKED_AD_REWARD);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/me", { cache: "no-store" });
    const data = await response.json();
    setUser(data.user ?? null);
    setParcels(data.parcels ?? []);
    setPendingRent(data.pendingRent ?? 0);
    setPortfolioValue(data.portfolioValue ?? 0);
    setAdReward(data.adReward ?? LOCKED_AD_REWARD);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => void refresh(), 15000);
    return () => clearInterval(timer);
  }, [user, refresh]);

  const collectRent = useCallback(async () => {
    const response = await fetch("/api/rent/collect", { method: "POST" });
    const data = await response.json();
    await refresh();
    return data.collected ?? 0;
  }, [refresh]);

  const claimAdReward = useCallback(async () => {
    const response = await fetch("/api/ads/reward", { method: "POST" });
    const data = await response.json();
    await refresh();
    if (!response.ok) {
      return { ok: false, reward: 0, error: data.error ?? "No reward this time" };
    }
    return { ok: true, reward: data.reward ?? 0 };
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
  }, [refresh]);

  const value = useMemo<SessionState>(
    () => ({
      user,
      parcels,
      pendingRent,
      portfolioValue,
      adReward,
      loading,
      refresh,
      collectRent,
      claimAdReward,
      logout,
    }),
    [
      user,
      parcels,
      pendingRent,
      portfolioValue,
      adReward,
      loading,
      refresh,
      collectRent,
      claimAdReward,
      logout,
    ],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used inside a SessionProvider");
  }
  return context;
}
