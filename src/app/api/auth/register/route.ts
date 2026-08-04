import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { prisma } from "@/lib/db";
import { STARTING_CREDITS } from "@/lib/game";

const schema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(24, "Username must be at most 24 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Use letters, numbers and underscores only"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(request: Request) {
  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;

  const username = body.data.username.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) return jsonError("That username is already claimed", 409);

  const user = await prisma.user.create({
    data: {
      username,
      passwordHash: hashPassword(body.data.password),
      credits: STARTING_CREDITS,
    },
  });
  await setSessionCookie(user.id);

  return NextResponse.json({
    user: { id: user.id, username: user.username, credits: user.credits },
  });
}
