import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { jsonError, parseBody } from "@/lib/api";
import { prisma } from "@/lib/db";

const schema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: Request) {
  const body = await parseBody(request, schema);
  if (!body.ok) return body.response;

  const user = await prisma.user.findUnique({
    where: { username: body.data.username.toLowerCase() },
  });
  if (!user || !verifyPassword(body.data.password, user.passwordHash)) {
    return jsonError("Invalid username or password", 401);
  }
  await setSessionCookie(user.id);

  return NextResponse.json({
    user: { id: user.id, username: user.username, credits: user.credits },
  });
}
