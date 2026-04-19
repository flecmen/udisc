import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createGameSchema = z.object({
  courseId: z.string(),
  layoutId: z.string(),
  playerIds: z.array(z.string()).default([]),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = createGameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { courseId, layoutId, playerIds } = parsed.data;

  const allPlayerIds = Array.from(new Set([session.user.id, ...playerIds]));

  const game = await prisma.game.create({
    data: {
      courseId,
      layoutId,
      creatorId: session.user.id,
      players: {
        create: allPlayerIds.map((userId) => ({ userId })),
      },
    },
    include: {
      course: true,
      layout: { include: { holes: { orderBy: { number: "asc" } } } },
      players: { include: { user: { select: { id: true, username: true, firstName: true, lastName: true } } } },
    },
  });

  return NextResponse.json(game, { status: 201 });
}

export async function GET() {
  const games = await prisma.game.findMany({
    include: {
      course: true,
      layout: true,
      creator: { select: { id: true, username: true, firstName: true, lastName: true } },
      players: { include: { user: { select: { id: true, username: true, firstName: true, lastName: true } } } },
      post: true,
      _count: { select: { scores: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return NextResponse.json(games);
}
