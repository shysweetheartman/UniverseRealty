"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AdBreakButton } from "@/components/AdBreak";
import { AdMarathonButton } from "@/components/AdMarathon";
import { useSession } from "@/components/SessionProvider";
import { CURRENCY_NAME, formatBucks } from "@/lib/game";

const LINKS = [
  { href: "/", label: "System Map" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export function TopBar() {
  const { user, bucks, pendingRent, collectRent, logout } = useSessionBar();
  const pathname = usePathname();
  const [collecting, setCollecting] = useState(false);

  return (
    <header className="relative border-b border-white/10 bg-black/30 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-wide">
          <span className="text-indigo-300">UNIVERSE</span> REALTY
        </Link>
        <nav className="flex gap-1 text-sm">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-lg px-3 py-1.5 transition ${
                pathname === link.href
                  ? "bg-white/15 text-white"
                  : "text-indigo-100/70 hover:bg-white/10"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {user ? (
            <>
              <span
                title={CURRENCY_NAME}
                className="rounded-lg bg-emerald-400/10 px-3 py-1.5 font-mono text-emerald-200"
              >
                {formatBucks(bucks)}
              </span>
              <button
                type="button"
                disabled={collecting || pendingRent <= 0}
                onClick={async () => {
                  setCollecting(true);
                  await collectRent();
                  setCollecting(false);
                }}
                className="rounded-lg bg-indigo-500 px-3 py-1.5 font-medium text-white transition enabled:hover:bg-indigo-400 disabled:opacity-40"
              >
                Collect {formatBucks(pendingRent)}
              </button>
              <AdBreakButton />
              <AdMarathonButton />
              <span className="text-indigo-100/70">{user.username}</span>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-indigo-100/70 hover:bg-white/10"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-indigo-500 px-3 py-1.5 font-medium text-white hover:bg-indigo-400"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function useSessionBar() {
  const session = useSession();
  return { ...session, bucks: session.user?.bucks ?? 0 };
}
