import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const addPlayerSchema = z.object({ userId: z.string() });

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: gameId } = await params;
  const body = await req.json();
  const parsed = addPlayerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const player = await prisma.gamePlayer.create({
    data: { gameId, userId: parsed.data.userId },
    include: { user: { select: { id: true, username: true, firstName: true, lastName: true } } },
  });

  return NextResponse.json(player, { status: 201 });
}
