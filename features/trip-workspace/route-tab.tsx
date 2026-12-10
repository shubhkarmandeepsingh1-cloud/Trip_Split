"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Bus,
  Car,
  CarTaxiFront,
  Compass,
  Edit3,
  Footprints,
  MapPin,
  Plane,
  Plus,
  Sparkles,
  Trash2,
  Train,
  Utensils,
} from "lucide-react";
import type {
  RouteSegment,
  TransportMode,
  TripStop,
  UserProfile,
} from "@/types/tripsplit";
import { useStopRecommendation, useTripMutations } from "@/hooks/use-trips";
import { resolveCityCoordinates } from "@/lib/recommendations";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { InteractiveRouteMap } from "@/features/trip-workspace/interactive-route-map";
import {
  computeStayDurationMinutes,
  formatDateTime,
  formatDurationMinutes,
  toLocalDateTimeInputValue,
} from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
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
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const TRANSPORT_OPTIONS: Array<{
  mode: TransportMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { mode: "CAR", label: "Car", icon: Car },
  { mode: "CAB", label: "Cab", icon: CarTaxiFront },
  { mode: "BUS", label: "Bus", icon: Bus },
  { mode: "TRAIN", label: "Train", icon: Train },
  { mode: "FLIGHT", label: "Flight", icon: Plane },
  { mode: "BIKE", label: "Bike", icon: Bike },
  { mode: "WALK", label: "Walk", icon: Footprints },
];

