"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { joinTripSchema } from "@/lib/validations/schemas";
import { useTripMutations } from "@/hooks/use-trips";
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
import type { z } from "zod";

type JoinValues = z.infer<typeof joinTripSchema>;

export function JoinTripDialog({
  open,
  onOpenChange,
  initialCode = "",
  onJoined,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCode?: string;
  onJoined?: (tripId: string) => void;
}) {
  const { joinTrip } = useTripMutations();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<JoinValues>({
    resolver: zodResolver(joinTripSchema),
    defaultValues: { joinCode: initialCode },
  });

  useEffect(() => {
    reset({ joinCode: initialCode });
  }, [initialCode, open, reset]);

  const onSubmit = async (values: JoinValues) => {
    const tripId = await joinTrip.mutateAsync(values.joinCode);
    onOpenChange(false);
    onJoined?.(tripId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Join a Trip</DialogTitle>
          <DialogDescription>
            Enter the 6-character code shared by your trip organizer. Your join timestamp is saved automatically for fair late-joiner splitting.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="join-code">Join Code</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="join-code"
                placeholder="ABC123"
                className="pl-9 uppercase font-mono tracking-widest"
                {...register("joinCode")}
              />
            </div>
            {errors.joinCode && (
              <p className="text-xs text-destructive">{errors.joinCode.message}</p>
            )}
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
              Join Trip
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
