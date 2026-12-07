"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { createTripSchema } from "@/lib/validations/schemas";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { useTripMutations } from "@/hooks/use-trips";
import type { Trip } from "@/types/tripsplit";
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
import type { z } from "zod";

type TripFormValues = z.infer<typeof createTripSchema>;

export function CreateOrEditTripDialog({
  open,
  onOpenChange,
  existingTrip,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingTrip?: Trip | null;
  onCreated?: (tripId: string) => void;
}) {
  const { createTrip, updateTrip } = useTripMutations(existingTrip?.id);

  const today = new Date().toISOString().slice(0, 10);
  const fourDaysOut = new Date(Date.now() + 4 * 86400_000)
    .toISOString()
    .slice(0, 10);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TripFormValues>({
    resolver: zodResolver(createTripSchema),
    defaultValues: {
      name: "",
      origin: "",
      destination: "",
      startDate: today,
      endDate: fourDaysOut,
      baseCurrency: "INR",
      status: "active",
    },
  });

  useEffect(() => {
    if (existingTrip) {
      reset({
        name: existingTrip.name,
        origin: existingTrip.origin,
        destination: existingTrip.destination,
        startDate: existingTrip.startDate,
        endDate: existingTrip.endDate,
        baseCurrency: existingTrip.baseCurrency,
        status: existingTrip.status,
      });
    } else {
      reset({
        name: "",
        origin: "",
        destination: "",
        startDate: today,
        endDate: fourDaysOut,
        baseCurrency: "INR",
        status: "active",
      });
    }
  }, [existingTrip, open, reset, today, fourDaysOut]);

  const baseCurrency = watch("baseCurrency");
  const status = watch("status");

  const onSubmit = async (values: TripFormValues) => {
    if (existingTrip) {
      await updateTrip.mutateAsync({
        id: existingTrip.id,
        expectedVersion: existingTrip.version,
        patch: values,
      });
      onOpenChange(false);
    } else {
      const tripId = await createTrip.mutateAsync(values);
      onOpenChange(false);
      onCreated?.(tripId);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {existingTrip ? "Edit Trip Details" : "Create New Trip"}
          </DialogTitle>
          <DialogDescription>
            {existingTrip
              ? "Update itinerary boundaries, status, or base currency."
              : "Generates a shareable 6-character join code and starter route stops."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="trip-name">Trip Name</Label>
            <Input
              id="trip-name"
              placeholder="e.g. Himalayan Loop 2026"
              {...register("name")}
            />
            {errors.name && (
              <p className="text-xs text-destructive">{errors.name.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="trip-origin">Origin</Label>
              <Input
                id="trip-origin"
                placeholder="New Delhi"
                {...register("origin")}
              />
              {errors.origin && (
                <p className="text-xs text-destructive">{errors.origin.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trip-destination">Destination</Label>
              <Input
                id="trip-destination"
                placeholder="Jaipur"
                {...register("destination")}
              />
              {errors.destination && (
                <p className="text-xs text-destructive">
                  {errors.destination.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="trip-start">Start Date</Label>
              <Input id="trip-start" type="date" {...register("startDate")} />
              {errors.startDate && (
                <p className="text-xs text-destructive">
                  {errors.startDate.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="trip-end">End Date</Label>
              <Input id="trip-end" type="date" {...register("endDate")} />
              {errors.endDate && (
                <p className="text-xs text-destructive">{errors.endDate.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Base Currency</Label>
              <Select
                value={baseCurrency}
                onValueChange={(v) => setValue("baseCurrency", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.symbol} {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) =>
                  setValue("status", v as TripFormValues["status"])
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {existingTrip ? "Save Changes" : "Create Trip"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
