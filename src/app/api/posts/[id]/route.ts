import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createPostSchema = z.object({
  caption: z.string().max(500).optional(),
  photoUrl: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: gameId } = await params;
  const body = await req.json();
  const parsed = createPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  await prisma.game.update({
    where: { id: gameId },
    data: { status: "FINISHED", finishedAt: new Date() },
  });

  const post = await prisma.gamePost.create({
    data: { gameId, authorId: session.user.id, ...parsed.data },
  });

  return NextResponse.json(post, { status: 201 });
}
