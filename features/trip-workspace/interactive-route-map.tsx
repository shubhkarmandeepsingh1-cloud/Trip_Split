"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Crosshair,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Navigation,
  Plus,
  Radio,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  AiRecommendedPlace,
  RouteLegEstimate,
  RouteSegment,
  TripStop,
  UserProfile,
} from "@/types/tripsplit";
import { useLiveLocation } from "@/hooks/use-live-location";
import { useTripMutations } from "@/hooks/use-trips";
import type { RouteSegmentRequest } from "@/lib/maps/routing";
import { resolveCityCoordinates } from "@/lib/recommendations";
import { formatDateTime, formatDurationMinutes } from "@/lib/utils";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import type {
  ResolvedStopPoint,
  TileConfig,
} from "@/features/trip-workspace/leaflet-route-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const LeafletRouteMap = dynamic(
  () =>
    import("@/features/trip-workspace/leaflet-route-map").then(
      (mod) => mod.LeafletRouteMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[340px] sm:h-[420px] w-full rounded-xl border border-border/60 bg-muted/30 flex items-center justify-center text-xs text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Loading interactive map...
      </div>
    ),
  }
);

const DEFAULT_TILE_CONFIG: TileConfig = {
  provider: "osm-fallback",
  tileUrlLight: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  tileUrlDark:
    "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19,
};

interface GeocodeSuggestion {
  name: string;
  label: string;
  latitude: number;
  longitude: number;
}

