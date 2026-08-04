/**
 * Ad wiring for the sponsored break. Both ids are public page content, so they
 * ship as `NEXT_PUBLIC_` values rather than secrets.
 *
 * Two Google products are in play:
 *  - the display unit (`ADSENSE_SLOT`), which just decorates the break;
 *  - H5 Games Ads (`H5_REWARDED`), the Ad Placement API, which is the only
 *    Google web format with a real rewarded flow. AdMob's rewarded SDK is
 *    app-only, and neither product server-verifies the view, so the cooldown
 *    remains the payout boundary.
 */
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "";
export const ADSENSE_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT ?? "";
export const H5_REWARDED = process.env.NEXT_PUBLIC_H5_REWARDED === "true";

function publisherConfigured(): boolean {
  return ADSENSE_CLIENT.startsWith("pub-");
}

/**
 * A web slot is bare digits. AdMob unit ids (`ca-app-pub-…/…`) never serve in a
 * browser, so anything else falls back to the placeholder rather than rendering
 * an `<ins>` that can only stay blank.
 */
export function adsenseConfigured(): boolean {
  return publisherConfigured() && /^\d+$/.test(ADSENSE_SLOT);
}

/**
 * H5 Games Ads has to be enabled on the AdSense account before it serves, so it
 * stays behind a flag; without it the break falls back to the timed house ad.
 */
export function rewardedConfigured(): boolean {
  return publisherConfigured() && H5_REWARDED;
}
