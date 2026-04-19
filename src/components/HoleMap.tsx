"use client";

import { useEffect, useRef } from "react";

type Props = {
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
  className?: string;
};

export default function HoleMap({ startLat, startLng, endLat, endLng, className = "" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<unknown>(null);

  const hasCoords = startLat && startLng;

  useEffect(() => {
    if (!containerRef.current || mapRef.current || !hasCoords) return;

    async function init() {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");

      if (!containerRef.current || !startLat || !startLng) return;

      const center: [number, number] =
        endLat && endLng
          ? [(startLat + endLat) / 2, (startLng + endLng) / 2]
          : [startLat, startLng];

      const map = L.map(containerRef.current, { zoomControl: false }).setView(center, 17);
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OSM",
      }).addTo(map);

      const startIcon = L.divIcon({
        className: "",
        html: `<div style="width:16px;height:16px;border-radius:50%;background:#22c55e;border:3px solid white;box-shadow:0 1px 6px rgba(0,0,0,0.5)"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([startLat, startLng], { icon: startIcon }).bindTooltip("Tee", { permanent: true, direction: "top" }).addTo(map);

      if (endLat && endLng) {
        const endIcon = L.divIcon({
          className: "",
          html: `<div style="font-size:20px;line-height:1">🏁</div>`,
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        L.marker([endLat, endLng], { icon: endIcon }).bindTooltip("Basket", { permanent: true, direction: "top" }).addTo(map);
        L.polyline([[startLat, startLng], [endLat, endLng]], { color: "#22c55e", weight: 3, dashArray: "6 4" }).addTo(map);
        map.fitBounds([[startLat, startLng], [endLat, endLng]], { padding: [30, 30] });
      }
    }

    init();

    return () => {
      if (mapRef.current) {
        (mapRef.current as { remove: () => void }).remove();
        mapRef.current = null;
      }
    };
  }, [hasCoords, startLat, startLng, endLat, endLng]);

  if (!hasCoords) {
    return (
      <div className={`flex items-center justify-center bg-gray-100 text-gray-400 text-sm ${className}`}>
        No map data available
      </div>
    );
  }

  return <div ref={containerRef} className={className} />;
}
