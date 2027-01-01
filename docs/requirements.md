# ReturnLoad — Version 1 Requirements

This document defines the user stories, acceptance criteria, and core system rules for **ReturnLoad (V1)**, a platform that matches small trucks' empty return trips with compatible goods before the truck becomes free.

---

## Roles in Version 1

| Role | How Created | Purpose |
| :--- | :--- | :--- |
| **DRIVER** | Public sign-up | Registers vehicle, posts return trips, browses ranked loads, accepts/cancels bookings, updates trip progress, enters delivery OTP. |
| **BUSINESS** | Public sign-up | Posts loads with fixed offer price, tracks booking status, generates/regenerates delivery OTP after pickup, raises disputes. |
| **ADMIN** | Seed script only (never public sign-up) | Verifies drivers, businesses, and vehicles; resolves disputes. |

---

## Major Design Choices (Plain Language)

- **Phone + password login with `httpOnly` cookie JWT:** Drivers and businesses are used to logging in with a phone number. Storing the JWT in an `httpOnly`, `Secure`, `SameSite` cookie prevents JavaScript (and XSS attacks) from reading the token, while CSRF protection ensures other websites cannot forge requests on a logged-in user's behalf.
- **No SMS gateway in V1:** Instead of paying for SMS providers during a student build, admins verify users manually and the business shares the 6-digit delivery OTP with the receiver/driver out of band (e.g., phone call or WhatsApp).
- **One active load per trip in V1:** Allowing only one load per return trip keeps booking atomic and prevents double-booking bugs, while keeping `capacity_kg` / `capacity_cbm` columns in the database makes partial loads easy to add in V2.
- **Estimated earnings are clearly labeled:** Showing the math (`price - detour fuel cost - waiting cost`) builds driver trust without promising exact real-world fuel spend.

---

## 1. Authentication & Verification

### US-1.1: User Sign-Up (Driver or Business)
**As a** new driver or business owner,  
**I want to** sign up using my phone number, name, password, and role (`DRIVER` or `BUSINESS`),  
**So that** I can access the platform with the right permissions.

**Acceptance Criteria:**
- Public sign-up accepts `phone`, `name`, `password`, and `role` (`DRIVER` or `BUSINESS` only).
- Attempting to sign up as `ADMIN` returns `403 Forbidden` or `400 Bad Request`.
- Phone numbers are normalized (e.g., E.164 format) and must be unique; duplicate phone numbers return `409 Conflict`.
- Passwords must meet minimum length (e.g., 8+ characters) and are hashed with `bcrypt` before saving.
- New users start with `verification_status = PENDING`.
- On success, the server sets the JWT in an `httpOnly`, `Secure` (in production/HTTPS), `SameSite` cookie and returns the user profile (without `password_hash`).

### US-1.2: User Login & Logout
**As a** registered user,  
**I want to** log in with my phone number and password and log out when done,  
**So that** my account stays secure.

**Acceptance Criteria:**
- `POST /api/auth/login` verifies phone + password using `bcrypt.compare`.
- Login endpoint is rate-limited (e.g., max 5 failed attempts per 15 minutes per IP/phone) returning `429 Too Many Requests` when exceeded.
- Invalid credentials return a generic `401 Unauthorized` ("Invalid phone number or password") so attackers cannot enumerate accounts.
- `POST /api/auth/logout` clears the auth cookie.
- All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require valid CSRF protection suited to the deployment setup (e.g., double-submit CSRF token or custom header + `SameSite` cookie).

### US-1.3: Vehicle Registration (Driver)
**As a** driver,  
**I want to** add my vehicle details (type, registration number, max weight capacity, optional volume capacity),  
**So that** the system only matches me with loads my truck can carry.

**Acceptance Criteria:**
- Only `DRIVER` users can register/update their vehicles.
- Registration number is unique across the system (`409 Conflict` if duplicated).
- New vehicles start with `verification_status = PENDING`.
- Drivers cannot post a return trip until both their user account and at least one vehicle are `VERIFIED` by an admin.

### US-1.4: Admin Verification
**As an** admin,  
**I want to** view pending users and vehicles and approve or reject them,  
**So that** only trusted drivers, businesses, and trucks operate on the platform.

