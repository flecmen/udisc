"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatScore } from "@/types";

type Player = { user: { id: string; username: string; firstName: string; lastName: string } };
type Score = { userId: string; holeId: string; strokes: number; hole: { par: number } };
type Game = {
  id: string;
  course: { name: string };
  layout: { name: string; holeCount: number };
  players: Player[];
  scores: Score[];
};

export default function SummaryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [game, setGame] = useState<Game | null>(null);
  const [caption, setCaption] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`/api/games/${id}`).then((r) => r.json()).then(setGame);
  }, [id]);

  function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handlePost() {
    setPosting(true);
    let photoUrl: string | undefined;

    if (photoFile) {
      const fd = new FormData();
      fd.append("file", photoFile);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      if (res.ok) {
        const data = await res.json();
        photoUrl = data.url;
      }
    }

    await fetch(`/api/posts/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption: caption || undefined, photoUrl }),
    });

    setPosting(false);
    router.replace("/feed");
  }

  if (!game) return <div className="flex items-center justify-center h-full text-gray-400">Loading…</div>;

  const playerStats = game.players.map((p) => {
    const userScores = game.scores.filter((s) => s.userId === p.user.id);
    const total = userScores.reduce((sum, s) => sum + s.strokes, 0);
    const par = userScores.reduce((sum, s) => sum + s.hole.par, 0);
    return { ...p.user, total, par };
  }).sort((a, b) => a.total - b.total);

  return (
    <div className="max-w-lg mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => router.back()} className="text-gray-400 text-xl touch-manipulation">←</button>
        <h1 className="text-xl font-bold text-gray-900">Post Results</h1>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
        <div className="text-sm text-gray-500 mb-1">{game.course.name}</div>
        <div className="text-xs text-green-600 mb-3">{game.layout.name} · {game.layout.holeCount} holes</div>

        <div className="space-y-2">
          {playerStats.map((p, i) => (
            <div key={p.id} className="flex items-center gap-3">
              <span className="text-gray-300 font-bold w-5">{i + 1}</span>
              <div className="flex-1 text-sm font-medium">{p.firstName} {p.lastName}</div>
              <div className="text-right">
                <div className="text-xs text-gray-400">{p.total} strokes</div>
                <div className={`text-sm font-bold ${
                  p.total === 0 ? "text-gray-300" :
                  p.total - p.par < 0 ? "text-blue-600" :
                  p.total - p.par > 0 ? "text-red-500" :
                  "text-gray-700"
                }`}>
                  {p.total > 0 ? formatScore(p.total, p.par) : "—"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Caption (optional)</label>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Add a comment about the game…"
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-base resize-none focus:outline-none focus:ring-2 focus:ring-green-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Photo (optional)</label>
          {photoPreview ? (
            <div className="relative">
              <img src={photoPreview} alt="Preview" className="w-full h-40 object-cover rounded-xl" />
              <button
                onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                className="absolute top-2 right-2 bg-black/50 text-white rounded-full w-7 h-7 flex items-center justify-center text-sm touch-manipulation"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full py-4 border-2 border-dashed border-gray-300 rounded-xl text-gray-400 text-sm active:bg-gray-50 touch-manipulation"
            >
              📷 Add photo
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handlePhoto}
          />
        </div>
      </div>

      <button
        onClick={handlePost}
        disabled={posting}
        className="w-full py-4 bg-green-600 text-white font-semibold rounded-xl text-base active:bg-green-700 disabled:opacity-50 touch-manipulation"
      >
        {posting ? "Posting…" : "Post to Feed"}
      </button>
    </div>
  );
}
