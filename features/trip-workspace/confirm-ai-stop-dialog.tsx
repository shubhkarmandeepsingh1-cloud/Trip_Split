"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Sparkles } from "lucide-react";
import type { TripStop } from "@/types/tripsplit";
import { useTripMutations } from "@/hooks/use-trips";
import {
  computeStayDurationMinutes,
  formatDurationMinutes,
  toLocalDateTimeInputValue,
} from "@/lib/utils";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export function ConfirmAiStopDialog({
  tripId,
  stops,
}: {
  tripId: string;
  stops: TripStop[];
}) {
  const pendingPlace = useTripSplitStore((s) => s.pendingStopFromPlace);
  const setPendingPlace = useTripSplitStore((s) => s.setPendingStopFromPlace);
  const { saveStops } = useTripMutations(tripId);

  const orderedStops = useMemo(
    () => [...stops].sort((a, b) => a.order - b.order),
    [stops]
  );

  const [name, setName] = useState("");
  const [insertIndex, setInsertIndex] = useState<number>(orderedStops.length);
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingPlace) return;
    const prev = orderedStops[orderedStops.length - 1];
    const baseArr = prev
      ? new Date(new Date(prev.departureDateTime).getTime() + 2 * 3600_000)
      : new Date();
    const baseDep = new Date(baseArr.getTime() + 4 * 3600_000);

    setName(pendingPlace.name);
    setInsertIndex(orderedStops.length);
    setArrival(toLocalDateTimeInputValue(baseArr.toISOString()));
    setDeparture(toLocalDateTimeInputValue(baseDep.toISOString()));
    setNotes(
      pendingPlace.notes ||
        `${pendingPlace.category.toUpperCase()} (${pendingPlace.cityOrArea}): ${pendingPlace.description}`
    );
    setError(null);
  }, [pendingPlace, orderedStops]);

  const handleConfirmAdd = async () => {
    if (!pendingPlace) return;
    if (!name.trim()) {
      setError("Stop name is required.");
      return;
    }

    const arrIso = new Date(arrival).toISOString();
    const depIso = new Date(departure).toISOString();
    if (new Date(depIso).getTime() < new Date(arrIso).getTime()) {
      setError("Departure time must be after arrival time.");
      return;
    }

    const newStop: TripStop = {
      id: `temp-${crypto.randomUUID()}`,
      tripId,
      order: insertIndex,
      name: name.trim(),
      arrivalDateTime: arrIso,
      departureDateTime: depIso,
      stayDuration: computeStayDurationMinutes(arrIso, depIso),
      notes: notes.trim(),
      latitude: pendingPlace.latitude,
      longitude: pendingPlace.longitude,
      version: 1,
    };

    const nextStops = [...orderedStops];
    nextStops.splice(insertIndex, 0, newStop);
    const reindexed = nextStops.map((s, idx) => ({ ...s, order: idx }));

    await saveStops.mutateAsync({ orderedStops: reindexed });
    setPendingPlace(null);
  };

  return (
    <Dialog
      open={Boolean(pendingPlace)}
      onOpenChange={(open) => !open && setPendingPlace(null)}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Confirm Adding AI Recommendation
          </DialogTitle>
          <DialogDescription>
            Review the stop details and route position before adding this
            destination to the shared trip itinerary.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="ai-stop-name">Destination / Stop Name</Label>
            <Input
              id="ai-stop-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Insert Position in Route</Label>
            <Select
              value={String(insertIndex)}
              onValueChange={(v) => setInsertIndex(Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">At Start (Stop #1)</SelectItem>
                {orderedStops.map((s, idx) => (
                  <SelectItem key={s.id} value={String(idx + 1)}>
                    After #{idx + 1} {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ai-stop-arrival">Arrival</Label>
              <Input
                id="ai-stop-arrival"
                type="datetime-local"
                value={arrival}
                onChange={(e) => setArrival(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ai-stop-departure">Departure</Label>
              <Input
                id="ai-stop-departure"
                type="datetime-local"
                value={departure}
                onChange={(e) => setDeparture(e.target.value)}
              />
            </div>
          </div>

          {arrival && departure && (
            <p className="text-[11px] text-muted-foreground">
              Stay duration:{" "}
              <strong className="text-foreground">
                {formatDurationMinutes(
                  computeStayDurationMinutes(arrival, departure)
                )}
              </strong>
              {pendingPlace?.latitude != null &&
                pendingPlace?.longitude != null && (
                  <span className="ml-2 font-mono">
                    ({pendingPlace.latitude.toFixed(3)},{" "}
                    {pendingPlace.longitude.toFixed(3)})
                  </span>
                )}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ai-stop-notes">Notes</Label>
            <Textarea
              id="ai-stop-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setPendingPlace(null)}>
            Cancel
          </Button>
          <Button onClick={handleConfirmAdd} disabled={saveStops.isPending}>
            <MapPin className="h-3.5 w-3.5" />
            {saveStops.isPending ? "Syncing Route..." : "Confirm & Add to Route"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
