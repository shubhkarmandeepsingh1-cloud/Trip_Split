import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  currencyPreference: z.string().trim().length(3, "Use 3-letter currency code"),
});

export const createTripSchema = z
  .object({
    name: z.string().trim().min(2, "Trip name is required").max(100),
    origin: z.string().trim().min(1, "Origin is required").max(80),
    destination: z.string().trim().min(1, "Destination is required").max(80),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    baseCurrency: z.string().trim().length(3).default("INR"),
    status: z.enum(["draft", "active", "completed"]).default("active"),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export const joinTripSchema = z.object({
  joinCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, "Enter a valid join code")
    .max(12),
});

export const stopSchema = z
  .object({
    name: z.string().trim().min(1, "Stop name is required").max(80),
    arrivalDateTime: z.string().min(1, "Arrival date & time is required"),
    departureDateTime: z.string().min(1, "Departure date & time is required"),
    notes: z.string().max(400).default(""),
  })
  .refine(
    (data) =>
      new Date(data.departureDateTime).getTime() >=
      new Date(data.arrivalDateTime).getTime(),
    {
      message: "Departure must be after arrival",
      path: ["departureDateTime"],
    }
  );

export const expenseSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(120),
    amount: z.coerce
      .number()
      .positive("Amount must be greater than zero")
      .max(100000000),
    currency: z.string().trim().length(3).default("INR"),
    category: z.enum([
      "STAY",
      "FOOD",
      "TRANSPORT",
      "ACTIVITIES",
      "SHOPPING",
      "OTHER",
    ]),
    paidBy: z.string().min(1, "Payer is required"),
    splitType: z.enum(["EQUAL", "EXACT"]),
    date: z.string().min(1, "Date & time is required"),
    isFixedCost: z.boolean().default(false),
    manualOverride: z.boolean().default(false),
    participantIds: z.array(z.string()).min(1, "Select at least one participant"),
    exactShares: z.record(z.string(), z.coerce.number().min(0)).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.splitType === "EXACT") {
      const totalCents = Math.round(data.amount * 100);
      const sumCents = data.participantIds.reduce((sum, id) => {
        const val = data.exactShares?.[id] ?? 0;
        return sum + Math.round(val * 100);
      }, 0);
      if (sumCents !== totalCents) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Exact split shares (${(sumCents / 100).toFixed(
            2
          )}) must equal total amount (${(totalCents / 100).toFixed(2)})`,
          path: ["exactShares"],
        });
      }
    }
  });
