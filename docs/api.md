# ReturnLoad — REST API Specification

Base URL: `/api`  
Content-Type: `application/json`

---

## Authentication, Cookies & CSRF

- **Auth Cookie:** `access_token` (`httpOnly: true`, `Secure: true` in production, `SameSite: Lax` or `None` if cross-origin).
- **CSRF Protection:** `GET /api/auth/csrf` sets a non-httpOnly `csrf_token` cookie and returns `{ csrfToken }`. All mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send `X-CSRF-Token: <token>` matching the cookie (double-submit cookie pattern).
- **Idempotency:** `POST /api/trips`, `POST /api/loads`, and `POST /api/bookings` accept an `Idempotency-Key` header to safely replay responses on network retries. If the same key is reused with a different body, the server returns `422 Unprocessable Entity`.

---

## Standard Error Format

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "This load has already been booked."
  }
}
```

Common HTTP Statuses:
- `400` Validation error / malformed input
- `401` Not authenticated or invalid credentials
- `403` Wrong role, unverified account, or invalid CSRF token
- `404` Resource not found
- `409` Conflict (double booking, invalid state transition, duplicate phone/registration)
- `422` Idempotency key mismatch
- `429` Rate limit exceeded or max OTP attempts reached

---

## 1. Auth & Profile

### `GET /api/auth/csrf`
- **Role:** Public
- **Response (`200`):** `{ "csrfToken": "..." }`

### `POST /api/auth/signup`
- **Role:** Public (`DRIVER` or `BUSINESS` only; `ADMIN` rejected)
- **Request:**
```json
{
  "phone": "+919876543210",
  "name": "Ramesh Kumar",
  "password": "StrongPassword123",
  "role": "DRIVER"
}
```
- **Response (`201`):** Sets `access_token` cookie; returns `{ "user": { "id", "phone", "name", "role", "verificationStatus" } }`
- **Errors:** `400` invalid fields, `403` if `role === "ADMIN"`, `409` phone already registered.

### `POST /api/auth/login`
- **Role:** Public (Rate-limited: e.g., 5 attempts / 15 min)
- **Request:** `{ "phone": "+919876543210", "password": "StrongPassword123" }`
- **Response (`200`):** Sets `access_token` cookie; returns `{ "user": { ... } }`
- **Errors:** `401` invalid credentials, `429` rate limit exceeded.

### `POST /api/auth/logout`
- **Role:** Authenticated (`DRIVER`, `BUSINESS`, `ADMIN`)
- **Response (`200`):** Clears `access_token` cookie; returns `{ "message": "Logged out" }`.

### `GET /api/auth/me`
- **Role:** Authenticated
- **Response (`200`):** `{ "user": { "id", "phone", "name", "role", "verificationStatus", "rejectionReason" } }`
- **Errors:** `401` if unauthenticated.

---

## 2. Vehicles (Driver)

### `POST /api/vehicles`
- **Role:** `DRIVER`
- **Request:**
```json
{
  "vehicleType": "LCV",
  "registrationNumber": "MH12AB1234",
  "maxWeightKg": 2500,
  "maxVolumeCbm": 12.5
}
```
- **Response (`201`):** `{ "vehicle": { ... } }`
- **Errors:** `400` invalid input, `403` not a driver, `409` registration number exists.

### `GET /api/vehicles/mine`
- **Role:** `DRIVER`
- **Response (`200`):** `{ "vehicles": [ ... ] }`

---

## 3. Return Trips & Matching (Driver)

### `POST /api/trips`
- **Role:** `DRIVER` (must be `VERIFIED` and own a `VERIFIED` vehicle)
- **Headers:** `Idempotency-Key` (recommended)
- **Request:**
```json
{
  "vehicleId": "uuid",
  "originLabel": "Pune, MH",
  "originLat": 18.5204,
  "originLng": 73.8567,
  "destinationLabel": "Mumbai, MH",
  "destinationLat": 19.0760,
  "destinationLng": 72.8777,
  "departureStart": "2027-01-02T08:00:00Z",
  "departureEnd": "2027-01-02T14:00:00Z",
  "availableCapacityKg": 2000
}
```
- **Response (`201`):** `{ "trip": { "id", "status": "OPEN", "baseDistanceKm", "baseDurationMin", ... } }`
- **Errors:** `400` invalid coordinates/dates, `403` user or vehicle not verified, `404` vehicle not found, `502` routing service unavailable.

### `GET /api/trips/mine`
- **Role:** `DRIVER`
- **Query:** `?status=OPEN|BOOKED|COMPLETED|CANCELLED`
- **Response (`200`):** `{ "trips": [ ... ] }`

### `GET /api/trips/:tripId/matches`
- **Role:** `DRIVER` (owner of `tripId`)
- **Query Filters (all optional):**
  - `maxDetourKm` (number)
  - `minPrice` (number)
  - `minCapacityKg` (number)
  - `vehicleType` (string)
  - `departureAfter` (ISO date)
  - `departureBefore` (ISO date)
- **Response (`200`):**
```json
{
  "tripId": "uuid",
  "isEstimate": true,
  "matches": [
    {
      "load": {
        "id": "uuid",
        "title": "Auto spare parts",
        "pickupLabel": "Lonavala, MH",
        "dropLabel": "Panvel, MH",
        "weightKg": 800,
        "requiredVehicleType": "LCV",
        "pickupWindowStart": "...",
        "pickupWindowEnd": "..."
      },
      "pricingBreakdown": {
        "offerPrice": 4500,
        "detourKm": 14.2,
        "fuelCost": 284,
        "waitingHours": 0.5,
        "waitingCost": 100,
        "extraTolls": 0,
        "estimatedEarnings": 4116,
        "isEstimate": true
      }
    }
  ]
}
```
- **Errors:** `403` not owner, `404` trip not found, `409` trip is not `OPEN`.

---

## 4. Loads (Business)

### `POST /api/loads`
- **Role:** `BUSINESS` (must be `VERIFIED`)
- **Headers:** `Idempotency-Key` (recommended)
- **Request:**
```json
{
  "title": "20 crates of packaged food",
  "pickupLabel": "Lonavala, MH",
  "pickupLat": 18.7557,
  "pickupLng": 73.4091,
  "dropLabel": "Panvel, MH",
  "dropLat": 18.9894,
  "dropLng": 73.1175,
  "weightKg": 800,
  "volumeCbm": 4.0,
  "requiredVehicleType": "LCV",
  "offerPrice": 4500,
  "pickupWindowStart": "2027-01-02T09:00:00Z",
  "pickupWindowEnd": "2027-01-02T13:00:00Z"
}
```
- **Response (`201`):** `{ "load": { ... } }`
- **Errors:** `400` validation error, `403` unverified business.

### `GET /api/loads/mine`
- **Role:** `BUSINESS`
- **Query:** `?status=OPEN|BOOKED|DELIVERED|CANCELLED`
- **Response (`200`):** `{ "loads": [ ... ] }`

### `DELETE /api/loads/:loadId`
- **Role:** `BUSINESS` (owner of `loadId`)
- **Behavior:** Cancels an `OPEN` load (`status = CANCELLED`).
- **Response (`200`):** `{ "load": { "id", "status": "CANCELLED" } }`
- **Errors:** `403` not owner, `404` not found, `409` load is already `BOOKED` or `DELIVERED`.

---

## 5. Bookings & Delivery OTP

### `POST /api/bookings`
- **Role:** `DRIVER` (owner of `tripId`, `VERIFIED`)
- **Headers:** `Idempotency-Key` (recommended)
- **Request:** `{ "tripId": "uuid", "loadId": "uuid" }`
- **Behavior:** Atomic transaction locking both `return_trips` and `loads` (`FOR UPDATE`).
- **Response (`201`):** `{ "booking": { "id", "status": "CONFIRMED", "offerPrice", "estimatedEarnings", ... } }`
- **Errors:** `403` not trip owner / unverified, `404` trip or load not found, `409` trip or load already booked / incompatible capacity or vehicle type.

### `GET /api/bookings/mine`
- **Role:** `DRIVER`, `BUSINESS`
- **Response (`200`):** `{ "bookings": [ ... ] }`

### `GET /api/bookings/:bookingId`
- **Role:** `DRIVER` (booking driver), `BUSINESS` (booking business), `ADMIN`
- **Response (`200`):** `{ "booking": { ... }, "trip": { ... }, "load": { ... }, "statusEvents": [ ... ], "disputes": [ ... ] }`
- **Errors:** `403` unauthorized, `404` not found.

### `PATCH /api/bookings/:bookingId/status`
- **Role:** `DRIVER` (booking driver)
- **Request:** `{ "status": "EN_ROUTE_TO_PICKUP" | "PICKED_UP" | "IN_TRANSIT" }`
- **Response (`200`):** `{ "booking": { "id", "status", "pickedUpAt" } }`
- **Errors:** `400` invalid status, `403` not driver, `409` invalid transition (note: `DELIVERED` can only be set via OTP verification).

### `POST /api/bookings/:bookingId/cancel`
- **Role:** `DRIVER` or `BUSINESS` (involved in booking)
- **Request:** `{ "reason": "Truck breakdown before pickup" }`
- **Behavior:** Allowed only when `status === "CONFIRMED"`. Reopens both trip and load in one transaction.
- **Response (`200`):** `{ "booking": { "id", "status": "CANCELLED" } }`
- **Errors:** `403` not involved, `409` already picked up or already cancelled/delivered.

### `POST /api/bookings/:bookingId/otp`
- **Role:** `BUSINESS` (booking owner)
- **Behavior:** Generates/regenerates a 6-digit OTP when `status` is `PICKED_UP` or `IN_TRANSIT`. Stores hash, sets 10-min expiry, resets attempts to `0`.
- **Response (`200`):**
```json
{
  "otp": "482910",
  "expiresAt": "2027-01-02T12:40:00Z",
  "maxAttempts": 5
}
```
- **Errors:** `403` not business owner, `409` booking not yet `PICKED_UP`.

### `POST /api/bookings/:bookingId/verify-otp`
- **Role:** `DRIVER` (booking driver)
- **Request:** `{ "otp": "482910" }`
- **Behavior:** Verifies hash, expiry, and `otp_attempts < 5`. On success, marks booking `DELIVERED`, load `DELIVERED`, and trip `COMPLETED`.
- **Response (`200`):** `{ "booking": { "id", "status": "DELIVERED", "deliveredAt": "..." } }`
- **Errors:** `400` no OTP generated or invalid code (returns remaining attempts), `410` OTP expired, `429` max 5 attempts exceeded (business must regenerate).

---

## 6. Disputes

### `POST /api/bookings/:bookingId/disputes`
- **Role:** `DRIVER` or `BUSINESS` (involved in booking)
- **Request:** `{ "reason": "DAMAGED_GOODS", "description": "Two crates were crushed on arrival." }`
- **Response (`201`):** `{ "dispute": { ... } }`
- **Errors:** `403` not involved, `409` open dispute already exists for this booking.

---

## 7. Admin

### `GET /api/admin/users?status=PENDING`
- **Role:** `ADMIN`
- **Response (`200`):** `{ "users": [ ... ] }`

### `PATCH /api/admin/users/:userId/verify`
- **Role:** `ADMIN`
- **Request:** `{ "status": "VERIFIED" | "REJECTED", "rejectionReason": "Optional note" }`
- **Response (`200`):** `{ "user": { ... } }`

### `GET /api/admin/vehicles?status=PENDING`
- **Role:** `ADMIN`
- **Response (`200`):** `{ "vehicles": [ ... ] }`

### `PATCH /api/admin/vehicles/:vehicleId/verify`
- **Role:** `ADMIN`
- **Request:** `{ "status": "VERIFIED" | "REJECTED", "rejectionReason": "Optional note" }`
- **Response (`200`):** `{ "vehicle": { ... } }`

### `GET /api/admin/disputes?status=OPEN`
- **Role:** `ADMIN`
- **Response (`200`):** `{ "disputes": [ ... ] }`

### `PATCH /api/admin/disputes/:disputeId`
- **Role:** `ADMIN`
- **Request:** `{ "status": "UNDER_REVIEW" | "RESOLVED", "resolutionNotes": "Refunded off-platform." }`
- **Response (`200`):** `{ "dispute": { ... } }`