**Acceptance Criteria:**
- Only `ADMIN` users can access verification endpoints.
- Admin can list users and vehicles filtered by `PENDING`, `VERIFIED`, or `REJECTED`.
- Admin can update `verification_status` to `VERIFIED` or `REJECTED` with an optional `rejection_reason`.
- Unverified businesses cannot post loads; unverified drivers/vehicles cannot post trips or accept loads.

---

## 2. Return Trips & Loads

### US-2.1: Post a Return Trip (Driver)
**As a** verified driver with a verified vehicle,  
**I want to** post my planned return trip (origin, destination, departure window, available capacity),  
**So that** I can find paying loads along my way home.

**Acceptance Criteria:**
- Requires `DRIVER` role, `user.verification_status = VERIFIED`, and `vehicle.verification_status = VERIFIED`.
- Driver provides `vehicle_id`, `origin` (lat/lng + label), `destination` (lat/lng + label), `departure_start`, `departure_end`, and optional `available_capacity_kg` (defaults to vehicle's `max_weight_kg`).
- `departure_end` must be after `departure_start`.
- On creation, the backend calls the routing service (OSRM) to fetch the base route `LineString` and base `distance_km` and `duration_minutes`, storing them on the trip.
- Trip starts with `status = OPEN`.
- Supports an `Idempotency-Key` header so network retries do not create duplicate trips.

### US-2.2: Post a Load (Business)
**As a** verified business,  
**I want to** post a goods load (pickup, drop, weight, required vehicle type, time window, fixed offer price),  
**So that** a returning driver can pick it up.

**Acceptance Criteria:**
- Requires `BUSINESS` role and `user.verification_status = VERIFIED`.
- Business provides `title`, `pickup` (lat/lng + label), `drop` (lat/lng + label), `weight_kg`, optional `volume_cbm`, `required_vehicle_type`, `pickup_window_start`, `pickup_window_end`, and `offer_price`.
- `offer_price > 0`, `weight_kg > 0`, and `pickup_window_end > pickup_window_start`.
- Load starts with `status = OPEN`.
- Supports an `Idempotency-Key` header to prevent duplicate load creation on retry.

---

## 3. Matching, Detour & Earnings Ranking

### US-3.1: Search Ranked Loads for a Return Trip (Driver)
**As a** driver with an `OPEN` return trip,  
**I want to** view compatible `OPEN` loads ranked by estimated net earnings,  
**So that** I can pick the most profitable load on my route.

**Acceptance Criteria:**
- Only returns loads where:
  1. `load.status = OPEN`.
  2. `load.required_vehicle_type` matches the trip's vehicle type (or is `ANY` if allowed).
  3. `load.weight_kg <= trip.available_capacity_kg` (and volume fits if both are specified).
  4. Time windows overlap reasonably (load's `pickup_window_end >= trip.departure_start` and `pickup_window_start <= trip.departure_end`).
  5. **Spatial corridor:** Both `pickup` and `drop` are within `20 km` (configurable) of the trip's route `LineString` using PostGIS.
  6. **Direction order:** `pickup` projects onto the route *before* `drop` (`ST_LineLocatePoint(route, pickup) < ST_LineLocatePoint(route, drop)`).
- Optional query filters: `max_detour_km`, `min_price`, `vehicle_type`, `min_capacity_kg`, `departure_after`, `departure_before`.
- For the shortlisted loads only, the backend computes road detour via the routing service (with caching):
  - `detour_km = road_distance(origin -> pickup -> drop -> destination) - road_distance(origin -> destination)`
- Estimated net earnings are calculated as:
  - `estimated_earnings = offer_price - (detour_km * cost_per_km) - extra_tolls - (waiting_hours * waiting_cost_per_hour)`
  - (`extra_tolls` is `0` in V1; `cost_per_km` and `waiting_cost_per_hour` come from configurable defaults).
- Results are sorted by `estimated_earnings DESC` and include the full breakdown (`offer_price`, `detour_km`, `fuel_cost`, `waiting_cost`, `extra_tolls`, `estimated_earnings`) clearly marked as an estimate.

---

## 4. Booking, Status Lifecycle & Delivery OTP

### US-4.1: Accept a Load (Driver)
**As a** driver,  
**I want to** accept a compatible load for my open return trip,  
**So that** the load is reserved exclusively for me.

**Acceptance Criteria:**
- Requires `DRIVER` role; driver must own the `trip_id`.
- Executed inside a single PostgreSQL database transaction (`BEGIN ... COMMIT`):
  - Locks both the `return_trip` row and the `load` row (`SELECT ... FOR UPDATE`).
  - Verifies `trip.status = OPEN` and `load.status = OPEN` and capacity/vehicle type match.
  - Verifies the driver has no other active booking on that trip (1 active load per trip in V1).
  - Creates a `booking` row with `status = CONFIRMED` and snapshots the `offer_price` and `estimated_earnings` breakdown.
  - Updates `trip.status = BOOKED` and `load.status = BOOKED`.
- Concurrent requests trying to book the same load or trip receive `409 Conflict` (never double-booked).
- Supports `Idempotency-Key` header so retrying the same accept request returns the existing booking safely.

### US-4.2: Cancel a Booking Before Pickup
**As a** driver or business,  
**I want to** cancel a `CONFIRMED` booking before pickup happens,  
**So that** both the trip and load become available again.

**Acceptance Criteria:**
- Allowed only when `booking.status = CONFIRMED` (before `PICKED_UP`).
- Inside a single transaction:
  - Marks `booking.status = CANCELLED`, sets `cancelled_by` and `cancellation_reason`.
  - Reopens `return_trip.status = OPEN` and `load.status = OPEN`.
- Attempting to cancel after `PICKED_UP` returns `409 Conflict`.

### US-4.3: Update Trip Progress (Driver)
**As a** driver,  
**I want to** update the booking status as I drive to pickup, pick up the goods, and arrive at drop-off,  
**So that** the business can track the shipment.

**Acceptance Criteria:**
- Valid driver transitions:
  - `CONFIRMED` -> `EN_ROUTE_TO_PICKUP`
  - `EN_ROUTE_TO_PICKUP` -> `PICKED_UP`
  - `PICKED_UP` -> `IN_TRANSIT` (optional) or directly ready for `DELIVERED` via OTP
- Invalid transitions (e.g., skipping `PICKED_UP` or going backward) return `409 Conflict`.
- Every booking creation, status update, cancellation, and OTP delivery confirmation writes an immutable row to `status_events` (`from_status`, `to_status`, `actor_id`, `created_at`) in the same database transaction so the business, driver, and admin can see the full timeline.

### US-4.4: Generate & Verify Delivery OTP (Business + Driver)
**As a** business,  
**I want to** generate a 6-digit delivery OTP after pickup and share it with the receiver,  
**So that** the driver can only mark the load `DELIVERED` when the receiver confirms receipt.

**Acceptance Criteria:**
- **Generate (`BUSINESS` only):**
  - Allowed only when `booking.status` is `PICKED_UP` or `IN_TRANSIT`.
  - Generates a random 6-digit code, stores **only its hash** (`bcrypt` or `sha256` with salt), sets `otp_expires_at = now() + 10 minutes`, and resets `otp_attempts = 0`.
  - Returns the plaintext 6-digit OTP **once** in the response to the business so they can share it with the receiver.
  - Business can regenerate a new OTP, which invalidates the previous one.
- **Verify (`DRIVER` only):**
  - Driver submits the 6-digit code via `POST /api/bookings/:id/verify-otp`.
  - Rejects if no OTP was generated (`400`), if expired (`410 Gone` or `400`), or if `otp_attempts >= 5` (`429 Too Many Requests` / `400`, requiring business to regenerate).
  - Increments `otp_attempts` on each wrong attempt.
  - On match: marks `booking.status = DELIVERED`, `load.status = DELIVERED`, `return_trip.status = COMPLETED`, and clears OTP fields.

---

## 5. Disputes (Business, Driver, Admin)

### US-5.1: Raise & Resolve a Dispute
**As a** business or driver,  
**I want to** raise a dispute on a booking if something goes wrong (e.g., damaged goods, no-show),  
**So that** an admin can review and resolve it.

**Acceptance Criteria:**
- Only the `DRIVER` or `BUSINESS` involved in the booking can open a dispute (`reason`, `description`).
- Only one open dispute per booking at a time (`409 Conflict` if already open).
- `ADMIN` can list all disputes, view booking details, and update status to `UNDER_REVIEW` or `RESOLVED` (with `resolution_notes`).
