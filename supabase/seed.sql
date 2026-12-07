-- TripSplit Standalone Seed Script (for local Supabase `supabase db reset` or SQL Editor)
-- Seeds 4 demo traveler profiles and a complete multi-stop trip showcasing:
--   * Multi-stop route (Delhi -> Agra -> Jaipur -> Udaipur)
--   * Late joiner (Neha joins Day 1 evening)
--   * Early exit (Karan leaves Day 2 afternoon)
--   * Fixed pre-trip hotel expense + Equal & Exact split expenses

DO $$
DECLARE
  v_aman UUID := '11111111-1111-4111-8111-111111111101';
  v_riya UUID := '11111111-1111-4111-8111-111111111102';
  v_karan UUID := '11111111-1111-4111-8111-111111111103';
  v_neha UUID := '11111111-1111-4111-8111-111111111104';
  v_trip UUID := '22222222-2222-4222-8222-222222222201';
  v_s1 UUID := '33333333-3333-4333-8333-333333333301';
  v_s2 UUID := '33333333-3333-4333-8333-333333333302';
  v_s3 UUID := '33333333-3333-4333-8333-333333333303';
  v_s4 UUID := '33333333-3333-4333-8333-333333333304';
  v_e1 UUID := '44444444-4444-4444-8444-444444444401';
  v_e2 UUID := '44444444-4444-4444-8444-444444444402';
  v_e3 UUID := '44444444-4444-4444-8444-444444444403';
  v_base_day DATE := CURRENT_DATE - 3;
BEGIN
  INSERT INTO public.profiles (id, name, email, avatar, currency_preference, is_demo)
  VALUES
    (v_aman, 'Aman Sharma', 'aman.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Aman%20Sharma', 'INR', TRUE),
    (v_riya, 'Riya Verma', 'riya.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Riya%20Verma', 'INR', TRUE),
    (v_karan, 'Karan Mehta', 'karan.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Karan%20Mehta', 'INR', TRUE),
    (v_neha, 'Neha Kapoor', 'neha.demo@tripsplit.app', 'https://api.dicebear.com/9.x/initials/svg?seed=Neha%20Kapoor', 'INR', TRUE)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.trips (
    id, name, origin, destination, start_date, end_date, base_currency, join_code, status, admin_id
  ) VALUES (
    v_trip,
    'Golden Triangle & Lakes',
    'New Delhi',
    'Udaipur',
    v_base_day,
    v_base_day + 4,
    'INR',
    'RAJ999',
    'active',
    v_aman
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.trip_members (trip_id, user_id, role, joined_at, left_at, is_active) VALUES
    (v_trip, v_aman, 'ADMIN', (v_base_day - 4)::TIMESTAMPTZ, NULL, TRUE),
    (v_trip, v_riya, 'MEMBER', (v_base_day - 4)::TIMESTAMPTZ, NULL, TRUE),
    (v_trip, v_karan, 'MEMBER', (v_base_day - 4)::TIMESTAMPTZ, (v_base_day + 2)::TIMESTAMPTZ + INTERVAL '12 hours', FALSE),
    (v_trip, v_neha, 'MEMBER', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '14 hours', NULL, TRUE)
  ON CONFLICT (trip_id, user_id) DO NOTHING;

  INSERT INTO public.trip_stops (id, trip_id, order_index, name, arrival_date_time, departure_date_time, stay_duration, notes, latitude, longitude) VALUES
    (v_s1, v_trip, 0, 'New Delhi', v_base_day::TIMESTAMPTZ + INTERVAL '07 hours', v_base_day::TIMESTAMPTZ + INTERVAL '09 hours', 120, 'Departure from New Delhi Junction', 28.6139, 77.2090),
    (v_s2, v_trip, 1, 'Agra', v_base_day::TIMESTAMPTZ + INTERVAL '12 hours', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '10 hours', 1320, 'Taj Mahal sunrise tour', 27.1767, 78.0081),
    (v_s3, v_trip, 2, 'Jaipur', (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '14 hours', (v_base_day + 3)::TIMESTAMPTZ + INTERVAL '09 hours', 2580, 'Amber Fort & Pink City walk', 26.9124, 75.7873),
    (v_s4, v_trip, 3, 'Udaipur', (v_base_day + 3)::TIMESTAMPTZ + INTERVAL '16 hours', (v_base_day + 4)::TIMESTAMPTZ + INTERVAL '18 hours', 1560, 'Lake Pichola finale', 24.5854, 73.7125)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.route_segments (trip_id, from_stop, to_stop, transport_mode) VALUES
    (v_trip, v_s1, v_s2, 'TRAIN'),
    (v_trip, v_s2, v_s3, 'CAB'),
    (v_trip, v_s3, v_s4, 'CAR')
  ON CONFLICT (trip_id, from_stop, to_stop) DO NOTHING;

  INSERT INTO public.expenses (id, trip_id, title, amount, category, paid_by, split_type, is_fixed_cost, date, created_by) VALUES
    (v_e1, v_trip, 'Heritage Stay Booking', 8000.00, 'STAY', v_aman, 'EQUAL', TRUE, (v_base_day - 2)::TIMESTAMPTZ + INTERVAL '10 hours', v_aman),
    (v_e2, v_trip, 'Taj Express & Cab', 3000.00, 'TRANSPORT', v_riya, 'EQUAL', FALSE, v_base_day::TIMESTAMPTZ + INTERVAL '10 hours', v_riya),
    (v_e3, v_trip, 'Jaipur Royal Dinner', 2400.00, 'FOOD', v_aman, 'EXACT', FALSE, (v_base_day + 1)::TIMESTAMPTZ + INTERVAL '20 hours', v_aman)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.expense_participants (expense_id, user_id, share_amount) VALUES
    (v_e1, v_aman, 2000.00), (v_e1, v_riya, 2000.00), (v_e1, v_karan, 2000.00), (v_e1, v_neha, 2000.00),
    (v_e2, v_aman, 1000.00), (v_e2, v_riya, 1000.00), (v_e2, v_karan, 1000.00),
    (v_e3, v_aman, 800.00), (v_e3, v_riya, 600.00), (v_e3, v_karan, 500.00), (v_e3, v_neha, 500.00)
  ON CONFLICT (expense_id, user_id) DO NOTHING;
END $$;
