# TripSplit

Collaborative multi-stop group travel planner, real-time shared expense tracker, and deterministic debt-simplification platform built with **Next.js 15**, **TypeScript**, **TailwindCSS**, **shadcn/ui**, **Framer Motion**, **Recharts**, **TanStack Query**, **Zustand**, **React Hook Form**, **Zod**, and **Supabase**.

---

## Overview

Group travel breaks traditional expense-splitting apps because travelers rarely share the exact same itinerary from start to finish. Someone books flights and hotels weeks ahead, a friend joins on Day 2 in Jaipur, and another traveler flies back early before the Udaipur finale.

**TripSplit** binds a collaborative multi-stop route planner directly to an intelligent expense ledger and deterministic settlement engine:

- Plan multi-stop itineraries and choose per-segment transport modes (`Car`, `Cab`, `Bus`, `Train`, `Flight`, `Bike`, `Walk`).
- Sync stops, members, route legs, and expenses across all connected devices via **Supabase Realtime**.
- Automatically filter participants by `joinedAt` and `leftAt` timestamps so late joiners and early exits never pay for expenses outside their stay window.
- Compute minimum-transaction settlements deterministically in integer cents using the **Min Cash Flow** algorithm.

---

## Features

- **Authentication & Profiles**: Email/password Sign Up & Login via Supabase Auth, customizable display name, preferred currency, and avatar uploads to Supabase Storage.
- **Trip Lifecycle Management**: Create, edit, archive/unarchive, complete, or delete trips with shareable 6-character join codes (`ABC123`) and direct invite links.
- **Visual Multi-Stop Route Planner**: Add, edit, delete, reorder, and insert stops between existing stops with automatic stay duration calculation and contiguous `route_segments` regeneration.
- **Transport Mode Management**: Select `Car`, `Cab`, `Bus`, `Train`, `Flight`, `Bike`, or `Walk` per leg with real-time broadcast sync.
- **Member Timeline Management**: Join via code, leave trip (`leftAt`), reactivate members, and adjust join timestamps.
- **Smart Expense Engine**:
  - `EQUAL` (exact integer-cent distribution) and `EXACT` (`sum(shareAmounts) === amount`) splits
  - Automatic **Late Joiner & Early Exit** filtering with **Admin Manual Override**
  - **Pre-trip Fixed Costs** for advance hotel, flight, rental, and ticket bookings
  - Multi-currency FX conversion into trip base currency
  - Receipt attachment uploads to Supabase Storage
- **Live Balance Engine**: Real-time calculation of `amountPaid`, `amountConsumed`, and `netBalance` (`Receives Money` vs `Owes Money`).
- **Deterministic Min Cash Flow Settlement**: Minimum transactions, integer-cent precision, and persistent `PENDING` / `COMPLETED` settlement tracking.
- **End-of-Trip Analytics**: Recharts Pie Chart (categories), Line Chart (daily spending), and Bar Chart (Paid vs Consumed per member).
- **Extra Features**:
  - **Interactive GPS & Multi-Stop Leaflet Map** powered by MapTiler tiles (proxied server-side, with OpenStreetMap/CARTO fallback), mode-aware **OSRM** road/bike/walk routing, distinct rail/flight corridor overlays, distance & duration estimates, quick stop search/add/reorder/remove, browser GPS "Locate Me", and opt-in Live Location Sharing via Supabase Realtime Presence
  - **Context-Aware AI Travel Assistant** powered by **Google Gemini (`@google/genai`)** with a floating chatbot drawer, day-wise itinerary generation, local food/attraction/budget Q&A, and one-click **Map Pinning + User-Confirmed Stop Addition**
  - Curated & AI-enriched Stop Intelligence (`/api/recommendations`) for Local Attractions, Local Food, and Suggested Activities
  - Unified Chronological Trip Timeline
  - Client-side Currency Conversion viewer
  - Pure TypeScript downloadable PDF Settlement Report + Print View
  - One-click **Demo Trip Seeder**

---

## Screenshots

> _Add application screenshots after deploying or running locally:_
>
> - `[Landing & Hero Preview](./docs/screenshots/landing.png)`
> - `[Multi-Stop Route Planner & AI Guide](./docs/screenshots/route-planner.png)`
> - `[Expense Ledger & Late Joiner Filter](./docs/screenshots/expenses.png)`
> - `[End-of-Trip Analytics & Settlement](./docs/screenshots/analytics-settlement.png)`

---

## Setup

### 1. Prerequisites

- Node.js 20+ (tested on Node 22 LTS)
- A Supabase project (optional for local sandbox preview; required for production persistence, Auth, Realtime, and Storage)

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:

