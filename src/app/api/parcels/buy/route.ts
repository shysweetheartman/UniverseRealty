import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { buyParcel } from "@/lib/economy";

const schema = z.object({
  slug: z.string().min(1),
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
});

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError("Sign in to claim parcels", 401);

  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;

  const result = await buyParcel(user.id, body.data);
  if (!result.ok) return jsonError(result.message, result.status);

  return NextResponse.json({
    parcel: result.parcel,
    credits: result.credits,
  });
}
