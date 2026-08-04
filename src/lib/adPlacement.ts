/**
 * Google H5 Games Ads (Ad Placement API) rewarded ads.
 *
 * https://developers.google.com/ad-placement/docs/reference — the API is a
 * queue on `window.adsbygoogle`: `adConfig` sets it up and `adBreak({type:
 * "reward"})` runs one placement, reporting the result through callbacks rather
 * than a promise.
 */
import { ADSENSE_CLIENT } from "@/lib/ads";

export type RewardedOutcome = "viewed" | "dismissed" | "unavailable";

/**
 * `adBreakDone` is the only callback guaranteed to fire, so it decides the
 * outcome for every placement that neither showed nor dismissed an ad. Every
 * other status (`noAdPreloaded`, `frequencyCapped`, `error`, …) means no ad was
 * watched, so the caller must fall back rather than pay out.
 */
export function outcomeForBreakStatus(
  status: string | undefined,
): RewardedOutcome {
  if (status === "viewed") return "viewed";
  if (status === "dismissed") return "dismissed";
  return "unavailable";
}

interface PlacementInfo {
  breakStatus?: string;
}

interface AdBreakOptions {
  type: "reward";
  name: string;
  beforeReward: (showAdFn: () => void) => void;
  adViewed: () => void;
  adDismissed: () => void;
  adBreakDone: (info: PlacementInfo) => void;
}

type AdBreakCall = AdBreakOptions | { preloadAdBreaks: string; sound: string };

const SCRIPT_ID = "ad-placement-api";

/**
 * Loads adsbygoogle.js in H5 games mode. `data-ad-frequency-hint` is required
 * by the API and only advises pacing; the real limit is the server cooldown.
 */
function loadAdPlacementApi(): void {
  if (document.getElementById(SCRIPT_ID)) return;

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.adFrequencyHint = "10m";
  script.dataset.adClient = `ca-${ADSENSE_CLIENT}`;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${ADSENSE_CLIENT}`;
  document.head.appendChild(script);

  queue({ preloadAdBreaks: "on", sound: "on" });
}

function queue(call: AdBreakCall): void {
  const win = window as Window & { adsbygoogle?: AdBreakCall[] };
  (win.adsbygoogle = win.adsbygoogle ?? []).push(call);
}

/**
 * Shows one rewarded placement and resolves once its outcome is known. Resolves
 * "unavailable" when no ad is served (including when the API itself never
 * loads, e.g. blocked by an ad blocker) so the caller can fall back.
 */
export function requestRewardedAd(timeoutMs = 6000): Promise<RewardedOutcome> {
  loadAdPlacementApi();

  return new Promise((resolve) => {
    let settled = false;
    let viewed = false;

    const settle = (outcome: RewardedOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    };

    // Nothing fires at all when the API script is blocked or never initialises,
    // and the timer only covers that window: it is cleared as soon as the ad is
    // offered, so a viewer is never cut off mid-spot.
    const timer = setTimeout(() => settle("unavailable"), timeoutMs);

    queue({
      type: "reward",
      name: "universe-bucks",
      beforeReward: (showAdFn) => {
        clearTimeout(timer);
        showAdFn();
      },
      adViewed: () => {
        viewed = true;
      },
      adDismissed: () => settle("dismissed"),
      adBreakDone: (info) =>
        settle(viewed ? "viewed" : outcomeForBreakStatus(info.breakStatus)),
    });
  });
}
