"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { ArrowRight, Compass, Loader2, Lock, Mail, User } from "lucide-react";
import { signupSchema } from "@/lib/validations/schemas";
import { signupAction } from "@/actions/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import type { z } from "zod";

type SignupValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const pushToast = useTripSplitStore((s) => s.pushToast);
  const updateDemoUser = useTripSplitStore((s) => s.updateDemoUser);
  const [serverError, setServerError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = async (values: SignupValues) => {
    setServerError(null);
    const result = await signupAction(values);
    if (!result.ok) {
      setServerError(result.error ?? "Unable to create account");
      return;
    }

    if (!isSupabaseConfigured()) {
      updateDemoUser({
        name: values.name,
        email: values.email,
        avatar: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
          values.name
        )}`,
      });
    }

    if (result.data?.needsEmailVerification) {
      setVerificationSent(true);
      pushToast({
        title: "Verify your email",
        description: "Check your inbox to confirm your TripSplit account.",
        variant: "success",
      });
      return;
    }

    pushToast({
      title: "Account ready",
      description: "Welcome to TripSplit!",
      variant: "success",
    });
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="min-h-screen grid-bg relative flex flex-col justify-center items-center px-4 py-10">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md"
      >
        <Link
          href="/"
          className="mb-6 flex items-center justify-center gap-2 text-lg font-bold tracking-tight"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Compass className="h-4 w-4" />
          </span>
          TripSplit
        </Link>

        <Card className="glass-elevated">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl">Create your TripSplit account</CardTitle>
            <CardDescription>
              Collaborate on itineraries, track multi-stop budgets, and simplify settlements.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {verificationSent ? (
              <div className="space-y-4 py-2 text-center">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-500">
                  Confirmation email dispatched. Click the verification link, then sign in.
                </div>
                <Button asChild className="w-full">
                  <Link href="/auth/login">Return to Login</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="name">Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="name"
                      placeholder="Aman Sharma"
                      className="pl-9"
                      {...register("name")}
                    />
                  </div>
                  {errors.name && (
                    <p className="text-xs text-destructive">{errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="aman@example.com"
                      className="pl-9"
                      {...register("email")}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-xs text-destructive">{errors.email.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="Minimum 6 characters"
                      className="pl-9"
                      {...register("password")}
                    />
                  </div>
                  {errors.password && (
                    <p className="text-xs text-destructive">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                {serverError && (
                  <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {serverError}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating workspace...
                    </>
                  ) : (
                    <>
                      Create Account
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            )}

            <p className="mt-5 text-center text-xs text-muted-foreground">
              Already have an account?{" "}
              <Link
                href="/auth/login"
                className="font-medium text-primary hover:underline"
              >
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
