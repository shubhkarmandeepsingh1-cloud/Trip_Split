"use client";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  mapExpenseRow,
  mapProfileRow,
  mapRouteSegmentRow,
  mapSettlementRow,
  mapTripMemberRow,
  mapTripRow,
  mapTripStopRow,
} from "@/lib/mappers";
import { computeStayDurationMinutes } from "@/lib/utils";
import { resolveCityCoordinates } from "@/lib/recommendations";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import type {
  Expense,
  MemberRole,
  SettlementStatus,
  TransportMode,
  Trip,
  TripBundle,
  TripStop,
  UserProfile,
} from "@/types/tripsplit";

export class ConcurrencyConflictError extends Error {
  constructor(message = "Updated by another collaborator. Synced latest state.") {
    super(message);
    this.name = "ConcurrencyConflictError";
  }
}

export async function fetchCurrentUser(): Promise<UserProfile | null> {
  if (!isSupabaseConfigured()) {
    const store = useTripSplitStore.getState();
    store.ensureDemoInitialized();
    return store.demoUser;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profile) return mapProfileRow(profile);

  const fallbackName =
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split("@")[0] ??
    "Traveler";
  const fallbackProfile: UserProfile = {
    id: user.id,
    name: fallbackName,
    email: user.email ?? "",
    avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
      fallbackName
    )}`,
    currencyPreference: "INR",
  };

  await supabase.from("profiles").upsert({
    id: fallbackProfile.id,
    name: fallbackProfile.name,
    email: fallbackProfile.email,
    avatar: fallbackProfile.avatar,
    currency_preference: fallbackProfile.currencyPreference,
  });

  return fallbackProfile;
}

export async function fetchTripsList(): Promise<TripBundle[]> {
  if (!isSupabaseConfigured()) {
    const store = useTripSplitStore.getState();
    store.ensureDemoInitialized();
    return store.demoBundles;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];

  const { data: trips, error } = await supabase
    .from("trips")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  if (!trips || trips.length === 0) return [];

  const tripIds = trips.map((t: { id: string }) => t.id);

  const [membersRes, stopsRes, expensesRes] = await Promise.all([
    supabase
      .from("trip_members")
      .select("*, profiles(*)")
      .in("trip_id", tripIds),
    supabase
      .from("trip_stops")
      .select("*")
      .in("trip_id", tripIds)
      .order("order_index", { ascending: true }),
    supabase
      .from("expenses")
      .select("*, expense_participants(*)")
      .in("trip_id", tripIds),
  ]);

  return trips.map((row: { id: string }) => {
    const trip = mapTripRow(row);
    const members = (membersRes.data ?? [])
      .filter((m: { trip_id: string }) => m.trip_id === trip.id)
      .map(mapTripMemberRow);
    const stops = (stopsRes.data ?? [])
      .filter((s: { trip_id: string }) => s.trip_id === trip.id)
      .map(mapTripStopRow);
    const expenses = (expensesRes.data ?? [])
      .filter((e: { trip_id: string }) => e.trip_id === trip.id)
      .map(mapExpenseRow);
    return {
      trip,
      members,
      stops,
      segments: [],
      expenses,
      settlements: [],
    };
  });
}

export async function fetchTripBundle(tripId: string): Promise<TripBundle | null> {
  if (!isSupabaseConfigured()) {
    const store = useTripSplitStore.getState();
    store.ensureDemoInitialized();
    return store.demoBundles.find((b) => b.trip.id === tripId) ?? null;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;

  const [tripRes, membersRes, stopsRes, segmentsRes, expensesRes, settlementsRes] =
    await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).maybeSingle(),
      supabase
        .from("trip_members")
        .select("*, profiles(*)")
        .eq("trip_id", tripId)
        .order("joined_at", { ascending: true }),
      supabase
        .from("trip_stops")
        .select("*")
        .eq("trip_id", tripId)
        .order("order_index", { ascending: true }),
      supabase.from("route_segments").select("*").eq("trip_id", tripId),
      supabase
        .from("expenses")
        .select("*, expense_participants(*)")
        .eq("trip_id", tripId)
        .order("date", { ascending: false }),
      supabase.from("settlements").select("*").eq("trip_id", tripId),
    ]);

  if (tripRes.error) throw new Error(tripRes.error.message);
  if (!tripRes.data) return null;

  return {
    trip: mapTripRow(tripRes.data),
    members: (membersRes.data ?? []).map(mapTripMemberRow),
    stops: (stopsRes.data ?? []).map(mapTripStopRow),
    segments: (segmentsRes.data ?? []).map(mapRouteSegmentRow),
    expenses: (expensesRes.data ?? []).map(mapExpenseRow),
    settlements: (settlementsRes.data ?? []).map(mapSettlementRow),
  };
}

export async function createTripClient(input: {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  status: Trip["status"];
}): Promise<string> {
  if (!isSupabaseConfigured()) {
    const bundle = useTripSplitStore.getState().createTripLocal(input);
    return bundle.trip.id;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { data, error } = await supabase.rpc("create_trip_with_admin", {
    p_name: input.name,
    p_origin: input.origin,
    p_destination: input.destination,
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_base_currency: input.baseCurrency,
    p_status: input.status,
  });

  if (error) throw new Error(error.message);
  return String(data);
}

export async function updateTripClient(
  tripId: string,
  expectedVersion: number,
  patch: Partial<Trip>
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().updateTripLocal(tripId, patch);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const dbPatch: Record<string, unknown> = {};
  if (patch.name !== undefined) dbPatch.name = patch.name;
  if (patch.origin !== undefined) dbPatch.origin = patch.origin;
  if (patch.destination !== undefined) dbPatch.destination = patch.destination;
  if (patch.startDate !== undefined) dbPatch.start_date = patch.startDate;
  if (patch.endDate !== undefined) dbPatch.end_date = patch.endDate;
  if (patch.baseCurrency !== undefined) dbPatch.base_currency = patch.baseCurrency;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.isArchived !== undefined) dbPatch.is_archived = patch.isArchived;

  const { data, error } = await supabase
    .from("trips")
    .update(dbPatch)
    .eq("id", tripId)
    .eq("version", expectedVersion)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new ConcurrencyConflictError();
  }
}

export async function deleteTripClient(tripId: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().deleteTripLocal(tripId);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { error } = await supabase.from("trips").delete().eq("id", tripId);
  if (error) throw new Error(error.message);
}

export async function joinTripByCodeClient(joinCode: string): Promise<string> {
  if (!isSupabaseConfigured()) {
    const found = useTripSplitStore.getState().joinTripByCodeLocal(joinCode);
    if (!found) throw new Error("No active trip matched that join code");
    return found.trip.id;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { data, error } = await supabase.rpc("join_trip_by_code", {
    p_join_code: joinCode,
  });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function seedDemoTripClient(): Promise<string> {
  if (!isSupabaseConfigured()) {
    const bundle = useTripSplitStore.getState().seedDemoTripLocal();
    return bundle.trip.id;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { data, error } = await supabase.rpc("create_demo_trip_for_current_user");
  if (error) throw new Error(error.message);
  return String(data);
}

export async function updateMemberStatusClient(
  tripId: string,
  memberId: string,
  patch: {
    isActive?: boolean;
    leftAt?: string | null;
    joinedAt?: string;
    role?: MemberRole;
  }
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().updateMemberStatusLocal(tripId, memberId, patch);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const dbPatch: Record<string, unknown> = {};
  if (patch.isActive !== undefined) dbPatch.is_active = patch.isActive;
  if (patch.leftAt !== undefined) dbPatch.left_at = patch.leftAt;
  if (patch.joinedAt !== undefined) dbPatch.joined_at = patch.joinedAt;
  if (patch.role !== undefined) dbPatch.role = patch.role;

  const { error } = await supabase
    .from("trip_members")
    .update(dbPatch)
    .eq("id", memberId)
    .eq("trip_id", tripId);

  if (error) throw new Error(error.message);
}

export async function addCompanionMemberClient(
  tripId: string,
  input: { name: string; email: string; role: MemberRole; joinedAt: string }
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().addMemberLocal(tripId, input);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  // Look up existing profile by email or create a companion profile
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", input.email.trim().toLowerCase())
    .maybeSingle();

  let userId = existingProfile?.id as string | undefined;

  if (!userId) {
    const newId = crypto.randomUUID();
    const { error: profileError } = await supabase.from("profiles").insert({
      id: newId,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
        input.name.trim()
      )}`,
      currency_preference: "INR",
      is_demo: true,
    });
    if (profileError) throw new Error(profileError.message);
    userId = newId;
  }

  const { error } = await supabase.from("trip_members").upsert(
    {
      trip_id: tripId,
      user_id: userId,
      role: input.role,
      joined_at: input.joinedAt,
      left_at: null,
      is_active: true,
    },
    { onConflict: "trip_id,user_id" }
  );

  if (error) throw new Error(error.message);
}

