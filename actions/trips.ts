"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createTripSchema, joinTripSchema } from "@/lib/validations/schemas";
import type { ActionResult } from "@/actions/auth";

export async function createTripAction(input: {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  status?: "draft" | "active" | "completed";
}): Promise<ActionResult<{ tripId: string }>> {
  const parsed = createTripSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid trip data" };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase unavailable" };

  const { data, error } = await supabase.rpc("create_trip_with_admin", {
    p_name: parsed.data.name,
    p_origin: parsed.data.origin,
    p_destination: parsed.data.destination,
    p_start_date: parsed.data.startDate,
    p_end_date: parsed.data.endDate,
    p_base_currency: parsed.data.baseCurrency,
    p_status: parsed.data.status,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard");
  return { ok: true, data: { tripId: String(data) } };
}

export async function joinTripAction(
  joinCode: string
): Promise<ActionResult<{ tripId: string }>> {
  const parsed = joinTripSchema.safeParse({ joinCode });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid join code" };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase unavailable" };

  const { data, error } = await supabase.rpc("join_trip_by_code", {
    p_join_code: parsed.data.joinCode,
  });

  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard");
  return { ok: true, data: { tripId: String(data) } };
}

export async function seedDemoTripAction(): Promise<ActionResult<{ tripId: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase not configured" };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase unavailable" };

  const { data, error } = await supabase.rpc("create_demo_trip_for_current_user");
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard");
  return { ok: true, data: { tripId: String(data) } };
}
