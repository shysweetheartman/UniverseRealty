"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/SessionProvider";
import {
  MAX_UPGRADE_LEVEL,
  formatCredits,
  upgradeCost,
} from "@/lib/game";

export default function PortfolioPage() {
  const { user, parcels, pendingRent, portfolioValue, loading, refresh } =
    useSession();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  if (loading) return <p className="text-indigo-100/60">Loading holdings…</p>;

  if (!user) {
    return (
      <p className="text-indigo-100/70">
        <Link href="/login" className="text-indigo-300 underline">
          Sign in
        </Link>{" "}
        to see your holdings.
      </p>
    );
  }

  async function upgrade(parcelId: string) {
    setBusyId(parcelId);
    setStatus(null);
    const response = await fetch("/api/parcels/upgrade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parcelId }),
    });
    const data = await response.json();
    setBusyId(null);
    if (!response.ok) {
      setStatus(data.error ?? "Upgrade failed");
      return;
    }
    await refresh();
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3">
        <Stat label="Credits" value={formatCredits(user.credits)} />
        <Stat label="Pending rent" value={formatCredits(pendingRent)} />
        <Stat label="Portfolio value" value={formatCredits(portfolioValue)} />
      </section>

      {status ? <p className="text-amber-300">{status}</p> : null}

      {parcels.length === 0 ? (
        <p className="text-indigo-100/70">
          No parcels yet. Head to the{" "}
          <Link href="/" className="text-indigo-300 underline">
            system map
          </Link>{" "}
          and claim your first plot.
        </p>
      ) : (
        <section className="space-y-3">
          {parcels.map((parcel) => {
            const maxed = parcel.upgradeLevel >= MAX_UPGRADE_LEVEL;
            const cost = maxed
              ? 0
              : upgradeCost(parcel.planet, {
                  rarity: parcel.rarity,
                  upgradeLevel: parcel.upgradeLevel,
                });
            return (
              <article
                key={parcel.id}
                className="panel flex flex-wrap items-center gap-4 p-4"
              >
                <span
                  className="h-8 w-8 rounded-full"
                  style={{ background: parcel.planet.color }}
                />
                <div>
                  <h2 className="font-medium">
                    {parcel.planet.name} · {parcel.x}, {parcel.y}
                  </h2>
                  <p className="text-xs uppercase tracking-widest text-indigo-200/60">
                    {parcel.rarity} · level {parcel.upgradeLevel}/
                    {MAX_UPGRADE_LEVEL}
                  </p>
                </div>
                <div className="ml-auto flex flex-wrap items-center gap-6 text-sm">
                  <Field label="Rent / day" value={formatCredits(parcel.rentPerDay)} />
                  <Field label="Pending" value={formatCredits(parcel.pendingRent)} />
                  <Field label="Value" value={formatCredits(parcel.value)} />
                  <button
                    type="button"
                    disabled={maxed || busyId === parcel.id}
                    onClick={() => void upgrade(parcel.id)}
                    className="rounded-lg bg-indigo-500 px-3 py-1.5 font-medium text-white transition enabled:hover:bg-indigo-400 disabled:opacity-40"
                  >
                    {maxed ? "Maxed" : `Upgrade ${formatCredits(cost)}`}
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-5">
      <p className="text-xs uppercase tracking-widest text-indigo-200/60">
        {label}
      </p>
      <p className="mt-1 font-mono text-xl">{value}</p>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-widest text-indigo-200/50">
        {label}
      </p>
      <p className="font-mono">{value}</p>
    </div>
  );
}
