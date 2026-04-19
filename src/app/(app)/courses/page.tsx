"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";

const Map = dynamic(() => import("@/components/Map"), { ssr: false });

type Hole = {
  id: string;
  number: number;
  par: number;
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
};

type Layout = {
  id: string;
  name: string;
  holeCount: number;
  holes: Hole[];
};

type Course = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address?: string;
  holeCount?: number;
  layouts: Layout[];
};

export default function CoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selected, setSelected] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/courses")
      .then((r) => r.json())
      .then((data) => { setCourses(data); setLoading(false); });
  }, []);

  const center: [number, number] = selected
    ? [selected.latitude, selected.longitude]
    : [49.8175, 15.4728];

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-100 text-gray-400">
            Loading map…
          </div>
        ) : (
          <Map
            center={center}
            zoom={selected ? 14 : 8}
            className="absolute inset-0 w-full h-full"
            markers={courses.map((c) => ({
              lat: c.latitude,
              lng: c.longitude,
              label: c.name,
              color: selected?.id === c.id ? "blue" : "green",
              onClick: () => setSelected(c),
            }))}
          />
        )}
      </div>

      {selected && (
        <div className="bg-white border-t border-gray-200 p-4 shadow-lg">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h2 className="font-bold text-gray-900 text-lg">{selected.name}</h2>
              {selected.address && <p className="text-sm text-gray-500">{selected.address}</p>}
              <p className="text-sm text-gray-500 mt-0.5">
                {selected.holeCount ?? "?"} holes · {selected.layouts.length} layout{selected.layouts.length !== 1 ? "s" : ""}
              </p>
            </div>
            <button
              onClick={() => setSelected(null)}
              className="text-gray-400 text-xl p-1 touch-manipulation"
            >
              ✕
            </button>
          </div>

          <div className="space-y-2 mb-4 max-h-32 overflow-y-auto">
            {selected.layouts.map((l) => (
              <div key={l.id} className="flex items-center justify-between text-sm py-1 border-b border-gray-50 last:border-0">
                <span className="font-medium text-gray-800">{l.name}</span>
                <span className="text-gray-400">{l.holeCount} holes · par {l.holes.reduce((s, h) => s + h.par, 0)}</span>
              </div>
            ))}
          </div>

          <button
            onClick={() => router.push(`/game/new?courseId=${selected.id}`)}
            className="w-full py-3 bg-green-600 text-white font-semibold rounded-xl active:bg-green-700 touch-manipulation"
          >
            Play Here
          </button>
        </div>
      )}

      {!selected && !loading && (
        <div className="bg-white border-t border-gray-200 px-4 py-3">
          <p className="text-sm text-gray-500 text-center">
            Tap a marker to select a course
          </p>
        </div>
      )}
    </div>
  );
}