```bash
cp .env.example .env.local
```

### 4. Apply Database Migrations & Seed Data

Run the SQL scripts in order via the Supabase SQL Editor or Supabase CLI:

1. [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
2. [`supabase/migrations/002_rls_realtime_storage.sql`](./supabase/migrations/002_rls_realtime_storage.sql)
3. [`supabase/migrations/003_rpc_functions.sql`](./supabase/migrations/003_rpc_functions.sql)
4. _(Optional)_ [`supabase/seed.sql`](./supabase/seed.sql)

### 5. Run Locally

```bash
npm run dev
```

Visit `http://localhost:3000`.

> **Note:** If `.env.local` is not yet configured, TripSplit automatically boots in **Local Sandbox Mode** backed by Zustand so you can immediately explore routes, expenses, late-joiner logic, analytics, and PDF settlement exports.

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | Your Supabase anonymous public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only service role key for admin tasks |
| `NEXT_PUBLIC_APP_URL` | Optional | Canonical URL used for invite links & redirects |
| `GEMINI_API_KEY` | Recommended | Server-only Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | Optional | Gemini model ID (defaults to `gemini-4-hydrogen`) |
| `MAPTILER_API_KEY` | Recommended | Server-only MapTiler API key from [MapTiler Cloud](https://cloud.maptiler.com/account/keys/) (falls back to OpenStreetMap/CARTO if omitted) |
| `OSRM_BASE_URL` | Optional | Custom OSRM driving router base URL (defaults to `https://router.project-osrm.org`) |
| `OSRM_BIKE_URL` | Optional | Custom OSRM bike router base URL |
| `OSRM_FOOT_URL` | Optional | Custom OSRM pedestrian router base URL |

### Obtaining & Configuring API Keys

1. **Google Gemini API Key (`GEMINI_API_KEY`)**:
   - Visit [Google AI Studio](https://aistudio.google.com/apikey) and sign in.
   - Click **Create API key** and copy the generated key.
   - Add `GEMINI_API_KEY=your_key_here` to `.env.local` (server-side only; never prefix with `NEXT_PUBLIC_`).
2. **MapTiler API Key (`MAPTILER_API_KEY`)**:
   - Visit [MapTiler Cloud](https://cloud.maptiler.com/account/keys/) and create a free account.
   - Copy your default API key and add `MAPTILER_API_KEY=your_key_here` to `.env.local`.
   - TripSplit proxies MapTiler tiles and geocoding through `/api/maps/*` so your key stays private on the server.
3. **OSRM Routing**:
   - Uses public OSRM endpoints by default (`CAR`, `CAB`, `BUS`, `BIKE`, `WALK`), while `TRAIN` and `FLIGHT` legs display mode-appropriate approximate corridors instead of inaccurate road routes. You can point `OSRM_BASE_URL` to your own self-hosted OSRM instance in `.env.local`.

---

## Deployment (Vercel)

1. Push the repository to GitHub / GitLab / Bitbucket.
2. Import the project in **Vercel** (`Framework Preset: Next.js`).
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_APP_URL` in Vercel Project Settings → Environment Variables.
4. In Supabase Dashboard → Authentication → URL Configuration, add your production Vercel URL and `https://<your-domain>/auth/callback` to Redirect URLs.
5. Deploy!

---

## Architecture

```text
tripsplit/
├── actions/                  # Next.js Server Actions (Auth, Trip CRUD, Demo Seeder)
├── app/                      # Next.js 15 App Router pages & API routes
│   ├── api/ai/assistant/     # Server-side Gemini AI Travel Assistant endpoint
│   ├── api/maps/             # MapTiler tile/geocode proxies & OSRM route engine
│   ├── api/recommendations/  # Stop recommendations endpoint
│   ├── auth/                 # /auth/login, /auth/signup, /auth/callback
│   ├── dashboard/            # /dashboard expedition hub
│   └── trip/[id]/            # /trip/[id] 6-tab collaborative workspace
├── components/               # Shared layout & shadcn/ui components
├── features/
│   ├── dashboard/            # Trip cards, Create/Edit & Join Code dialogs
│   ├── trip-workspace/       # Overview, Route, Members, Expenses, Analytics, Settlement
│   └── trips/                # Supabase + Local Sandbox unified API layer
├── hooks/                    # TanStack Query hooks & Supabase Realtime subscription
├── lib/
│   ├── engines/              # Pure deterministic Balance, Split, Eligibility & Settlement engines
│   ├── pdf/                  # Zero-dependency binary PDF Settlement Report generator
│   ├── supabase/             # Browser, Server & Middleware SSR Supabase clients
│   └── validations/          # Zod schemas
├── store/                    # Zustand UI + Local Sandbox state store
├── supabase/                 # Migrations, RLS policies, Realtime, Storage & Seed SQL
└── types/                    # End-to-end TypeScript domain contracts
```

### Concurrency & Conflict Protection

- Mutable core tables (`trips`, `trip_stops`, `route_segments`, `expenses`) include a monotonic `version` column incremented by database triggers.
- Client mutations check `.eq("version", expectedVersion)`; if a collaborator saved concurrently, a `ConcurrencyConflictError` triggers an automatic TanStack Query refresh and toast alert instead of silently overwriting remote edits.
- Stop reordering and segment rebuilding execute atomically inside the `sync_trip_stops_and_segments` PostgreSQL RPC while preserving existing segment `transport_mode` selections.

---

## Database Design

| Table | Purpose | Key Columns |
| --- | --- | --- |
| `profiles` | User profile & currency preference | `id`, `name`, `email`, `avatar`, `currency_preference`, `is_demo` |
| `trips` | Trip metadata, invite code & status | `id`, `name`, `origin`, `destination`, `start_date`, `end_date`, `base_currency`, `join_code`, `status`, `is_archived`, `admin_id`, `version` |
| `trip_members` | Membership lifecycle & timestamps | `id`, `trip_id`, `user_id`, `role`, `joined_at`, `left_at`, `is_active` |
| `trip_stops` | Ordered multi-stop itinerary | `id`, `trip_id`, `order_index`, `name`, `arrival_date_time`, `departure_date_time`, `stay_duration`, `notes`, `latitude`, `longitude`, `version` |
| `route_segments` | Contiguous stop-to-stop transport legs | `id`, `trip_id`, `from_stop`, `to_stop`, `transport_mode`, `version` |
| `expenses` | Shared expenses & FX metadata | `id`, `trip_id`, `title`, `amount`, `original_amount`, `original_currency`, `category`, `paid_by`, `split_type`, `is_fixed_cost`, `manual_override`, `receipt_url`, `date`, `created_by`, `version` |
| `expense_participants` | Per-member share breakdown | `id`, `expense_id`, `user_id`, `share_amount` |
| `settlements` | Persisted settlement completion tracking | `id`, `trip_id`, `from_user_id`, `to_user_id`, `amount`, `status`, `completed_at`, `completed_by` |

Row Level Security (RLS) is enforced on every table via `SECURITY DEFINER` membership helper functions (`is_trip_member`, `is_active_trip_member`, `is_trip_admin`) to prevent recursive policy overhead.

---

## Settlement Logic

Located in [`lib/engines/balance.ts`](./lib/engines/balance.ts) and [`lib/engines/settlement.ts`](./lib/engines/settlement.ts):

1. **Integer-Cent Accounting**: All currency values are scaled to integer cents/paise (`Math.round(amount * 100)`) prior to arithmetic, eliminating IEEE-754 floating-point drift.
2. **Equal Split Remainder Distribution**: `computeEqualShares` sorts participants deterministically by `userId` and distributes remainder cents (`totalCents % n`) one cent at a time so `sum(shareAmounts) === amount` always holds.
3. **Exact Pair Cancellation**: Balances with exact opposing magnitudes (`+X` and `-X`) are matched immediately in a single transfer.
4. **Min Cash Flow Solver**:
   - For up to 12 remaining non-zero balances, runs deterministic recursive Min Cash Flow search to guarantee the global minimum number of transactions.
   - For larger groups, runs deterministic Max-Creditor ↔ Max-Debtor matching (`O(N log N)`).
   - Example: `Aman +5000, Riya -3000, Karan -2000` → `Riya -> Aman 3000`, `Karan -> Aman 2000`.

---

## Late Joiner Logic

Located in [`lib/engines/eligibility.ts`](./lib/engines/eligibility.ts):

```ts
joinedAt <= expenseDate && (leftAt === null || leftAt >= expenseDate)
```

- When logging or editing an expense, TripSplit evaluates every member's `joinedAt` and `leftAt` timestamps against `expense.date`.
- **Late Joiners** (`joinedAt > expenseDate`) are automatically excluded from expenses logged prior to their arrival.
- **Early Exits** (`leftAt < expenseDate`) are automatically excluded from expenses occurring after they leave, while preserving their shares from earlier days.
- **Pre-trip Fixed Costs** (`isFixedCost = true`, e.g., advance hotels, flights, rentals) include planned travelers by default.
- **Admin Override**: Trip Admins can toggle manual override on any expense to include or exclude specific travelers explicitly.
