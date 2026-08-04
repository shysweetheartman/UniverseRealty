"use client";

import { useEffect, useRef } from "react";
import { ADSENSE_CLIENT, ADSENSE_SLOT } from "@/lib/ads";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

const SCRIPT_ID = "adsbygoogle-js";

/**
 * Loads adsbygoogle.js once per document. It is injected imperatively rather
 * than with `next/script` because Next's `data-nscript` attribute makes AdSense
 * log "head tag doesn't support data-nscript attribute".
 */
function loadAdSense(): void {
  if (document.getElementById(SCRIPT_ID)) return;
  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.crossOrigin = "anonymous";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${ADSENSE_CLIENT}`;
  document.head.appendChild(script);
}

/**
 * One responsive AdSense display unit. The `<ins>` is handed to adsbygoogle
 * exactly once — pushing twice for the same element makes AdSense log "All
 * 'ins' elements in the DOM with class=adsbygoogle already have ads".
 *
 * An unfilled unit collapses to nothing, so callers should keep their own
 * artwork behind it instead of showing an empty box.
 */
export function AdSenseUnit({ className }: { className?: string }) {
  const pushed = useRef(false);

  useEffect(() => {
    if (pushed.current) return;
    pushed.current = true;
    loadAdSense();
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch {
      // An ad that fails to load must not take the sponsored break down with it.
    }
  }, []);

  return (
    <ins
      className={`adsbygoogle block ${className ?? ""}`}
      style={{ display: "block" }}
      data-ad-client={`ca-${ADSENSE_CLIENT}`}
      data-ad-slot={ADSENSE_SLOT}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
}
