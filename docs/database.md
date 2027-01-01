# ReturnLoad — Database Design (PostgreSQL + PostGIS)

This document defines the PostgreSQL + PostGIS schema, relationships, constraints, and indexes for **ReturnLoad (V1)**.

---

## Major Design Choices (Plain Language)

- **PostGIS `geometry(Point, 4326)` and `geometry(LineString, 4326)`:** Storing coordinates in WGS84 (`SRID 4326`) lets us use standard GPS latitude/longitude from maps and OSRM. For 20 km radius/corridor checks, we cast to `geography` (or use `ST_DWithin(route::geography, point::geography, 20000)`) so distances are measured accurately in meters instead of degrees.
- **Database-level double-booking protection:** Application `if` checks alone fail when two drivers click "Accept" at the exact same millisecond. We use **row-level locking (`SELECT ... FOR UPDATE`) inside a transaction** *plus* **partial unique indexes** (`WHERE status IN (...)`) on `bookings` so PostgreSQL itself guarantees a trip or load can never have two active bookings.
- **Idempotency table:** Storing `Idempotency-Key` + request hash + saved response per user prevents duplicate trips, loads, or bookings if a mobile client retries a slow request.
- **Route cache table:** OSRM is an external HTTP service. Caching `origin -> destination` and `origin -> pickup -> drop -> destination` distances keeps search fast and avoids rate limits.
- **Capacity fields preserved:** Even though V1 allows only 1 load per trip, keeping `max_weight_kg` / `available_capacity_kg` lets us support multiple partial loads in V2 without breaking the schema.

---

## Entity Relationship Overview

```
users (1) ──────< vehicles (N)
users (1) ──────< return_trips (N) >────── (1) vehicles
users (1) ──────< loads (N)
return_trips (1) ──< bookings (N) >── (1) loads
bookings (1) ────< status_events (N) >── (1) users (actor_id)
bookings (1) ────< disputes (N) >──── (1) users (raised_by / resolved_by)
```

---

## Tables

### 1. `users`
Stores drivers, businesses, and seeded admins.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `phone` | `VARCHAR(20)` | `NOT NULL UNIQUE` | Normalized E.164 phone |
| `name` | `VARCHAR(120)` | `NOT NULL` | |
| `password_hash` | `TEXT` | `NOT NULL` | `bcrypt` hash |
| `role` | `VARCHAR(20)` | `NOT NULL CHECK (role IN ('DRIVER', 'BUSINESS', 'ADMIN'))` | |
| `verification_status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED'))` | Admin-controlled |
| `rejection_reason` | `TEXT` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Indexes:**
- `idx_users_role_verification` on `(role, verification_status)` — speeds up admin pending queues.

---

### 2. `vehicles`
Stores trucks registered by drivers.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `driver_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `vehicle_type` | `VARCHAR(30)` | `NOT NULL CHECK (vehicle_type IN ('MINI_TRUCK', 'PICKUP', 'LCV', 'TEMPO', 'CONTAINER_14FT'))` | |
| `registration_number` | `VARCHAR(30)` | `NOT NULL UNIQUE` | Uppercase, trimmed |
| `max_weight_kg` | `NUMERIC(10, 2)` | `NOT NULL CHECK (max_weight_kg > 0)` | |
| `max_volume_cbm` | `NUMERIC(10, 2)` | `NULL CHECK (max_volume_cbm > 0)` | Optional in V1 |
| `verification_status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED'))` | |
| `rejection_reason` | `TEXT` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Indexes:**
- `idx_vehicles_driver_id` on `(driver_id)`
- `idx_vehicles_verification` on `(verification_status)`

---

