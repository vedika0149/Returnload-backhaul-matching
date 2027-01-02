-- ReturnLoad V1 Initial Schema (PostgreSQL + PostGIS)

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

-- 1. Users (DRIVER, BUSINESS, ADMIN)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('DRIVER', 'BUSINESS', 'ADMIN')),
  verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  rejection_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_role_verification
  ON users (role, verification_status);

-- 2. Vehicles (registered by DRIVER users)
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vehicle_type VARCHAR(30) NOT NULL
    CHECK (vehicle_type IN ('MINI_TRUCK', 'PICKUP', 'LCV', 'TEMPO', 'CONTAINER_14FT')),
  registration_number VARCHAR(30) NOT NULL UNIQUE,
  max_weight_kg NUMERIC(10, 2) NOT NULL CHECK (max_weight_kg > 0),
  max_volume_cbm NUMERIC(10, 2) NULL CHECK (max_volume_cbm > 0),
  verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  rejection_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_driver_id
  ON vehicles (driver_id);

CREATE INDEX IF NOT EXISTS idx_vehicles_verification
  ON vehicles (verification_status);

-- 3. Return Trips (posted by verified DRIVER users)
CREATE TABLE IF NOT EXISTS return_trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES users(id),
  vehicle_id UUID NOT NULL REFERENCES vehicles(id),
  origin_label VARCHAR(255) NOT NULL,
  origin_point geometry(Point, 4326) NOT NULL,
  destination_label VARCHAR(255) NOT NULL,
  destination_point geometry(Point, 4326) NOT NULL,
  route_geometry geometry(LineString, 4326) NOT NULL,
  base_distance_km NUMERIC(10, 2) NOT NULL CHECK (base_distance_km >= 0),
  base_duration_min INTEGER NOT NULL CHECK (base_duration_min >= 0),
  available_capacity_kg NUMERIC(10, 2) NOT NULL CHECK (available_capacity_kg > 0),
  available_volume_cbm NUMERIC(10, 2) NULL CHECK (available_volume_cbm > 0),
  departure_start TIMESTAMPTZ NOT NULL,
  departure_end TIMESTAMPTZ NOT NULL CHECK (departure_end > departure_start),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'BOOKED', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trips_route_gist
  ON return_trips USING GIST (route_geometry);

CREATE INDEX IF NOT EXISTS idx_trips_status_departure
  ON return_trips (status, departure_start, departure_end);

CREATE INDEX IF NOT EXISTS idx_trips_driver
  ON return_trips (driver_id, status);

-- 4. Loads (posted by verified BUSINESS users)
CREATE TABLE IF NOT EXISTS loads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES users(id),
  title VARCHAR(150) NOT NULL,
  pickup_label VARCHAR(255) NOT NULL,
  pickup_point geometry(Point, 4326) NOT NULL,
  drop_label VARCHAR(255) NOT NULL,
  drop_point geometry(Point, 4326) NOT NULL,
  weight_kg NUMERIC(10, 2) NOT NULL CHECK (weight_kg > 0),
  volume_cbm NUMERIC(10, 2) NULL CHECK (volume_cbm > 0),
  required_vehicle_type VARCHAR(30) NOT NULL
    CHECK (required_vehicle_type IN ('MINI_TRUCK', 'PICKUP', 'LCV', 'TEMPO', 'CONTAINER_14FT')),
  offer_price NUMERIC(10, 2) NOT NULL CHECK (offer_price > 0),
  pickup_window_start TIMESTAMPTZ NOT NULL,
  pickup_window_end TIMESTAMPTZ NOT NULL CHECK (pickup_window_end > pickup_window_start),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'BOOKED', 'DELIVERED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loads_pickup_gist
  ON loads USING GIST (pickup_point);

CREATE INDEX IF NOT EXISTS idx_loads_drop_gist
  ON loads USING GIST (drop_point);

CREATE INDEX IF NOT EXISTS idx_loads_open_match
  ON loads (status, required_vehicle_type, weight_kg);

CREATE INDEX IF NOT EXISTS idx_loads_business
  ON loads (business_id, status);

-- 5. Bookings (1 active load per trip in V1, enforced by partial unique indexes)
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES return_trips(id),
  load_id UUID NOT NULL REFERENCES loads(id),
  driver_id UUID NOT NULL REFERENCES users(id),
  business_id UUID NOT NULL REFERENCES users(id),
  status VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED'
    CHECK (status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED')),
  offer_price NUMERIC(10, 2) NOT NULL,
  detour_km NUMERIC(10, 2) NOT NULL,
  estimated_fuel_cost NUMERIC(10, 2) NOT NULL,
  estimated_waiting_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  extra_tolls NUMERIC(10, 2) NOT NULL DEFAULT 0,
  estimated_earnings NUMERIC(10, 2) NOT NULL,
  otp_hash TEXT NULL,
  otp_expires_at TIMESTAMPTZ NULL,
  otp_attempts INTEGER NOT NULL DEFAULT 0,
  cancelled_by UUID NULL REFERENCES users(id),
  cancellation_reason TEXT NULL,
  picked_up_at TIMESTAMPTZ NULL,
  delivered_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_active_trip
  ON bookings (trip_id)
  WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT');

CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_active_load
  ON bookings (load_id)
  WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT');

CREATE INDEX IF NOT EXISTS idx_bookings_driver
  ON bookings (driver_id, status);

CREATE INDEX IF NOT EXISTS idx_bookings_business
  ON bookings (business_id, status);

-- 6. Status Events (immutable booking status history)
CREATE TABLE IF NOT EXISTS status_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_status VARCHAR(30) NULL,
  to_status VARCHAR(30) NOT NULL
    CHECK (to_status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED')),
  actor_id UUID NOT NULL REFERENCES users(id),
  note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_status_events_booking_created
  ON status_events (booking_id, created_at ASC);

-- 7. Disputes
CREATE TABLE IF NOT EXISTS disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  raised_by UUID NOT NULL REFERENCES users(id),
  reason VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED')),
  resolved_by UUID NULL REFERENCES users(id),
  resolution_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_disputes_open_booking
  ON disputes (booking_id)
  WHERE status IN ('OPEN', 'UNDER_REVIEW');

-- 8. Route Cache (OSRM responses)
CREATE TABLE IF NOT EXISTS route_cache (
  cache_key VARCHAR(128) PRIMARY KEY,
  distance_km NUMERIC(10, 2) NOT NULL,
  duration_minutes INTEGER NOT NULL,
  route_geojson JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

-- 9. Idempotency Keys
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key VARCHAR(128) NOT NULL,
  method VARCHAR(10) NOT NULL,
  path VARCHAR(255) NOT NULL,
  request_hash VARCHAR(64) NOT NULL,
  response_status INTEGER NOT NULL,
  response_body JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_idempotency_user_key_route
  ON idempotency_keys (user_id, idempotency_key, method, path);
