"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import ScoreCard from "@/components/ScoreCard";

const HoleMap = dynamic(() => import("@/components/HoleMap"), { ssr: false });

type Hole = {
  id: string;
  number: number;
  par: number;
  name?: string;
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
};

type Player = {
  user: { id: string; username: string; firstName: string; lastName: string };
};

type Score = {
  userId: string;
  holeId: string;
  holeNumber: number;
  strokes: number;
  hole: { par: number };
};

type Game = {
  id: string;
  status: string;
  course: { name: string };
  layout: { name: string; holes: Hole[] };
  players: Player[];
  scores: Score[];
};

type SessionUser = { id: string; username: string; firstName: string; lastName: string };

export default function GamePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [game, setGame] = useState<Game | null>(null);
  const [scores, setScores] = useState<Score[]>([]);
  const [currentHole, setCurrentHole] = useState(0);
  const [session, setSession] = useState<{ user: SessionUser } | null>(null);
  const [saving, setSaving] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);

  const holes = game?.layout.holes ?? [];
  const isLastTab = currentHole >= holes.length;

  useEffect(() => {
    fetch("/api/auth/session").then((r) => r.json()).then(setSession);
    fetch(`/api/games/${id}`)
      .then((r) => r.json())
      .then((data: Game) => { setGame(data); setScores(data.scores); });
  }, [id]);

  function getScore(userId: string, holeId: string) {
    return scores.find((s) => s.userId === userId && s.holeId === holeId)?.strokes ?? 0;
  }

  function getTotalStrokes(userId: string) {
    return scores.filter((s) => s.userId === userId).reduce((sum, s) => sum + s.strokes, 0);
  }

  function getTotalPar(userId: string) {
    const holeIds = new Set(scores.filter((s) => s.userId === userId).map((s) => s.holeId));
    return holes.filter((h) => holeIds.has(h.id)).reduce((sum, h) => sum + h.par, 0);
  }

  async function updateScore(holeId: string, holeNumber: number, delta: number) {
    if (!session?.user.id) return;
    const currentStrokes = getScore(session.user.id, holeId);
    const newStrokes = Math.max(1, currentStrokes + delta);
    if (newStrokes === currentStrokes && delta < 0 && currentStrokes === 1) return;

    setScores((prev) => {
      const existing = prev.find((s) => s.userId === session.user.id && s.holeId === holeId);
      const hole = holes.find((h) => h.id === holeId)!;
      if (existing) return prev.map((s) => s.userId === session.user.id && s.holeId === holeId ? { ...s, strokes: newStrokes } : s);
      return [...prev, { userId: session.user.id, holeId, holeNumber, strokes: newStrokes, hole: { par: hole.par } }];
    });

    setSaving(true);
    await fetch(`/api/games/${id}/scores`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ holeId, holeNumber, strokes: newStrokes }),
    });
    setSaving(false);
  }

  function scrollTabIntoView(index: number) {
    const container = tabsRef.current;
    if (!container) return;
    const tab = container.children[index] as HTMLElement;
    if (tab) tab.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  function goToTab(index: number) {
    setCurrentHole(index);
    scrollTabIntoView(index);

    if (index < holes.length) {
      fetch(`/api/games/${id}/scores`)
        .then((r) => r.json())
        .then((data: Score[]) => setScores(data));
    }
  }

  if (!game) return <div className="flex items-center justify-center h-full text-gray-400">Loading…</div>;

  const hole = holes[currentHole];

  return (
    <div className="flex flex-col h-full bg-gray-50">
      <div className="bg-white border-b border-gray-100 px-3 py-2">
        <div className="flex items-center gap-2 mb-1">
          <button onClick={() => router.back()} className="text-gray-400 touch-manipulation text-lg">←</button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-gray-900 text-sm truncate">{game.course.name}</div>
            <div className="text-xs text-gray-400">{game.layout.name}</div>
          </div>
          {saving && <span className="text-xs text-gray-400">Saving…</span>}
        </div>

        <div ref={tabsRef} className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
          {holes.map((h, i) => {
            const myScore = session ? getScore(session.user.id, h.id) : 0;
            const isActive = currentHole === i;
            return (
              <button
                key={h.id}
                onClick={() => goToTab(i)}
                className={`flex-none flex flex-col items-center justify-center w-10 h-10 rounded-lg text-xs font-bold touch-manipulation transition-colors ${
                  isActive ? "bg-green-600 text-white" : myScore > 0 ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"
                }`}
              >
                <span>{h.number}</span>
                {myScore > 0 && !isActive && <span className="text-[9px] opacity-70">{myScore}</span>}
              </button>
            );
          })}
          <button
            onClick={() => goToTab(holes.length)}
            className={`flex-none flex items-center justify-center w-10 h-10 rounded-lg text-xs font-bold touch-manipulation transition-colors ${
              isLastTab ? "bg-green-600 text-white" : "bg-gray-100 text-gray-500"
            }`}
          >
            ✓
          </button>
        </div>
      </div>

      {!isLastTab && hole && (
        <div className="flex-1 flex flex-col overflow-hidden">
          <HoleMap
            startLat={hole.startLat}
            startLng={hole.startLng}
            endLat={hole.endLat}
            endLng={hole.endLng}
            className="h-[40%] w-full"
          />

          <div className="flex items-center justify-between px-4 py-2 bg-white border-b border-gray-100">
            <div>
              <span className="text-lg font-bold text-gray-900">Hole {hole.number}</span>
              {hole.name && <span className="text-sm text-gray-400 ml-2">{hole.name}</span>}
            </div>
            <div className="text-sm text-gray-500">Par {hole.par}</div>
          </div>

          <div className="flex-1 overflow-y-auto bg-white divide-y divide-gray-50">
            {game.players.map((p) => (
              <ScoreCard
                key={p.user.id}
                username={p.user.username}
                firstName={p.user.firstName}
                lastName={p.user.lastName}
                strokes={getScore(p.user.id, hole.id)}
                par={hole.par}
                totalStrokes={getTotalStrokes(p.user.id)}
                totalPar={getTotalPar(p.user.id)}
                isCurrentUser={p.user.id === session?.user.id}
                onIncrement={() => updateScore(hole.id, hole.number, 1)}
                onDecrement={() => updateScore(hole.id, hole.number, -1)}
              />
            ))}
          </div>

          <div className="flex justify-between px-4 py-3 bg-white border-t border-gray-100 gap-3">
            <button
              onClick={() => goToTab(currentHole - 1)}
              disabled={currentHole === 0}
              className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-semibold disabled:opacity-30 active:bg-gray-200 touch-manipulation"
            >
              ← Prev
            </button>
            <button
              onClick={() => goToTab(currentHole + 1)}
              className="flex-1 py-3 rounded-xl bg-green-600 text-white font-semibold active:bg-green-700 touch-manipulation"
            >
              {currentHole === holes.length - 1 ? "Finish →" : "Next →"}
            </button>
          </div>
        </div>
      )}

      {isLastTab && (
        <div className="flex-1 overflow-y-auto px-4 py-4">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Summary</h2>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-4">
            {game.players
              .map((p) => ({
                user: p.user,
                total: getTotalStrokes(p.user.id),
                par: getTotalPar(p.user.id),
              }))
              .sort((a, b) => a.total - b.total)
              .map((entry, rank) => (
                <div key={entry.user.id} className="flex items-center gap-3 px-4 py-3 border-b border-gray-50 last:border-0">
                  <span className="text-lg font-bold text-gray-300 w-6">{rank + 1}</span>
                  <div className="flex-1">
                    <div className="font-semibold text-sm">{entry.user.firstName} {entry.user.lastName}</div>
                    <div className="text-xs text-gray-400">@{entry.user.username}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm text-gray-500">{entry.total} strokes</div>
                    <div className={`text-base font-bold ${
                      entry.total - entry.par < 0 ? "text-blue-600" : entry.total - entry.par > 0 ? "text-red-500" : "text-gray-700"
                    }`}>
                      {entry.total === 0 ? "—" : entry.total - entry.par === 0 ? "E" : entry.total - entry.par > 0 ? `+${entry.total - entry.par}` : `${entry.total - entry.par}`}
                    </div>
                  </div>
                </div>
              ))}
          </div>

          <button
            onClick={() => router.push(`/game/${id}/summary`)}
            className="w-full py-4 bg-green-600 text-white font-semibold rounded-xl text-base active:bg-green-700 touch-manipulation"
          >
            Post Game Results
          </button>

          <button
            onClick={() => router.push("/feed")}
            className="w-full py-4 text-gray-500 font-medium rounded-xl text-base active:bg-gray-100 touch-manipulation mt-2"
          >
            Skip & go to Feed
          </button>
        </div>
      )}
    </div>
  );
}