### 3. `return_trips`
Stores a driver's planned empty return journey and its OSRM route geometry.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `driver_id` | `UUID` | `NOT NULL REFERENCES users(id)` | |
| `vehicle_id` | `UUID` | `NOT NULL REFERENCES vehicles(id)` | |
| `origin_label` | `VARCHAR(255)` | `NOT NULL` | Human-readable city/address |
| `origin_point` | `geometry(Point, 4326)` | `NOT NULL` | |
| `destination_label` | `VARCHAR(255)` | `NOT NULL` | |
| `destination_point` | `geometry(Point, 4326)` | `NOT NULL` | |
| `route_geometry` | `geometry(LineString, 4326)` | `NOT NULL` | Fetched from OSRM |
| `base_distance_km` | `NUMERIC(10, 2)` | `NOT NULL CHECK (base_distance_km >= 0)` | OSRM base distance |
| `base_duration_min` | `INTEGER` | `NOT NULL CHECK (base_duration_min >= 0)` | OSRM base duration |
| `available_capacity_kg` | `NUMERIC(10, 2)` | `NOT NULL CHECK (available_capacity_kg > 0)` | Defaults to vehicle max |
| `available_volume_cbm` | `NUMERIC(10, 2)` | `NULL CHECK (available_volume_cbm > 0)` | |
| `departure_start` | `TIMESTAMPTZ` | `NOT NULL` | |
| `departure_end` | `TIMESTAMPTZ` | `NOT NULL CHECK (departure_end > departure_start)` | |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'BOOKED', 'COMPLETED', 'CANCELLED'))` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Indexes:**
- `idx_trips_route_gist` using `GIST (route_geometry)` — spatial corridor search.
- `idx_trips_status_departure` on `(status, departure_start, departure_end)`
- `idx_trips_driver` on `(driver_id, status)`

---

### 4. `loads`
Stores goods posted by businesses.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `business_id` | `UUID` | `NOT NULL REFERENCES users(id)` | |
| `title` | `VARCHAR(150)` | `NOT NULL` | e.g., "20 boxes of auto parts" |
| `pickup_label` | `VARCHAR(255)` | `NOT NULL` | |
| `pickup_point` | `geometry(Point, 4326)` | `NOT NULL` | |
| `drop_label` | `VARCHAR(255)` | `NOT NULL` | |
| `drop_point` | `geometry(Point, 4326)` | `NOT NULL` | |
| `weight_kg` | `NUMERIC(10, 2)` | `NOT NULL CHECK (weight_kg > 0)` | |
| `volume_cbm` | `NUMERIC(10, 2)` | `NULL CHECK (volume_cbm > 0)` | |
| `required_vehicle_type` | `VARCHAR(30)` | `NOT NULL CHECK (required_vehicle_type IN ('MINI_TRUCK', 'PICKUP', 'LCV', 'TEMPO', 'CONTAINER_14FT'))` | |
| `offer_price` | `NUMERIC(10, 2)` | `NOT NULL CHECK (offer_price > 0)` | Fixed price set by business |
| `pickup_window_start` | `TIMESTAMPTZ` | `NOT NULL` | |
| `pickup_window_end` | `TIMESTAMPTZ` | `NOT NULL CHECK (pickup_window_end > pickup_window_start)` | |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'BOOKED', 'DELIVERED', 'CANCELLED'))` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Indexes:**
- `idx_loads_pickup_gist` using `GIST (pickup_point)` — spatial filtering.
- `idx_loads_drop_gist` using `GIST (drop_point)` — spatial filtering.
- `idx_loads_open_match` on `(status, required_vehicle_type, weight_kg)` — fast pre-filter for matching.
- `idx_loads_business` on `(business_id, status)`

---

### 5. `bookings`
Links a `return_trip` and a `load`, tracks delivery status, earnings snapshot, and hashed delivery OTP.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `trip_id` | `UUID` | `NOT NULL REFERENCES return_trips(id)` | |
| `load_id` | `UUID` | `NOT NULL REFERENCES loads(id)` | |
| `driver_id` | `UUID` | `NOT NULL REFERENCES users(id)` | Denormalized for fast auth checks |
| `business_id` | `UUID` | `NOT NULL REFERENCES users(id)` | |
| `status` | `VARCHAR(30)` | `NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'))` | |
| `offer_price` | `NUMERIC(10, 2)` | `NOT NULL` | Snapshot at booking time |
| `detour_km` | `NUMERIC(10, 2)` | `NOT NULL` | |
| `estimated_fuel_cost` | `NUMERIC(10, 2)` | `NOT NULL` | |
| `estimated_waiting_cost` | `NUMERIC(10, 2)` | `NOT NULL DEFAULT 0` | |
| `extra_tolls` | `NUMERIC(10, 2)` | `NOT NULL DEFAULT 0` | `0` in V1 |
| `estimated_earnings` | `NUMERIC(10, 2)` | `NOT NULL` | |
| `otp_hash` | `TEXT` | `NULL` | Hashed 6-digit OTP |
| `otp_expires_at` | `TIMESTAMPTZ` | `NULL` | `now() + 10 minutes` |
| `otp_attempts` | `INTEGER` | `NOT NULL DEFAULT 0` | Max 5 attempts |
| `cancelled_by` | `UUID` | `NULL REFERENCES users(id)` | |
| `cancellation_reason` | `TEXT` | `NULL` | |
| `picked_up_at` | `TIMESTAMPTZ` | `NULL` | |
| `delivered_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Constraints & Indexes (Double-Booking Protection):**
- `uq_bookings_active_trip` — **Partial Unique Index** on `(trip_id) WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT')`
- `uq_bookings_active_load` — **Partial Unique Index** on `(load_id) WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT')`
- `idx_bookings_driver` on `(driver_id, status)`
- `idx_bookings_business` on `(business_id, status)`