export function InteractiveRouteMap({
  tripId,
  stops,
  segments,
  currentUser,
  isActiveMember = false,
  onSelectStop,
}: {
  tripId?: string;
  stops: TripStop[];
  segments: RouteSegment[];
  currentUser?: UserProfile | null;
  isActiveMember?: boolean;
  onSelectStop?: (stop: TripStop) => void;
}) {
  const { saveStops } = useTripMutations(tripId);
  const pushToast = useTripSplitStore((s) => s.pushToast);
  const aiSuggestedPlaces = useTripSplitStore((s) => s.aiSuggestedPlaces);
  const showAiPinsOnMap = useTripSplitStore((s) => s.showAiPinsOnMap);
  const setShowAiPinsOnMap = useTripSplitStore((s) => s.setShowAiPinsOnMap);
  const setPendingStopFromPlace = useTripSplitStore(
    (s) => s.setPendingStopFromPlace
  );
  const setAiChatOpen = useTripSplitStore((s) => s.setAiChatOpen);

  const [tileConfig, setTileConfig] = useState<TileConfig>(DEFAULT_TILE_CONFIG);
  const [geocodedCache, setGeocodedCache] = useState<
    Record<string, [number, number]>
  >({});
  const [routeLegs, setRouteLegs] = useState<RouteLegEstimate[]>([]);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingWarning, setRoutingWarning] = useState<string | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    nonce: number;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodeSuggestion[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [consentDialogOpen, setConsentDialogOpen] = useState(false);
  const {
    permission,
    myLocation,
    sharedLocations,
    isLocating,
    isSharing,
    locationError,
    locateMe,
    startSharingWithConsent,
    stopSharing,
    clearLocationError,
  } = useLiveLocation({
    tripId: tripId ?? "",
    currentUser,
  });

  const orderedStops = useMemo(
    () => [...stops].sort((a, b) => a.order - b.order),
    [stops]
  );

  useEffect(() => {
    let active = true;
    fetch("/api/maps/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TileConfig | null) => {
        if (active && data?.tileUrlLight) {
          setTileConfig(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const missing = orderedStops.filter((s) => {
      if (s.latitude != null && s.longitude != null) return false;
      if (resolveCityCoordinates(s.name)) return false;
      return !geocodedCache[s.id];
    });
    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.map(async (stop) => {
        try {
          const res = await fetch(
            `/api/maps/geocode?q=${encodeURIComponent(stop.name)}`
          );
          if (!res.ok) return null;
          const data = (await res.json()) as {
            results?: GeocodeSuggestion[];
          };
          const first = data.results?.[0];
          if (first) {
            return {
              id: stop.id,
              coords: [first.latitude, first.longitude] as [number, number],
            };
          }
        } catch {
          return null;
        }
        return null;
      })
    ).then((resolved) => {
      if (cancelled) return;
      const updates: Record<string, [number, number]> = {};
      resolved.forEach((item) => {
        if (item) updates[item.id] = item.coords;
      });
      if (Object.keys(updates).length > 0) {
        setGeocodedCache((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [orderedStops, geocodedCache]);

  const resolvedStops: ResolvedStopPoint[] = useMemo(() => {
    const mapped: ResolvedStopPoint[] = [];
    orderedStops.forEach((stop, index) => {
      let lat = stop.latitude ?? null;
      let lng = stop.longitude ?? null;
      if (lat == null || lng == null) {
        const local = resolveCityCoordinates(stop.name) ?? geocodedCache[stop.id];
        if (local) {
          lat = local[0];
          lng = local[1];
        }
      }
      if (lat != null && lng != null) {
        mapped.push({
          stop,
          latitude: lat,
          longitude: lng,
          index,
          isFirst: index === 0,
          isLast: index === orderedStops.length - 1,
        });
      }
    });
    return mapped;
  }, [orderedStops, geocodedCache]);

  const stopPointById = useMemo(
    () => new Map(resolvedStops.map((p) => [p.stop.id, p])),
    [resolvedStops]
  );

  useEffect(() => {
    if (resolvedStops.length < 2) {
      setRouteLegs([]);
      setRoutingWarning(null);
      return;
    }

    const requestSegments: RouteSegmentRequest[] = [];
    for (let i = 0; i < orderedStops.length - 1; i += 1) {
      const fromStop = orderedStops[i];
      const toStop = orderedStops[i + 1];
      const fromPt = stopPointById.get(fromStop.id);
      const toPt = stopPointById.get(toStop.id);
      if (!fromPt || !toPt) continue;

      const seg = segments.find(
        (s) => s.fromStop === fromStop.id && s.toStop === toStop.id
      );
      requestSegments.push({
        segmentId: seg?.id ?? `${fromStop.id}-${toStop.id}`,
        fromStopId: fromStop.id,
        toStopId: toStop.id,
        from: [fromPt.latitude, fromPt.longitude] as [number, number],
        to: [toPt.latitude, toPt.longitude] as [number, number],
        transportMode: seg?.transportMode ?? "CAR",
      });
    }

    if (requestSegments.length === 0) {
      setRouteLegs([]);
      return;
    }

    let cancelled = false;
    setRoutingLoading(true);
    setRoutingWarning(null);

    fetch("/api/maps/route", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ segments: requestSegments }),
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error("Unable to compute detailed route geometry.");
        }
        return (await res.json()) as { legs: RouteLegEstimate[] };
      })
      .then((data) => {
        if (!cancelled) {
          setRouteLegs(data.legs ?? []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoutingWarning(
            "Live road routing is temporarily unavailable; displaying straight-line stop connections."
          );
          setRouteLegs(
            requestSegments.map((s) => ({
              segmentId: s.segmentId,
              fromStopId: s.fromStopId,
              toStopId: s.toStopId,
              transportMode: s.transportMode,
              coordinates: [s.from, s.to],
              distanceKm: 0,
              durationMinutes: null,
              isApproximate: true,
              provider: "unavailable",
              statusNote: "Approximate fallback line",
            }))
          );
        }
      })
      .finally(() => {
        if (!cancelled) setRoutingLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderedStops, resolvedStops.length, segments, stopPointById]);

  useEffect(() => {
    if (myLocation) {
      setFocusTrigger({
        lat: myLocation.latitude,
        lng: myLocation.longitude,
        zoom: 12,
        nonce: Date.now(),
      });
    }
  }, [myLocation]);

  const routeTotals = useMemo(() => {
    const totalKm = routeLegs.reduce((sum, l) => sum + (l.distanceKm || 0), 0);
    const totalMinutes = routeLegs.reduce(
      (sum, l) => sum + (l.durationMinutes ?? 0),
      0
    );
    const hasApproximate = routeLegs.some((l) => l.isApproximate);
    return {
      totalKm: Math.round(totalKm * 10) / 10,
      totalMinutes,
      hasApproximate,
    };
  }, [routeLegs]);

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearchingPlace(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/maps/geocode?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        results?: GeocodeSuggestion[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Place search failed");
      setSearchResults(data.results ?? []);
      if (!data.results?.length) {
        setSearchError(`No coordinates found for "${q}".`);
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : "Could not search location"
      );
    } finally {
      setSearchingPlace(false);
    }
  };

  const handleAddSearchedStop = async (item: GeocodeSuggestion) => {
    if (!tripId || !isActiveMember) return;
    const prev = orderedStops[orderedStops.length - 1];
    const baseArr = prev
      ? new Date(new Date(prev.departureDateTime).getTime() + 3 * 3600_000)
      : new Date();
    const baseDep = new Date(baseArr.getTime() + 18 * 3600_000);

    const newStop: TripStop = {
      id: `temp-${crypto.randomUUID()}`,
      tripId,
      order: orderedStops.length,
      name: item.name,
      arrivalDateTime: baseArr.toISOString(),
      departureDateTime: baseDep.toISOString(),
      stayDuration: 18 * 60,
      notes: item.label,
      latitude: item.latitude,
      longitude: item.longitude,
      version: 1,
    };

    const nextStops = [...orderedStops, newStop].map((s, idx) => ({
      ...s,
      order: idx,
    }));
    await saveStops.mutateAsync({ orderedStops: nextStops });
    setSearchQuery("");
    setSearchResults([]);
    setFocusTrigger({
      lat: item.latitude,
      lng: item.longitude,
      zoom: 11,
      nonce: Date.now(),
    });
  };

  const handleMoveStop = async (index: number, dir: -1 | 1) => {
    if (!tripId || !isActiveMember) return;
    const target = index + dir;
    if (target < 0 || target >= orderedStops.length) return;
    const swapped = [...orderedStops];
    const [item] = swapped.splice(index, 1);
    swapped.splice(target, 0, item);
    await saveStops.mutateAsync({
      orderedStops: swapped.map((s, idx) => ({ ...s, order: idx })),
    });
  };

  const handleRemoveStop = async (stopId: string) => {
    if (!tripId || !isActiveMember) return;
    const remaining = orderedStops
      .filter((s) => s.id !== stopId)
      .map((s, idx) => ({ ...s, order: idx }));
    await saveStops.mutateAsync({
      orderedStops: remaining,
      removedStopIds: [stopId],
    });
  };

  const handleRequestAddAiPlace = useCallback(
    (place: AiRecommendedPlace) => {
      setPendingStopFromPlace(place);
    },
    [setPendingStopFromPlace]
  );

  const activeStopPoint =
    resolvedStops.find((p) => p.stop.id === selectedStopId) ??
    resolvedStops[0] ??
    null;

  return (
    <>
      <Card className="glass overflow-hidden">
        <CardHeader className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Navigation className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm">
                Interactive GPS & Route Map
              </CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                {stops.length} stops · {segments.length} legs
              </Badge>
              {routeTotals.totalKm > 0 && (
                <Badge variant="outline" className="text-[10px] font-mono">
                  {routeTotals.totalKm} km ·{" "}
                  {formatDurationMinutes(routeTotals.totalMinutes)}
                  {routeTotals.hasApproximate ? " (incl. approx.)" : ""}
                </Badge>
              )}
              {routingLoading && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Calculating routes...
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-[11px]"
                onClick={locateMe}
                disabled={isLocating || permission === "unsupported"}
                title="Find my current GPS location"
              >
                {isLocating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Crosshair className="h-3 w-3 text-blue-500" />
                )}
                Locate Me
              </Button>

              {isSharing ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => {
                    stopSharing();
                    pushToast({
                      title: "Stopped live location sharing",
                      variant: "default",
                    });
                  }}
                >
                  <Radio className="h-3 w-3 animate-pulse" />
                  Stop Sharing
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[11px]"
                  disabled={permission === "unsupported"}
                  onClick={() => setConsentDialogOpen(true)}
                >
                  <Radio className="h-3 w-3 text-emerald-500" />
                  Share Live GPS
                </Button>
              )}

              {aiSuggestedPlaces.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant={showAiPinsOnMap ? "default" : "outline"}
                  className="h-7 px-2.5 text-[11px]"
                  onClick={() => setShowAiPinsOnMap(!showAiPinsOnMap)}
                >
                  {showAiPinsOnMap ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <EyeOff className="h-3 w-3" />
                  )}
                  AI Pins ({aiSuggestedPlaces.length})
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() =>
                  setFocusTrigger({ lat: 0, lng: 0, zoom: -1, nonce: Date.now() })
                }
                title="Fit entire route"
              >
                Fit Route
              </Button>

              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? "Collapse map" : "Expand map"}
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>

          {tripId && isActiveMember && (
            <div className="space-y-2">
              <form
                onSubmit={handleGeocodeSearch}
                className="flex flex-col sm:flex-row gap-2"
              >
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search city or landmark to add as a stop..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    disabled={searchingPlace || searchQuery.trim().length < 2}
                  >
                    {searchingPlace ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Find Place
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => setAiChatOpen(true)}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Ask AI
                  </Button>
                </div>
              </form>

              {searchError && (
                <p className="text-[11px] text-destructive">{searchError}</p>
              )}

              {searchResults.length > 0 && (
                <div className="rounded-xl border border-border/70 bg-background/80 p-2 space-y-1">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Select a place to add to your route:
                    </span>
                    <button
                      type="button"
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                      onClick={() => setSearchResults([])}
                    >
                      Clear
                    </button>
                  </div>
                  {searchResults.map((res) => (
                    <div
                      key={`${res.latitude}-${res.longitude}-${res.name}`}
                      className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-muted/60 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate">{res.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {res.label}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 px-2.5 text-[11px] shrink-0"
                        disabled={saveStops.isPending}
                        onClick={() => handleAddSearchedStop(res)}
                      >
                        <Plus className="h-3 w-3" />
                        Add Stop
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardHeader>

        <CardContent className="p-4 pt-0 space-y-3">
          {(locationError ||
            routingWarning ||
            isSharing ||
            sharedLocations.length > 0) && (
            <div className="space-y-1.5">
              {locationError && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[11px] text-destructive">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    {locationError}
                  </span>
                  <button
                    type="button"
                    className="underline shrink-0"
                    onClick={clearLocationError}
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {routingWarning && (
                <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {routingWarning}
                </div>
              )}

              {(isSharing || sharedLocations.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-500 font-medium">
                    <Radio className="h-3 w-3 animate-pulse" />
                    {isSharing
                      ? "Your live GPS location is shared with active trip members."
                      : `${sharedLocations.length} member(s) sharing live GPS`}
                  </span>
                  {sharedLocations.length > 0 && (
                    <span className="text-muted-foreground">
                      Active pins:{" "}
                      {sharedLocations
                        .map((m) => m.name.split(" ")[0])
                        .join(", ")}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {stops.length === 0 ? (
            <div className="h-56 flex items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
              Add stops above or in Route Planner to visualize your interactive GPS route.
            </div>
          ) : (
            <div className="rounded-xl border border-border/60 overflow-hidden">
              <LeafletRouteMap
                stops={resolvedStops}
                legs={routeLegs}
                tileConfig={tileConfig}
                aiPlaces={aiSuggestedPlaces}
                showAiPlaces={showAiPinsOnMap}
                myLocation={myLocation}
                sharedLocations={sharedLocations}
                selectedStopId={selectedStopId}
                focusTrigger={focusTrigger}
                canAddStop={Boolean(tripId && isActiveMember)}
                heightClass={
                  expanded ? "h-[460px] sm:h-[560px]" : "h-[320px] sm:h-[400px]"
                }
                onSelectStop={(stop) => {
                  setSelectedStopId(stop.id);
                  onSelectStop?.(stop);
                }}
                onRequestAddAiPlace={handleRequestAddAiPlace}
              />

              {activeStopPoint && (
                <div className="border-t border-border/60 bg-card/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="font-semibold truncate">
                      #{activeStopPoint.index + 1} {activeStopPoint.stop.name}
                    </span>
                    <span className="text-muted-foreground hidden sm:inline">
                      · {formatDateTime(activeStopPoint.stop.arrivalDateTime)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground">
                    <span>
                      Stay:{" "}
                      {formatDurationMinutes(activeStopPoint.stop.stayDuration)}
                    </span>
                    <span className="hidden md:inline">
                      ({tileConfig.provider === "maptiler" ? "MapTiler" : "OSM"}{" "}
                      · GPS: {permission})
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {routeLegs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {routeLegs.map((leg) => {
                const fromName =
                  orderedStops.find((s) => s.id === leg.fromStopId)?.name ?? "A";
                const toName =
                  orderedStops.find((s) => s.id === leg.toStopId)?.name ?? "B";
                return (
                  <div
                    key={leg.segmentId}
                    title={leg.statusNote}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 bg-background/60 px-2.5 py-1 text-[11px]"
                  >
                    <span className="font-medium truncate max-w-[140px]">
                      {fromName} → {toName}
                    </span>
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                      {leg.transportMode}
                    </Badge>
                    <span className="font-mono text-muted-foreground">
                      {leg.distanceKm} km
                      {leg.durationMinutes != null
                        ? ` · ${formatDurationMinutes(leg.durationMinutes)}`
                        : ""}
                    </span>
                    {leg.isApproximate && (
                      <span className="text-[10px] text-amber-500 font-medium">
                        Approx.
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tripId && isActiveMember && orderedStops.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {orderedStops.map((stop, idx) => (
                <div
                  key={stop.id}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                    selectedStopId === stop.id
                      ? "border-primary bg-primary/10"
                      : "border-border/60 bg-card/60"
                  }`}
                >
                  <button
                    type="button"
                    className="font-medium hover:text-primary"
                    onClick={() => {
                      setSelectedStopId(stop.id);
                      const pt = stopPointById.get(stop.id);
                      if (pt) {
                        setFocusTrigger({
                          lat: pt.latitude,
                          lng: pt.longitude,
                          zoom: 11,
                          nonce: Date.now(),
                        });
                      }
                    }}
                  >
                    {idx + 1}. {stop.name}
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0 || saveStops.isPending}
                    onClick={() => handleMoveStop(idx, -1)}
                    className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                    title="Move stop earlier"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={
                      idx === orderedStops.length - 1 || saveStops.isPending
                    }
                    onClick={() => handleMoveStop(idx, 1)}
                    className="p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
                    title="Move stop later"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={saveStops.isPending}
                    onClick={() => handleRemoveStop(stop.id)}
                    className="p-0.5 text-muted-foreground hover:text-destructive disabled:opacity-30"
                    title="Remove stop"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={consentDialogOpen} onOpenChange={setConsentDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Share Live GPS Location?</DialogTitle>
            <DialogDescription>
              With your consent, TripSplit will request browser GPS access and
              share your real-time coordinates with active members of this trip
              while this tab is open. You can stop sharing at any time.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs space-y-1.5 text-muted-foreground">
            <p>
              • Location is only visible to members inside this trip workspace.
            </p>
            <p>
              • Live coordinates are ephemeral and are not saved to permanent
              expense history.
            </p>
            <p>
              • Click <strong>Stop Sharing</strong> anytime to revoke access
              immediately.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConsentDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => {
                setConsentDialogOpen(false);
                startSharingWithConsent();
              }}
            >
              <Radio className="h-3.5 w-3.5" />
              Consent & Share Location
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
