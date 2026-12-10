"use client";

import { useMemo } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Compass,
  MapPin,
  Receipt,
  UserMinus,
  UserPlus,
  Wallet,
} from "lucide-react";
import type { MemberBalance, TripBundle, UserProfile } from "@/types/tripsplit";
import { convertCurrency, formatCurrency } from "@/lib/currency";
import { formatDateShort, formatDateTime, formatDurationMinutes } from "@/lib/utils";
import { InteractiveRouteMap } from "@/features/trip-workspace/interactive-route-map";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface TimelineItem {
  id: string;
  timestamp: string;
  kind: "stop" | "expense" | "join" | "leave";
  title: string;
  subtitle: string;
  badge?: string;
}

export function OverviewTab({
  bundle,
  balances,
  currentUserId,
  currentUser,
  isActiveMember,
  displayCurrency,
  onNavigateTab,
}: {
  bundle: TripBundle;
  balances: MemberBalance[];
  currentUserId?: string;
  currentUser?: UserProfile | null;
  isActiveMember?: boolean;
  displayCurrency: string;
  onNavigateTab: (tab: "route" | "members" | "expenses" | "settlement") => void;
}) {
  const { trip, members, stops, segments, expenses } = bundle;
  const convert = (amt: number) =>
    convertCurrency(amt, trip.baseCurrency, displayCurrency);

  const totalSpend = expenses.reduce((s, e) => s + e.amount, 0);
  const activeMembers = members.filter((m) => m.isActive).length;
  const myBalance = balances.find((b) => b.userId === currentUserId);

  const timeline: TimelineItem[] = useMemo(() => {
    const items: TimelineItem[] = [];

    for (const s of stops) {
      items.push({
        id: `stop-${s.id}`,
        timestamp: s.arrivalDateTime,
        kind: "stop",
        title: `Stop #${s.order + 1}: ${s.name}`,
        subtitle: s.notes || `Stay ${formatDurationMinutes(s.stayDuration)}`,
        badge: formatDurationMinutes(s.stayDuration),
      });
    }

    for (const m of members) {
      items.push({
        id: `join-${m.id}`,
        timestamp: m.joinedAt,
        kind: "join",
        title: `${m.profile.name} joined the trip`,
        subtitle: `Role: ${m.role}`,
      });
      if (m.leftAt) {
        items.push({
          id: `leave-${m.id}`,
          timestamp: m.leftAt,
          kind: "leave",
          title: `${m.profile.name} exited early`,
          subtitle: "Excluded from expenses after this timestamp",
        });
      }
    }

    for (const e of expenses) {
      const payer = members.find((m) => m.userId === e.paidBy)?.profile.name ?? "Member";
      items.push({
        id: `exp-${e.id}`,
        timestamp: e.date,
        kind: "expense",
        title: e.title,
        subtitle: `Paid by ${payer} · Split across ${e.participants.length} travelers`,
        badge: formatCurrency(
          convertCurrency(e.amount, trip.baseCurrency, displayCurrency),
          displayCurrency
        ),
      });
    }

    return items.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }, [stops, members, expenses, trip.baseCurrency, displayCurrency]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          className="glass cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => onNavigateTab("expenses")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Group Spend</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono">
              {formatCurrency(convert(totalSpend), displayCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {expenses.length} expenses recorded
            </p>
          </CardContent>
        </Card>

        <Card
          className="glass cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => onNavigateTab("route")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Multi-Stop Route</span>
              <Compass className="h-4 w-4 text-cyan-500" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono">{stops.length}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {segments.length} connected route segments
            </p>
          </CardContent>
        </Card>

        <Card
          className="glass cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => onNavigateTab("members")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Travelers</span>
              <UserPlus className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono">
              {activeMembers}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                / {members.length} total
              </span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {formatDateShort(trip.startDate)} – {formatDateShort(trip.endDate)}
            </p>
          </CardContent>
        </Card>

        <Card
          className="glass cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => onNavigateTab("settlement")}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Your Net Balance</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <p
              className={`mt-2 text-2xl font-bold font-mono ${
                (myBalance?.netBalance ?? 0) >= 0
                  ? "text-emerald-500"
                  : "text-rose-500"
              }`}
            >
              {myBalance
                ? `${myBalance.netBalance >= 0 ? "+" : ""}${formatCurrency(
                    convert(myBalance.netBalance),
                    displayCurrency
                  )}`
                : formatCurrency(0, displayCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {(myBalance?.netBalance ?? 0) > 0.01
                ? "Receives Money"
                : (myBalance?.netBalance ?? 0) < -0.01
                ? "Owes Money"
                : "All Settled"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Map + Unified Trip Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <InteractiveRouteMap
            tripId={trip.id}
            stops={stops}
            segments={segments}
            currentUser={currentUser}
            isActiveMember={Boolean(isActiveMember)}
          />
        </div>

        <Card className="glass lg:col-span-5">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm">Trip Timeline</CardTitle>
            </div>
            <Badge variant="outline" className="text-[10px]">
              {timeline.length} events
            </Badge>
          </CardHeader>
          <CardContent className="max-h-[340px] overflow-y-auto space-y-3 pr-2">
            {timeline.map((item) => {
              const Icon =
                item.kind === "stop"
                  ? MapPin
                  : item.kind === "join"
                  ? UserPlus
                  : item.kind === "leave"
                  ? UserMinus
                  : Receipt;
              const iconColor =
                item.kind === "stop"
                  ? "bg-cyan-500/15 text-cyan-500"
                  : item.kind === "join"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : item.kind === "leave"
                  ? "bg-amber-500/15 text-amber-500"
                  : "bg-primary/15 text-primary";

              return (
                <div
                  key={item.id}
                  className="flex items-start gap-3 rounded-xl border border-border/50 bg-background/40 p-2.5"
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconColor}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium truncate">{item.title}</p>
                      {item.badge && (
                        <span className="text-[10px] font-mono font-semibold text-foreground shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.subtitle}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground/80">
                      {formatDateTime(item.timestamp)}
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
