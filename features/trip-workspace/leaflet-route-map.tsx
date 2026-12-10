"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type {
  AiRecommendedPlace,
  LiveMemberLocation,
  RouteLegEstimate,
  TransportMode,
  TripStop,
} from "@/types/tripsplit";
import { formatDateTime, formatDurationMinutes } from "@/lib/utils";

export interface ResolvedStopPoint {
  stop: TripStop;
  latitude: number;
  longitude: number;
  index: number;
  isFirst: boolean;
  isLast: boolean;
}

export interface TileConfig {
  provider: string;
  tileUrlLight: string;
  tileUrlDark: string;
  attribution: string;
  maxZoom: number;
}

const LEG_COLORS: Record<TransportMode, { color: string; dashArray?: string; weight: number }> = {
  CAR: { color: "#6366f1", weight: 4 },
  CAB: { color: "#3b82f6", weight: 4 },
  BUS: { color: "#8b5cf6", dashArray: "10 5", weight: 4 },
  BIKE: { color: "#10b981", weight: 3.5 },
  WALK: { color: "#14b8a6", dashArray: "4 6", weight: 3.5 },
  TRAIN: { color: "#f59e0b", dashArray: "8 8", weight: 3.5 },
  FLIGHT: { color: "#06b6d4", dashArray: "6 8", weight: 3 },
};

