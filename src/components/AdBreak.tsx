"use client";

import { useCallback, useEffect, useState } from "react";
import { ModalShell } from "@/components/ModalShell";
import { SponsorSpot, SpotProgress } from "@/components/SponsorSpot";
import { useSession, type AdClaim } from "@/components/SessionProvider";
import { playSpot } from "@/components/adSpot";
import { AD_REWARD_BUCKS, formatBucks } from "@/lib/game";

const AUTO_PLAY_KEY = "universe-realty.auto-ads";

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

/** Auto-play survives reloads, so the preference lives in localStorage. */
function useAutoPlay(): [boolean, (next: boolean) => void] {
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    setAuto(window.localStorage.getItem(AUTO_PLAY_KEY) === "on");
  }, []);

  const update = useCallback((next: boolean) => {
    setAuto(next);
    window.localStorage.setItem(AUTO_PLAY_KEY, next ? "on" : "off");
  }, []);

  return [auto, update];
}

export function AdBreakButton() {
  const { user, adReward, claimAdReward } = useSession();
  const [open, setOpen] = useState(false);
  const [auto, setAuto] = useAutoPlay();
  const remaining = useCooldown(adReward.nextAvailableAt);
  const ready = adReward.available || remaining === 0;

  // Auto-play only reacts to the cooldown reaching zero, so a viewer who closes
  // a break early is not immediately handed another one.
  useEffect(() => {
    if (auto && ready && !open) setOpen(true);
  }, [auto, ready, open]);

  if (!user) return null;

  return (
    <>
      <button
        type="button"
        disabled={!ready}
        onClick={() => setOpen(true)}
        className="rounded-lg border border-amber-300/40 bg-amber-400/10 px-3 py-1.5 font-medium text-amber-200 transition enabled:hover:bg-amber-400/20 disabled:opacity-40"
      >
        {ready
          ? `Watch ad +${formatBucks(AD_REWARD_BUCKS)}`
          : `Next ad ${formatCountdown(remaining)}`}
      </button>

      <button
        type="button"
        role="switch"
        aria-checked={auto}
        aria-label="Play ads automatically when the timer resets"
        onClick={() => setAuto(!auto)}
        className={`rounded-lg border px-2 py-1.5 text-xs uppercase tracking-widest transition ${
          auto
            ? "border-emerald-300/50 bg-emerald-400/20 text-emerald-200"
            : "border-white/15 text-indigo-100/60 hover:bg-white/5"
        }`}
      >
        auto {auto ? "on" : "off"}
      </button>

      {open ? (
        <AdBreakModal
          onClose={() => setOpen(false)}
          onFinished={claimAdReward}
        />
      ) : null}
    </>
  );
}

function AdBreakModal({
  onClose,
  onFinished,
}: {
  onClose: () => void;
  onFinished: () => Promise<AdClaim>;
}) {
  const [percent, setPercent] = useState(0);
  const [outcome, setOutcome] = useState<string | null>(null);

  useEffect(() => {
    // A fresh flag per run: sharing one across effect re-runs would let a new
    // run un-cancel the old one and leave two spots playing at once.
    const flag = { current: false };

    void playSpot(setPercent, flag).then(async (earned) => {
      if (flag.current) return;
      if (!earned) {
        setOutcome("Break skipped — no reward this time.");
        return;
      }
      setPercent(100);
      const result = await onFinished();
      setOutcome(
        result.ok
          ? `Sponsor paid out ${formatBucks(result.reward)}.`
          : (result.error ?? "No reward this time"),
      );
    });

    return () => {
      flag.current = true;
    };
  }, [onFinished]);

  return (
    <ModalShell label="Sponsored break">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Sponsored break</h2>
        <span className="text-xs uppercase tracking-widest text-indigo-200/60">
          {outcome ? "complete" : `${Math.round(percent)}%`}
        </span>
      </div>

      <SponsorSpot />
      <SpotProgress percent={percent} />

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
    </ModalShell>
  );
}
