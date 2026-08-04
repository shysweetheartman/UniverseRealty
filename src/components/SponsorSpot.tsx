"use client";

import { AdSenseUnit } from "@/components/AdSenseUnit";
import { adsenseConfigured } from "@/lib/ads";

/**
 * The creative slot of a break: house artwork with a live AdSense unit layered
 * over it, so an unfilled unit shows artwork instead of a void.
 */
export function SponsorSpot() {
  return (
    <div className="relative flex h-48 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-600/40 via-fuchsia-600/30 to-amber-400/30">
      <div className="text-center">
        <p className="text-2xl font-semibold">ORBITAL STORAGE CO.</p>
        <p className="mt-1 text-sm text-indigo-100/80">
          Warehousing your regolith since 2187.
        </p>
      </div>
      {adsenseConfigured() ? (
        <AdSenseUnit className="absolute inset-0 h-full w-full" />
      ) : null}
      <span className="absolute right-3 top-3 rounded bg-black/50 px-2 py-0.5 text-[10px] uppercase tracking-widest text-white/70">
        ad
      </span>
    </div>
  );
}

export function SpotProgress({ percent }: { percent: number }) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className="h-2 overflow-hidden rounded-full bg-white/10"
    >
      <div
        className="h-full rounded-full bg-amber-300 transition-[width] duration-200"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
