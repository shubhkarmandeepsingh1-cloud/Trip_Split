"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { loginSchema, profileSchema, signupSchema } from "@/lib/validations/schemas";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export async function loginAction(formData: {
  email: string;
  password: string;
}): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  if (!isSupabaseConfigured()) {
    return { ok: true };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable" };

  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signupAction(formData: {
  name: string;
  email: string;
  password: string;
}): Promise<ActionResult<{ needsEmailVerification: boolean }>> {
  const parsed = signupSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  if (!isSupabaseConfigured()) {
    return { ok: true, data: { needsEmailVerification: false } };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable" };

  const avatarUrl = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
    parsed.data.name
  )}`;

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        name: parsed.data.name,
        avatar: avatarUrl,
        currency_preference: "INR",
      },
    },
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  // Ensure profile exists immediately if session was issued
  if (data.user && data.session) {
    await supabase.from("profiles").upsert({
      id: data.user.id,
      name: parsed.data.name,
      email: parsed.data.email,
      avatar: avatarUrl,
      currency_preference: "INR",
      is_demo: false,
    });
  }

  revalidatePath("/", "layout");
  return {
    ok: true,
    data: { needsEmailVerification: Boolean(data.user && !data.session) },
  };
}

export async function logoutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
  }
  revalidatePath("/", "layout");
  redirect("/auth/login");
}

export async function updateProfileAction(formData: {
  name: string;
  currencyPreference: string;
  avatar?: string;
}): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(formData);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid profile" };
  }

  if (!isSupabaseConfigured()) {
    return { ok: true };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase client unavailable" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Authentication required" };

  const patch: Record<string, unknown> = {
    name: parsed.data.name,
    currency_preference: parsed.data.currencyPreference.toUpperCase(),
  };
  if (formData.avatar) {
    patch.avatar = formData.avatar;
  }

  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/dashboard");
  return { ok: true };
}
