# ReturnLoad — Phased Implementation Roadmap

Each phase is small and ends with something concrete you can run and test before moving on.

---

## Phase 1: Project Setup, PostgreSQL + PostGIS & Migrations
**Goal:** Get the skeleton running and verify PostGIS spatial queries work.
- Initialize `backend/` (Node + Express + TypeScript) and `frontend/` (React + Vite + TypeScript).
- Add `docker-compose.yml` for PostgreSQL + PostGIS.
- Write `001_init_schema.sql` with all tables (including `status_events`), constraints, partial unique indexes, and GIST spatial indexes.
- Add `GET /api/health` that runs `SELECT PostGIS_Version()`.
- **How to Test:** Start Docker, run migrations, start backend, and hit `GET /api/health` in browser/Postman to confirm `200 OK` and PostGIS version.

---

## Phase 2: Authentication, Cookie JWT, CSRF & Admin Seed
**Goal:** Secure user accounts and role-based access control.
- Implement `scripts/seedAdmin.ts` to create the initial `ADMIN` user.
- Implement `GET /api/auth/csrf`, `POST /api/auth/signup` (`DRIVER`/`BUSINESS` only, `bcrypt`), `POST /api/auth/login` (with rate limiter + `httpOnly` cookie), `POST /api/auth/logout`, and `GET /api/auth/me`.
- Build `auth`, `requireRole`, and `csrf` middleware.
- Build `LoginPage.tsx` and `SignupPage.tsx` on the frontend.
- **How to Test:** Sign up as Driver and Business in the UI, try signing up as `ADMIN` (must fail), hit login 6 times with wrong password (must return `429`), and verify `access_token` is `httpOnly` in browser DevTools.

---

## Phase 3: Vehicles, Admin Verification & Return Trips (OSRM)
**Goal:** Drivers can register trucks, admins can verify users/trucks, and drivers can post trips with real routes.
- Implement `POST /api/vehicles` and `GET /api/vehicles/mine`.
- Implement Admin endpoints (`GET/PATCH /api/admin/users`, `GET/PATCH /api/admin/vehicles`).
- Build the `RoutingProvider` interface, `osrmRoutingProvider.ts` (with `route_cache`), and `fakeRoutingProvider.ts`.
- Implement `POST /api/trips` (calls routing provider, stores `LineString` in PostGIS) and `GET /api/trips/mine`.
- Build Driver `VehiclesPage`, `PostTripPage`, and `AdminVerificationPage`.
- **How to Test:** Register a vehicle as Driver -> try posting a trip (must be blocked `403` because unverified) -> log in as seeded Admin and verify Driver + Vehicle -> post a trip and inspect the saved `LineString` and `base_distance_km` in Postgres.

---

## Phase 4: Loads, PostGIS Corridor Search, Detour & Earnings Ranking
**Goal:** Businesses can post loads and drivers see ranked matches with earnings breakdowns.
- Implement `POST /api/loads`, `GET /api/loads/mine`, and `DELETE /api/loads/:loadId`.
- Implement `matchingService.ts`:
  - PostGIS filter: `ST_DWithin` within 20 km + `ST_LineLocatePoint(route, pickup) < ST_LineLocatePoint(route, drop)` + capacity + vehicle type + time window.
  - OSRM detour distance for shortlisted loads only + `pricingService.ts` earnings formula.
- Implement `GET /api/trips/:tripId/matches` with query filters (`maxDetourKm`, `minPrice`, etc.).
- Build `PostLoadPage.tsx` and `TripMatchesPage.tsx` (with `EarningsBreakdown.tsx` showing the estimate).
- **How to Test:** Post 3 loads as verified Business: one on-route, one in the reverse direction, and one 50 km off-route. Open `TripMatchesPage` as Driver and verify only the on-route load appears with the detour and net earnings breakdown.

---

## Phase 5: Atomic Booking, Status Lifecycle & Delivery OTP
**Goal:** End-to-end booking without double-booking, status tracking, and OTP delivery confirmation.
- Implement `idempotency.ts` middleware.
- Implement `POST /api/bookings` using a Postgres transaction with `SELECT ... FOR UPDATE` and insert the initial `CONFIRMED` row into `status_events`.
- Implement `PATCH /api/bookings/:bookingId/status`, `POST /api/bookings/:bookingId/cancel`, `POST /api/bookings/:bookingId/otp`, and `POST /api/bookings/:bookingId/verify-otp` (each recording a `status_events` row in the same transaction).
- Build `BookingDetailPage.tsx` for both Driver and Business.
- **How to Test:**
  1. Write an integration test firing two concurrent `POST /api/bookings` requests for the same load — verify one gets `201` and one gets `409`.
  2. Walk through `CONFIRMED` -> `EN_ROUTE_TO_PICKUP` -> `PICKED_UP` -> Business generates 6-digit OTP -> Driver enters wrong OTP 5 times (blocked on 5th) -> Business regenerates OTP -> Driver enters correct OTP -> Booking becomes `DELIVERED`.

---

## Phase 6: Disputes, Automated Tests & Polish
**Goal:** Handle disputes, tighten edge cases, and make the project resume-ready.
- Implement `POST /api/bookings/:bookingId/disputes` and Admin dispute endpoints (`GET/PATCH /api/admin/disputes`).
- Build `AdminDisputesPage.tsx` and dispute form in `BookingDetailPage.tsx`.
- Run full unit + integration test suite (using `fakeRoutingProvider` for fast offline CI).
- Add clear `README.md` with architecture diagram, setup steps, and sample demo credentials.
- **How to Test:** Raise a dispute on a booking as Business, resolve it as Admin, and run `npm test` in `backend/` with all tests passing.
