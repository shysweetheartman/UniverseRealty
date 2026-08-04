"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A full-screen dialog. It portals to `document.body` because the header that
 * renders these buttons is a positioned, blurred ancestor that would otherwise
 * clip a `fixed` overlay to the header strip.
 */
export function ModalShell({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="panel w-full max-w-lg space-y-4 p-6">{children}</div>
    </div>,
    document.body,
  );
}
