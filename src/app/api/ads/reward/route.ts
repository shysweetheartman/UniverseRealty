import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { claimAdReward } from "@/lib/economy";

export async function POST() {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to watch a sponsored break", 401);

  const result = await claimAdReward(user.id);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    reward: result.reward,
    bucks: result.bucks,
    adReward: result.adReward,
  });
}
