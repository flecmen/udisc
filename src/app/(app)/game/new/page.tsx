"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Hole = { id: string; number: number; par: number };
type Layout = { id: string; name: string; holeCount: number; holes: Hole[] };
type Course = { id: string; name: string; layouts: Layout[] };
type User = { id: string; username: string; firstName: string; lastName: string };

function NewGameForm() {
  const router = useRouter();
  const params = useSearchParams();
  const initialCourseId = params.get("courseId") ?? "";

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState(initialCourseId);
  const [selectedLayoutId, setSelectedLayoutId] = useState("");
  const [playerSearch, setPlayerSearch] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<{ user: User } | null>(null);

  useEffect(() => {
    fetch("/api/courses").then((r) => r.json()).then(setCourses);
    fetch("/api/auth/session").then((r) => r.json()).then(setSession);
  }, []);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId);

  function getLayoutHoleCount(layout: Layout) {
    return layout.holes.length || layout.holeCount;
  }

  useEffect(() => {
    if (!playerSearch.trim()) return;
    const timer = setTimeout(() => {
      fetch(`/api/users?q=${encodeURIComponent(playerSearch)}`)
        .then((r) => r.json())
        .then((users: User[]) => {
          const myId = session?.user.id;
          setSearchResults(users.filter((u) => u.id !== myId && !selectedPlayers.find((p) => p.id === u.id)));
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [playerSearch, session, selectedPlayers]);

  function addPlayer(user: User) {
    setSelectedPlayers((prev) => [...prev, user]);
    setPlayerSearch("");
    setSearchResults([]);
  }

  function removePlayer(id: string) {
    setSelectedPlayers((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleCreate() {
    if (!selectedCourseId || !selectedLayoutId) return;
    setLoading(true);
    const res = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        courseId: selectedCourseId,
        layoutId: selectedLayoutId,
        playerIds: selectedPlayers.map((p) => p.id),
      }),
    });
    const game = await res.json();
    setLoading(false);
    if (res.ok) router.push(`/game/${game.id}`);
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => router.back()} className="text-gray-500 text-xl touch-manipulation">←</button>
        <h1 className="text-xl font-bold text-gray-900">New Game</h1>
      </div>

      <div className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Course</label>
          <select
            value={selectedCourseId}
            onChange={(e) => { setSelectedCourseId(e.target.value); setSelectedLayoutId(""); }}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl text-base bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            <option value="">Select a course…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {selectedCourse && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Layout</label>
            <div className="space-y-2">
              {selectedCourse.layouts.map((l) => (
                <button
                  key={l.id}
                  onClick={() => setSelectedLayoutId(l.id)}
                  className={`w-full px-4 py-3 rounded-xl border text-left transition-colors touch-manipulation ${
                    selectedLayoutId === l.id
                      ? "border-green-500 bg-green-50 text-green-800"
                      : "border-gray-200 bg-white text-gray-700"
                  }`}
                >
                  <div className="font-medium">{l.name}</div>
                  <div className="text-xs text-gray-400 mt-0.5">{getLayoutHoleCount(l)} holes</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Players</label>
          {session?.user && (
            <div className="flex items-center gap-2 mb-2 text-sm text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
              <span>👤</span>
              <span>{session.user.firstName} {session.user.lastName} (you)</span>
            </div>
          )}
          {selectedPlayers.map((p) => (
            <div key={p.id} className="flex items-center justify-between px-3 py-2 bg-green-50 rounded-lg mb-2 text-sm">
              <span>{p.firstName} {p.lastName} <span className="text-gray-400">@{p.username}</span></span>
              <button onClick={() => removePlayer(p.id)} className="text-gray-400 text-lg touch-manipulation">✕</button>
            </div>
          ))}
          <div className="relative">
            <input
              type="text"
              value={playerSearch}
              onChange={(e) => {
                const value = e.target.value;
                setPlayerSearch(value);
                if (!value.trim()) setSearchResults([]);
              }}
              placeholder="Search players…"
              className="w-full px-4 py-3 border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            {searchResults.length > 0 && (
              <div className="absolute top-full mt-1 left-0 right-0 bg-white border border-gray-200 rounded-xl shadow-lg z-10 overflow-hidden">
                {searchResults.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => addPlayer(u)}
                    className="w-full px-4 py-3 text-left text-sm hover:bg-gray-50 active:bg-gray-100 border-b border-gray-50 last:border-0 touch-manipulation"
                  >
                    <span className="font-medium">{u.firstName} {u.lastName}</span>
                    <span className="text-gray-400 ml-2">@{u.username}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <button
          onClick={handleCreate}
          disabled={!selectedCourseId || !selectedLayoutId || loading}
          className="w-full py-4 bg-green-600 text-white font-semibold rounded-xl text-base active:bg-green-700 disabled:opacity-40 touch-manipulation"
        >
          {loading ? "Starting…" : "Start Game"}
        </button>
      </div>
    </div>
  );
}

export default function NewGamePage() {
  return (
    <Suspense>
      <NewGameForm />
    </Suspense>
  );
}