export function RouteTab({
  tripId,
  stops,
  segments,
  currentUser,
  isActiveMember,
}: {
  tripId: string;
  stops: TripStop[];
  segments: RouteSegment[];
  currentUser?: UserProfile | null;
  isActiveMember: boolean;
}) {
  const { saveStops, updateSegmentTransport } = useTripMutations(tripId);
  const setAiChatOpen = useTripSplitStore((s) => s.setAiChatOpen);
  const setPendingStopFromPlace = useTripSplitStore(
    (s) => s.setPendingStopFromPlace
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [insertAtIndex, setInsertAtIndex] = useState<number>(stops.length);
  const [name, setName] = useState("");
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [selectedGuideStop, setSelectedGuideStop] = useState<string | null>(
    stops[0]?.name ?? null
  );
  const { data: guide, isLoading: guideLoading } =
    useStopRecommendation(selectedGuideStop);

  const orderedStops = [...stops].sort((a, b) => a.order - b.order);

  const openAddOrInsert = (index: number) => {
    const prev = orderedStops[index - 1];
    const baseArrival = prev
      ? new Date(new Date(prev.departureDateTime).getTime() + 3 * 3600_000)
      : new Date();
    const baseDeparture = new Date(baseArrival.getTime() + 18 * 3600_000);

    setEditingStopId(null);
    setInsertAtIndex(index);
    setName("");
    setArrival(toLocalDateTimeInputValue(baseArrival.toISOString()));
    setDeparture(toLocalDateTimeInputValue(baseDeparture.toISOString()));
    setNotes("");
    setFormError(null);
    setDialogOpen(true);
  };

  const openEditStop = (stop: TripStop) => {
    setEditingStopId(stop.id);
    setInsertAtIndex(stop.order);
    setName(stop.name);
    setArrival(toLocalDateTimeInputValue(stop.arrivalDateTime));
    setDeparture(toLocalDateTimeInputValue(stop.departureDateTime));
    setNotes(stop.notes);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSaveStop = async () => {
    if (!name.trim()) {
      setFormError("Stop name is required");
      return;
    }
    const arrIso = new Date(arrival).toISOString();
    const depIso = new Date(departure).toISOString();
    if (new Date(depIso).getTime() < new Date(arrIso).getTime()) {
      setFormError("Departure time must be after arrival time");
      return;
    }

    const duration = computeStayDurationMinutes(arrIso, depIso);
    const trimmedName = name.trim();
    const existingStop = editingStopId
      ? orderedStops.find((s) => s.id === editingStopId)
      : undefined;
    const nameChanged = existingStop && existingStop.name !== trimmedName;

    let resolvedLat = nameChanged ? null : (existingStop?.latitude ?? null);
    let resolvedLng = nameChanged ? null : (existingStop?.longitude ?? null);

    if (resolvedLat == null || resolvedLng == null) {
      const localCoords = resolveCityCoordinates(trimmedName);
      if (localCoords) {
        resolvedLat = localCoords[0];
        resolvedLng = localCoords[1];
      } else {
        try {
          const geoRes = await fetch(
            `/api/maps/geocode?q=${encodeURIComponent(trimmedName)}`
          );
          if (geoRes.ok) {
            const geoJson = (await geoRes.json()) as {
              results?: Array<{ latitude: number; longitude: number }>;
            };
            if (geoJson.results?.[0]) {
              resolvedLat = geoJson.results[0].latitude;
              resolvedLng = geoJson.results[0].longitude;
            }
          }
        } catch {
          // Proceed cleanly even if geocoding fails offline
        }
      }
    }

    let nextStops = [...orderedStops];

    if (editingStopId) {
      nextStops = nextStops.map((s) =>
        s.id === editingStopId
          ? {
              ...s,
              name: trimmedName,
              arrivalDateTime: arrIso,
              departureDateTime: depIso,
              stayDuration: duration,
              notes: notes.trim(),
              latitude: resolvedLat,
              longitude: resolvedLng,
            }
          : s
      );
    } else {
      const newStop: TripStop = {
        id: `temp-${crypto.randomUUID()}`,
        tripId,
        order: insertAtIndex,
        name: trimmedName,
        arrivalDateTime: arrIso,
        departureDateTime: depIso,
        stayDuration: duration,
        notes: notes.trim(),
        latitude: resolvedLat,
        longitude: resolvedLng,
        version: 1,
      };
      nextStops.splice(insertAtIndex, 0, newStop);
    }

    const indexed = nextStops.map((s, idx) => ({ ...s, order: idx }));
    await saveStops.mutateAsync({ orderedStops: indexed });
    setSelectedGuideStop(trimmedName);
    setDialogOpen(false);
  };

  const handleDeleteStop = async (stopId: string) => {
    const remaining = orderedStops
      .filter((s) => s.id !== stopId)
      .map((s, idx) => ({ ...s, order: idx }));
    await saveStops.mutateAsync({
      orderedStops: remaining,
      removedStopIds: [stopId],
    });
  };

  const handleMoveStop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedStops.length) return;
    const swapped = [...orderedStops];
    const [item] = swapped.splice(index, 1);
    swapped.splice(target, 0, item);
    const indexed = swapped.map((s, idx) => ({ ...s, order: idx }));
    await saveStops.mutateAsync({ orderedStops: indexed });
  };

  const getSegmentBetween = (fromId: string, toId: string) =>
    segments.find((seg) => seg.fromStop === fromId && seg.toStop === toId);

  const handleAddRecommendedAttraction = async (attraction: {
    name: string;
    description: string;
    duration: string;
  }) => {
    const city = selectedGuideStop ?? "";
    let lat: number | null = null;
    let lng: number | null = null;
    try {
      const res = await fetch(
        `/api/maps/geocode?q=${encodeURIComponent(
          `${attraction.name}, ${city}`
        )}`
      );
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{ latitude: number; longitude: number }>;
        };
        if (json.results?.[0]) {
          lat = json.results[0].latitude;
          lng = json.results[0].longitude;
        }
      }
    } catch {
      // Fallback to city coords
    }
    if (lat == null || lng == null) {
      const fallback = resolveCityCoordinates(city);
      if (fallback) {
        lat = fallback[0];
        lng = fallback[1];
      }
    }

    setPendingStopFromPlace({
      id: `rec-${Date.now()}`,
      name: attraction.name,
      category: "attraction",
      description: attraction.description,
      cityOrArea: city,
      estimatedDuration: attraction.duration,
      latitude: lat,
      longitude: lng,
    });
  };

  return (
    <div className="space-y-6">
      <InteractiveRouteMap
        tripId={tripId}
        stops={stops}
        segments={segments}
        currentUser={currentUser}
        isActiveMember={isActiveMember}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Visual Route & Segment Planner */}
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Visual Route Planner</h2>
            <p className="text-xs text-muted-foreground">
              Insert, reorder, or edit stops — segments and transport modes sync in real time.
            </p>
          </div>
          {isActiveMember && (
            <Button size="sm" onClick={() => openAddOrInsert(orderedStops.length)}>
              <Plus className="h-4 w-4" />
              Add Stop
            </Button>
          )}
        </div>

        {orderedStops.length === 0 ? (
          <EmptyState
            icon={<MapPin className="h-5 w-5" />}
            title="No route stops planned yet"
            description="Add your origin and first destination to automatically generate route segments and AI travel recommendations."
            action={
              isActiveMember ? (
                <Button size="sm" onClick={() => openAddOrInsert(0)}>
                  <Plus className="h-4 w-4" />
                  Add First Stop
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {orderedStops.map((stop, idx) => {
              const nextStop = orderedStops[idx + 1];
              const segment = nextStop
                ? getSegmentBetween(stop.id, nextStop.id)
                : undefined;

              return (
                <motion.div key={stop.id} layout className="space-y-3">
                  {/* Stop Card */}
                  <Card className="glass hover:border-primary/40 transition-colors">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary font-mono text-xs font-bold">
                            {idx + 1}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold">{stop.name}</h3>
                              <Badge variant="secondary" className="text-[10px]">
                                Stay: {formatDurationMinutes(stop.stayDuration)}
                              </Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Arrive: {formatDateTime(stop.arrivalDateTime)} · Depart:{" "}
                              {formatDateTime(stop.departureDateTime)}
                            </p>
                            {stop.notes && (
                              <p className="mt-1.5 text-xs text-foreground/80">
                                {stop.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="AI Recommendations for this stop"
                            onClick={() => setSelectedGuideStop(stop.name)}
                          >
                            <Sparkles className="h-3.5 w-3.5 text-primary" />
                          </Button>
                          {isActiveMember && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                disabled={idx === 0 || saveStops.isPending}
                                onClick={() => handleMoveStop(idx, -1)}
                                title="Move up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                disabled={
                                  idx === orderedStops.length - 1 ||
                                  saveStops.isPending
                                }
                                onClick={() => handleMoveStop(idx, 1)}
                                title="Move down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => openEditStop(stop)}
                                title="Edit stop"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-destructive hover:text-destructive"
                                onClick={() => handleDeleteStop(stop.id)}
                                title="Delete stop"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Auto-generated Route Segment Connector */}
                  {nextStop && (
                    <div className="ml-4 pl-5 border-l-2 border-dashed border-primary/40 py-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5">
                        <div className="text-xs font-medium">
                          <span className="text-muted-foreground">Segment: </span>
                          {stop.name} → {nextStop.name}
                        </div>

                        {isActiveMember && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-primary"
                            onClick={() => openAddOrInsert(idx + 1)}
                          >
                            <Plus className="h-3 w-3" />
                            Insert Stop Between
                          </Button>
                        )}
                      </div>

                      {segment && (
                        <div className="flex flex-wrap gap-1.5">
                          {TRANSPORT_OPTIONS.map((opt) => {
                            const Icon = opt.icon;
                            const selected = segment.transportMode === opt.mode;
                            return (
                              <button
                                key={opt.mode}
                                type="button"
                                disabled={!isActiveMember || updateSegmentTransport.isPending}
                                onClick={() =>
                                  updateSegmentTransport.mutate({
                                    segmentId: segment.id,
                                    expectedVersion: segment.version,
                                    transportMode: opt.mode,
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all ${
                                  selected
                                    ? "border-primary bg-primary/15 text-primary shadow-sm"
                                    : "border-border/60 bg-card/50 text-muted-foreground hover:text-foreground hover:border-border"
                                }`}
                              >
                                <Icon className="h-3 w-3" />
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: AI Travel Recommendations per Stop */}
      <div className="lg:col-span-5">
        <Card className="glass-elevated sticky top-20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">
                  AI Stop Recommendations
                </CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                {selectedGuideStop && (
                  <Badge variant="default" className="text-[10px]">
                    {selectedGuideStop}
                  </Badge>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10px]"
                  onClick={() => setAiChatOpen(true)}
                >
                  Open AI Chat
                </Button>
              </div>
            </div>
            {orderedStops.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {orderedStops.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSelectedGuideStop(s.name)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selectedGuideStop === s.name
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {!selectedGuideStop ? (
              <p className="text-xs text-muted-foreground">
                Select or add a stop to unlock local attractions, food spots, and group activities.
              </p>
            ) : guideLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : guide ? (
              <div className="space-y-4 text-xs">
                <p className="text-muted-foreground italic">{guide.tagline}</p>

                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Compass className="h-3.5 w-3.5 text-cyan-500" />
                    Local Attractions
                  </p>
                  {guide.attractions.map((a) => (
                    <div
                      key={a.name}
                      className="rounded-lg border border-border/60 bg-background/50 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{a.name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {a.duration}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {a.description}
                      </p>
                      {isActiveMember && (
                        <div className="mt-2 flex justify-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => handleAddRecommendedAttraction(a)}
                          >
                            <Plus className="h-3 w-3" />
                            Add to Route
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Utensils className="h-3.5 w-3.5 text-amber-500" />
                    Local Food
                  </p>
                  {guide.localFood.map((f) => (
                    <div
                      key={f.name}
                      className="rounded-lg border border-border/60 bg-background/50 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{f.name}</span>
                        <span className="font-mono text-[10px] text-emerald-500">
                          {f.estimatedCost}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {f.description}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Suggested Activities
                  </p>
                  {guide.activities.map((act) => (
                    <div
                      key={act.name}
                      className="rounded-lg border border-border/60 bg-background/50 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{act.name}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {act.bestTime}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Tip: {act.tip}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Add / Edit / Insert Stop Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingStopId
                ? "Edit Stop"
                : insertAtIndex < orderedStops.length
                ? `Insert Stop at Position #${insertAtIndex + 1}`
                : "Add Route Stop"}
            </DialogTitle>
            <DialogDescription>
              Route segments between adjacent stops update automatically on save.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="stop-name">Stop Name</Label>
              <Input
                id="stop-name"
                placeholder="e.g. Jaipur"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="stop-arrival">Arrival Date & Time</Label>
                <Input
                  id="stop-arrival"
                  type="datetime-local"
                  value={arrival}
                  onChange={(e) => setArrival(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stop-departure">Departure Date & Time</Label>
                <Input
                  id="stop-departure"
                  type="datetime-local"
                  value={departure}
                  onChange={(e) => setDeparture(e.target.value)}
                />
              </div>
            </div>

            {arrival && departure && (
              <p className="text-xs text-muted-foreground">
                Calculated Stay Duration:{" "}
                <strong className="text-foreground">
                  {formatDurationMinutes(
                    computeStayDurationMinutes(arrival, departure)
                  )}
                </strong>
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="stop-notes">Notes</Label>
              <Textarea
                id="stop-notes"
                placeholder="Check-in details, must-visit landmarks, or meetup instructions..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {formError && (
              <p className="text-xs text-destructive">{formError}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveStop} disabled={saveStops.isPending}>
              {saveStops.isPending ? "Syncing..." : "Save Stop"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </div>
  );
}
