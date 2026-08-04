"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatBucks } from "@/lib/game";

// three.js has no business running during SSR.
const SystemScene = dynamic(
  () => import("@/components/SystemScene").then((module) => module.SystemScene),
  {
    ssr: false,
    loading: () => (
      <p className="p-6 text-indigo-100/60">Plotting the orbits…</p>
    ),
  },
);

interface PlanetSummary {
  slug: string;
  name: string;
  bodyType: string;
  description: string;
  orbitAu: number;
  gridSize: number;
  basePrice: number;
  rentMultiplier: number;
  color: string;
  claimedParcels: number;
  totalParcels: number;
}

export default function SystemMapPage() {
  const router = useRouter();
  const [planets, setPlanets] = useState<PlanetSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/planets")
      .then((response) => response.json())
      .then((data) => setPlanets(data.planets ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="relative space-y-8">
      <section className="panel p-6">
        <h1 className="text-3xl font-semibold">Own the solar system.</h1>
        <p className="mt-2 max-w-2xl text-indigo-100/70">
          Universe Realty turns every celestial body into a grid of tradable
          parcels. Claim land, upgrade your holdings and collect rent in
          Universe Bucks every second, whether you are logged in or not.
        </p>
      </section>

      {loading ? (
        <p className="text-indigo-100/60">Scanning the system…</p>
      ) : (
        <>
        <section className="panel p-4">
          <div className="h-[22rem] overflow-hidden rounded-xl sm:h-[30rem]">
            <SystemScene
              bodies={planets}
              onSelect={(slug) => router.push(`/planet/${slug}`)}
            />
          </div>
          <p className="mt-3 text-xs text-indigo-100/50">
            Drag to orbit · scroll to zoom · click a body to survey its parcels
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {planets.map((planet) => (
            <Link
              key={planet.slug}
              href={`/planet/${planet.slug}`}
              className="panel group p-5 transition hover:border-indigo-300/40 hover:bg-white/10"
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-10 rounded-full shadow-[0_0_24px_rgba(255,255,255,0.25)]"
                  style={{ background: planet.color }}
                />
                <div>
                  <h2 className="text-lg font-medium">{planet.name}</h2>
                  <p className="text-xs uppercase tracking-widest text-indigo-200/60">
                    {planet.bodyType} · {planet.orbitAu} AU
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-indigo-100/70">
                {planet.description}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <dt className="text-indigo-200/50">From</dt>
                  <dd className="font-mono">{formatBucks(planet.basePrice)}</dd>
                </div>
                <div>
                  <dt className="text-indigo-200/50">Yield</dt>
                  <dd className="font-mono">{planet.rentMultiplier}x</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-indigo-200/50">Claimed</dt>
                  <dd className="font-mono">
                    {planet.claimedParcels} / {planet.totalParcels}
                  </dd>
                </div>
              </dl>
            </Link>
          ))}
        </section>
        </>
      )}
    </div>
  );
}