function createEl(
  tag: string,
  className?: string,
  text?: string
): HTMLElement {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildStopPopupDom(pt: ResolvedStopPoint): HTMLElement {
  const wrap = createEl("div", "min-w-[210px] max-w-[260px] space-y-1.5 text-xs");
  const header = createEl("div", "flex items-center justify-between gap-2");
  const roleLabel = pt.isFirst
    ? "Origin"
    : pt.isLast
    ? "Destination"
    : `Stop #${pt.index + 1}`;
  header.appendChild(
    createEl(
      "span",
      "inline-flex items-center rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-400",
      roleLabel
    )
  );
  header.appendChild(
    createEl(
      "span",
      "font-mono text-[10px] opacity-75",
      `Stay ${formatDurationMinutes(pt.stop.stayDuration)}`
    )
  );
  wrap.appendChild(header);

  wrap.appendChild(createEl("div", "text-sm font-bold", pt.stop.name));

  const times = createEl("div", "space-y-0.5 text-[11px] opacity-80");
  times.appendChild(
    createEl("div", "", `Arrive: ${formatDateTime(pt.stop.arrivalDateTime)}`)
  );
  times.appendChild(
    createEl("div", "", `Depart: ${formatDateTime(pt.stop.departureDateTime)}`)
  );
  wrap.appendChild(times);

  if (pt.stop.notes) {
    wrap.appendChild(
      createEl(
        "div",
        "rounded-md border border-current/15 bg-black/5 dark:bg-white/5 p-1.5 text-[11px]",
        pt.stop.notes
      )
    );
  }
  return wrap;
}

function buildAiPopupDom(
  place: AiRecommendedPlace,
  canAddStop: boolean,
  onRequestAdd?: (place: AiRecommendedPlace) => void
): HTMLElement {
  const wrap = createEl("div", "min-w-[220px] max-w-[265px] space-y-2 text-xs");
  const top = createEl("div", "flex items-center justify-between gap-2");
  top.appendChild(
    createEl(
      "span",
      "inline-flex items-center rounded-full bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-400",
      `AI ${place.category.toUpperCase()}`
    )
  );
  if (place.estimatedDuration) {
    top.appendChild(
      createEl("span", "text-[10px] opacity-75", place.estimatedDuration)
    );
  }
  wrap.appendChild(top);
  wrap.appendChild(createEl("div", "text-sm font-bold", place.name));
  if (place.cityOrArea) {
    wrap.appendChild(
      createEl("div", "text-[11px] opacity-75", place.cityOrArea)
    );
  }
  wrap.appendChild(createEl("p", "text-[11px] leading-snug", place.description));

  if (canAddStop && onRequestAdd) {
    const btn = createEl(
      "button",
      "mt-1 w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
      "+ Add to Trip Route"
    ) as HTMLButtonElement;
    btn.type = "button";
    btn.onclick = () => onRequestAdd(place);
    wrap.appendChild(btn);
  }
  return wrap;
}

export function LeafletRouteMap({
  stops,
  legs,
  tileConfig,
  aiPlaces,
  showAiPlaces,
  myLocation,
  sharedLocations,
  selectedStopId,
  focusTrigger,
  canAddStop,
  heightClass,
  onSelectStop,
  onRequestAddAiPlace,
}: {
  stops: ResolvedStopPoint[];
  legs: RouteLegEstimate[];
  tileConfig: TileConfig;
  aiPlaces: AiRecommendedPlace[];
  showAiPlaces: boolean;
  myLocation: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    updatedAt: string;
  } | null;
  sharedLocations: LiveMemberLocation[];
  selectedStopId: string | null;
  focusTrigger: { lat: number; lng: number; zoom?: number; nonce: number } | null;
  canAddStop: boolean;
  heightClass: string;
  onSelectStop?: (stop: TripStop) => void;
  onRequestAddAiPlace?: (place: AiRecommendedPlace) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const stopLayerRef = useRef<L.LayerGroup | null>(null);
  const aiLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsLayerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);

  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains("dark"));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [26.9124, 75.7873],
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    routeLayerRef.current = L.layerGroup().addTo(map);
    stopLayerRef.current = L.layerGroup().addTo(map);
    aiLayerRef.current = L.layerGroup().addTo(map);
    gpsLayerRef.current = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayerRef.current = null;
      stopLayerRef.current = null;
      aiLayerRef.current = null;
      gpsLayerRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // Keep Leaflet container size synced when height toggles
  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [heightClass]);

  // Update tile layer on theme or tileConfig change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }

    const url = isDark ? tileConfig.tileUrlDark : tileConfig.tileUrlLight;
    tileLayerRef.current = L.tileLayer(url, {
      attribution: tileConfig.attribution,
      maxZoom: tileConfig.maxZoom,
    }).addTo(map);
  }, [isDark, tileConfig]);

  // Render route polylines
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const leg of legs) {
      if (leg.coordinates.length < 2) continue;
      const style = LEG_COLORS[leg.transportMode] ?? LEG_COLORS.CAR;

      const line = L.polyline(leg.coordinates, {
        color: style.color,
        weight: style.weight,
        opacity: 0.9,
        dashArray: style.dashArray,
      });

      const fromName =
        stops.find((s) => s.stop.id === leg.fromStopId)?.stop.name ?? "Origin";
      const toName =
        stops.find((s) => s.stop.id === leg.toStopId)?.stop.name ?? "Next Stop";

      const durationText =
        leg.durationMinutes != null
          ? formatDurationMinutes(leg.durationMinutes)
          : "N/A";
      const approxBadge = leg.isApproximate ? " (Approx.)" : "";

      line.bindTooltip(
        `<div style="font-size:11px;line-height:1.35">
          <strong>${fromName} → ${toName}</strong><br/>
          Mode: ${leg.transportMode} · ${leg.distanceKm} km · ${durationText}${approxBadge}<br/>
          <span style="opacity:0.75">${leg.statusNote}</span>
        </div>`,
        { sticky: true }
      );

      line.addTo(group);
    }
  }, [legs, stops]);

  // Render stop markers
  useEffect(() => {
    const group = stopLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const boundsCoords: Array<[number, number]> = [];

    for (const pt of stops) {
      boundsCoords.push([pt.latitude, pt.longitude]);
      const bg = pt.isFirst
        ? "#6366f1"
        : pt.isLast
        ? "#10b981"
        : "#06b6d4";
      const isSelected = selectedStopId === pt.stop.id;
      const size = isSelected ? 32 : 26;

      const icon = L.divIcon({
        className: "tripsplit-stop-marker",
        html: `<div style="
          width:${size}px;
          height:${size}px;
          border-radius:9999px;
          background:${bg};
          color:#ffffff;
          border:2.5px solid #ffffff;
          box-shadow:0 4px 12px rgba(0,0,0,0.4);
          display:flex;
          align-items:center;
          justify-content:center;
          font-size:11px;
          font-weight:700;
          transform:${isSelected ? "scale(1.08)" : "scale(1)"};
        ">${pt.index + 1}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([pt.latitude, pt.longitude], { icon });
      marker.bindPopup(() => buildStopPopupDom(pt), {
        className: "tripsplit-popup",
      });
      marker.bindTooltip(`${pt.index + 1}. ${pt.stop.name}`, {
        direction: "top",
        offset: [0, -12],
      });
      marker.on("click", () => {
        onSelectStop?.(pt.stop);
      });
      marker.addTo(group);
    }

    if (boundsCoords.length > 0 && !hasFittedRef.current) {
      const bounds = L.latLngBounds(boundsCoords);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 12 });
      hasFittedRef.current = true;
    }
  }, [stops, selectedStopId, onSelectStop]);

  // Render AI recommended place markers
  useEffect(() => {
    const group = aiLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (!showAiPlaces) return;

    for (const place of aiPlaces) {
      if (place.latitude == null || place.longitude == null) continue;

      const icon = L.divIcon({
        className: "tripsplit-ai-marker",
        html: `<div style="
          width:26px;
          height:26px;
          border-radius:8px;
          background:linear-gradient(135deg,#a855f7,#ec4899);
          color:#ffffff;
          border:2px solid #ffffff;
          box-shadow:0 4px 12px rgba(168,85,247,0.45);
          display:flex;
          align-items:center;
          justify-content:center;
          font-size:12px;
          font-weight:700;
        ">★</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      const marker = L.marker([place.latitude, place.longitude], { icon });
      marker.bindPopup(
        () => buildAiPopupDom(place, canAddStop, onRequestAddAiPlace),
        { className: "tripsplit-popup" }
      );
      marker.bindTooltip(`AI Pick: ${place.name}`, {
        direction: "top",
        offset: [0, -12],
      });
      marker.addTo(group);
    }
  }, [aiPlaces, showAiPlaces, canAddStop, onRequestAddAiPlace]);

  // Render current user GPS + shared member locations
  useEffect(() => {
    const group = gpsLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (myLocation) {
      const icon = L.divIcon({
        className: "tripsplit-gps-self",
        html: `<div style="
          width:18px;
          height:18px;
          border-radius:9999px;
          background:#2563eb;
          border:3px solid #ffffff;
          box-shadow:0 0 0 6px rgba(37,99,235,0.28);
        "></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      const marker = L.marker([myLocation.latitude, myLocation.longitude], {
        icon,
      });
      marker.bindPopup(
        `<div style="font-size:12px"><strong>Your Current GPS Location</strong><br/>${myLocation.latitude.toFixed(
          4
        )}, ${myLocation.longitude.toFixed(4)}</div>`,
        { className: "tripsplit-popup" }
      );
      marker.addTo(group);
    }

    for (const member of sharedLocations) {
      const icon = L.divIcon({
        className: "tripsplit-gps-member",
        html: `<div style="
          padding:2px 7px;
          border-radius:9999px;
          background:#0f172a;
          color:#34d399;
          border:1.5px solid #34d399;
          font-size:10px;
          font-weight:700;
          white-space:nowrap;
          box-shadow:0 4px 10px rgba(0,0,0,0.35);
        ">● ${member.name.split(" ")[0]}</div>`,
        iconSize: [68, 22],
        iconAnchor: [34, 11],
      });
      const marker = L.marker([member.latitude, member.longitude], { icon });
      marker.bindPopup(
        `<div style="font-size:12px"><strong>${member.name}</strong> (Live)<br/>Updated ${formatDateTime(
          member.updatedAt
        )}</div>`,
        { className: "tripsplit-popup" }
      );
      marker.addTo(group);
    }
  }, [myLocation, sharedLocations]);

  // Handle explicit focus requests (Fit Route / Locate Me / Focus AI Place)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTrigger) return;
    if (focusTrigger.zoom === -1) {
      const allPoints: Array<[number, number]> = stops.map((s) => [
        s.latitude,
        s.longitude,
      ]);
      if (showAiPlaces) {
        aiPlaces.forEach((p) => {
          if (p.latitude != null && p.longitude != null) {
            allPoints.push([p.latitude, p.longitude]);
          }
        });
      }
      if (myLocation) {
        allPoints.push([myLocation.latitude, myLocation.longitude]);
      }
      if (allPoints.length > 0) {
        map.fitBounds(L.latLngBounds(allPoints), {
          padding: [45, 45],
          maxZoom: 12,
        });
      }
      return;
    }

    map.setView(
      [focusTrigger.lat, focusTrigger.lng],
      focusTrigger.zoom ?? 12,
      { animate: true }
    );
  }, [focusTrigger, stops, aiPlaces, showAiPlaces, myLocation]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden bg-muted/30`}
    />
  );
}
