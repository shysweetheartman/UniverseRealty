"use client";

import { useEffect, useState } from "react";
import { ModalShell } from "@/components/ModalShell";
import { SponsorSpot, SpotProgress } from "@/components/SponsorSpot";
import { useSession } from "@/components/SessionProvider";
import { playSpot } from "@/components/adSpot";
import {
  MARATHON_ADS,
  MARATHON_MIN_SECONDS_BETWEEN_ADS,
  formatBucks,
} from "@/lib/game";

/** Hours:minutes, for the day-long wait between marathons. */
function formatWait(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function AdMarathonButton() {
  const { user, marathon } = useSession();
  const [open, setOpen] = useState(false);
  const available = marathon.active || marathon.canStart;

  if (!user) return null;

  return (
    <>
      <button
        type="button"
        disabled={!available}
        onClick={() => setOpen(true)}
        className="rounded-lg border border-fuchsia-300/40 bg-fuchsia-400/10 px-3 py-1.5 font-medium text-fuchsia-200 transition enabled:hover:bg-fuchsia-400/20 disabled:opacity-40"
      >
        {available
          ? `Marathon ${marathon.remaining} ads`
          : `Marathon in ${formatWait(marathon.secondsUntilNextRun)}`}
      </button>
      {open ? <AdMarathonModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * Runs spots back to back until the run is spent or the viewer exits. Each spot
 * is claimed on its own, so exiting midway keeps everything earned so far.
 */
function AdMarathonModal({ onClose }: { onClose: () => void }) {
  const { startMarathon, claimMarathonAd } = useSession();
  const [percent, setPercent] = useState(0);
  const [watched, setWatched] = useState(0);
  const [remaining, setRemaining] = useState(MARATHON_ADS);
  const [earned, setEarned] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // A fresh flag per run: sharing one across effect re-runs would let a new
    // run un-cancel the old one and have two loops claiming spots at once.
    const flag = { current: false };

    const run = async () => {
      const opened = await startMarathon();
      if (!opened.ok) {
        setNote(opened.error ?? "The marathon is not available right now");
        return;
      }
      setWatched(opened.marathon?.watched ?? 0);
      setRemaining(opened.marathon?.remaining ?? MARATHON_ADS);

      let lastClaimAt = 0;

      while (!flag.current) {
        setPercent(0);
        const earnedSpot = await playSpot(setPercent, flag);
        if (flag.current) return;

        // The server rejects spots that land inside its minimum gap, so hold
        // back a short spot rather than burning a request that cannot pay.
        const sinceClaim = Date.now() - lastClaimAt;
        const gap = MARATHON_MIN_SECONDS_BETWEEN_ADS * 1000;
        if (lastClaimAt > 0 && sinceClaim < gap) {
          await new Promise((resolve) => setTimeout(resolve, gap - sinceClaim));
          if (flag.current) return;
        }

        if (!earnedSpot) {
          setNote("That spot was skipped, so the marathon stopped here.");
          return;
        }

        const claim = await claimMarathonAd();
        if (!claim.ok) {
          setNote(claim.error ?? "No reward this time");
          return;
        }

        lastClaimAt = Date.now();
        setEarned((total) => total + claim.reward);
        setWatched(claim.marathon?.watched ?? 0);
        setRemaining(claim.marathon?.remaining ?? 0);

        if ((claim.marathon?.remaining ?? 0) === 0) {
          setNote("Marathon complete. That is the lot for today.");
          return;
        }
      }
    };

    void run();

    return () => {
      flag.current = true;
    };
  }, [startMarathon, claimMarathonAd]);

  return (
    <ModalShell label="Ad marathon">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Ad marathon</h2>
        <span className="text-xs uppercase tracking-widest text-indigo-200/60">
          ad {Math.min(watched + 1, MARATHON_ADS)} of {MARATHON_ADS}
        </span>
      </div>

      <SponsorSpot />
      <SpotProgress percent={percent} />

      <div className="flex items-center justify-between text-sm">
        <span className="text-emerald-300">
          Earned {formatBucks(earned)} this run
        </span>
        <span className="text-indigo-100/70">{remaining} ads left</span>
      </div>

      {note ? <p className="text-sm text-amber-200">{note}</p> : null}

      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white transition hover:bg-indigo-400"
      >
        {note ? "Back to the universe" : "Exit marathon (keep earnings)"}
      </button>
    </ModalShell>
  );
}
