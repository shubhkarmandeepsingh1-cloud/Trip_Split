"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Compass,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  useCurrentUser,
  useTripMutations,
  useTripsList,
} from "@/hooks/use-trips";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatCurrency } from "@/lib/currency";
import type { Trip } from "@/types/tripsplit";
import { Navbar } from "@/components/navbar";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreateOrEditTripDialog } from "@/features/dashboard/create-trip-dialog";
import { JoinTripDialog } from "@/features/dashboard/join-trip-dialog";
import { TripCard } from "@/features/dashboard/trip-card";
import { AiTravelAssistant } from "@/features/trip-workspace/ai-travel-assistant";
import { useTripSplitStore } from "@/store/use-tripsplit-store";

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const joinParam = searchParams.get("join") ?? "";

  const { data: currentUser } = useCurrentUser();
  const { data: bundles = [], isLoading, isError, error, refetch } = useTripsList();
  const { updateTrip, deleteTrip, seedDemoTrip } = useTripMutations();
  const setAiChatOpen = useTripSplitStore((s) => s.setAiChatOpen);

  const [filter, setFilter] = useState<
    "all" | "active" | "draft" | "completed" | "archived"
  >("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [joinOpen, setJoinOpen] = useState(false);

  useEffect(() => {
    if (joinParam) {
      setJoinOpen(true);
    }
  }, [joinParam]);

  const filtered = useMemo(() => {
    return bundles.filter((b) => {
      const matchesFilter =
        filter === "all"
          ? !b.trip.isArchived
          : filter === "archived"
          ? b.trip.isArchived
          : !b.trip.isArchived && b.trip.status === filter;

      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        b.trip.name.toLowerCase().includes(q) ||
        b.trip.origin.toLowerCase().includes(q) ||
        b.trip.destination.toLowerCase().includes(q) ||
        b.trip.joinCode.toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [bundles, filter, search]);

  const stats = useMemo(() => {
    const activeTrips = bundles.filter(
      (b) => !b.trip.isArchived && b.trip.status === "active"
    ).length;
    const totalExpensesCount = bundles.reduce(
      (acc, b) => acc + b.expenses.length,
      0
    );
    const totalSpend = bundles.reduce(
      (acc, b) => acc + b.expenses.reduce((s, e) => s + e.amount, 0),
      0
    );
    const preferredCurrency =
      currentUser?.currencyPreference ??
      bundles[0]?.trip.baseCurrency ??
      "INR";
    return { activeTrips, totalExpensesCount, totalSpend, preferredCurrency };
  }, [bundles, currentUser]);

  const handleSeedDemo = async () => {
    const tripId = await seedDemoTrip.mutateAsync();
    router.push(`/trip/${tripId}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
        {!isSupabaseConfigured() && (
          <div className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
            <span>
              Running in <strong className="text-foreground">Local Sandbox Mode</strong>. Add{" "}
              <code className="font-mono text-primary">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="font-mono text-primary">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
              to <code className="font-mono">.env.local</code> for live cloud persistence & Realtime sync.
            </span>
          </div>
        )}

        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Your Expeditions
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Manage multi-stop routes, collaborator timelines, and automated debt settlements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAiChatOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              AI Travel Guide
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSeedDemo}
              disabled={seedDemoTrip.isPending}
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              {seedDemoTrip.isPending ? "Seeding..." : "Seed Demo Trip"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setJoinOpen(true)}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Join via Code
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingTrip(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Trip
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="glass">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Active Trips</p>
                <p className="mt-1 text-2xl font-bold font-mono">
                  {stats.activeTrips}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Compass className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="glass">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Total Tracked Spend</p>
                <p className="mt-1 text-2xl font-bold font-mono">
                  {formatCurrency(stats.totalSpend, stats.preferredCurrency)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500">
                <Wallet className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="glass">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Logged Expenses</p>
                <p className="mt-1 text-2xl font-bold font-mono">
                  {stats.totalExpensesCount}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-500">
                <TrendingUp className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <Tabs
            value={filter}
            onValueChange={(v) => setFilter(v as typeof filter)}
          >
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="draft">Draft</TabsTrigger>
              <TabsTrigger value="completed">Completed</TabsTrigger>
              <TabsTrigger value="archived">Archived</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trip, city, or code..."
              className="pl-9"
            />
          </div>
        </div>

        {/* Trips Grid */}
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <Card key={idx} className="p-5 space-y-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <div className="pt-4 flex justify-between items-center">
                  <Skeleton className="h-8 w-28" />
                  <Skeleton className="h-8 w-20" />
                </div>
              </Card>
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            icon={<RefreshCw className="h-5 w-5" />}
            title="Could not load trips"
            description={error instanceof Error ? error.message : "Database query failed"}
            action={
              <Button size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No trips match this view"
            description="Create a new multi-stop trip, join using an invite code, or seed a realistic demo expedition with late joiners & settlements."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Create Trip
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSeedDemo}
                  disabled={seedDemoTrip.isPending}
                >
                  <Sparkles className="h-4 w-4" />
                  Seed Demo Trip
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((bundle) => (
              <TripCard
                key={bundle.trip.id}
                bundle={bundle}
                currentUserId={currentUser?.id}
                onEdit={() => {
                  setEditingTrip(bundle.trip);
                  setCreateOpen(true);
                }}
                onToggleArchive={() =>
                  updateTrip.mutate({
                    id: bundle.trip.id,
                    expectedVersion: bundle.trip.version,
                    patch: { isArchived: !bundle.trip.isArchived },
                  })
                }
                onToggleComplete={() =>
                  updateTrip.mutate({
                    id: bundle.trip.id,
                    expectedVersion: bundle.trip.version,
                    patch: {
                      status:
                        bundle.trip.status === "completed"
                          ? "active"
                          : "completed",
                    },
                  })
                }
                onDelete={() => deleteTrip.mutate(bundle.trip.id)}
              />
            ))}
          </div>
        )}
      </main>

      <CreateOrEditTripDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        existingTrip={editingTrip}
        onCreated={(id) => router.push(`/trip/${id}`)}
      />

      <JoinTripDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        initialCode={joinParam}
        onJoined={(id) => router.push(`/trip/${id}`)}
      />

      <AiTravelAssistant
        bundle={bundles[0] ?? null}
        isActiveMember={false}
        onNavigateToMap={
          bundles[0]
            ? () => router.push(`/trip/${bundles[0].trip.id}`)
            : undefined
        }
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background p-8">
          <div className="mx-auto max-w-7xl space-y-4">
            <Skeleton className="h-12 w-64" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