export async function saveStopsOrderAndUpsertClient(
  tripId: string,
  orderedStops: TripStop[],
  removedStopIds: string[] = []
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().syncStopsLocal(tripId, orderedStops);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  if (removedStopIds.length > 0) {
    const { error: delErr } = await supabase
      .from("trip_stops")
      .delete()
      .in("id", removedStopIds)
      .eq("trip_id", tripId);
    if (delErr) throw new Error(delErr.message);
  }

  const finalIds: string[] = [];

  for (let idx = 0; idx < orderedStops.length; idx += 1) {
    const stop = orderedStops[idx];
    const stayDuration = computeStayDurationMinutes(
      stop.arrivalDateTime,
      stop.departureDateTime
    );
    const coords = resolveCityCoordinates(stop.name);
    const payload = {
      trip_id: tripId,
      order_index: idx,
      name: stop.name.trim(),
      arrival_date_time: stop.arrivalDateTime,
      departure_date_time: stop.departureDateTime,
      stay_duration: stayDuration,
      notes: stop.notes ?? "",
      latitude: stop.latitude ?? coords?.[0] ?? null,
      longitude: stop.longitude ?? coords?.[1] ?? null,
    };

    const isExistingUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        stop.id
      );

    if (isExistingUuid) {
      const { error } = await supabase
        .from("trip_stops")
        .update(payload)
        .eq("id", stop.id)
        .eq("trip_id", tripId);
      if (error) throw new Error(error.message);
      finalIds.push(stop.id);
    } else {
      const { data, error } = await supabase
        .from("trip_stops")
        .insert(payload)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      finalIds.push(data.id);
    }
  }

  const { data: validSegIds, error: rpcErr } = await supabase.rpc(
    "sync_trip_stops_and_segments",
    {
      p_trip_id: tripId,
      p_stop_ids: finalIds,
    }
  );

  if (rpcErr) throw new Error(rpcErr.message);

  // Clean up any stale non-adjacent route segments for this trip
  const keepIds = Array.isArray(validSegIds) ? (validSegIds as string[]) : [];
  if (keepIds.length === 0) {
    const { error: delSegErr } = await supabase
      .from("route_segments")
      .delete()
      .eq("trip_id", tripId);
    if (delSegErr) throw new Error(delSegErr.message);
  } else {
    const { error: delSegErr } = await supabase
      .from("route_segments")
      .delete()
      .eq("trip_id", tripId)
      .not("id", "in", `(${keepIds.join(",")})`);
    if (delSegErr) throw new Error(delSegErr.message);
  }
}

