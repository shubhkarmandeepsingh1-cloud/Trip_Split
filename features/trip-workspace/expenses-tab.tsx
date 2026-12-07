"use client";

import { useMemo, useState } from "react";
import {
  Edit3,
  ExternalLink,
  Plus,
  Receipt,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import type {
  Expense,
  ExpenseCategory,
  Trip,
  TripMember,
} from "@/types/tripsplit";
import { convertCurrency, formatCurrency } from "@/lib/currency";
import { formatDateTime } from "@/lib/utils";
import { useTripMutations } from "@/hooks/use-trips";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ExpenseFormDialog } from "@/features/trip-workspace/expense-form-dialog";

const CATEGORY_FILTERS: Array<"ALL" | ExpenseCategory> = [
  "ALL",
  "STAY",
  "FOOD",
  "TRANSPORT",
  "ACTIVITIES",
  "SHOPPING",
  "OTHER",
];

export function ExpensesTab({
  trip,
  members,
  expenses,
  currentUserId,
  isAdmin,
  isActiveMember,
  displayCurrency,
}: {
  trip: Trip;
  members: TripMember[];
  expenses: Expense[];
  currentUserId: string;
  isAdmin: boolean;
  isActiveMember: boolean;
  displayCurrency: string;
}) {
  const { deleteExpense } = useTripMutations(trip.id);

  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | ExpenseCategory
  >("ALL");
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const memberById = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        const matchesCat =
          categoryFilter === "ALL" || e.category === categoryFilter;
        const payerName =
          memberById.get(e.paidBy)?.profile.name.toLowerCase() ?? "";
        const matchesQuery =
          !q ||
          e.title.toLowerCase().includes(q) ||
          payerName.includes(q) ||
          e.category.toLowerCase().includes(q);
        return matchesCat && matchesQuery;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [expenses, categoryFilter, search, memberById]);

  const convert = (amt: number) =>
    convertCurrency(amt, trip.baseCurrency, displayCurrency);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Shared Expense Ledger</h2>
          <p className="text-xs text-muted-foreground">
            Supports Equal & Exact splits, pre-trip Fixed Costs, multi-currency FX conversion, and automatic Late Joiner filtering.
          </p>
        </div>
        {isActiveMember && (
          <Button
            size="sm"
            onClick={() => {
              setEditingExpense(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_FILTERS.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                categoryFilter === cat
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/70 text-muted-foreground hover:text-foreground"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses or payer..."
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-5 w-5" />}
          title="No expenses found"
          description="Log hotels, transport, food, or activities. Eligible participants are matched automatically based on join and exit timestamps."
          action={
            isActiveMember ? (
              <Button
                size="sm"
                onClick={() => {
                  setEditingExpense(null);
                  setDialogOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Log First Expense
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((exp) => {
            const payer = memberById.get(exp.paidBy);
            const canEdit =
              isAdmin ||
              exp.createdBy === currentUserId ||
              exp.paidBy === currentUserId;

            return (
              <Card
                key={exp.id}
                className="glass hover:border-primary/30 transition-colors"
              >
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{exp.title}</h3>
                      <Badge variant="secondary" className="text-[10px]">
                        {exp.category}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {exp.splitType}
                      </Badge>
                      {exp.isFixedCost && (
                        <Badge variant="default" className="text-[10px]">
                          Fixed Cost
                        </Badge>
                      )}
                      {exp.manualOverride && (
                        <Badge variant="warning" className="text-[10px]">
                          <Shield className="h-2.5 w-2.5" />
                          Admin Override
                        </Badge>
                      )}
                      {exp.receiptUrl && (
                        <a
                          href={exp.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline"
                        >
                          Receipt
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Paid by{" "}
                      <strong className="text-foreground">
                        {payer?.profile.name ?? "Member"}
                      </strong>{" "}
                      on {formatDateTime(exp.date)}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {exp.participants.map((p) => {
                        const member = memberById.get(p.userId);
                        return (
                          <span
                            key={p.id || p.userId}
                            className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/50 px-2 py-0.5 text-[10px]"
                          >
                            <span>{member?.profile.name ?? "User"}:</span>
                            <span className="font-mono font-semibold">
                              {formatCurrency(
                                convert(p.shareAmount),
                                displayCurrency
                              )}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono">
                        {formatCurrency(convert(exp.amount), displayCurrency)}
                      </p>
                      {exp.originalAmount != null && exp.originalCurrency && (
                        <p className="text-[10px] font-mono text-muted-foreground">
                          Orig:{" "}
                          {formatCurrency(
                            exp.originalAmount,
                            exp.originalCurrency
                          )}
                        </p>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => {
                            setEditingExpense(exp);
                            setDialogOpen(true);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => deleteExpense.mutate(exp.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ExpenseFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        trip={trip}
        members={members}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        editingExpense={editingExpense}
      />
    </div>
  );
}
