-- TripSplit Row Level Security, Realtime Publication & Storage Setup

-- Security Definer Helpers (prevent recursive RLS evaluation on trip_members)
CREATE OR REPLACE FUNCTION public.is_trip_member(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_trip_member(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
      AND tm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_trip_admin(p_trip_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trips t
    WHERE t.id = p_trip_id
      AND t.admin_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.trip_members tm
    WHERE tm.trip_id = p_trip_id
      AND tm.user_id = auth.uid()
      AND tm.role = 'ADMIN'
      AND tm.is_active = TRUE
  );
$$;

-- Enable RLS across all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.route_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- TRIPS POLICIES
DROP POLICY IF EXISTS "trips_select_member" ON public.trips;
CREATE POLICY "trips_select_member"
  ON public.trips FOR SELECT
  TO authenticated
  USING (public.is_trip_member(id) OR admin_id = auth.uid());

DROP POLICY IF EXISTS "trips_insert_authenticated" ON public.trips;
CREATE POLICY "trips_insert_authenticated"
  ON public.trips FOR INSERT
  TO authenticated
  WITH CHECK (admin_id = auth.uid());

DROP POLICY IF EXISTS "trips_update_admin" ON public.trips;
CREATE POLICY "trips_update_admin"
  ON public.trips FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin(id))
  WITH CHECK (public.is_trip_admin(id));

DROP POLICY IF EXISTS "trips_delete_admin" ON public.trips;
CREATE POLICY "trips_delete_admin"
  ON public.trips FOR DELETE
  TO authenticated
  USING (admin_id = auth.uid());

-- TRIP MEMBERS POLICIES
DROP POLICY IF EXISTS "trip_members_select_member" ON public.trip_members;
CREATE POLICY "trip_members_select_member"
  ON public.trip_members FOR SELECT
  TO authenticated
  USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "trip_members_insert_admin_or_self" ON public.trip_members;
CREATE POLICY "trip_members_insert_admin_or_self"
  ON public.trip_members FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_trip_admin(trip_id)
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "trip_members_update_admin_or_self" ON public.trip_members;
CREATE POLICY "trip_members_update_admin_or_self"
  ON public.trip_members FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin(trip_id) OR user_id = auth.uid())
  WITH CHECK (public.is_trip_admin(trip_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS "trip_members_delete_admin" ON public.trip_members;
CREATE POLICY "trip_members_delete_admin"
  ON public.trip_members FOR DELETE
  TO authenticated
  USING (public.is_trip_admin(trip_id));

-- TRIP STOPS POLICIES
DROP POLICY IF EXISTS "trip_stops_select_member" ON public.trip_stops;
CREATE POLICY "trip_stops_select_member"
  ON public.trip_stops FOR SELECT
  TO authenticated
  USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "trip_stops_insert_active_member" ON public.trip_stops;
CREATE POLICY "trip_stops_insert_active_member"
  ON public.trip_stops FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_trip_member(trip_id));

DROP POLICY IF EXISTS "trip_stops_update_active_member" ON public.trip_stops;
CREATE POLICY "trip_stops_update_active_member"
  ON public.trip_stops FOR UPDATE
  TO authenticated
  USING (public.is_active_trip_member(trip_id))
  WITH CHECK (public.is_active_trip_member(trip_id));

DROP POLICY IF EXISTS "trip_stops_delete_active_member" ON public.trip_stops;
CREATE POLICY "trip_stops_delete_active_member"
  ON public.trip_stops FOR DELETE
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

-- ROUTE SEGMENTS POLICIES
DROP POLICY IF EXISTS "route_segments_select_member" ON public.route_segments;
CREATE POLICY "route_segments_select_member"
  ON public.route_segments FOR SELECT
  TO authenticated
  USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "route_segments_insert_active_member" ON public.route_segments;
CREATE POLICY "route_segments_insert_active_member"
  ON public.route_segments FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_trip_member(trip_id));

