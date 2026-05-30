import { useEffect, useRef, useState } from "react";
import type { LocationRow, LocationCategory } from "@/lib/locations.functions";

const CATEGORY_COLOR: Record<LocationCategory, string> = {
  museum: "#c4654a",
  historical_site: "#8b4513",
  monument: "#1a3c2a",
  beach: "#2d8a9e",
  hotel: "#6c4f9e",
  restaurant: "#e07a3a",
  cultural_center: "#c9a84c",
  tourist_attraction: "#c4654a",
};

const CATEGORY_EMOJI: Record<LocationCategory, string> = {
  museum: "🏛️",
  historical_site: "🏺",
  monument: "🗿",
  beach: "🏖️",
  hotel: "🏨",
  restaurant: "🍽️",
  cultural_center: "🎭",
  tourist_attraction: "📍",
};

type Props = {
  locations: LocationRow[];
  onSelect?: (loc: LocationRow) => void;
  height?: number | string;
  center?: [number, number];
  zoom?: number;
};

export function LeafletMap({
  locations,
  onSelect,
  height = "100%",
  center = [33.85, 10.86],
  zoom = 10,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const LRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !ref.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(ref.current, { zoomControl: true }).setView(center, zoom);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map || !ready) return;
    const layer = L.layerGroup().addTo(map);
    locations.forEach((loc) => {
      const icon = L.divIcon({
        className: "tg-marker",
        html: `<div style="width:36px;height:36px;border-radius:50% 50% 50% 0;background:${CATEGORY_COLOR[loc.category]};transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(0,0,0,0.25);border:2px solid #faf8f5;"><span style="transform:rotate(45deg);font-size:18px;line-height:1;">${CATEGORY_EMOJI[loc.category]}</span></div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
        popupAnchor: [0, -34],
      });
      const m = L.marker([loc.latitude, loc.longitude], { icon });
      m.bindPopup(`<strong>${loc.title}</strong><br/><span style="font-size:12px;color:#666;">${loc.city}</span>`);
      m.on("click", () => onSelect?.(loc));
      m.addTo(layer);
    });
    if (locations.length > 1) {
      const bounds = L.latLngBounds(locations.map((l: LocationRow) => [l.latitude, l.longitude]));
      map.fitBounds(bounds.pad(0.2));
    } else if (locations.length === 1) {
      map.setView([locations[0].latitude, locations[0].longitude], 14);
    }
    return () => layer.remove();
  }, [locations, onSelect, ready]);

  return <div ref={ref} style={{ height, width: "100%", borderRadius: 16, overflow: "hidden", background: "#e8e4dd" }} />;
}
