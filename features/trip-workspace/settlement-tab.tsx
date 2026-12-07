"use client";

import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileDown,
  Printer,
  ShieldCheck,
} from "lucide-react";
import type {
  Expense,
  MemberBalance,
  SimplifiedTransaction,
  Trip,
} from "@/types/tripsplit";
import { convertCurrency, formatCurrency } from "@/lib/currency";
import { buildSettlementReportPdf } from "@/lib/pdf/settlement-report";
import { useTripMutations } from "@/hooks/use-trips";
import { getInitials } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SettlementTab({
  trip,
  balances,
  transactions,
  expenses,
  currentUserId,
  displayCurrency,
}: {
  trip: Trip;
  balances: MemberBalance[];
  transactions: SimplifiedTransaction[];
  expenses: Expense[];
  currentUserId: string;
  displayCurrency: string;
}) {
  const { toggleSettlement } = useTripMutations(trip.id);

  const convert = (amt: number) =>
    convertCurrency(amt, trip.baseCurrency, displayCurrency);

  const handleDownloadPdf = () => {
    const blob = buildSettlementReportPdf({
      trip,
      balances,
      transactions,
      expenses,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-settlement.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const completedCount = transactions.filter(
    (tx) => tx.status === "COMPLETED"
  ).length;

  return (
    <div className="space-y-6">
      {/* Header & PDF Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold">
              Optimized Debt Simplification
            </h2>
            <Badge variant="success" className="text-[10px]">
              <ShieldCheck className="h-3 w-3" />
              Min Cash Flow
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Deterministic integer-cent settlement minimizing total transfers across the group.
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print View
          </Button>
          <Button size="sm" onClick={handleDownloadPdf}>
            <FileDown className="h-3.5 w-3.5" />
            Download PDF Report
          </Button>
        </div>
      </div>

      {/* Member Balances */}
      <div className="space-y-3">
        <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
          Member Balances
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {balances.map((b) => {
            const receives = b.netBalance > 0.005;
            const owes = b.netBalance < -0.005;

            return (
              <Card key={b.userId} className="glass">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar className="h-8 w-8">
                        <AvatarImage src={b.avatar} alt={b.name} />
                        <AvatarFallback>{getInitials(b.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{b.name}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {b.isActive ? "Active" : "Exited Early"}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant={
                        receives ? "success" : owes ? "destructive" : "secondary"
                      }
                    >
                      {receives
                        ? "Receives Money"
                        : owes
                        ? "Owes Money"
                        : "Settled"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/60 bg-background/40 p-2 text-[11px]">
                    <div>
                      <p className="text-[10px] text-muted-foreground">Paid</p>
                      <p className="font-mono font-medium">
                        {formatCurrency(convert(b.amountPaid), displayCurrency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">Consumed</p>
                      <p className="font-mono font-medium">
                        {formatCurrency(
                          convert(b.amountConsumed),
                          displayCurrency
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground">Net</p>
                      <p
                        className={`font-mono font-bold ${
                          receives
                            ? "text-emerald-500"
                            : owes
                            ? "text-rose-500"
                            : "text-muted-foreground"
                        }`}
                      >
                        {b.netBalance >= 0 ? "+" : ""}
                        {formatCurrency(convert(b.netBalance), displayCurrency)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Final Simplified Transactions */}
      <Card className="glass-elevated">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm">Final Transactions</CardTitle>
            <CardDescription>
              {transactions.length === 0
                ? "All balances are zeroed out."
                : `${completedCount} of ${transactions.length} transfers marked completed`}
            </CardDescription>
          </div>
          {transactions.length > 0 && (
            <Badge
              variant={
                completedCount === transactions.length ? "success" : "warning"
              }
            >
              {completedCount === transactions.length
                ? "All Settled"
                : "Settlements Pending"}
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-3">
          {transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No transfers needed — every traveler has broken even.
            </div>
          ) : (
            transactions.map((tx) => {
              const isCompleted = tx.status === "COMPLETED";
              return (
                <div
                  key={tx.key}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                    isCompleted
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-border/70 bg-background/50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={tx.fromAvatar} alt={tx.fromName} />
                      <AvatarFallback>{getInitials(tx.fromName)}</AvatarFallback>
                    </Avatar>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
                      <span className="font-semibold">{tx.fromName}</span>
                      <span className="text-muted-foreground">pays</span>
                      <ArrowRight className="h-3.5 w-3.5 text-primary" />
                      <span className="font-semibold">{tx.toName}</span>
                    </div>

                    <Avatar className="h-8 w-8 hidden sm:flex">
                      <AvatarImage src={tx.toAvatar} alt={tx.toName} />
                      <AvatarFallback>{getInitials(tx.toName)}</AvatarFallback>
                    </Avatar>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-base font-bold font-mono text-primary">
                      {formatCurrency(convert(tx.amount), displayCurrency)}
                    </span>

                    <Button
                      size="sm"
                      variant={isCompleted ? "secondary" : "default"}
                      disabled={toggleSettlement.isPending}
                      onClick={() =>
                        toggleSettlement.mutate({
                          fromUserId: tx.fromUserId,
                          toUserId: tx.toUserId,
                          amount: tx.amount,
                          status: isCompleted ? "PENDING" : "COMPLETED",
                          actorId: currentUserId,
                        })
                      }
                      className="h-8 text-xs no-print"
                    >
                      {isCompleted ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          Completed
                        </>
                      ) : (
                        <>
                          <Clock className="h-3.5 w-3.5" />
                          Pending · Mark Paid
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
