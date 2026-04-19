import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const game = await prisma.game.findUnique({
    where: { id },
    include: {
      course: true,
      layout: { include: { holes: { orderBy: { number: "asc" } } } },
      creator: { select: { id: true, username: true, firstName: true, lastName: true } },
      players: { include: { user: { select: { id: true, username: true, firstName: true, lastName: true } } } },
      scores: true,
      post: true,
    },
  });
  if (!game) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(game);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();

  if (body.status === "FINISHED") {
    const game = await prisma.game.update({
      where: { id },
      data: { status: "FINISHED", finishedAt: new Date() },
    });
    return NextResponse.json(game);
  }

  return NextResponse.json({ error: "Invalid operation" }, { status: 400 });
}
