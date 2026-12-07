"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { MapPin, Navigation } from "lucide-react";
import type { RouteSegment, TripStop } from "@/types/tripsplit";
import { resolveCityCoordinates } from "@/lib/recommendations";
import { formatDateTime, formatDurationMinutes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ProjectedPoint {
  stop: TripStop;
  x: number;
  y: number;
}

export function InteractiveRouteMap({
  stops,
  segments,
  onSelectStop,
}: {
  stops: TripStop[];
  segments: RouteSegment[];
  onSelectStop?: (stop: TripStop) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const points: ProjectedPoint[] = useMemo(() => {
    if (stops.length === 0) return [];

    const coords = stops.map((s) => {
      if (s.latitude != null && s.longitude != null) {
        return { lat: s.latitude, lng: s.longitude };
      }
      const resolved = resolveCityCoordinates(s.name);
      return resolved ? { lat: resolved[0], lng: resolved[1] } : null;
    });

    const allHaveCoords = coords.every(Boolean);

    if (allHaveCoords && stops.length > 1) {
      const lats = coords.map((c) => c!.lat);
      const lngs = coords.map((c) => c!.lng);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const latSpan = Math.max(maxLat - minLat, 0.5);
      const lngSpan = Math.max(maxLng - minLng, 0.5);

      return stops.map((stop, i) => {
        const c = coords[i]!;
        const nx = (c.lng - minLng) / lngSpan;
        const ny = 1 - (c.lat - minLat) / latSpan;
        return {
          stop,
          x: 75 + nx * 450,
          y: 45 + ny * 170,
        };
      });
    }

    // Scenic rhythmic spline projection when custom stop coordinates aren't geocoded
    return stops.map((stop, i) => {
      const ratio = stops.length === 1 ? 0.5 : i / (stops.length - 1);
      const wave = Math.sin(i * 1.45) * 48;
      return {
        stop,
        x: 70 + ratio * 460,
        y: 130 + wave,
      };
    });
  }, [stops]);

  const pointById = useMemo(
    () => new Map(points.map((p) => [p.stop.id, p])),
    [points]
  );

  const activePoint =
    points.find((p) => p.stop.id === hoveredId) ?? points[0] ?? null;

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-primary" />
          <CardTitle className="text-sm">Interactive Route Map</CardTitle>
        </div>
        <Badge variant="secondary" className="text-[10px]">
          {stops.length} stops · {segments.length} legs
        </Badge>
      </CardHeader>

      <CardContent className="p-4 pt-0">
        {stops.length === 0 ? (
          <div className="h-52 flex items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            Add stops in Route Planner to visualize your route map.
          </div>
        ) : (
          <div className="relative rounded-xl border border-border/60 bg-background/50 overflow-hidden">
            <svg
              viewBox="0 0 600 260"
              className="w-full h-56 sm:h-64 select-none"
              role="img"
              aria-label="Interactive multi-stop route visualization"
            >
              <defs>
                <pattern
                  id="map-grid"
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="currentColor"
                    className="text-border/40"
                    strokeWidth="0.6"
                  />
                </pattern>
                <linearGradient id="route-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" />
                  <stop offset="50%" stopColor="#06b6d4" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>

              <rect width="600" height="260" fill="url(#map-grid)" />

              {/* Route Segments */}
              {segments.map((seg) => {
                const from = pointById.get(seg.fromStop);
                const to = pointById.get(seg.toStop);
                if (!from || !to) return null;

                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2 - 22;
                const d = `M ${from.x} ${from.y} Q ${midX} ${midY} ${to.x} ${to.y}`;
                const labelX = 0.25 * from.x + 0.5 * midX + 0.25 * to.x;
                const labelY = 0.25 * from.y + 0.5 * midY + 0.25 * to.y;

                return (
                  <g key={seg.id}>
                    <motion.path
                      d={d}
                      fill="none"
                      stroke="url(#route-grad)"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.6 }}
                    />
                    <g transform={`translate(${labelX}, ${labelY})`}>
                      <rect
                        x="-24"
                        y="-9"
                        width="48"
                        height="18"
                        rx="9"
                        className="fill-card stroke-border"
                        strokeWidth="1"
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-foreground text-[8px] font-mono font-semibold"
                      >
                        {seg.transportMode}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Stop Markers */}
              {points.map((pt, idx) => {
                const isSelected = activePoint?.stop.id === pt.stop.id;
                return (
                  <g
                    key={pt.stop.id}
                    transform={`translate(${pt.x}, ${pt.y})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredId(pt.stop.id)}
                    onClick={() => {
                      setHoveredId(pt.stop.id);
                      onSelectStop?.(pt.stop);
                    }}
                  >
                    {isSelected && (
                      <circle
                        r="16"
                        className="fill-primary/20 animate-ping"
                      />
                    )}
                    <circle
                      r={isSelected ? 11 : 9}
                      className={
                        idx === 0
                          ? "fill-indigo-500 stroke-background"
                          : idx === points.length - 1
                          ? "fill-emerald-500 stroke-background"
                          : "fill-cyan-500 stroke-background"
                      }
                      strokeWidth="2.5"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="fill-white text-[9px] font-bold"
                    >
                      {idx + 1}
                    </text>
                    <text
                      y="20"
                      textAnchor="middle"
                      className="fill-foreground text-[10px] font-semibold"
                    >
                      {pt.stop.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            {activePoint && (
              <div className="border-t border-border/60 bg-card/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span className="font-semibold">{activePoint.stop.name}</span>
                  <span className="text-muted-foreground">
                    · {formatDateTime(activePoint.stop.arrivalDateTime)}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Stay: {formatDurationMinutes(activePoint.stop.stayDuration)}
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
