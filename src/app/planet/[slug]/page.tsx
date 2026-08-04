"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "@/components/SessionProvider";
import {
  RARITY_RENT_MULTIPLIER,
  formatCredits,
  parcelPrice,
  rarityFor,
  rentPerDay,
  type Rarity,
} from "@/lib/game";

interface PlanetDetail {
  slug: string;
  name: string;
  bodyType: string;
  description: string;
  orbitAu: number;
  gridSize: number;
  basePrice: number;
  rentMultiplier: number;
  color: string;
}

interface ClaimedParcel {
  id: string;
  x: number;
  y: number;
  rarity: Rarity;
  upgradeLevel: number;
  ownerId: string;
  ownerName: string;
}

const RARITY_COLOR: Record<Rarity, string> = {
  common: "#64748b",
  uncommon: "#22c55e",
  rare: "#3b82f6",
  epic: "#a855f7",
  legendary: "#f59e0b",
};

export default function PlanetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { user, refresh } = useSession();
  const [planet, setPlanet] = useState<PlanetDetail | null>(null);
  const [claimed, setClaimed] = useState<ClaimedParcel[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch(`/api/planets/${slug}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setPlanet(data.planet);
    setClaimed(data.claimed ?? []);
    setViewerId(data.viewerId ?? null);
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const claimedByKey = useMemo(() => {
    const map = new Map<string, ClaimedParcel>();
    for (const parcel of claimed) map.set(`${parcel.x}:${parcel.y}`, parcel);
    return map;
  }, [claimed]);

  if (!planet) return <p className="text-indigo-100/60">Approaching orbit…</p>;

  const selectedRarity = selected
    ? rarityFor(planet.slug, selected.x, selected.y)
    : null;
  const selectedOwner = selected
    ? claimedByKey.get(`${selected.x}:${selected.y}`)
    : undefined;
  const selectedPrice =
    selectedRarity !== null ? parcelPrice(planet, selectedRarity) : 0;

  async function buy() {
    if (!selected) return;
    setBusy(true);
    setStatus(null);
    const response = await fetch("/api/parcels/buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, x: selected.x, y: selected.y }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.error ?? "Purchase failed");
      return;
    }
    setStatus("Parcel claimed.");
    await Promise.all([load(), refresh()]);
  }

  return (
    <div className="space-y-6">
      <div className="panel flex flex-wrap items-center gap-4 p-5">
        <span
          className="h-12 w-12 rounded-full shadow-[0_0_30px_rgba(255,255,255,0.3)]"
          style={{ background: planet.color }}
        />
        <div>
          <h1 className="text-2xl font-semibold">{planet.name}</h1>
          <p className="text-sm text-indigo-100/70">{planet.description}</p>
        </div>
        <div className="ml-auto text-right text-sm">
          <p className="font-mono">{formatCredits(planet.basePrice)} base</p>
          <p className="text-indigo-200/60">{planet.rentMultiplier}x yield</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="panel overflow-x-auto p-4">
          <div
            className="grid gap-[2px]"
            style={{
              gridTemplateColumns: `repeat(${planet.gridSize}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: planet.gridSize * planet.gridSize }).map(
              (_, index) => {
                const x = index % planet.gridSize;
                const y = Math.floor(index / planet.gridSize);
                const owned = claimedByKey.get(`${x}:${y}`);
                const rarity = rarityFor(planet.slug, x, y);
                const isSelected = selected?.x === x && selected?.y === y;
                const mine = owned && owned.ownerId === viewerId;
                return (
                  <button
                    key={`${x}:${y}`}
                    type="button"
                    aria-label={`Parcel ${x},${y} (${rarity})`}
                    onClick={() => setSelected({ x, y })}
                    className={`aspect-square rounded-[2px] transition ${
                      isSelected ? "ring-2 ring-white" : ""
                    }`}
                    style={{
                      background: owned
                        ? mine
                          ? "#34d399"
                          : "#ef4444"
                        : RARITY_COLOR[rarity],
                      opacity: owned ? 1 : 0.55,
                    }}
                  />
                );
              },
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-xs text-indigo-100/70">
            {(Object.keys(RARITY_COLOR) as Rarity[]).map((rarity) => (
              <span key={rarity} className="flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-[2px]"
                  style={{ background: RARITY_COLOR[rarity], opacity: 0.55 }}
                />
                {rarity} ({RARITY_RENT_MULTIPLIER[rarity]}x rent)
              </span>
            ))}
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[2px] bg-emerald-400" /> yours
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[2px] bg-red-500" /> taken
            </span>
          </div>
        </div>

        <aside className="panel h-fit p-5">
          {!selected || !selectedRarity ? (
            <p className="text-sm text-indigo-100/70">
              Select a parcel on the grid to inspect it.
            </p>
          ) : (
            <div className="space-y-3">
              <h2 className="text-lg font-medium">
                Parcel {selected.x}, {selected.y}
              </h2>
              <p
                className="inline-block rounded-md px-2 py-0.5 text-xs uppercase tracking-widest"
                style={{ background: RARITY_COLOR[selectedRarity] }}
              >
                {selectedRarity}
              </p>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-indigo-200/60">Price</dt>
                  <dd className="font-mono">{formatCredits(selectedPrice)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-indigo-200/60">Rent / day</dt>
                  <dd className="font-mono">
                    {formatCredits(
                      rentPerDay(planet, {
                        rarity: selectedRarity,
                        upgradeLevel: selectedOwner?.upgradeLevel ?? 0,
                      }),
                    )}
                  </dd>
                </div>
                {selectedOwner ? (
                  <div className="flex justify-between">
                    <dt className="text-indigo-200/60">Owner</dt>
                    <dd>{selectedOwner.ownerName}</dd>
                  </div>
                ) : null}
              </dl>

              {selectedOwner ? (
                <p className="text-sm text-indigo-100/70">
                  This parcel is already claimed.
                </p>
              ) : user ? (
                <button
                  type="button"
                  onClick={() => void buy()}
                  disabled={busy}
                  className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white transition enabled:hover:bg-indigo-400 disabled:opacity-40"
                >
                  {busy ? "Filing deed…" : `Claim for ${formatCredits(selectedPrice)}`}
                </button>
              ) : (
                <Link
                  href="/login"
                  className="block w-full rounded-lg bg-indigo-500 px-4 py-2 text-center font-medium text-white hover:bg-indigo-400"
                >
                  Sign in to claim
                </Link>
              )}
              {status ? (
                <p className="text-sm text-amber-300">{status}</p>
              ) : null}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
