import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const posts = await prisma.gamePost.findMany({
    include: {
      author: { select: { id: true, username: true, firstName: true, lastName: true } },
      game: {
        include: {
          course: true,
          layout: true,
          players: { include: { user: { select: { id: true, username: true, firstName: true, lastName: true } } } },
          scores: { include: { hole: true, user: { select: { id: true, username: true } } } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return NextResponse.json(posts);
}
