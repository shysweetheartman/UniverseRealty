"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AdSenseUnit } from "@/components/AdSenseUnit";
import { useSession } from "@/components/SessionProvider";
import { adsenseConfigured, rewardedConfigured } from "@/lib/ads";
import { requestRewardedAd } from "@/lib/adPlacement";
import {
  AD_REWARD_BUCKS,
  AD_WATCH_SECONDS,
  formatBucks,
} from "@/lib/game";

/** mm:ss for the cooldown countdown. */
function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * Counts down to `nextAvailableAt` locally so the button unlocks on time
 * instead of on the session poll.
 */
function useCooldown(nextAvailableAt: string | null): number {
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!nextAvailableAt) {
      setRemaining(0);
      return;
    }
    const readyAt = new Date(nextAvailableAt).getTime();
    const tick = () =>
      setRemaining(Math.max(0, Math.ceil((readyAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [nextAvailableAt]);

  return remaining;
}

/**
 * `rewarded` hands the break to Google's rewarded placement; `house` runs the
 * timed in-house spot, which is also where an unavailable rewarded ad lands.
 */
type Phase = "idle" | "rewarded" | "house" | "result";

export function AdBreakButton() {
  const { user, adReward, claimAdReward } = useSession();
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState("");
  const remaining = useCooldown(adReward.nextAvailableAt);
  const ready = adReward.available || remaining === 0;

  const start = async () => {
    if (!rewardedConfigured()) {
      setPhase("house");
      return;
    }

    setPhase("rewarded");
    const outcome = await requestRewardedAd();

    if (outcome === "unavailable") {
      setPhase("house");
      return;
    }

    if (outcome === "dismissed") {
      setResult("Break skipped — no reward this time.");
      setPhase("result");
      return;
    }

    const claim = await claimAdReward();
    setResult(
      claim.ok
        ? `Sponsor paid out ${formatBucks(claim.reward)}.`
        : (claim.error ?? "No reward this time"),
    );
    setPhase("result");
  };

  if (!user) return null;

  return (
    <>
      <button
        type="button"
        disabled={!ready || phase === "rewarded"}
        onClick={() => void start()}
        className="rounded-lg border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 font-medium text-amber-200 transition enabled:hover:bg-amber-400/20 disabled:opacity-40"
      >
        {phase === "rewarded"
          ? "Loading ad…"
          : ready
            ? `Watch ad +${formatBucks(AD_REWARD_BUCKS)}`
            : `Next ad ${formatCountdown(remaining)}`}
      </button>
      {phase === "house" ? (
        <AdBreakModal
          onClose={() => setPhase("idle")}
          onFinished={claimAdReward}
        />
      ) : null}
      {phase === "result" ? (
        <RewardedResult message={result} onClose={() => setPhase("idle")} />
      ) : null}
    </>
  );
}

/**
 * Google's rewarded placement renders its own full-screen creative, so all this
 * has to report is the payout.
 */
function RewardedResult({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored break result"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="panel w-full max-w-sm space-y-4 p-6 text-center">
        <p className="text-sm text-emerald-300">{message}</p>
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white transition hover:bg-indigo-400"
        >
          Back to the universe
        </button>
      </div>
    </div>,
    document.body,
  );
}

function AdBreakModal(props: {
  onClose: () => void;
  onFinished: () => Promise<{ ok: boolean; reward: number; error?: string }>;
}) {
  // The top bar is a blurred, positioned ancestor, which would clip a fixed
  // overlay rendered inside it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(<AdBreakOverlay {...props} />, document.body);
}

function AdBreakOverlay({
  onClose,
  onFinished,
}: {
  onClose: () => void;
  onFinished: () => Promise<{ ok: boolean; reward: number; error?: string }>;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [outcome, setOutcome] = useState<string | null>(null);
  const claimed = useRef(false);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.min(
        AD_WATCH_SECONDS,
        (Date.now() - startedAt) / 1000,
      );
      setElapsed(seconds);
      if (seconds < AD_WATCH_SECONDS || claimed.current) return;
      claimed.current = true;
      clearInterval(timer);
      void onFinished().then((result) =>
        setOutcome(
          result.ok
            ? `Sponsor paid out ${formatBucks(result.reward)}.`
            : (result.error ?? "No reward this time"),
        ),
      );
    }, 200);
    return () => clearInterval(timer);
  }, [onFinished]);

  const secondsLeft = Math.ceil(AD_WATCH_SECONDS - elapsed);
  const progress = (elapsed / AD_WATCH_SECONDS) * 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored break"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="panel w-full max-w-lg space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Sponsored break</h2>
          <span className="text-xs uppercase tracking-widest text-indigo-200/60">
            {outcome ? "complete" : `${secondsLeft}s left`}
          </span>
        </div>

        <div className="relative flex h-48 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-600/40 via-fuchsia-600/30 to-amber-400/30">
          <div className="text-center">
            <p className="text-2xl font-semibold">ORBITAL STORAGE CO.</p>
            <p className="mt-1 text-sm text-indigo-100/80">
              Warehousing your regolith since 2187.
            </p>
          </div>
          {/* Layered over the house ad so an unfilled unit shows artwork, not a void. */}
          {adsenseConfigured() ? (
            <AdSenseUnit className="absolute inset-0 h-full w-full" />
          ) : null}
          <span className="absolute right-3 top-3 rounded bg-black/50 px-2 py-0.5 text-[10px] uppercase tracking-widest text-white/70">
            ad
          </span>
        </div>

        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          className="h-2 overflow-hidden rounded-full bg-white/10"
        >
          <div
            className="h-full rounded-full bg-amber-300 transition-[width] duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>

        {outcome ? (
          <p className="text-sm text-emerald-300">{outcome}</p>
        ) : (
          <p className="text-sm text-indigo-100/70">
            Watch the full spot to earn {formatBucks(AD_REWARD_BUCKS)}. Closing
            early forfeits the reward.
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white transition hover:bg-indigo-400"
        >
          {outcome ? "Back to the universe" : "Skip and forfeit"}
        </button>
      </div>
    </div>
  );
}
