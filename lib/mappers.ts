import type {
  Expense,
  ExpenseParticipant,
  RouteSegment,
  SettlementRecord,
  Trip,
  TripMember,
  TripStop,
  UserProfile,
} from "@/types/tripsplit";

/* eslint-disable @typescript-eslint/no-explicit-any */

export function mapProfileRow(row: any): UserProfile {
  return {
    id: row.id,
    name: row.name ?? "Traveler",
    email: row.email ?? "",
    avatar: row.avatar ?? "",
    currencyPreference: row.currency_preference ?? "INR",
    isDemo: Boolean(row.is_demo),
  };
}

export function mapTripRow(row: any): Trip {
  return {
    id: row.id,
    name: row.name,
    origin: row.origin,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    baseCurrency: row.base_currency ?? "INR",
    joinCode: row.join_code,
    status: row.status,
    isArchived: Boolean(row.is_archived),
    adminId: row.admin_id,
    version: Number(row.version ?? 1),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTripMemberRow(row: any): TripMember {
  const profile = row.profiles
    ? mapProfileRow(row.profiles)
    : {
        id: row.user_id,
        name: "Traveler",
        email: "",
        avatar: "",
        currencyPreference: "INR",
      };

  return {
    id: row.id,
    tripId: row.trip_id,
    userId: row.user_id,
    role: row.role,
    joinedAt: row.joined_at,
    leftAt: row.left_at ?? null,
    isActive: Boolean(row.is_active),
    profile,
  };
}

export function mapTripStopRow(row: any): TripStop {
  return {
    id: row.id,
    tripId: row.trip_id,
    order: Number(row.order_index ?? 0),
    name: row.name,
    arrivalDateTime: row.arrival_date_time,
    departureDateTime: row.departure_date_time,
    stayDuration: Number(row.stay_duration ?? 0),
    notes: row.notes ?? "",
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    version: Number(row.version ?? 1),
  };
}

export function mapRouteSegmentRow(row: any): RouteSegment {
  return {
    id: row.id,
    tripId: row.trip_id,
    fromStop: row.from_stop,
    toStop: row.to_stop,
    transportMode: row.transport_mode,
    version: Number(row.version ?? 1),
  };
}

export function mapExpenseParticipantRow(row: any): ExpenseParticipant {
  return {
    id: row.id,
    expenseId: row.expense_id,
    userId: row.user_id,
    shareAmount: Number(row.share_amount ?? 0),
  };
}

export function mapExpenseRow(row: any): Expense {
  return {
    id: row.id,
    tripId: row.trip_id,
    title: row.title,
    amount: Number(row.amount ?? 0),
    originalAmount:
      row.original_amount !== null && row.original_amount !== undefined
        ? Number(row.original_amount)
        : null,
    originalCurrency: row.original_currency ?? null,
    category: row.category,
    paidBy: row.paid_by,
    splitType: row.split_type,
    isFixedCost: Boolean(row.is_fixed_cost),
    manualOverride: Boolean(row.manual_override),
    receiptUrl: row.receipt_url ?? null,
    date: row.date,
    createdBy: row.created_by,
    version: Number(row.version ?? 1),
    participants: Array.isArray(row.expense_participants)
      ? row.expense_participants.map(mapExpenseParticipantRow)
      : [],
  };
}

export function mapSettlementRow(row: any): SettlementRecord {
  return {
    id: row.id,
    tripId: row.trip_id,
    fromUserId: row.from_user_id,
    toUserId: row.to_user_id,
    amount: Number(row.amount ?? 0),
    status: row.status,
    completedAt: row.completed_at ?? null,
    completedBy: row.completed_by ?? null,
  };
}
