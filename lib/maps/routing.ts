import type { RouteLegEstimate, TransportMode } from "@/types/tripsplit";

export interface RouteSegmentRequest {
  segmentId: string;
  fromStopId: string;
  toStopId: string;
  from: [number, number]; // [lat, lng]
  to: [number, number]; // [lat, lng]
  transportMode: TransportMode;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Generates a visually smooth geodesic-style arc for FLIGHT corridors.
 */
export function buildCurvedArc(
  from: [number, number],
  to: [number, number],
  steps = 28
): Array<[number, number]> {
  const [lat1, lng1] = from;
  const [lat2, lng2] = to;
  const dist = Math.hypot(lat2 - lat1, lng2 - lng1);
  const offset = Math.min(dist * 0.16, 4.5);
  const midLat = (lat1 + lat2) / 2 + offset;
  const midLng = (lng1 + lng2) / 2;

  const points: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * midLat + t * t * lat2;
    const lng = inv * inv * lng1 + 2 * inv * t * midLng + t * t * lng2;
    points.push([lat, lng]);
  }
  return points;
}

export function estimateApproximateDurationMinutes(
  distanceKm: number,
  mode: TransportMode
): number {
  const speedKmh: Record<TransportMode, number> = {
    CAR: 60,
    CAB: 55,
    BUS: 45,
    TRAIN: 68,
    FLIGHT: 720,
    BIKE: 18,
    WALK: 4.8,
  };
  const hours = distanceKm / (speedKmh[mode] || 50);
  const bufferMinutes = mode === "FLIGHT" ? 45 : mode === "TRAIN" ? 15 : 0;
  return Math.max(1, Math.round(hours * 60 + bufferMinutes));
}

function getOsrmProfileUrl(mode: TransportMode): string | null {
  const drivingBase = (
    process.env.OSRM_BASE_URL?.trim() || "https://router.project-osrm.org"
  ).replace(/\/$/, "");

  switch (mode) {
    case "CAR":
    case "CAB":
    case "BUS":
      return `${drivingBase}/route/v1/driving`;
    case "BIKE":
      return (
        process.env.OSRM_BIKE_URL?.trim() ||
        "https://routing.openstreetmap.de/routed-bike/route/v1/driving"
      ).replace(/\/$/, "");
    case "WALK":
      return (
        process.env.OSRM_FOOT_URL?.trim() ||
        "https://routing.openstreetmap.de/routed-foot/route/v1/driving"
      ).replace(/\/$/, "");
    case "TRAIN":
    case "FLIGHT":
      // OSRM does not calculate rail tracks or flight corridors.
      return null;
  }
}

export async function calculateRouteLeg(
  seg: RouteSegmentRequest
): Promise<RouteLegEstimate> {
  const [fromLat, fromLng] = seg.from;
  const [toLat, toLng] = seg.to;
  const straightKm = haversineDistanceKm(fromLat, fromLng, toLat, toLng);

  // Train & Flight never use road routing
  if (seg.transportMode === "FLIGHT") {
    return {
      segmentId: seg.segmentId,
      fromStopId: seg.fromStopId,
      toStopId: seg.toStopId,
      transportMode: seg.transportMode,
      coordinates: buildCurvedArc(seg.from, seg.to),
      distanceKm: straightKm,
      durationMinutes: estimateApproximateDurationMinutes(straightKm, "FLIGHT"),
      isApproximate: true,
      provider: "great-circle",
      statusNote: "Flight corridor (approx. air distance; road routing N/A)",
    };
  }

  if (seg.transportMode === "TRAIN") {
    return {
      segmentId: seg.segmentId,
      fromStopId: seg.fromStopId,
      toStopId: seg.toStopId,
      transportMode: seg.transportMode,
      coordinates: [seg.from, seg.to],
      distanceKm: Math.round(straightKm * 1.12 * 10) / 10,
      durationMinutes: estimateApproximateDurationMinutes(
        straightKm * 1.12,
        "TRAIN"
      ),
      isApproximate: true,
      provider: "great-circle",
      statusNote: "Rail corridor (approx. path; live rail track routing unavailable)",
    };
  }

  const profileBase = getOsrmProfileUrl(seg.transportMode);
  if (profileBase) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const url = `${profileBase}/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry?: { coordinates?: Array<[number, number]> };
          }>;
        };

        const route = json.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (json.code === "Ok" && route && coords && coords.length >= 2) {
          const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
          const rawMinutes = Math.max(1, Math.round(route.duration / 60));
          // Bus trips typically run slightly slower than cars due to stops
          const durationMinutes =
            seg.transportMode === "BUS"
              ? Math.round(rawMinutes * 1.18)
              : rawMinutes;

          return {
            segmentId: seg.segmentId,
            fromStopId: seg.fromStopId,
            toStopId: seg.toStopId,
            transportMode: seg.transportMode,
            coordinates: coords.map(([lng, lat]) => [lat, lng]),
            distanceKm,
            durationMinutes,
            isApproximate: seg.transportMode === "BUS",
            provider: "osrm",
            statusNote:
              seg.transportMode === "BUS"
                ? "Road route via OSRM (bus timing estimated)"
                : "Exact road/path route via OSRM",
          };
        }
      }
    } catch {
      // Fallback below if OSRM is unreachable or timed out
    }
  }

  const approxRoadKm = Math.round(straightKm * 1.2 * 10) / 10;
  return {
    segmentId: seg.segmentId,
    fromStopId: seg.fromStopId,
    toStopId: seg.toStopId,
    transportMode: seg.transportMode,
    coordinates: [seg.from, seg.to],
    distanceKm: approxRoadKm,
    durationMinutes: estimateApproximateDurationMinutes(
      approxRoadKm,
      seg.transportMode
    ),
    isApproximate: true,
    provider: "great-circle",
    statusNote:
      "Approximate straight-line fallback (OSRM routing unavailable for this leg)",
  };
}
