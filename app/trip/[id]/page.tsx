"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Compass,
  Copy,
  Edit3,
  Link2,
  MapPin,
  Receipt,
  RefreshCw,
  Scale,
  Users,
} from "lucide-react";
import {
  useCurrentUser,
  useTripBundle,
  useTripMutations,
} from "@/hooks/use-trips";
import { useTripRealtime } from "@/hooks/use-trip-realtime";
import { calculateMemberBalances } from "@/lib/engines/balance";
import { simplifyDebts } from "@/lib/engines/settlement";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { formatDateShort } from "@/lib/utils";
import { useTripSplitStore, type TripTab } from "@/store/use-tripsplit-store";
import { Navbar } from "@/components/navbar";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreateOrEditTripDialog } from "@/features/dashboard/create-trip-dialog";
import { OverviewTab } from "@/features/trip-workspace/overview-tab";
import { RouteTab } from "@/features/trip-workspace/route-tab";
import { MembersTab } from "@/features/trip-workspace/members-tab";
import { ExpensesTab } from "@/features/trip-workspace/expenses-tab";
import { AnalyticsTab } from "@/features/trip-workspace/analytics-tab";
import { SettlementTab } from "@/features/trip-workspace/settlement-tab";
import { AiTravelAssistant } from "@/features/trip-workspace/ai-travel-assistant";
import { ConfirmAiStopDialog } from "@/features/trip-workspace/confirm-ai-stop-dialog";

