import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { claimMarathonAd, startMarathon } from "@/lib/economy";

/** Opens (or resumes) a marathon run. */
export async function POST() {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to watch a marathon", 401);

  const result = await startMarathon(user.id);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    bucks: result.bucks,
    marathon: result.marathon,
  });
}

/** Pays out one spot of the run in progress. */
export async function PUT() {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to watch a marathon", 401);

  const result = await claimMarathonAd(user.id);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    reward: result.reward,
    bucks: result.bucks,
    marathon: result.marathon,
  });
}
