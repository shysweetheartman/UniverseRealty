/**
 * AdSense wiring for the sponsored break.
 *
 * AdSense has no rewarded format or completion callback on the web — that is
 * AdMob/Ad Manager territory — so the unit below is an ordinary display ad and
 * the payout is gated by the server-side cooldown, not by the ad itself. Both
 * ids are public page content, so they ship as `NEXT_PUBLIC_` values; when they
 * are unset the app falls back to an in-house placeholder spot.
 */
export const ADSENSE_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "";
export const ADSENSE_SLOT = process.env.NEXT_PUBLIC_ADSENSE_SLOT ?? "";

export function adsenseConfigured(): boolean {
  return ADSENSE_CLIENT.startsWith("pub-") && ADSENSE_SLOT.length > 0;
}