export async function updateSegmentTransportClient(
  tripId: string,
  segmentId: string,
  expectedVersion: number,
  transportMode: TransportMode
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore
      .getState()
      .updateSegmentTransportLocal(tripId, segmentId, transportMode);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { data, error } = await supabase
    .from("route_segments")
    .update({ transport_mode: transportMode })
    .eq("id", segmentId)
    .eq("trip_id", tripId)
    .eq("version", expectedVersion)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new ConcurrencyConflictError();
  }
}

export async function upsertExpenseClient(
  tripId: string,
  expense: Omit<Expense, "id" | "version"> & {
    id?: string;
    expectedVersion?: number;
  }
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().upsertExpenseLocal(tripId, expense);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  let expenseId = expense.id;

  if (expenseId) {
    const updateQuery = supabase
      .from("expenses")
      .update({
        title: expense.title,
        amount: expense.amount,
        original_amount: expense.originalAmount ?? null,
        original_currency: expense.originalCurrency ?? null,
        category: expense.category,
        paid_by: expense.paidBy,
        split_type: expense.splitType,
        is_fixed_cost: expense.isFixedCost,
        manual_override: expense.manualOverride,
        receipt_url: expense.receiptUrl ?? null,
        date: expense.date,
      })
      .eq("id", expenseId)
      .eq("trip_id", tripId);

    const { data, error } =
      expense.expectedVersion !== undefined
        ? await updateQuery.eq("version", expense.expectedVersion).select("id")
        : await updateQuery.select("id");

    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new ConcurrencyConflictError();
    }

    const { error: delPartsErr } = await supabase
      .from("expense_participants")
      .delete()
      .eq("expense_id", expenseId);
    if (delPartsErr) throw new Error(delPartsErr.message);
  } else {
    const { data, error } = await supabase
      .from("expenses")
      .insert({
        trip_id: tripId,
        title: expense.title,
        amount: expense.amount,
        original_amount: expense.originalAmount ?? null,
        original_currency: expense.originalCurrency ?? null,
        category: expense.category,
        paid_by: expense.paidBy,
        split_type: expense.splitType,
        is_fixed_cost: expense.isFixedCost,
        manual_override: expense.manualOverride,
        receipt_url: expense.receiptUrl ?? null,
        date: expense.date,
        created_by: expense.createdBy,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    expenseId = data.id;
  }

  const participantRows = expense.participants.map((p) => ({
    expense_id: expenseId,
    user_id: p.userId,
    share_amount: p.shareAmount,
  }));

  const { error: partErr } = await supabase
    .from("expense_participants")
    .insert(participantRows);

  if (partErr) throw new Error(partErr.message);
}

export async function deleteExpenseClient(
  tripId: string,
  expenseId: string
): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore.getState().deleteExpenseLocal(tripId, expenseId);
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("trip_id", tripId);

  if (error) throw new Error(error.message);
}

