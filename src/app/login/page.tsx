"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/SessionProvider";
import { STARTING_CREDITS, formatCredits } from "@/lib/game";

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useSession();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    await refresh();
    router.push("/");
  }

  return (
    <div className="mx-auto max-w-md">
      <form onSubmit={submit} className="panel space-y-4 p-6">
        <h1 className="text-xl font-semibold">
          {mode === "register" ? "Create your account" : "Welcome back"}
        </h1>
        <p className="text-sm text-indigo-100/70">
          New landlords start with {formatCredits(STARTING_CREDITS)}.
        </p>
        <label className="block text-sm">
          <span className="text-indigo-200/60">Username</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 outline-none focus:border-indigo-400"
            autoComplete="username"
          />
        </label>
        <label className="block text-sm">
          <span className="text-indigo-200/60">Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 outline-none focus:border-indigo-400"
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
          />
        </label>
        {error ? <p className="text-sm text-amber-300">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-indigo-500 px-4 py-2 font-medium text-white transition enabled:hover:bg-indigo-400 disabled:opacity-40"
        >
          {mode === "register" ? "Claim my account" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => setMode(mode === "register" ? "login" : "register")}
          className="w-full text-sm text-indigo-300 underline"
        >
          {mode === "register"
            ? "I already have an account"
            : "I need an account"}
        </button>
      </form>
    </div>
  );
}