Exact SQL constraints in `001_init_schema.sql`:
```sql
CREATE UNIQUE INDEX uq_bookings_active_trip
  ON bookings (trip_id)
  WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT');

CREATE UNIQUE INDEX uq_bookings_active_load
  ON bookings (load_id)
  WHERE status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT');
```

---

### 6. `status_events`
Immutable audit log of every booking status transition (e.g., `CONFIRMED` -> `EN_ROUTE_TO_PICKUP` -> `PICKED_UP` -> `DELIVERED` or `CANCELLED`).

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NOT NULL REFERENCES bookings(id) ON DELETE CASCADE` | |
| `from_status` | `VARCHAR(30)` | `NULL` | `NULL` for initial `CONFIRMED` event |
| `to_status` | `VARCHAR(30)` | `NOT NULL CHECK (to_status IN ('CONFIRMED', 'EN_ROUTE_TO_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED'))` | |
| `actor_id` | `UUID` | `NOT NULL REFERENCES users(id)` | User who triggered the change |
| `note` | `TEXT` | `NULL` | Optional reason (e.g., cancellation reason) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Indexes:**
- `idx_status_events_booking_created` on `(booking_id, created_at ASC)` — returns chronological timeline for `GET /api/bookings/:bookingId`.

---

### 7. `disputes`
Tracks issues raised by drivers or businesses on a booking.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `booking_id` | `UUID` | `NOT NULL REFERENCES bookings(id)` | |
| `raised_by` | `UUID` | `NOT NULL REFERENCES users(id)` | |
| `reason` | `VARCHAR(100)` | `NOT NULL` | e.g., `DAMAGED_GOODS`, `NO_SHOW`, `PAYMENT_ISSUE`, `OTHER` |
| `description` | `TEXT` | `NOT NULL` | |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'RESOLVED'))` | |
| `resolved_by` | `UUID` | `NULL REFERENCES users(id)` | Admin user |
| `resolution_notes` | `TEXT` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |

**Constraints:**
- `uq_disputes_open_booking` — Partial Unique Index on `(booking_id) WHERE status IN ('OPEN', 'UNDER_REVIEW')`

---

### 8. `route_cache`
Caches OSRM road distance, duration, and polyline geometry to reduce external calls.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `cache_key` | `VARCHAR(128)` | `PRIMARY KEY` | Hash of rounded waypoint coordinates |
| `distance_km` | `NUMERIC(10, 2)` | `NOT NULL` | |
| `duration_minutes` | `INTEGER` | `NOT NULL` | |
| `route_geojson` | `JSONB` | `NULL` | Stored for trip routes |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | e.g., 7 days TTL |

---

### 9. `idempotency_keys`
Prevents duplicate mutations when clients retry `POST` requests.

| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | |
| `user_id` | `UUID` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE` | |
| `idempotency_key` | `VARCHAR(128)` | `NOT NULL` | From `Idempotency-Key` header |
| `method` | `VARCHAR(10)` | `NOT NULL` | |
| `path` | `VARCHAR(255)` | `NOT NULL` | |
| `request_hash` | `VARCHAR(64)` | `NOT NULL` | SHA-256 of request body |
| `response_status` | `INTEGER` | `NOT NULL` | |
| `response_body` | `JSONB` | `NOT NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | e.g., 24 hours TTL |

**Constraints:**
- `uq_idempotency_user_key_route` on `(user_id, idempotency_key, method, path)`
