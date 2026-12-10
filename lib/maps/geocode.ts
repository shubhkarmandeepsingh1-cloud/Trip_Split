import { resolveCityCoordinates } from "@/lib/recommendations";

export interface GeocodeCandidate {
  name: string;
  label: string;
  latitude: number;
  longitude: number;
}

const geocodeCache = new Map<string, GeocodeCandidate[]>();

/**
 * Server-side geocoder: uses MapTiler Geocoding when MAPTILER_API_KEY is configured,
 * otherwise falls back to OpenStreetMap Nominatim + built-in city dictionary.
 */
export async function geocodePlaceServer(
  query: string,
  limit = 5
): Promise<GeocodeCandidate[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = `${trimmed.toLowerCase()}::${limit}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  const maptilerKey = process.env.MAPTILER_API_KEY?.trim();

  if (maptilerKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(
        trimmed
      )}.json?limit=${limit}&key=${encodeURIComponent(maptilerKey)}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as {
          features?: Array<{
            text?: string;
            place_name?: string;
            center?: [number, number];
          }>;
        };
        const results = (json.features ?? [])
          .filter(
            (f) =>
              Array.isArray(f.center) &&
              f.center.length === 2 &&
              Number.isFinite(f.center[0]) &&
              Number.isFinite(f.center[1])
          )
          .map((f) => ({
            name: f.text || trimmed,
            label: f.place_name || f.text || trimmed,
            longitude: f.center![0],
            latitude: f.center![1],
          }));

        if (results.length > 0) {
          geocodeCache.set(cacheKey, results);
          return results;
        }
      }
    } catch {
      // Fall through to Nominatim / built-in city lookup
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "TripSplit/1.0 (https://github.com/tripsplit)",
        Accept: "application/json",
      },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const rows = (await res.json()) as Array<{
        name?: string;
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      const results = rows
        .map((r) => ({
          name: r.name || r.display_name?.split(",")[0] || trimmed,
          label: r.display_name || r.name || trimmed,
          latitude: Number(r.lat),
          longitude: Number(r.lon),
        }))
        .filter(
          (r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude)
        );

      if (results.length > 0) {
        geocodeCache.set(cacheKey, results);
        return results;
      }
    }
  } catch {
    // Fall through to built-in city lookup
  }

  const localCoords = resolveCityCoordinates(trimmed);
  if (localCoords) {
    const fallback = [
      {
        name: trimmed,
        label: trimmed,
        latitude: localCoords[0],
        longitude: localCoords[1],
      },
    ];
    geocodeCache.set(cacheKey, fallback);
    return fallback;
  }

  return [];
}
