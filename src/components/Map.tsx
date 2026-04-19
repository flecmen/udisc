"use client";

import { useEffect, useRef } from "react";

type Marker = {
  lat: number;
  lng: number;
  label?: string;
  color?: "green" | "red" | "blue";
  onClick?: () => void;
};

type Props = {
  center: [number, number];
  zoom?: number;
  markers?: Marker[];
  className?: string;
};

type LeafletModule = typeof import("leaflet");
type LeafletMap = import("leaflet").Map;
type LeafletLayerGroup = import("leaflet").LayerGroup;

export default function Map({ center, zoom = 13, markers = [], className = "" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<LeafletModule | null>(null);
  const markerLayerRef = useRef<LeafletLayerGroup | null>(null);
  const initialViewRef = useRef<{ center: [number, number]; zoom: number }>({ center, zoom });
  const initialMarkersRef = useRef<Marker[]>(markers);

  function renderMarkers(nextMarkers: Marker[]) {
    const L = leafletRef.current;
    const layer = markerLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();

    nextMarkers.forEach((m) => {
      const color = m.color === "red" ? "#ef4444" : m.color === "blue" ? "#3b82f6" : "#22c55e";
      const icon = L.divIcon({
        className: "",
        html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,0.4)"></div>`,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      });

      const marker = L.marker([m.lat, m.lng], { icon });
      if (m.label) marker.bindTooltip(m.label, { permanent: false });
      if (m.onClick) marker.on("click", m.onClick);
      marker.addTo(layer);
    });
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let disposed = false;

    async function init() {
      const L = await import("leaflet");
      await import("leaflet/dist/leaflet.css");

      if (disposed || mapRef.current) return;

      const mapContainer = container as HTMLDivElement & { _leaflet_id?: number };
      if (mapContainer._leaflet_id) delete mapContainer._leaflet_id;

      const { center: initialCenter, zoom: initialZoom } = initialViewRef.current;
      const map = L.map(mapContainer).setView(initialCenter, initialZoom);

      mapRef.current = map;
      leafletRef.current = L;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
      }).addTo(map);

      markerLayerRef.current = L.layerGroup().addTo(map);
      renderMarkers(initialMarkersRef.current);
    }

    void init();

    return () => {
      disposed = true;
      markerLayerRef.current = null;
      leafletRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const mapContainer = container as HTMLDivElement & { _leaflet_id?: number };
      if (mapContainer._leaflet_id) delete mapContainer._leaflet_id;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, zoom);
  }, [center, zoom]);

  useEffect(() => {
    renderMarkers(markers);
  }, [markers]);

  return <div ref={containerRef} className={className} />;
}
