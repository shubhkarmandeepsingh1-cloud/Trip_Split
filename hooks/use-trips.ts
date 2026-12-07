"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addCompanionMemberClient,
  ConcurrencyConflictError,
  createTripClient,
  deleteExpenseClient,
  deleteTripClient,
  fetchCurrentUser,
  fetchTripBundle,
  fetchTripsList,
  joinTripByCodeClient,
  saveStopsOrderAndUpsertClient,
  seedDemoTripClient,
  toggleSettlementStatusClient,
  updateMemberStatusClient,
  updateSegmentTransportClient,
  updateTripClient,
  upsertExpenseClient,
} from "@/features/trips/api";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import type {
  Expense,
  MemberRole,
  SettlementStatus,
  StopRecommendation,
  TransportMode,
  Trip,
  TripStop,
} from "@/types/tripsplit";

export const tripKeys = {
  user: ["current-user"] as const,
  all: ["trips"] as const,
  detail: (tripId: string) => ["trip", tripId] as const,
  recommendation: (stopName: string) => ["recommendation", stopName] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: tripKeys.user,
    queryFn: fetchCurrentUser,
    staleTime: 60_000,
  });
}

export function useTripsList() {
  return useQuery({
    queryKey: tripKeys.all,
    queryFn: fetchTripsList,
  });
}

export function useTripBundle(tripId: string) {
  return useQuery({
    queryKey: tripKeys.detail(tripId),
    queryFn: () => fetchTripBundle(tripId),
    enabled: Boolean(tripId),
  });
}

export function useStopRecommendation(stopName: string | null) {
  return useQuery<StopRecommendation>({
    queryKey: tripKeys.recommendation(stopName ?? ""),
    queryFn: async () => {
      const res = await fetch(
        `/api/recommendations?stop=${encodeURIComponent(stopName ?? "")}`
      );
      if (!res.ok) throw new Error("Failed to load stop recommendations");
      return res.json();
    },
    enabled: Boolean(stopName && stopName.trim().length > 0),
    staleTime: 5 * 60_000,
  });
}

export function useTripMutations(tripId?: string) {
  const queryClient = useQueryClient();
  const pushToast = useTripSplitStore((s) => s.pushToast);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: tripKeys.all });
    if (tripId) {
      await queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) });
    }
  };

  const handleError = (err: unknown) => {
    if (err instanceof ConcurrencyConflictError) {
      invalidateAll();
      pushToast({
        title: "Simultaneous Edit Synced",
        description: err.message,
        variant: "warning",
      });
      return;
    }
    pushToast({
      title: "Action failed",
      description: err instanceof Error ? err.message : "Unexpected error",
      variant: "error",
    });
  };

  const createTrip = useMutation({
    mutationFn: createTripClient,
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Trip created", variant: "success" });
    },
    onError: handleError,
  });

  const updateTrip = useMutation({
    mutationFn: ({
      id,
      expectedVersion,
      patch,
    }: {
      id: string;
      expectedVersion: number;
      patch: Partial<Trip>;
    }) => updateTripClient(id, expectedVersion, patch),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Trip updated", variant: "success" });
    },
    onError: handleError,
  });

  const deleteTrip = useMutation({
    mutationFn: (id: string) => deleteTripClient(id),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Trip deleted", variant: "success" });
    },
    onError: handleError,
  });

  const joinTrip = useMutation({
    mutationFn: (code: string) => joinTripByCodeClient(code),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Joined trip successfully", variant: "success" });
    },
    onError: handleError,
  });

  const seedDemoTrip = useMutation({
    mutationFn: seedDemoTripClient,
    onSuccess: async () => {
      await invalidateAll();
      pushToast({
        title: "Demo expedition seeded",
        description: "Loaded multi-stop route, late joiner, early exit & expenses.",
        variant: "success",
      });
    },
    onError: handleError,
  });

  const updateMemberStatus = useMutation({
    mutationFn: (args: {
      memberId: string;
      patch: {
        isActive?: boolean;
        leftAt?: string | null;
        joinedAt?: string;
        role?: MemberRole;
      };
    }) => updateMemberStatusClient(tripId!, args.memberId, args.patch),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Member timeline updated", variant: "success" });
    },
    onError: handleError,
  });

  const addCompanionMember = useMutation({
    mutationFn: (args: {
      name: string;
      email: string;
      role: MemberRole;
      joinedAt: string;
    }) => addCompanionMemberClient(tripId!, args),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Traveler added to trip", variant: "success" });
    },
    onError: handleError,
  });

  const saveStops = useMutation({
    mutationFn: (args: { orderedStops: TripStop[]; removedStopIds?: string[] }) =>
      saveStopsOrderAndUpsertClient(
        tripId!,
        args.orderedStops,
        args.removedStopIds
      ),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Route stops & segments synced", variant: "success" });
    },
    onError: handleError,
  });

  const updateSegmentTransport = useMutation({
    mutationFn: (args: {
      segmentId: string;
      expectedVersion: number;
      transportMode: TransportMode;
    }) =>
      updateSegmentTransportClient(
        tripId!,
        args.segmentId,
        args.expectedVersion,
        args.transportMode
      ),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Transport mode updated", variant: "success" });
    },
    onError: handleError,
  });

  const upsertExpense = useMutation({
    mutationFn: (
      expense: Omit<Expense, "id" | "version"> & {
        id?: string;
        expectedVersion?: number;
      }
    ) => upsertExpenseClient(tripId!, expense),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Expense saved & balances updated", variant: "success" });
    },
    onError: handleError,
  });

  const deleteExpense = useMutation({
    mutationFn: (expenseId: string) => deleteExpenseClient(tripId!, expenseId),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Expense removed", variant: "success" });
    },
    onError: handleError,
  });

  const toggleSettlement = useMutation({
    mutationFn: (args: {
      fromUserId: string;
      toUserId: string;
      amount: number;
      status: SettlementStatus;
      actorId: string;
    }) => toggleSettlementStatusClient({ tripId: tripId!, ...args }),
    onSuccess: async () => {
      await invalidateAll();
      pushToast({ title: "Settlement status updated", variant: "success" });
    },
    onError: handleError,
  });

  return {
    createTrip,
    updateTrip,
    deleteTrip,
    joinTrip,
    seedDemoTrip,
    updateMemberStatus,
    addCompanionMember,
    saveStops,
    updateSegmentTransport,
    upsertExpense,
    deleteExpense,
    toggleSettlement,
  };
}
