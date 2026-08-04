import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api";
import { collectRent } from "@/lib/economy";

export async function POST() {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to collect rent", 401);

  const result = await collectRent(user.id);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    collected: result.collected,
    credits: result.credits,
  });
}
