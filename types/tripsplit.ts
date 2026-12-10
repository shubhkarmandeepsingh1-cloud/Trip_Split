export type TripStatus = "draft" | "active" | "completed";
export type MemberRole = "ADMIN" | "MEMBER";
export type TransportMode =
  | "CAR"
  | "CAB"
  | "BUS"
  | "TRAIN"
  | "FLIGHT"
  | "BIKE"
  | "WALK";
export type ExpenseCategory =
  | "STAY"
  | "FOOD"
  | "TRANSPORT"
  | "ACTIVITIES"
  | "SHOPPING"
  | "OTHER";
export type SplitType = "EQUAL" | "EXACT";
export type SettlementStatus = "PENDING" | "COMPLETED";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  currencyPreference: string;
  isDemo?: boolean;
}

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  joinCode: string;
  status: TripStatus;
  isArchived: boolean;
  adminId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TripMember {
  id: string;
  tripId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
  leftAt: string | null;
  isActive: boolean;
  profile: UserProfile;
}

export interface TripStop {
  id: string;
  tripId: string;
  order: number;
  name: string;
  arrivalDateTime: string;
  departureDateTime: string;
  stayDuration: number;
  notes: string;
  latitude?: number | null;
  longitude?: number | null;
  version: number;
}

export interface RouteSegment {
  id: string;
  tripId: string;
  fromStop: string;
  toStop: string;
  transportMode: TransportMode;
  version: number;
}

export interface ExpenseParticipant {
  id: string;
  expenseId: string;
  userId: string;
  shareAmount: number;
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amount: number;
  originalAmount?: number | null;
  originalCurrency?: string | null;
  category: ExpenseCategory;
  paidBy: string;
  splitType: SplitType;
  isFixedCost: boolean;
  manualOverride: boolean;
  receiptUrl?: string | null;
  date: string;
  createdBy: string;
  version: number;
  participants: ExpenseParticipant[];
}

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  status: SettlementStatus;
  completedAt: string | null;
  completedBy: string | null;
}

export interface MemberBalance {
  userId: string;
  name: string;
  avatar: string;
  role: MemberRole;
  isActive: boolean;
  amountPaid: number;
  amountConsumed: number;
  netBalance: number;
}

export interface SimplifiedTransaction {
  key: string;
  fromUserId: string;
  fromName: string;
  fromAvatar: string;
  toUserId: string;
  toName: string;
  toAvatar: string;
  amount: number;
  status: SettlementStatus;
  completedAt: string | null;
}

export interface TripBundle {
  trip: Trip;
  members: TripMember[];
  stops: TripStop[];
  segments: RouteSegment[];
  expenses: Expense[];
  settlements: SettlementRecord[];
}

export interface StopRecommendation {
  stopName: string;
  tagline: string;
  attractions: Array<{ name: string; description: string; duration: string }>;
  localFood: Array<{ name: string; description: string; estimatedCost: string }>;
  activities: Array<{ name: string; bestTime: string; tip: string }>;
}

export interface LiveMemberLocation {
  userId: string;
  name: string;
  avatar: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  updatedAt: string;
}

export interface RouteLegEstimate {
  segmentId: string;
  fromStopId: string;
  toStopId: string;
  transportMode: TransportMode;
  coordinates: Array<[number, number]>;
  distanceKm: number;
  durationMinutes: number | null;
  isApproximate: boolean;
  provider: "osrm" | "great-circle" | "unavailable";
  statusNote: string;
}

export interface AiRecommendedPlace {
  id: string;
  name: string;
  category: "attraction" | "food" | "activity" | "stop";
  description: string;
  cityOrArea: string;
  estimatedDuration: string;
  recommendedDay?: number;
  latitude: number | null;
  longitude: number | null;
  notes?: string;
}

export interface AiItineraryDay {
  day: number;
  title: string;
  summary: string;
  stops: string[];
}

export interface AiTripContext {
  tripId: string;
  tripName: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: string;
  groupSize: number;
  stops: Array<{
    name: string;
    arrivalDateTime: string;
    departureDateTime: string;
    stayDuration: number;
    notes: string;
    transportToNext?: TransportMode;
  }>;
  preferences?: {
    pace?: "relaxed" | "balanced" | "packed";
    budgetTier?: "budget" | "moderate" | "luxury";
    interests?: string[];
  };
}

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  places?: AiRecommendedPlace[];
  itinerary?: AiItineraryDay[];
  createdAt: string;
  isFallback?: boolean;
  error?: string;
}