export default function TripWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: tripId } = use(params);
  const router = useRouter();

  useTripRealtime(tripId);

  const { data: currentUser } = useCurrentUser();
  const {
    data: bundle,
    isLoading,
    isError,
    error,
    refetch,
  } = useTripBundle(tripId);
  const { updateTrip, deleteTrip } = useTripMutations(tripId);

  const activeTab = useTripSplitStore((s) => s.activeTab);
  const setActiveTab = useTripSplitStore((s) => s.setActiveTab);
  const displayCurrencyOverride = useTripSplitStore((s) => s.displayCurrency);
  const setDisplayCurrency = useTripSplitStore((s) => s.setDisplayCurrency);
  const pushToast = useTripSplitStore((s) => s.pushToast);

  const [editOpen, setEditOpen] = useState(false);

  const balances = useMemo(() => {
    if (!bundle) return [];
    return calculateMemberBalances(bundle.members, bundle.expenses);
  }, [bundle]);

  const transactions = useMemo(() => {
    if (!bundle) return [];
    return simplifyDebts(balances, bundle.settlements);
  }, [balances, bundle]);

  const activeUserId = currentUser?.id ?? bundle?.trip.adminId ?? "";
  const isAdmin = Boolean(
    bundle &&
      (bundle.trip.adminId === activeUserId ||
        bundle.members.some(
          (m) => m.userId === activeUserId && m.role === "ADMIN"
        ))
  );
  const isActiveMember = Boolean(
    bundle &&
      bundle.members.some((m) => m.userId === activeUserId && m.isActive)
  );

  const displayCurrency =
    displayCurrencyOverride ?? bundle?.trip.baseCurrency ?? "INR";

  const copyInviteLink = () => {
    if (!bundle) return;
    const url = `${window.location.origin}/dashboard?join=${bundle.trip.joinCode}`;
    navigator.clipboard.writeText(url);
    pushToast({
      title: "Invite link copied",
      description: `Join code: ${bundle.trip.joinCode}`,
      variant: "success",
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar showRealtime />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
        <div className="flex items-center justify-between gap-2 no-print">
          <Button asChild variant="ghost" size="sm" className="h-8 px-2 text-xs">
            <Link href="/dashboard">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-10 w-96 rounded-xl" />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          </div>
        ) : isError ? (
          <EmptyState
            icon={<RefreshCw className="h-5 w-5" />}
            title="Unable to load trip workspace"
            description={error instanceof Error ? error.message : "Query error"}
            action={
              <Button size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : !bundle ? (
          <EmptyState
            icon={<Compass className="h-5 w-5" />}
            title="Trip not found"
            description="This trip may have been deleted or you don't have access yet. Try joining with its invite code."
            action={
              <Button asChild size="sm">
                <Link href="/dashboard">Return to Dashboard</Link>
              </Button>
            }
          />
        ) : (
          <>
            {/* Trip Workspace Hero Header */}
            <div className="rounded-2xl border border-border/70 bg-card/80 backdrop-blur-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                    {bundle.trip.name}
                  </h1>
                  <Badge
                    variant={
                      bundle.trip.status === "completed"
                        ? "success"
                        : bundle.trip.status === "draft"
                        ? "secondary"
                        : "default"
                    }
                  >
                    {bundle.trip.status}
                  </Badge>
                  {bundle.trip.isArchived && (
                    <Badge variant="warning">Archived</Badge>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {bundle.trip.origin} → {bundle.trip.destination} ·{" "}
                  {formatDateShort(bundle.trip.startDate)} –{" "}
                  {formatDateShort(bundle.trip.endDate)} · Base:{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {bundle.trip.baseCurrency}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <div className="w-32">
                  <Select
                    value={displayCurrency}
                    onValueChange={(v) => setDisplayCurrency(v)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Currency" />
                    </SelectTrigger>
                    <SelectContent>
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          View in {c.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(bundle.trip.joinCode);
                    pushToast({
                      title: `Copied ${bundle.trip.joinCode}`,
                      variant: "success",
                    });
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {bundle.trip.joinCode}
                </Button>

                <Button size="sm" variant="outline" onClick={copyInviteLink}>
                  <Link2 className="h-3.5 w-3.5" />
                  Invite
                </Button>

                {isAdmin && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditOpen(true)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant={
                        bundle.trip.status === "completed"
                          ? "secondary"
                          : "default"
                      }
                      onClick={() =>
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
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {bundle.trip.status === "completed"
                        ? "Reopen"
                        : "Complete Trip"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title={
                        bundle.trip.isArchived ? "Unarchive trip" : "Archive trip"
                      }
                      onClick={() =>
                        updateTrip.mutate({
                          id: bundle.trip.id,
                          expectedVersion: bundle.trip.version,
                          patch: { isArchived: !bundle.trip.isArchived },
                        })
                      }
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={async () => {
                        await deleteTrip.mutateAsync(bundle.trip.id);
                        router.push("/dashboard");
                      }}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* 6 Workspace Tabs */}
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as TripTab)}
            >
              <TabsList className="no-print">
                <TabsTrigger value="overview">
                  <Compass className="h-3.5 w-3.5" />
                  Overview
                </TabsTrigger>
                <TabsTrigger value="route">
                  <MapPin className="h-3.5 w-3.5" />
                  Route ({bundle.stops.length})
                </TabsTrigger>
                <TabsTrigger value="members">
                  <Users className="h-3.5 w-3.5" />
                  Members ({bundle.members.length})
                </TabsTrigger>
                <TabsTrigger value="expenses">
                  <Receipt className="h-3.5 w-3.5" />
                  Expenses ({bundle.expenses.length})
                </TabsTrigger>
                <TabsTrigger value="analytics">
                  <BarChart3 className="h-3.5 w-3.5" />
                  Analytics
                </TabsTrigger>
                <TabsTrigger value="settlement">
                  <Scale className="h-3.5 w-3.5" />
                  Settlement
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <OverviewTab
                  bundle={bundle}
                  balances={balances}
                  currentUserId={activeUserId}
                  currentUser={currentUser}
                  isActiveMember={isActiveMember || isAdmin}
                  displayCurrency={displayCurrency}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              </TabsContent>

              <TabsContent value="route">
                <RouteTab
                  tripId={bundle.trip.id}
                  stops={bundle.stops}
                  segments={bundle.segments}
                  currentUser={currentUser}
                  isActiveMember={isActiveMember || isAdmin}
                />
              </TabsContent>

              <TabsContent value="members">
                <MembersTab
                  trip={bundle.trip}
                  members={bundle.members}
                  currentUserId={activeUserId}
                  isAdmin={isAdmin}
                />
              </TabsContent>

              <TabsContent value="expenses">
                <ExpensesTab
                  trip={bundle.trip}
                  members={bundle.members}
                  expenses={bundle.expenses}
                  currentUserId={activeUserId}
                  isAdmin={isAdmin}
                  isActiveMember={isActiveMember || isAdmin}
                  displayCurrency={displayCurrency}
                />
              </TabsContent>

              <TabsContent value="analytics">
                <AnalyticsTab
                  trip={bundle.trip}
                  expenses={bundle.expenses}
                  balances={balances}
                  isAdmin={isAdmin}
                  displayCurrency={displayCurrency}
                />
              </TabsContent>

              <TabsContent value="settlement">
                <SettlementTab
                  trip={bundle.trip}
                  balances={balances}
                  transactions={transactions}
                  expenses={bundle.expenses}
                  currentUserId={activeUserId}
                  displayCurrency={displayCurrency}
                />
              </TabsContent>
            </Tabs>

            <CreateOrEditTripDialog
              open={editOpen}
              onOpenChange={setEditOpen}
              existingTrip={bundle.trip}
            />

            <ConfirmAiStopDialog
              tripId={bundle.trip.id}
              stops={bundle.stops}
            />

            <AiTravelAssistant
              bundle={bundle}
              isActiveMember={isActiveMember || isAdmin}
            />
          </>
        )}
      </main>
    </div>
  );
}
