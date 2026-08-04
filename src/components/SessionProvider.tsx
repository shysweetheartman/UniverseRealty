"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { MARATHON_ADS, type AdRewardStatus, type MarathonStatus } from "@/lib/game";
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
  marathon: MarathonStatus;
  loading: boolean;
  refresh: () => Promise<void>;
  collectRent: () => Promise<number>;
  claimAdReward: () => Promise<AdClaim>;
  startMarathon: () => Promise<AdClaim>;
  claimMarathonAd: () => Promise<AdClaim>;
  logout: () => Promise<void>;
}

export interface AdClaim {
  ok: boolean;
  reward: number;
  error?: string;
  /** Present for marathon calls, so a run can page itself without re-reading state. */
  marathon?: MarathonStatus;
}

const LOCKED_AD_REWARD: AdRewardStatus = {
  available: false,
  secondsRemaining: 0,
  nextAvailableAt: null,
};

const NO_MARATHON: MarathonStatus = {
  watched: 0,
  remaining: MARATHON_ADS,
  active: false,
  canStart: false,
  secondsUntilNextRun: 0,
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [parcels, setParcels] = useState<SerializedParcel[]>([]);
  const [pendingRent, setPendingRent] = useState(0);
  const [portfolioValue, setPortfolioValue] = useState(0);
  const [adReward, setAdReward] = useState<AdRewardStatus>(LOCKED_AD_REWARD);
  const [marathon, setMarathon] = useState<MarathonStatus>(NO_MARATHON);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/me", { cache: "no-store" });
    const data = await response.json();
    setUser(data.user ?? null);
    setParcels(data.parcels ?? []);
    setPendingRent(data.pendingRent ?? 0);
    setPortfolioValue(data.portfolioValue ?? 0);
    setAdReward(data.adReward ?? LOCKED_AD_REWARD);
    setMarathon(data.marathon ?? NO_MARATHON);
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

  const claim = useCallback(
    async (url: string, method: string): Promise<AdClaim> => {
      const response = await fetch(url, { method });
      const data = await response.json();
      if (data.marathon) setMarathon(data.marathon);
      if (typeof data.bucks === "number") {
        setUser((current) =>
          current ? { ...current, bucks: data.bucks } : current,
        );
      }
      if (!response.ok) {
        return {
          ok: false,
          reward: 0,
          error: data.error ?? "No reward this time",
          marathon: data.marathon,
        };
      }
      return {
        ok: true,
        reward: data.reward ?? 0,
        marathon: data.marathon,
      };
    },
    [],
  );

  const claimAdReward = useCallback(async () => {
    const result = await claim("/api/ads/reward", "POST");
    await refresh();
    return result;
  }, [claim, refresh]);

  const startMarathon = useCallback(
    () => claim("/api/ads/marathon", "POST"),
    [claim],
  );

  // Marathon spots land every few seconds, so they patch the balance in place
  // rather than re-fetching the whole session sixty times.
  const claimMarathonAd = useCallback(
    () => claim("/api/ads/marathon", "PUT"),
    [claim],
  );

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
      marathon,
      loading,
      refresh,
      collectRent,
      claimAdReward,
      startMarathon,
      claimMarathonAd,
      logout,
    }),
    [
      user,
      parcels,
      pendingRent,
      portfolioValue,
      adReward,
      marathon,
      loading,
      refresh,
      collectRent,
      claimAdReward,
      startMarathon,
      claimMarathonAd,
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
