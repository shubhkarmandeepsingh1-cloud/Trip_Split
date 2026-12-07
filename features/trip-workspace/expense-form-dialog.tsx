"use client";

import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Loader2,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import { expenseSchema } from "@/lib/validations/schemas";
import {
  convertCurrency,
  formatCurrency,
  SUPPORTED_CURRENCIES,
} from "@/lib/currency";
import {
  describeMemberWindow,
  getEligibleMemberIds,
} from "@/lib/engines/eligibility";
import {
  computeEqualShares,
  validateExactShares,
} from "@/lib/engines/splits";
import { uploadReceiptClient } from "@/features/trips/api";
import { useTripMutations } from "@/hooks/use-trips";
import { useTripSplitStore } from "@/store/use-tripsplit-store";
import { toLocalDateTimeInputValue } from "@/lib/utils";
import type {
  Expense,
  ExpenseCategory,
  SplitType,
  Trip,
  TripMember,
} from "@/types/tripsplit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { z } from "zod";

type ExpenseFormValues = z.infer<typeof expenseSchema>;

const CATEGORIES: ExpenseCategory[] = [
  "STAY",
  "FOOD",
  "TRANSPORT",
  "ACTIVITIES",
  "SHOPPING",
  "OTHER",
];

export function ExpenseFormDialog({
  open,
  onOpenChange,
  trip,
  members,
  currentUserId,
  isAdmin,
  editingExpense,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  members: TripMember[];
  currentUserId: string;
  isAdmin: boolean;
  editingExpense?: Expense | null;
}) {
  const { upsertExpense } = useTripMutations(trip.id);
  const pushToast = useTripSplitStore((s) => s.pushToast);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const defaultDateLocal = toLocalDateTimeInputValue(new Date().toISOString());

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      title: "",
      amount: 0,
      currency: trip.baseCurrency,
      category: "FOOD",
      paidBy: currentUserId || members[0]?.userId || "",
      splitType: "EQUAL",
      date: defaultDateLocal,
      isFixedCost: false,
      manualOverride: false,
      participantIds: [],
      exactShares: {},
    },
  });

  const watchedDate = watch("date");
  const watchedFixed = watch("isFixedCost");
  const watchedOverride = watch("manualOverride");
  const watchedSplitType = watch("splitType");
  const watchedAmount = Number(watch("amount") || 0);
  const watchedCurrency = watch("currency");
  const watchedParticipants = watch("participantIds");
  const watchedExactShares = watch("exactShares") ?? {};
  const watchedCategory = watch("category");
  const watchedPaidBy = watch("paidBy");

  const convertedBaseAmount = useMemo(
    () => convertCurrency(watchedAmount, watchedCurrency, trip.baseCurrency),
    [watchedAmount, watchedCurrency, trip.baseCurrency]
  );

  // Initialize form when dialog opens or editingExpense changes
  useEffect(() => {
    if (!open) return;

    if (editingExpense) {
      const sharesRecord: Record<string, number> = {};
      editingExpense.participants.forEach((p) => {
        sharesRecord[p.userId] = p.shareAmount;
      });
      reset({
        title: editingExpense.title,
        amount: editingExpense.originalAmount ?? editingExpense.amount,
        currency: editingExpense.originalCurrency ?? trip.baseCurrency,
        category: editingExpense.category,
        paidBy: editingExpense.paidBy,
        splitType: editingExpense.splitType,
        date: toLocalDateTimeInputValue(editingExpense.date),
        isFixedCost: editingExpense.isFixedCost,
        manualOverride: editingExpense.manualOverride,
        participantIds: editingExpense.participants.map((p) => p.userId),
        exactShares: sharesRecord,
      });
      setReceiptUrl(editingExpense.receiptUrl ?? null);
    } else {
      const nowIso = new Date().toISOString();
      const autoEligible = getEligibleMemberIds(members, nowIso, false);
      const initialSelected =
        autoEligible.length > 0
          ? autoEligible
          : members.map((m) => m.userId);

      reset({
        title: "",
        amount: 0,
        currency: trip.baseCurrency,
        category: "FOOD",
        paidBy: currentUserId || members[0]?.userId || "",
        splitType: "EQUAL",
        date: toLocalDateTimeInputValue(nowIso),
        isFixedCost: false,
        manualOverride: false,
        participantIds: initialSelected,
        exactShares: {},
      });
      setReceiptUrl(null);
    }
  }, [open, editingExpense, members, currentUserId, trip.baseCurrency, reset]);

  // Automatically re-compute eligible participants when Date or FixedCost changes
  // (unless Admin Override is active)
  useEffect(() => {
    if (!open || watchedOverride || editingExpense) return;
    if (!watchedDate) return;
    const iso = new Date(watchedDate).toISOString();
    const eligible = getEligibleMemberIds(members, iso, watchedFixed);
    setValue("participantIds", eligible, { shouldValidate: true });
  }, [watchedDate, watchedFixed, watchedOverride, open, editingExpense, members, setValue]);

  const isoDateForCheck = useMemo(() => {
    if (!watchedDate) return new Date().toISOString();
    const d = new Date(watchedDate);
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }, [watchedDate]);

  const equalPreview = useMemo(
    () => computeEqualShares(convertedBaseAmount, watchedParticipants),
    [convertedBaseAmount, watchedParticipants]
  );

  const exactValidation = useMemo(() => {
    const shares = watchedParticipants.map((userId) => ({
      userId,
      shareAmount: Number(watchedExactShares[userId] ?? 0),
    }));
    return validateExactShares(watchedAmount, shares);
  }, [watchedAmount, watchedParticipants, watchedExactShares]);

  const handleToggleParticipant = (userId: string, checked: boolean) => {
    const current = new Set(watchedParticipants);
    if (checked) {
      current.add(userId);
    } else {
      current.delete(userId);
    }
    setValue("participantIds", Array.from(current), { shouldValidate: true });
  };

  const handleAutoSplitExact = () => {
    const shares = computeEqualShares(watchedAmount, watchedParticipants);
    const next: Record<string, number> = {};
    shares.forEach((s) => {
      next[s.userId] = s.shareAmount;
    });
    setValue("exactShares", next, { shouldValidate: true });
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const url = await uploadReceiptClient(trip.id, file);
      setReceiptUrl(url);
      pushToast({ title: "Receipt attached", variant: "success" });
    } catch (err) {
      pushToast({
        title: "Receipt upload failed",
        description: err instanceof Error ? err.message : "Upload error",
        variant: "error",
      });
    } finally {
      setUploadingReceipt(false);
    }
  };

  const onSubmit = async (values: ExpenseFormValues) => {
    const dateIso = new Date(values.date).toISOString();
    const isForeignCurrency =
      values.currency.toUpperCase() !== trip.baseCurrency.toUpperCase();
    const baseAmount = convertCurrency(
      values.amount,
      values.currency,
      trip.baseCurrency
    );

    let participantsPayload: Array<{
      id: string;
      expenseId: string;
      userId: string;
      shareAmount: number;
    }>;

    if (values.splitType === "EQUAL") {
      const eq = computeEqualShares(baseAmount, values.participantIds);
      participantsPayload = eq.map((s) => ({
        id: crypto.randomUUID(),
        expenseId: editingExpense?.id ?? "",
        userId: s.userId,
        shareAmount: s.shareAmount,
      }));
    } else {
      // Convert exact shares proportionally if entered in foreign currency
      const convertedShares = values.participantIds.map((uid) => {
        const rawShare = Number(values.exactShares?.[uid] ?? 0);
        return {
          userId: uid,
          shareAmount: isForeignCurrency
            ? convertCurrency(rawShare, values.currency, trip.baseCurrency)
            : Math.round(rawShare * 100) / 100,
        };
      });

      // Adjust 1-cent rounding drift from FX conversion onto first participant
      const sumCents = convertedShares.reduce(
        (acc, s) => acc + Math.round(s.shareAmount * 100),
        0
      );
      const targetCents = Math.round(baseAmount * 100);
      if (convertedShares.length > 0 && sumCents !== targetCents) {
        convertedShares[0].shareAmount =
          (Math.round(convertedShares[0].shareAmount * 100) +
            (targetCents - sumCents)) /
          100;
      }

      participantsPayload = convertedShares.map((s) => ({
        id: crypto.randomUUID(),
        expenseId: editingExpense?.id ?? "",
        userId: s.userId,
        shareAmount: s.shareAmount,
      }));
    }

    await upsertExpense.mutateAsync({
      id: editingExpense?.id,
      expectedVersion: editingExpense?.version,
      tripId: trip.id,
      title: values.title,
      amount: baseAmount,
      originalAmount: isForeignCurrency ? values.amount : null,
      originalCurrency: isForeignCurrency ? values.currency : null,
      category: values.category,
      paidBy: values.paidBy,
      splitType: values.splitType,
      isFixedCost: values.isFixedCost,
      manualOverride: values.manualOverride,
      receiptUrl,
      date: dateIso,
      createdBy: editingExpense?.createdBy ?? currentUserId,
      participants: participantsPayload,
    });

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingExpense ? "Edit Expense" : "Log Shared Expense"}
          </DialogTitle>
          <DialogDescription>
            Participants auto-filter by join/exit dates unless Fixed Cost or Admin Override is enabled.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="exp-title">Title</Label>
            <Input
              id="exp-title"
              placeholder="e.g. Jaipur Haveli Stay or Rooftop Dinner"
              {...register("title")}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="exp-amount">Amount</Label>
              <Input
                id="exp-amount"
                type="number"
                step="0.01"
                min="0"
                {...register("amount")}
              />
              {errors.amount && (
                <p className="text-xs text-destructive">{errors.amount.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Currency</Label>
              <Select
                value={watchedCurrency}
                onValueChange={(v) => setValue("currency", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.symbol} {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {watchedCurrency !== trip.baseCurrency && watchedAmount > 0 && (
            <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-600 dark:text-cyan-300">
              Auto-converted to trip base currency:{" "}
              <strong className="font-mono">
                {formatCurrency(convertedBaseAmount, trip.baseCurrency)}
              </strong>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="exp-date">Date & Time</Label>
              <Input id="exp-date" type="datetime-local" {...register("date")} />
            </div>

            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select
                value={watchedCategory}
                onValueChange={(v) =>
                  setValue("category", v as ExpenseCategory)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Paid By</Label>
              <Select
                value={watchedPaidBy}
                onValueChange={(v) => setValue("paidBy", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
                      {m.profile.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Fixed Cost + Admin Override Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/30 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium">Pre-trip Fixed Cost</p>
                <p className="text-[10px] text-muted-foreground">
                  Hotels, flights, rentals booked ahead
                </p>
              </div>
              <Switch
                checked={watchedFixed}
                onCheckedChange={(v) => setValue("isFixedCost", v)}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium flex items-center gap-1">
                  Admin Override
                  {!isAdmin && <ShieldAlert className="h-3 w-3 text-muted-foreground" />}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Manually pick any traveler
                </p>
              </div>
              <Switch
                checked={watchedOverride}
                disabled={!isAdmin}
                onCheckedChange={(v) => setValue("manualOverride", v)}
              />
            </div>
          </div>

          {/* Split Type Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Split Type</Label>
              {watchedSplitType === "EXACT" && watchedParticipants.length > 0 && (
                <button
                  type="button"
                  onClick={handleAutoSplitExact}
                  className="text-[11px] text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  Distribute Equally
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["EQUAL", "EXACT"] as SplitType[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setValue("splitType", mode)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all ${
                    watchedSplitType === mode
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border/70 bg-card/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {mode === "EQUAL" ? "Equal Split (1/N)" : "Exact Amount"}
                </button>
              ))}
            </div>
          </div>

          {/* Participant Selection + Late Joiner Badges */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>
                Participants ({watchedParticipants.length} selected)
              </Label>
              {watchedSplitType === "EQUAL" && equalPreview.length > 0 && (
                <span className="text-[11px] font-mono text-emerald-500">
                  ~{formatCurrency(equalPreview[0].shareAmount, trip.baseCurrency)} / person
                </span>
              )}
            </div>

            <div className="max-h-52 overflow-y-auto space-y-2 rounded-xl border border-border/70 bg-background/40 p-2.5">
              {members.map((m) => {
                const status = describeMemberWindow(m, isoDateForCheck);
                const eligible = watchedFixed || status === "ELIGIBLE";
                const checked = watchedParticipants.includes(m.userId);
                const canToggle = watchedOverride || eligible;

                return (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-card/60 px-2.5 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Checkbox
                        checked={checked}
                        disabled={!canToggle}
                        onCheckedChange={(v) =>
                          handleToggleParticipant(m.userId, Boolean(v))
                        }
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">
                          {m.profile.name}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {watchedFixed ? (
                            <Badge variant="default" className="text-[9px] px-1.5 py-0">
                              Fixed Cost
                            </Badge>
                          ) : status === "ELIGIBLE" ? (
                            <Badge variant="success" className="text-[9px] px-1.5 py-0">
                              Eligible
                            </Badge>
                          ) : status === "LATE_JOINER" ? (
                            <Badge variant="warning" className="text-[9px] px-1.5 py-0">
                              Joined Later
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                              Exited Earlier
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {watchedSplitType === "EXACT" && checked ? (
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        className="h-7 w-24 text-right font-mono text-xs"
                        value={watchedExactShares[m.userId] ?? ""}
                        onChange={(e) => {
                          const next = {
                            ...watchedExactShares,
                            [m.userId]: Number(e.target.value),
                          };
                          setValue("exactShares", next, { shouldValidate: true });
                        }}
                      />
                    ) : (
                      <span className="text-xs font-mono text-muted-foreground">
                        {checked
                          ? formatCurrency(
                              equalPreview.find((p) => p.userId === m.userId)
                                ?.shareAmount ?? 0,
                              trip.baseCurrency
                            )
                          : "—"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {errors.participantIds && (
              <p className="text-xs text-destructive">
                {errors.participantIds.message}
              </p>
            )}

            {watchedSplitType === "EXACT" && (
              <div
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                  exactValidation.valid
                    ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/25"
                    : "bg-amber-500/10 text-amber-500 border border-amber-500/25"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Split Sum: {(exactValidation.sumCents / 100).toFixed(2)} /{" "}
                  {(exactValidation.totalCents / 100).toFixed(2)}{" "}
                  {watchedCurrency}
                </span>
                {!exactValidation.valid && (
                  <span className="font-mono font-semibold">
                    Diff: {exactValidation.difference > 0 ? "+" : ""}
                    {exactValidation.difference.toFixed(2)}
                  </span>
                )}
              </div>
            )}

            {errors.exactShares && (
              <p className="text-xs text-destructive">
                {String(errors.exactShares.message)}
              </p>
            )}
          </div>

          {/* Receipt Upload */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 px-3 py-2">
            <div className="text-xs">
              <p className="font-medium">Receipt Attachment (Optional)</p>
              <p className="text-[10px] text-muted-foreground">
                {receiptUrl ? "Receipt attached" : "Upload bill photo to Storage"}
              </p>
            </div>
            <Label
              htmlFor="receipt-upload"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingReceipt ? "Uploading..." : receiptUrl ? "Replace" : "Attach"}
            </Label>
            <input
              id="receipt-upload"
              type="file"
              accept="image/*,application/pdf"
              onChange={handleReceiptChange}
              className="sr-only"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || upsertExpense.isPending}>
              {(isSubmitting || upsertExpense.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {editingExpense ? "Update Expense" : "Save Expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
