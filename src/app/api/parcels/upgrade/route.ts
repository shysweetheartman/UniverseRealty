import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { upgradeParcel } from "@/lib/economy";

const schema = z.object({ parcelId: z.string().min(1) });

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to upgrade parcels", 401);

  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;

  const result = await upgradeParcel(user.id, body.data.parcelId);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    parcel: result.parcel,
    credits: result.credits,
    banked: result.banked,
  });
}
