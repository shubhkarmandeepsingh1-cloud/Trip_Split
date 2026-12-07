-- TripSplit Initial Database Schema
-- PostgreSQL 15+ / Supabase

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (mapped 1:1 to auth.users for real accounts, plus optional is_demo companion profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  email TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '',
  currency_preference TEXT NOT NULL DEFAULT 'INR',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 2. Trips
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  origin TEXT NOT NULL CHECK (char_length(trim(origin)) >= 1),
  destination TEXT NOT NULL CHECK (char_length(trim(destination)) >= 1),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  base_currency TEXT NOT NULL DEFAULT 'INR',
  join_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed')),
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trips_dates_valid CHECK (end_date >= start_date)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_trips_join_code ON public.trips(UPPER(join_code));
CREATE INDEX IF NOT EXISTS idx_trips_admin_id ON public.trips(admin_id);

-- 3. Trip Members
CREATE TABLE IF NOT EXISTS public.trip_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('ADMIN', 'MEMBER')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trip_members_unique UNIQUE (trip_id, user_id),
  CONSTRAINT trip_members_leave_after_join CHECK (left_at IS NULL OR left_at >= joined_at)
);

CREATE INDEX IF NOT EXISTS idx_trip_members_trip ON public.trip_members(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_user ON public.trip_members(user_id);

-- 4. Trip Stops
CREATE TABLE IF NOT EXISTS public.trip_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL CHECK (order_index >= 0),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  arrival_date_time TIMESTAMPTZ NOT NULL,
  departure_date_time TIMESTAMPTZ NOT NULL,
  stay_duration INTEGER NOT NULL DEFAULT 0 CHECK (stay_duration >= 0),
  notes TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION NULL,
  longitude DOUBLE PRECISION NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trip_stops_departure_valid CHECK (departure_date_time >= arrival_date_time)
);

CREATE INDEX IF NOT EXISTS idx_trip_stops_trip_order ON public.trip_stops(trip_id, order_index);

-- 5. Route Segments
CREATE TABLE IF NOT EXISTS public.route_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  from_stop UUID NOT NULL REFERENCES public.trip_stops(id) ON DELETE CASCADE,
  to_stop UUID NOT NULL REFERENCES public.trip_stops(id) ON DELETE CASCADE,
  transport_mode TEXT NOT NULL DEFAULT 'CAR' CHECK (
    transport_mode IN ('CAR', 'CAB', 'BUS', 'TRAIN', 'FLIGHT', 'BIKE', 'WALK')
  ),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT route_segments_unique_pair UNIQUE (trip_id, from_stop, to_stop),
  CONSTRAINT route_segments_distinct_stops CHECK (from_stop <> to_stop)
);

CREATE INDEX IF NOT EXISTS idx_route_segments_trip ON public.route_segments(trip_id);
CREATE INDEX IF NOT EXISTS idx_route_segments_from ON public.route_segments(from_stop);
CREATE INDEX IF NOT EXISTS idx_route_segments_to ON public.route_segments(to_stop);

-- 6. Expenses
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  original_amount NUMERIC(12, 2) NULL,
  original_currency TEXT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('STAY', 'FOOD', 'TRANSPORT', 'ACTIVITIES', 'SHOPPING', 'OTHER')
  ),
  paid_by UUID NOT NULL REFERENCES public.profiles(id),
  split_type TEXT NOT NULL DEFAULT 'EQUAL' CHECK (split_type IN ('EQUAL', 'EXACT')),
  is_fixed_cost BOOLEAN NOT NULL DEFAULT FALSE,
  manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  receipt_url TEXT NULL,
  date TIMESTAMPTZ NOT NULL,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_trip_date ON public.expenses(trip_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON public.expenses(paid_by);
CREATE INDEX IF NOT EXISTS idx_expenses_created_by ON public.expenses(created_by);

-- 7. Expense Participants
CREATE TABLE IF NOT EXISTS public.expense_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  share_amount NUMERIC(12, 2) NOT NULL CHECK (share_amount >= 0),
  CONSTRAINT expense_participants_unique UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_participants_expense ON public.expense_participants(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_participants_user ON public.expense_participants(user_id);

-- 8. Settlements (persisted Pending / Completed status per simplified transaction)
CREATE TABLE IF NOT EXISTS public.settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  from_user_id UUID NOT NULL REFERENCES public.profiles(id),
  to_user_id UUID NOT NULL REFERENCES public.profiles(id),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED')),
  completed_at TIMESTAMPTZ NULL,
  completed_by UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT settlements_unique_pair UNIQUE (trip_id, from_user_id, to_user_id),
  CONSTRAINT settlements_distinct_users CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS idx_settlements_trip ON public.settlements(trip_id);
CREATE INDEX IF NOT EXISTS idx_settlements_from ON public.settlements(from_user_id);
CREATE INDEX IF NOT EXISTS idx_settlements_to ON public.settlements(to_user_id);
CREATE INDEX IF NOT EXISTS idx_settlements_completed_by ON public.settlements(completed_by);

-- Utility trigger: auto-update updated_at and increment optimistic lock version
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_version_and_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  NEW.version = COALESCE(OLD.version, 0) + 1;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_trip_members_updated_at ON public.trip_members;
CREATE TRIGGER trg_trip_members_updated_at
  BEFORE UPDATE ON public.trip_members
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_settlements_updated_at ON public.settlements;
CREATE TRIGGER trg_settlements_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_trips_version ON public.trips;
CREATE TRIGGER trg_trips_version
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.bump_version_and_timestamp();

DROP TRIGGER IF EXISTS trg_trip_stops_version ON public.trip_stops;
CREATE TRIGGER trg_trip_stops_version
  BEFORE UPDATE ON public.trip_stops
  FOR EACH ROW EXECUTE FUNCTION public.bump_version_and_timestamp();

DROP TRIGGER IF EXISTS trg_route_segments_version ON public.route_segments;
CREATE TRIGGER trg_route_segments_version
  BEFORE UPDATE ON public.route_segments
  FOR EACH ROW EXECUTE FUNCTION public.bump_version_and_timestamp();

DROP TRIGGER IF EXISTS trg_expenses_version ON public.expenses;
CREATE TRIGGER trg_expenses_version
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.bump_version_and_timestamp();

-- Auto-create profile when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name TEXT;
  default_avatar TEXT;
BEGIN
  display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'Traveler'), '@', 1)
  );
  default_avatar := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar'), ''),
    'https://api.dicebear.com/9.x/initials/svg?seed=' || REPLACE(display_name, ' ', '%20')
  );

  INSERT INTO public.profiles (id, name, email, avatar, currency_preference, is_demo)
  VALUES (
    NEW.id,
    display_name,
    COALESCE(NEW.email, ''),
    default_avatar,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'currency_preference'), ''), 'INR'),
    FALSE
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    email = EXCLUDED.email;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
