"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { tripKeys } from "@/hooks/use-trips";
import { useTripSplitStore } from "@/store/use-tripsplit-store";

/**
 * Subscribes to Supabase Realtime Postgres changes for a specific trip
 * across trips, trip_members, trip_stops, route_segments, expenses,
 * expense_participants, and settlements. Debounces bursts cleanly to prevent
 * UI thrashing during simultaneous edits.
 */
export function useTripRealtime(tripId: string) {
  const queryClient = useQueryClient();
  const setRealtimeStatus = useTripSplitStore((s) => s.setRealtimeStatus);
  const markSynced = useTripSplitStore((s) => s.markSynced);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!tripId || !isSupabaseConfigured()) {
      setRealtimeStatus("local");
      return;
    }

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setRealtimeStatus("local");
      return;
    }

    const triggerRefresh = () => {
      setRealtimeStatus("syncing");
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        await queryClient.invalidateQueries({ queryKey: tripKeys.detail(tripId) });
        await queryClient.invalidateQueries({ queryKey: tripKeys.all });
        markSynced();
        setRealtimeStatus("connected");
      }, 180);
    };

    const channel = supabase
      .channel(`tripsplit-trip-${tripId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trips", filter: `id=eq.${tripId}` },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trip_members", filter: `trip_id=eq.${tripId}` },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trip_stops", filter: `trip_id=eq.${tripId}` },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "route_segments", filter: `trip_id=eq.${tripId}` },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `trip_id=eq.${tripId}` },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_participants" },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "settlements", filter: `trip_id=eq.${tripId}` },
        triggerRefresh
      )
      .subscribe((status: string) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("connected");
          markSynced();
        }
      });

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [tripId, queryClient, setRealtimeStatus, markSynced]);
}
