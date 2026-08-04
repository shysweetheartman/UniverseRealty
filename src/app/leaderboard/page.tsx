"use client";

import { useEffect, useState } from "react";
import { formatCredits } from "@/lib/game";

interface Row {
  username: string;
  parcels: number;
  credits: number;
  portfolioValue: number;
  dailyRent: number;
}

export default function LeaderboardPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leaderboard")
      .then((response) => response.json())
      .then((data) => setRows(data.leaderboard ?? []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-indigo-100/60">Tallying deeds…</p>;

  return (
    <div className="panel overflow-x-auto p-5">
      <h1 className="mb-4 text-xl font-semibold">Wealthiest landlords</h1>
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-widest text-indigo-200/60">
          <tr>
            <th className="py-2">#</th>
            <th>Landlord</th>
            <th className="text-right">Parcels</th>
            <th className="text-right">Rent / day</th>
            <th className="text-right">Net worth</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.username} className="border-t border-white/10">
              <td className="py-2 font-mono text-indigo-200/60">{index + 1}</td>
              <td>{row.username}</td>
              <td className="text-right font-mono">{row.parcels}</td>
              <td className="text-right font-mono">
                {formatCredits(row.dailyRent)}
              </td>
              <td className="text-right font-mono">
                {formatCredits(row.portfolioValue + row.credits)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <p className="mt-4 text-indigo-100/70">No landlords yet. Be the first.</p>
      ) : null}
    </div>
  );
}
