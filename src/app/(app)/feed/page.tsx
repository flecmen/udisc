"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatScore } from "@/types";

type Post = {
  id: string;
  caption?: string;
  photoUrl?: string;
  createdAt: string;
  author: { id: string; username: string; firstName: string; lastName: string };
  game: {
    id: string;
    course: { name: string };
    layout: { name: string; holeCount: number };
    players: { user: { id: string; username: string; firstName: string; lastName: string } }[];
    scores: { userId: string; holeNumber: number; strokes: number; hole: { par: number } }[];
  };
};

function PlayerFinalScore({ userId, scores, totalPar }: { userId: string; scores: Post["game"]["scores"]; totalPar: number }) {
  const userScores = scores.filter((s) => s.userId === userId);
  const total = userScores.reduce((sum, s) => sum + s.strokes, 0);
  if (total === 0) return null;
  return <span className="text-sm font-semibold">{formatScore(total, totalPar)}</span>;
}

export default function FeedPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/posts")
      .then((r) => r.json())
      .then((data) => { setPosts(data); setLoading(false); });
  }, []);

  return (
    <div className="max-w-lg mx-auto px-4 py-4">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold text-gray-900">🥏 Feed</h1>
        <Link
          href="/game/new"
          className="px-4 py-2 bg-green-600 text-white rounded-full text-sm font-semibold active:bg-green-700 touch-manipulation"
        >
          + New Game
        </Link>
      </div>

      {loading && (
        <div className="text-center py-16 text-gray-400">Loading…</div>
      )}

      {!loading && posts.length === 0 && (
        <div className="text-center py-16">
          <div className="text-4xl mb-3">🏌️</div>
          <p className="text-gray-500">No games posted yet.</p>
          <Link href="/game/new" className="text-green-600 font-medium mt-2 inline-block">
            Start your first game →
          </Link>
        </div>
      )}

      <div className="space-y-4">
        {posts.map((post) => {
          const totalPar = post.game.scores.reduce((sum, s, _, arr) => {
            const unique = arr.filter((x) => x.holeNumber === s.holeNumber)[0];
            return sum + (unique === s ? s.hole.par : 0);
          }, 0);

          const parPerHole = post.game.layout.holeCount > 0
            ? post.game.scores
                .filter((s) => s.userId === post.game.players[0]?.user.id)
                .reduce((sum, s) => sum + s.hole.par, 0)
            : 0;

          return (
            <div key={post.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              {post.photoUrl && (
                <img src={post.photoUrl} alt="Game photo" className="w-full h-48 object-cover" />
              )}
              <div className="p-4">
                <div className="text-xs text-gray-400 mb-1">
                  {new Date(post.createdAt).toLocaleDateString("cs-CZ")} · {post.game.course.name}
                </div>
                <div className="text-xs text-green-600 mb-2">
                  Layout: {post.game.layout.name} · {post.game.layout.holeCount} holes
                </div>

                {post.caption && (
                  <p className="text-sm text-gray-700 mb-3">{post.caption}</p>
                )}

                <div className="border-t pt-3 space-y-1">
                  {post.game.players.map((p, i) => {
                    const userScores = post.game.scores.filter((s) => s.userId === p.user.id);
                    const total = userScores.reduce((sum, s) => sum + s.strokes, 0);
                    const par = userScores.reduce((sum, s) => sum + s.hole.par, 0);
                    return (
                      <div key={p.user.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-400 w-4">{i + 1}.</span>
                          <span className="text-sm font-medium">{p.user.firstName} {p.user.lastName}</span>
                        </div>
                        {total > 0 && (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500">{total} strokes</span>
                            <span className={`text-sm font-bold ${
                              total - par < 0 ? "text-blue-600" : total - par > 0 ? "text-red-500" : "text-gray-600"
                            }`}>
                              {formatScore(total, par)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="text-xs text-gray-400 mt-3">
                  Posted by @{post.author.username}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
