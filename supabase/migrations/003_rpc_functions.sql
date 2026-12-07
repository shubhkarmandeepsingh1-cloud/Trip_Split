-- TripSplit Atomic RPC Functions (Conflict-safe Mutations, Join Codes & Demo Seeder)

CREATE OR REPLACE FUNCTION public.generate_join_code()
RETURNS TEXT
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code TEXT;
  attempts INTEGER := 0;
BEGIN
  LOOP
    code := '';
    FOR i IN 1..6 LOOP
      code := code || substr(chars, floor(random() * length(chars) + 1)::INTEGER, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.trips WHERE UPPER(join_code) = code);
    attempts := attempts + 1;
    IF attempts > 25 THEN
      RAISE EXCEPTION 'Unable to generate unique join code';
    END IF;
  END LOOP;
  RETURN code;
END;
$$;

-- Create a trip atomically with the creator as ADMIN and initial origin/destination stops
CREATE OR REPLACE FUNCTION public.create_trip_with_admin(
  p_name TEXT,
  p_origin TEXT,
  p_destination TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_base_currency TEXT DEFAULT 'INR',
  p_status TEXT DEFAULT 'active'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_trip_id UUID;
  v_origin_stop_id UUID;
  v_dest_stop_id UUID;
  v_join_code TEXT;
  v_joined_at TIMESTAMPTZ;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  v_join_code := public.generate_join_code();
  v_joined_at := LEAST(NOW(), p_start_date::TIMESTAMPTZ);

  INSERT INTO public.trips (
    name, origin, destination, start_date, end_date, base_currency, join_code, status, admin_id
  ) VALUES (
    TRIM(p_name),
    TRIM(p_origin),
    TRIM(p_destination),
    p_start_date,
    p_end_date,
    UPPER(COALESCE(NULLIF(TRIM(p_base_currency), ''), 'INR')),
    v_join_code,
    COALESCE(p_status, 'active'),
    v_user_id
  )
  RETURNING id INTO v_trip_id;

  INSERT INTO public.trip_members (trip_id, user_id, role, joined_at, left_at, is_active)
  VALUES (v_trip_id, v_user_id, 'ADMIN', v_joined_at, NULL, TRUE);

  -- Create initial Origin & Destination stops and connecting segment
  INSERT INTO public.trip_stops (
    trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes
  ) VALUES (
    v_trip_id,
    0,
    TRIM(p_origin),
    p_start_date::TIMESTAMPTZ + INTERVAL '09 hours',
    p_start_date::TIMESTAMPTZ + INTERVAL '11 hours',
    120,
    'Departure hub'
  )
  RETURNING id INTO v_origin_stop_id;

  INSERT INTO public.trip_stops (
    trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes
  ) VALUES (
    v_trip_id,
    1,
    TRIM(p_destination),
    p_end_date::TIMESTAMPTZ + INTERVAL '11 hours',
    p_end_date::TIMESTAMPTZ + INTERVAL '18 hours',
    420,
    'Primary destination'
  )
  RETURNING id INTO v_dest_stop_id;

  INSERT INTO public.route_segments (trip_id, from_stop, to_stop, transport_mode)
  VALUES (v_trip_id, v_origin_stop_id, v_dest_stop_id, 'CAR');

  RETURN v_trip_id;
END;
$$;

-- Join trip safely by 6-character join code (handles new joiners and reactivation)
CREATE OR REPLACE FUNCTION public.join_trip_by_code(p_join_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_trip_id UUID;
  v_existing_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id INTO v_trip_id
  FROM public.trips
  WHERE UPPER(join_code) = UPPER(TRIM(p_join_code))
    AND is_archived = FALSE
  LIMIT 1;

  IF v_trip_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired join code';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.trip_members
  WHERE trip_id = v_trip_id AND user_id = v_user_id;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.trip_members
    SET is_active = TRUE,
        left_at = NULL
    WHERE id = v_existing_id;
  ELSE
    INSERT INTO public.trip_members (trip_id, user_id, role, joined_at, left_at, is_active)
    VALUES (v_trip_id, v_user_id, 'MEMBER', NOW(), NULL, TRUE);
  END IF;

  RETURN v_trip_id;
END;
$$;

-- Atomically reorder/update stops and upsert contiguous route_segments preserving existing transport modes
CREATE OR REPLACE FUNCTION public.sync_trip_stops_and_segments(
  p_trip_id UUID,
  p_stop_ids UUID[]
)
RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_idx INTEGER;
  v_from UUID;
  v_to UUID;
  v_seg_id UUID;
  v_valid_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF NOT public.is_active_trip_member(p_trip_id) THEN
    RAISE EXCEPTION 'Only active trip members can update route stops';
  END IF;

  IF p_stop_ids IS NOT NULL AND array_length(p_stop_ids, 1) IS NOT NULL THEN
    FOR v_idx IN 1..array_length(p_stop_ids, 1) LOOP
      UPDATE public.trip_stops
      SET order_index = v_idx - 1
      WHERE id = p_stop_ids[v_idx]
        AND trip_id = p_trip_id;
    END LOOP;
  END IF;

  IF p_stop_ids IS NOT NULL AND array_length(p_stop_ids, 1) >= 2 THEN
    FOR v_idx IN 1..(array_length(p_stop_ids, 1) - 1) LOOP
      v_from := p_stop_ids[v_idx];
      v_to := p_stop_ids[v_idx + 1];

      INSERT INTO public.route_segments (trip_id, from_stop, to_stop, transport_mode)
      VALUES (p_trip_id, v_from, v_to, 'CAR')
      ON CONFLICT (trip_id, from_stop, to_stop) DO NOTHING;

      SELECT id INTO v_seg_id
      FROM public.route_segments
      WHERE trip_id = p_trip_id AND from_stop = v_from AND to_stop = v_to;

      IF v_seg_id IS NOT NULL THEN
        v_valid_ids := array_append(v_valid_ids, v_seg_id);
      END IF;
    END LOOP;
  END IF;

  RETURN v_valid_ids;
END;
$$;

-- Demo Trip Seeder RPC for any authenticated user
CREATE OR REPLACE FUNCTION public.create_demo_trip_for_current_user()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_aman UUID := '11111111-1111-4111-8111-111111111101';
  v_riya UUID := '11111111-1111-4111-8111-111111111102';
  v_karan UUID := '11111111-1111-4111-8111-111111111103';
  v_neha UUID := '11111111-1111-4111-8111-111111111104';
  v_trip_id UUID;
  v_stop1 UUID;
  v_stop2 UUID;
  v_stop3 UUID;
  v_stop4 UUID;
  v_exp1 UUID;
  v_exp2 UUID;
  v_exp3 UUID;
  v_exp4 UUID;
  v_exp5 UUID;
  v_exp6 UUID;
  v_base_day DATE := CURRENT_DATE - 3;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  INSERT INTO public.profiles (id, name, email, avatar, currency_preference, is_demo)
  VALUES
    (v_aman, 'Aman Sharma', 'aman.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Aman%20Sharma', 'INR', TRUE),
    (v_riya, 'Riya Verma', 'riya.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Riya%20Verma', 'INR', TRUE),
    (v_karan, 'Karan Mehta', 'karan.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Karan%20Mehta', 'INR', TRUE),
    (v_neha, 'Neha Kapoor', 'neha.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Neha%20Kapoor', 'INR', TRUE)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.trips (
    name, origin, destination, start_date, end_date, base_currency, join_code, status, admin_id
  ) VALUES (
    'Royal Rajasthan Expedition',
    'New Delhi',
    'Udaipur',
    v_base_day,
    v_base_day + 4,
    'INR',
    public.generate_join_code(),
    'active',
    v_user_id
  )
  RETURNING id INTO v_trip_id;

  -- Members: current user + Aman + Riya (from start), Karan (early exit Day 2), Neha (late joiner Day 1 evening)
  INSERT INTO public.trip_members (trip_id, user_id, role, joined_at, left_at, is_active) VALUES
    (v_trip_id, v_user_id, 'ADMIN', (v_base_day - 5)::TIMESTAMPTZ, NULL, TRUE),
    (v_trip_id, v_aman, 'MEMBER', (v_base_day - 5)::TIMESTAMPTZ, NULL, TRUE),
    (v_trip_id, v_riya, 'MEMBER', (v_base_day - 5)::TIMESTAMPTZ, NULL, TRUE),
    (v_trip_id, v_karan, 'MEMBER', (v_base_day - 5)::TIMESTAMPTZ, (v_base_day + 2)::TIMESTAMPTZ + INTERVAL '14 hours', FALSE),
    (v_trip_id, v_neha, 'MEMBER', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '16 hours', NULL, TRUE);

  -- Multi-stop itinerary
  INSERT INTO public.trip_stops (trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes, latitude, longitude)
  VALUES (v_trip_id, 0, 'New Delhi', v_base_day::TIMESTAMPTZ + INTERVAL '07 hours', v_base_day::TIMESTAMPTZ + INTERVAL '09 hours', 120, 'Meetup at Connaught Place & morning chai', 28.6139, 77.2090)
  RETURNING id INTO v_stop1;

  INSERT INTO public.trip_stops (trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes, latitude, longitude)
  VALUES (v_trip_id, 1, 'Agra', v_base_day::TIMESTAMPTZ + INTERVAL '12 hours', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '10 hours', 1320, 'Sunrise at Taj Mahal & Agra Fort', 27.1767, 78.0081)
  RETURNING id INTO v_stop2;

  INSERT INTO public.trip_stops (trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes, latitude, longitude)
  VALUES (v_trip_id, 2, 'Jaipur', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '15 hours', (v_base_day + 3)::TIMESTAMPTZ + INTERVAL '09 hours', 2520, 'Amber Fort, Hawa Mahal & Chokhi Dhani dinner (Neha joins here)', 26.9124, 75.7873)
  RETURNING id INTO v_stop3;

  INSERT INTO public.trip_stops (trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes, latitude, longitude)
  VALUES (v_trip_id, 3, 'Udaipur', (v_base_day + 3)::TIMESTAMPTZ + INTERVAL '16 hours', (v_base_day + 4)::TIMESTAMPTZ + INTERVAL '19 hours', 1620, 'City Palace, Lake Pichola sunset boat cruise', 24.5854, 73.7125)
  RETURNING id INTO v_stop4;

  -- Route Segments
  INSERT INTO public.route_segments (trip_id, from_stop, to_stop, transport_mode) VALUES
    (v_trip_id, v_stop1, v_stop2, 'TRAIN'),
    (v_trip_id, v_stop2, v_stop3, 'CAB'),
    (v_trip_id, v_stop3, v_stop4, 'CAR');

  -- Expenses (Pre-trip fixed cost, early costs without late joiner, post-joiner costs, post-exit costs, and exact split)
  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Jaipur Heritage Haveli Pre-Booking', 12000.00, 'STAY', v_user_id, 'EQUAL', TRUE, (v_base_day - 2)::TIMESTAMPTZ + INTERVAL '18 hours', v_user_id)
  RETURNING id INTO v_exp1;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp1, v_user_id, 2400.00),
    (v_exp1, v_aman, 2400.00),
    (v_exp1, v_riya, 2400.00),
    (v_exp1, v_karan, 2400.00),
    (v_exp1, v_neha, 2400.00);

  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Gatimaan Express Tickets & Breakfast', 4800.00, 'TRANSPORT', v_aman, 'EQUAL', FALSE, v_base_day::TIMESTAMPTZ + INTERVAL '08 hours', v_user_id)
  RETURNING id INTO v_exp2;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp2, v_user_id, 1200.00),
    (v_exp2, v_aman, 1200.00),
    (v_exp2, v_riya, 1200.00),
    (v_exp2, v_karan, 1200.00);

  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Taj Mahal Tickets & Rooftop Lunch', 3600.00, 'ACTIVITIES', v_riya, 'EQUAL', FALSE, v_base_day::TIMESTAMPTZ + INTERVAL '14 hours', v_user_id)
  RETURNING id INTO v_exp3;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp3, v_user_id, 900.00),
    (v_exp3, v_aman, 900.00),
    (v_exp3, v_riya, 900.00),
    (v_exp3, v_karan, 900.00);

  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Chokhi Dhani Royal Thali Dinner', 6500.00, 'FOOD', v_aman, 'EQUAL', FALSE, (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '20 hours', v_user_id)
  RETURNING id INTO v_exp4;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp4, v_user_id, 1300.00),
    (v_exp4, v_aman, 1300.00),
    (v_exp4, v_riya, 1300.00),
    (v_exp4, v_karan, 1300.00),
    (v_exp4, v_neha, 1300.00);

  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Johari Bazaar Souvenirs & Crafts', 3200.00, 'SHOPPING', v_neha, 'EXACT', FALSE, (v_base_day + 2)::TIMESTAMPTZ + INTERVAL '11 hours', v_user_id)
  RETURNING id INTO v_exp5;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp5, v_user_id, 700.00),
    (v_exp5, v_aman, 900.00),
    (v_exp5, v_riya, 1000.00),
    (v_exp5, v_neha, 600.00);

  INSERT INTO public.expenses (trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by)
  VALUES (v_trip_id, 'Lake Pichola Sunset Boat & Cafe', 4400.00, 'FOOD', v_user_id, 'EQUAL', FALSE, (v_base_day + 3)::TIMESTAMPTZ + INTERVAL '18 hours', v_user_id)
  RETURNING id INTO v_exp6;
  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_exp6, v_user_id, 1100.00),
    (v_exp6, v_aman, 1100.00),
    (v_exp6, v_riya, 1100.00),
    (v_exp6, v_neha, 1100.00);

  RETURN v_trip_id;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_trip_with_admin(TEXT, TEXT, TEXT, DATE, DATE, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_trip_with_admin(TEXT, TEXT, TEXT, DATE, DATE, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.join_trip_by_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_trip_by_code(TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.sync_trip_stops_and_segments(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_trip_stops_and_segments(UUID, UUID[]) TO authenticated;
REVOKE ALL ON FUNCTION public.create_demo_trip_for_current_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_demo_trip_for_current_user() TO authenticated;