DROP POLICY IF EXISTS "route_segments_update_active_member" ON public.route_segments;
CREATE POLICY "route_segments_update_active_member"
  ON public.route_segments FOR UPDATE
  TO authenticated
  USING (public.is_active_trip_member(trip_id))
  WITH CHECK (public.is_active_trip_member(trip_id));

DROP POLICY IF EXISTS "route_segments_delete_active_member" ON public.route_segments;
CREATE POLICY "route_segments_delete_active_member"
  ON public.route_segments FOR DELETE
  TO authenticated
  USING (public.is_active_trip_member(trip_id));

-- EXPENSES POLICIES
DROP POLICY IF EXISTS "expenses_select_member" ON public.expenses;
CREATE POLICY "expenses_select_member"
  ON public.expenses FOR SELECT
  TO authenticated
  USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "expenses_insert_active_member" ON public.expenses;
CREATE POLICY "expenses_insert_active_member"
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_trip_member(trip_id) AND created_by = auth.uid());

DROP POLICY IF EXISTS "expenses_update_creator_or_admin" ON public.expenses;
CREATE POLICY "expenses_update_creator_or_admin"
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (public.is_trip_admin(trip_id) OR created_by = auth.uid() OR paid_by = auth.uid())
  WITH CHECK (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "expenses_delete_creator_or_admin" ON public.expenses;
CREATE POLICY "expenses_delete_creator_or_admin"
  ON public.expenses FOR DELETE
  TO authenticated
  USING (public.is_trip_admin(trip_id) OR created_by = auth.uid());

-- EXPENSE PARTICIPANTS POLICIES
DROP POLICY IF EXISTS "expense_participants_select_member" ON public.expense_participants;
CREATE POLICY "expense_participants_select_member"
  ON public.expense_participants FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_id AND public.is_trip_member(e.trip_id)
    )
  );

DROP POLICY IF EXISTS "expense_participants_write_member" ON public.expense_participants;
CREATE POLICY "expense_participants_write_member"
  ON public.expense_participants FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_id AND public.is_active_trip_member(e.trip_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expenses e
      WHERE e.id = expense_id AND public.is_active_trip_member(e.trip_id)
    )
  );

-- SETTLEMENTS POLICIES
DROP POLICY IF EXISTS "settlements_select_member" ON public.settlements;
CREATE POLICY "settlements_select_member"
  ON public.settlements FOR SELECT
  TO authenticated
  USING (public.is_trip_member(trip_id));

DROP POLICY IF EXISTS "settlements_write_member" ON public.settlements;
CREATE POLICY "settlements_write_member"
  ON public.settlements FOR ALL
  TO authenticated
  USING (public.is_trip_member(trip_id))
  WITH CHECK (public.is_trip_member(trip_id));

-- SUPABASE REALTIME SETUP
ALTER TABLE public.trips REPLICA IDENTITY FULL;
ALTER TABLE public.trip_members REPLICA IDENTITY FULL;
ALTER TABLE public.trip_stops REPLICA IDENTITY FULL;
ALTER TABLE public.route_segments REPLICA IDENTITY FULL;
ALTER TABLE public.expenses REPLICA IDENTITY FULL;
ALTER TABLE public.expense_participants REPLICA IDENTITY FULL;
ALTER TABLE public.settlements REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE
        public.trips,
        public.trip_members,
        public.trip_stops,
        public.route_segments,
        public.expenses,
        public.expense_participants,
        public.settlements;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;

-- SUPABASE STORAGE SETUP (Avatars & Expense Receipts)
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', TRUE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "avatars_public_read" ON storage.objects;
CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_auth_upload" ON storage.objects;
CREATE POLICY "avatars_auth_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "avatars_auth_update" ON storage.objects;
CREATE POLICY "avatars_auth_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "receipts_auth_read" ON storage.objects;
CREATE POLICY "receipts_auth_read"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS "receipts_auth_insert" ON storage.objects;
CREATE POLICY "receipts_auth_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'receipts');
