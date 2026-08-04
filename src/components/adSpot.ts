import { rewardedConfigured } from "@/lib/ads";
import { requestRewardedAd } from "@/lib/adPlacement";
import { AD_WATCH_SECONDS } from "@/lib/game";

/** Set to true to abandon a spot in flight (the viewer closed the break). */
export interface Cancellation {
  current: boolean;
}

/**
 * Plays the in-house spot, reporting 0–100% until it completes. Resolves false
 * if the viewer bails out, which forfeits the reward.
 */
function playHouseSpot(
  onProgress: (percent: number) => void,
  cancelled: Cancellation,
): Promise<boolean> {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (cancelled.current) {
        clearInterval(timer);
        resolve(false);
        return;
      }
      const elapsed = (Date.now() - startedAt) / 1000;
      onProgress(Math.min(100, (elapsed / AD_WATCH_SECONDS) * 100));
      if (elapsed < AD_WATCH_SECONDS) return;
      clearInterval(timer);
      resolve(true);
    }, 200);
  });
}

/**
 * Plays one spot and resolves whether it earns a reward: a Google rewarded
 * placement when H5 games ads are live, otherwise — and whenever no ad is
 * served — the timed in-house spot.
 */
export async function playSpot(
  onProgress: (percent: number) => void,
  cancelled: Cancellation,
): Promise<boolean> {
  if (rewardedConfigured()) {
    const outcome = await requestRewardedAd();
    if (outcome === "viewed") return true;
    if (outcome === "dismissed") return false;
  }
  return playHouseSpot(onProgress, cancelled);
}