export async function toggleSettlementStatusClient(params: {
  tripId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  status: SettlementStatus;
  actorId: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) {
    useTripSplitStore
      .getState()
      .toggleSettlementLocal(
        params.tripId,
        params.fromUserId,
        params.toUserId,
        params.amount,
        params.status
      );
    return;
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const { error } = await supabase.from("settlements").upsert(
    {
      trip_id: params.tripId,
      from_user_id: params.fromUserId,
      to_user_id: params.toUserId,
      amount: params.amount,
      status: params.status,
      completed_at: params.status === "COMPLETED" ? new Date().toISOString() : null,
      completed_by: params.status === "COMPLETED" ? params.actorId : null,
    },
    { onConflict: "trip_id,from_user_id,to_user_id" }
  );

  if (error) throw new Error(error.message);
}

export async function uploadReceiptClient(
  tripId: string,
  file: File
): Promise<string> {
  if (!isSupabaseConfigured()) {
    return URL.createObjectURL(file);
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const ext = file.name.split(".").pop() ?? "png";
  const path = `${tripId}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from("receipts")
    .upload(path, file, { upsert: false });

  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("receipts").getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadAvatarClient(
  userId: string,
  file: File
): Promise<string> {
  if (!isSupabaseConfigured()) {
    return URL.createObjectURL(file);
  }

  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase not initialized");

  const ext = file.name.split(".").pop() ?? "png";
  const path = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true });

  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}
