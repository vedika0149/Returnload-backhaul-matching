# ReturnLoad — Project Folder Structure

A simple, clean monorepo layout with **one Express backend (`backend/`)** and **one React + Vite frontend (`frontend/`)**, both in **TypeScript**. No microservices.

---

## Major Design Choices (Plain Language)

- **One modular backend (`backend/`):** Keeping everything in a single Express app organized by feature/layer makes local development, database transactions, and deployment straightforward for a student project.
- **Routing behind one module (`backend/src/services/routing/`):** Putting OSRM behind a `RoutingProvider` interface lets us swap OSRM for Google Maps or Mapbox later without touching matching logic, and lets automated tests run offline using `fakeRoutingProvider.ts`.
- **Shared types or clear API contracts:** Keeping request/response types clean in `frontend/src/types/` and `backend/src/types/` avoids runtime mismatches.
- **Feature-grouped frontend (`frontend/src/pages/`):** Separate folders for `driver/`, `business/`, and `admin/` keep role-specific UI screens easy to navigate and maintain.

---

## Root Layout

```text
ReturnLoad/
├── docs/                      # Planning documents (requirements, db, api, structure, roadmap)
├── frontend/                  # React + Vite + TypeScript frontend
├── backend/                   # Node.js + Express + TypeScript backend
├── docker-compose.yml         # Local PostgreSQL + PostGIS container
└── README.md                  # Setup and run instructions
```

---

## Backend (`backend/`)

```text
backend/
├── package.json
├── tsconfig.json
├── .env.example               # PORT, DATABASE_URL, JWT_SECRET, OSRM_BASE_URL, COST_PER_KM, etc.
├── migrations/                # Plain SQL migrations (PostGIS extension, tables, indexes)
│   ├── 001_init_schema.sql
│   └── ...
├── scripts/
│   └── seedAdmin.ts           # Creates initial ADMIN user (never via public signup)
├── src/
│   ├── index.ts               # App bootstrap & server listen
│   ├── app.ts                 # Express setup (cors, cookie-parser, helmet, routes, errorHandler)
│   ├── config/
│   │   └── env.ts             # Validated environment variables & pricing defaults
│   ├── db/
│   │   └── pool.ts            # pg Pool + transaction helper (withTransaction)
│   ├── middleware/
│   │   ├── auth.ts            # Reads httpOnly JWT cookie, attaches req.user
│   │   ├── requireRole.ts     # Role guard ('DRIVER' | 'BUSINESS' | 'ADMIN')
│   │   ├── requireVerified.ts # Blocks unverified drivers/businesses from posting/booking
│   │   ├── csrf.ts            # Double-submit CSRF cookie/header verification
│   │   ├── rateLimit.ts       # Login rate limiter
│   │   ├── idempotency.ts     # Idempotency-Key check & response replay
│   │   └── errorHandler.ts    # Maps domain/DB errors to clean JSON responses
│   ├── services/
│   │   ├── routing/
│   │   │   ├── routingProvider.ts      # Interface: getRoute(waypoints) -> { distanceKm, durationMin, geometry }
│   │   │   ├── osrmRoutingProvider.ts  # Real OSRM HTTP implementation + route_cache lookup/save
│   │   │   └── fakeRoutingProvider.ts  # Deterministic offline provider for tests
│   │   ├── pricingService.ts  # Calculates detour fuel, waiting cost, and estimated_earnings
│   │   ├── matchingService.ts # PostGIS corridor query + pickup-before-drop + OSRM detour ranking
│   │   ├── bookingService.ts  # Atomic transaction booking, cancel, status transitions, OTP
│   │   ├── authService.ts     # Signup, login (bcrypt), JWT signing
│   │   └── adminService.ts    # User/vehicle verification & dispute resolution
│   ├── routes/
│   │   ├── authRoutes.ts
│   │   ├── vehicleRoutes.ts
│   │   ├── tripRoutes.ts
│   │   ├── loadRoutes.ts
│   │   ├── bookingRoutes.ts
│   │   └── adminRoutes.ts
│   ├── validators/            # Zod schemas for every request body & query
│   └── types/                 # Shared TypeScript interfaces
└── tests/
    ├── unit/                  # Pricing, OTP, state-transition unit tests
    └── integration/           # API + PostgreSQL/PostGIS tests (using fakeRoutingProvider)
```

---

## Frontend (`frontend/`)

```text
frontend/
├── package.json
├── tsconfig.json
├── vite.config.ts             # Dev proxy (/api -> http://localhost:4000) so cookies work seamlessly
├── index.html
└── src/
    ├── main.tsx
    ├── App.tsx                # Router + AuthProvider
    ├── api/
    │   ├── client.ts          # Fetch wrapper (credentials: 'include', auto X-CSRF-Token, Idempotency-Key)
    │   ├── authApi.ts
    │   ├── vehicleApi.ts
    │   ├── tripApi.ts
    │   ├── loadApi.ts
    │   ├── bookingApi.ts
    │   └── adminApi.ts
    ├── context/
    │   └── AuthContext.tsx    # Current user, login/logout, role helpers
    ├── components/
    │   ├── ProtectedRoute.tsx # Redirects unauthenticated or wrong-role users
    │   ├── StatusBadge.tsx    # Booking/verification status badges
    │   ├── MapPicker.tsx      # Coordinate/location picker (e.g., Leaflet + OpenStreetMap)
    │   └── EarningsBreakdown.tsx # Shows offer price, detour cost, waiting cost & "Estimate" label
    ├── pages/
    │   ├── auth/
    │   │   ├── LoginPage.tsx
    │   │   └── SignupPage.tsx
    │   ├── driver/
    │   │   ├── DriverDashboard.tsx
    │   │   ├── VehiclesPage.tsx
    │   │   ├── PostTripPage.tsx
    │   │   └── TripMatchesPage.tsx
    │   ├── business/
    │   │   ├── BusinessDashboard.tsx
    │   │   └── PostLoadPage.tsx
    │   ├── shared/
    │   │   └── BookingDetailPage.tsx # Status updates, cancel, OTP generate/verify, disputes
    │   └── admin/
    │       ├── AdminVerificationPage.tsx
    │       └── AdminDisputesPage.tsx
    └── types/
        └── api.ts             # TypeScript types matching API responses
```
