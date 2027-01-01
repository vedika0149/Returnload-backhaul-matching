 <div align="center">

# 🚚 ReturnLoad

### The journey back shouldn't be empty.

**A smarter way to connect returning trucks with available cargo.**

Helping small truck owners discover compatible return loads, reduce unnecessary travel, and make better use of their vehicles.

<br/>

![Project Status](https://img.shields.io/badge/Project-In%20Development-c58b43?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square)
![React](https://img.shields.io/badge/Frontend-React-61DAFB?style=flat-square)
![Node.js](https://img.shields.io/badge/Backend-Node.js-339933?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=flat-square)

[The Idea](#the-idea) · [Platform](#the-platform) · [Matching Intelligence](#matching-intelligence) · [Engineering](#under-the-hood) · [Development](#development-journey)

</div>

---

## The Idea

A truck delivers its goods. The destination is reached. The return journey begins.

But what if there is no cargo waiting for the way back?

For many small truck owners, this is a common problem. Finding another transportation opportunity that matches the truck's route, capacity, and availability is not always easy.

An empty return means:

- Fuel consumed without generating additional transportation revenue.
- Unused vehicle capacity.
- Additional operating costs.
- Lost earning opportunities for truck owners.

**ReturnLoad is built around one question: Can we find something worth carrying before the truck returns empty?**

The platform brings truck owners and businesses together through a route-based load matching system.

## The Concept

<details>
<summary><strong>See a simple example</strong></summary>

A truck travels from City A to City B to deliver goods.

Before it completes the outward journey, its owner publishes the expected return route.

Meanwhile, a business needs to transport goods from a location near City B to another location along the way back to City A.

ReturnLoad evaluates whether the load is suitable and presents it to the driver.

Instead of returning with unused capacity, the truck gets an opportunity to earn from the return journey.

</details>

## The Platform

ReturnLoad connects two primary participants, supported by an administrative system.

### 🚛 Truck owners and drivers

The people who need better utilisation of their available vehicles.

- Register and manage vehicle details.
- Publish upcoming return trips.
- View compatible loads along their route.
- Compare estimated net earnings.
- Accept or cancel bookings.
- Update pickup and delivery status.

### 📦 Businesses and shippers

The people who need transportation for their goods.

- Create and manage load listings.
- Specify cargo weight and volume.
- Define pickup and delivery locations.
- Set pickup time windows and transportation prices.
- Track booking progress.
- Confirm delivery using OTP verification.

### 🛡️ Administration

The platform's trust and operational management layer.

- Verify users and vehicles.
- Review reported disputes.
- Resolve booking-related issues.
- Manage verification records.

## A Journey Through ReturnLoad

The platform follows a straightforward workflow:

```mermaid
flowchart TD
    A[Truck Owner] --> B[Publish Return Trip]
    C[Business] --> D[Publish Cargo Requirement]
    B --> E[ReturnLoad Matching]
    D --> E
    E --> F[Find Loads Along Return Route]
    F --> G[Check Vehicle Compatibility]
    G --> H[Calculate Estimated Earnings]
    H --> I[Display Ranked Opportunities]
    I --> J[Driver Accepts Load]
    J --> K[Booking Confirmed]
    K --> L[Pickup]
    L --> M[Delivery and OTP Verification]
```

The important part is that matching happens before the truck becomes free, allowing the driver to explore return opportunities in advance.

## Matching Intelligence

A nearby load isn't automatically a good load.

It might require an unsuitable vehicle, exceed available capacity, involve a significant detour, or offer poor earnings after additional expenses.

ReturnLoad's matching engine evaluates these factors before presenting opportunities.

### How matching happens

**01. Route discovery**

PostGIS identifies available loads with pickup and delivery locations near the truck's return corridor.

**02. Feasibility checks**

Loads are rejected when they violate essential transportation constraints.

| Check | Condition |
|---|---|
| Vehicle | Compatible body type |
| Weight | Within available capacity |
| Volume | Within available cargo space |
| Temperature | Compatible with cargo requirements |
| Timing | Pickup within the available window |
| Detour | Within maximum permitted detour |
| Availability | Load is open |

**03. Earnings estimation**

Remaining loads are ranked according to estimated net earnings.

\[
E = P - (D \times C) - T - (W \times R)
\]

Where:

- \(E\) = Estimated net earnings
- \(P\) = Load payment
- \(D\) = Additional kilometres
- \(C\) = Cost per kilometre
- \(T\) = Additional toll expenses
- \(W\) = Waiting hours
- \(R\) = Waiting cost per hour

**04. Ranked recommendations**

The driver receives a list of suitable opportunities with an earnings breakdown.

The objective is to prioritise economically worthwhile loads, not just geographically close ones.

## Under the Hood

ReturnLoad uses a modular backend architecture to keep the system organised and maintainable.

### System overview

```mermaid
flowchart TB
    subgraph USERS["Application Users"]
        DRIVER[Truck Owner]
        SHIPPER[Business]
        ADMIN[Administrator]
    end

    subgraph APP["ReturnLoad Backend"]
        AUTH[Authentication]
        TRIPS[Trip Management]
        LOADS[Load Management]
        MATCH[Matching Engine]
        BOOKINGS[Booking Management]
        VERIFY[Verification & Disputes]
    end

    subgraph STORAGE["Data Infrastructure"]
        PG[(PostgreSQL)]
        GIS[(PostGIS Spatial Data)]
    end

    subgraph ASYNC["Background Processing"]
        WORKER[Background Worker]
        ALERTS[Notifications]
    end

    DRIVER --> AUTH
    SHIPPER --> AUTH
    ADMIN --> AUTH

    AUTH --> TRIPS
    AUTH --> LOADS
    AUTH --> VERIFY

    TRIPS --> MATCH
    LOADS --> MATCH
    MATCH --> BOOKINGS

    TRIPS --> PG
    LOADS --> PG
    BOOKINGS --> PG
    MATCH --> GIS

    BOOKINGS --> WORKER
    WORKER --> ALERTS
```

### Technology choices

| Component | Technology |
|---|---|
| User Interface | React.js |
| Language | TypeScript |
| Backend | Node.js |
| API Communication | REST API |
| Database | PostgreSQL |
| Geospatial Queries | PostGIS |
| Background Tasks | Worker |
| Containerisation | Docker |
| Automation | GitHub Actions |

### Why a modular monolith?

The initial release focuses on a single transportation route.

A modular monolith provides clear separation between authentication, trips, loads, matching, and bookings without introducing the deployment and maintenance overhead of multiple microservices.

A separate background worker handles tasks that should not block normal API requests.

## Data Organisation

The initial database design revolves around seven main entities.

| Entity | Responsibility |
|---|---|
| `users` | Account, role, phone and verification information |
| `vehicles` | Vehicle type, capacity and ownership |
| `trips` | Return routes, availability and free capacity |
| `loads` | Cargo requirements, locations, pricing and status |
| `bookings` | Accepted load and trip associations |
| `status_events` | Booking activity and update history |
| `disputes` | Dispute reports and resolutions |

### Core relationships

```mermaid
erDiagram
    USERS ||--o{ VEHICLES : owns
    VEHICLES ||--o{ TRIPS : operates
    USERS ||--o{ LOADS : posts
    TRIPS ||--o{ BOOKINGS : has
    LOADS ||--o| BOOKINGS : receives
    BOOKINGS ||--o{ STATUS_EVENTS : records
    BOOKINGS ||--o{ DISPUTES : generates
```

PostGIS spatial data supports route and location-based matching.

## Booking Integrity

A matching opportunity is only useful if the booking system can reserve it reliably.

ReturnLoad follows a controlled booking lifecycle:

```text
OPEN
  |
  v
BOOKED
  |
  v
PICKED_UP
  |
  v
DELIVERED
```

Cancellation before pickup can reopen a load.

### Engineering safeguards

| Mechanism | Purpose |
|---|---|
| Database transactions | Prevent conflicting booking operations |
| Conditional status updates | Ensure only open loads can be accepted |
| Capacity checks | Prevent overbooking of vehicle capacity |
| Unique event IDs | Ignore repeated offline updates |
| OTP hash storage | Avoid storing delivery OTPs in plain text |
| Status history | Preserve booking activity records |

**Important engineering goal:** When 500 simultaneous requests attempt to accept the same available load, exactly one should successfully create the booking.

## Reliability in Real-World Conditions

Transportation does not always happen with perfect internet connectivity.

The platform therefore plans to support:

- SMS alerts for important updates.
- Local language support.
- Offline status updates.
- Synchronisation when connectivity returns.
- Duplicate-event prevention.
- Retried background notifications.

Location collection is intended only during active trips and with user consent.

## Development Journey

The project is organised into seven development phases.

| Phase | Focus | Planned Duration |
|---|---|---|
| 01 | Discovery and Design | Week 1 |
| 02 | Foundation and Authentication | Week 2 |
| 03 | Trips, Loads and Verification | Week 3 |
| 04 | Geospatial Matching Engine | Weeks 4–5 |
| 05 | Booking and Tracking | Weeks 6–7 |
| 06 | Reliability and Reach | Weeks 8–9 |
| 07 | Testing and Pilot | Week 10 |

### Progress tracker

- [ ] Define initial route and validate the problem with transporters.
- [ ] Set up frontend and backend applications.
- [ ] Configure PostgreSQL and PostGIS.
- [ ] Implement authentication and role management.
- [ ] Develop trip and load management.
- [ ] Build the route-based matching engine.
- [ ] Implement earnings-based ranking.
- [ ] Develop booking and tracking workflows.
- [ ] Add notifications and offline synchronisation.
- [ ] Perform testing and deploy a pilot.

## Measuring Success

The project will be evaluated against a simple nearest-load matching baseline using the same simulated transportation data.

| Metric | What it measures |
|---|---|
| Empty kilometres | Distance travelled without cargo |
| Estimated earnings | Financial value of matched return trips |
| Matching latency | Time taken to find and rank suitable loads |
| Compatibility accuracy | Whether unsuitable loads are rejected |
| Booking consistency | Correctness under simultaneous requests |

The aim is to demonstrate measurable improvements rather than make unsupported claims about fuel savings or earnings.

## What's Next?

The first release focuses on reliable route-based matching and booking.

Potential future improvements include:

- Voice-based trip and cargo posting.
- Intelligent two-leg trip suggestions.
- Part-load matching.
- Online payment integration.
- Demand and logistics analytics.
- Fraud detection and improved verification.

## Scope & Limitations

ReturnLoad initially targets one busy transportation route.

Its effectiveness depends on the actual availability of return cargo, participating drivers, and compatible transportation requirements.

The system can improve the discovery and utilisation of available loads, but cannot guarantee that every truck will find a return booking.

## Getting Involved

ReturnLoad is currently under development.

The repository will evolve as the platform's frontend, backend, matching engine, and booking infrastructure are implemented.

Contributions and constructive feedback are welcome.

---

<div align="center">

### Better utilisation starts with the journey back.

**ReturnLoad**

*Less empty running. More meaningful journeys.*

🚚

</div>
