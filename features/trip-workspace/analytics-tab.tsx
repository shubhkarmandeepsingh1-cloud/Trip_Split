"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  Lock,
  PieChart as PieIcon,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import type {
  Expense,
  ExpenseCategory,
  MemberBalance,
  Trip,
} from "@/types/tripsplit";
import { convertCurrency, formatCurrency } from "@/lib/currency";
import { useTripMutations } from "@/hooks/use-trips";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  STAY: "#6366f1",
  FOOD: "#10b981",
  TRANSPORT: "#06b6d4",
  ACTIVITIES: "#f59e0b",
  SHOPPING: "#ec4899",
  OTHER: "#8b5cf6",
};

export function AnalyticsTab({
  trip,
  expenses,
  balances,
  isAdmin,
  displayCurrency,
}: {
  trip: Trip;
  expenses: Expense[];
  balances: MemberBalance[];
  isAdmin: boolean;
  displayCurrency: string;
}) {
  const { updateTrip } = useTripMutations(trip.id);

  const convert = (amt: number) =>
    convertCurrency(amt, trip.baseCurrency, displayCurrency);

  const totalCost = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  );

  const avgPerMember =
    balances.length > 0 ? totalCost / balances.length : 0;

  const categoryData = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    }
    return Array.from(map.entries()).map(([name, val]) => ({
      name,
      value: Math.round(convert(val) * 100) / 100,
      color: CATEGORY_COLORS[name],
    }));
  }, [expenses, displayCurrency, trip.baseCurrency]);

  const dailyData = useMemo(() => {
    const map = new Map<string, number>();
    const sorted = [...expenses].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    for (const e of sorted) {
      const dayKey = new Date(e.date).toISOString().slice(0, 10);
      map.set(dayKey, (map.get(dayKey) ?? 0) + e.amount);
    }
    return Array.from(map.entries()).map(([date, amount]) => ({
      date: date.slice(5),
      amount: Math.round(convert(amount) * 100) / 100,
    }));
  }, [expenses, displayCurrency, trip.baseCurrency]);

  const memberSpendData = useMemo(
    () =>
      balances.map((b) => ({
        name: b.name.split(" ")[0],
        Paid: Math.round(convert(b.amountPaid) * 100) / 100,
        Consumed: Math.round(convert(b.amountConsumed) * 100) / 100,
      })),
    [balances, displayCurrency, trip.baseCurrency]
  );

  return (
    <div className="space-y-6">
      {/* Trip Completion Banner */}
      <Card className="glass-elevated">
        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                trip.status === "completed"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-primary/15 text-primary"
              }`}
            >
              {trip.status === "completed" ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <TrendingUp className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">
                  {trip.status === "completed"
                    ? "End-of-Trip Analytics Dashboard"
                    : "Live Trip Analytics Preview"}
                </h2>
                <Badge
                  variant={trip.status === "completed" ? "success" : "default"}
                >
                  {trip.status.toUpperCase()}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {trip.status === "completed"
                  ? "Finalized spending breakdown across categories, daily velocity, and member balances."
                  : "Updates in real time as expenses arrive. Close the trip when returning home to finalize."}
              </p>
            </div>
          </div>

          {isAdmin && trip.status !== "completed" && (
            <Button
              size="sm"
              onClick={() =>
                updateTrip.mutate({
                  id: trip.id,
                  expectedVersion: trip.version,
                  patch: { status: "completed" },
                })
              }
            >
              <Lock className="h-3.5 w-3.5" />
              Complete Trip
            </Button>
          )}
        </CardContent>
      </Card>

      {/* 4 Required KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="glass">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Cost</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold font-mono">
              {formatCurrency(convert(totalCost), displayCurrency)}
            </p>
          </CardContent>
        </Card>

        <Card className="glass">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Members</span>
              <Users className="h-4 w-4 text-cyan-500" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold font-mono">
              {balances.length}
            </p>
          </CardContent>
        </Card>

        <Card className="glass">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Total Expenses</span>
              <Receipt className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold font-mono">
              {expenses.length}
            </p>
          </CardContent>
        </Card>

        <Card className="glass">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Average Spend</span>
              <PieIcon className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold font-mono">
              {formatCurrency(convert(avgPerMember), displayCurrency)}
            </p>
            <p className="text-[10px] text-muted-foreground">per member</p>
          </CardContent>
        </Card>
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          icon={<PieIcon className="h-5 w-5" />}
          title="No spending data yet"
          description="Add expenses to unlock Category Pie, Daily Velocity Line, and Paid vs Consumed Bar charts."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Breakdown Pie Chart */}
          <Card className="glass">
            <CardHeader>
              <CardTitle className="text-sm">Category Breakdown</CardTitle>
              <CardDescription>
                Share of total spend across Stay, Food, Transport, Activities, Shopping & Other
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {categoryData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number) =>
                      formatCurrency(value, displayCurrency)
                    }
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Daily Spending Line Chart */}
          <Card className="glass">
            <CardHeader>
              <CardTitle className="text-sm">Daily Spending</CardTitle>
              <CardDescription>
                Chronological spend velocity per day
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip
                    formatter={(value: number) =>
                      formatCurrency(value, displayCurrency)
                    }
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#06b6d4" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Member Spending Bar Chart: Paid vs Consumed */}
          <Card className="glass lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-sm">
                Member Spending: Paid vs Consumed
              </CardTitle>
              <CardDescription>
                Compares out-of-pocket contributions against actual shared consumption
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberSpendData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip
                    formatter={(value: number) =>
                      formatCurrency(value, displayCurrency)
                    }
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="Paid"
                    fill="#6366f1"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="Consumed"
                    fill="#10b981"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
