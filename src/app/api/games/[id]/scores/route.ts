import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const upsertSchema = z.object({
  holeId: z.string(),
  holeNumber: z.number().int().min(1),
  strokes: z.number().int().min(1).max(20),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const scores = await prisma.score.findMany({
    where: { gameId: id },
    include: {
      user: { select: { id: true, username: true, firstName: true, lastName: true } },
      hole: true,
    },
  });
  return NextResponse.json(scores);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: gameId } = await params;
  const body = await req.json();
  const parsed = upsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { holeId, holeNumber, strokes } = parsed.data;

  const score = await prisma.score.upsert({
    where: {
      gameId_userId_holeId: { gameId, userId: session.user.id, holeId },
    },
    update: { strokes },
    create: { gameId, userId: session.user.id, holeId, holeNumber, strokes },
  });

  return NextResponse.json(score);
}
