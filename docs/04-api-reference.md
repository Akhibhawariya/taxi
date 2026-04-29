# API Reference

Base URL: `http://localhost:4000/v1`

All responses follow the envelope:
```json
{ "success": true,  "data": { ... } }
{ "success": false, "error": { "code": "...", "message": "..." } }
```

---

## Rides

### `POST /v1/rides`
Create a ride request and attempt immediate driver matching.

**Headers:** `Idempotency-Key: <uuid>` (recommended)

**Body:**
| Field | Type | Required | Notes |
|---|---|---|---|
| `riderId` | UUID | Yes | Must exist in `riders` table |
| `pickupAddress` | string | Yes | |
| `pickupLat` | number | Yes | -90 to 90 |
| `pickupLng` | number | Yes | -180 to 180 |
| `destinationAddress` | string | Yes | |
| `destinationLat` | number | Yes | |
| `destinationLng` | number | Yes | |
| `tier` | `STANDARD\|PREMIUM\|XL` | No | Default: STANDARD |
| `paymentMethod` | `CASH\|CARD\|WALLET\|UPI` | No | Default: CASH |
| `region` | string | No | Default: env `REGION` |

**Response:** Created ride (status may already be `MATCHED` if a driver was found).

---

### `GET /v1/rides`
List the 25 most recent rides.

---

### `GET /v1/rides/:id`
Get a single ride by ID.

---

### `POST /v1/rides/:id/cancel`
Cancel a ride. Valid from statuses: `REQUESTED`, `MATCHED`, `ACCEPTED`, `STARTED`.

---

### `POST /v1/rides/:id/rate`
Rate the driver for a completed ride. One rating per ride.

**Body:**
| Field | Type | Required | Notes |
|---|---|---|---|
| `riderId` | UUID | Yes | Must match the ride's rider |
| `rating` | integer 1–5 | Yes | |
| `comment` | string | No | Max 500 chars |

---

## Drivers

### `GET /v1/drivers`
List all drivers (status, location, region, rating).

---

### `GET /v1/drivers/:id`
Get a single driver.

---

### `POST /v1/drivers/:id/location`
High-frequency location heartbeat (1–2/sec). Transitions driver from `OFFLINE` → `AVAILABLE` on first ping.

**Body:** `{ "lat": number, "lng": number }`

---

### `POST /v1/drivers/:id/accept`
Driver accepts their assigned ride.

**Body:** `{ "rideId": UUID }`

---

### `GET /v1/drivers/:id/ratings`
Paginated list of ratings received by a driver.

---

## Trips

### `POST /v1/trips/:id/end`
End an in-progress trip. Computes distance, duration, and fare (with dynamic surge).

**Body:** `{ "endLat": number, "endLng": number }`

---

### `POST /v1/trips/:id/pause`
Pause an in-progress trip (e.g. unscheduled stop). `STARTED → PAUSED`.

---

### `POST /v1/trips/:id/resume`
Resume a paused trip. `PAUSED → STARTED`.

---

### `GET /v1/trips/:id/receipt`
Full receipt for a completed trip — trip details, fare, rider/driver info, and payment status.

---

## Payments

### `POST /v1/payments`
Trigger payment for a completed ride. Calls the external PSP.

**Headers:** `Idempotency-Key: <uuid>` (strongly recommended — prevents double-charge on retries)

**Body:** `{ "rideId": UUID, "idempotencyKey": string }`

---

### `GET /v1/payments/ride/:rideId`
List all payment attempts for a ride (useful for reconciliation).

---

## Surge

### `GET /v1/surge/:region`
Current surge pricing context for a region.

**Response:**
```json
{
  "region": "blr",
  "multiplier": 1.5,
  "demand": 42,
  "supply": 30,
  "ratio": 1.4,
  "cachedFor": "30s"
}
```

---

## Real-time Events (Socket.io)

Connect to `http://localhost:4000` and listen for:

| Event | Payload |
|---|---|
| `ride_created` | full ride object |
| `driver_matched` | `{ rideId, driverId, driverName }` |
| `ride_accepted` | `{ rideId, driverId }` |
| `trip_started` | `{ tripId, rideId, driverId }` |
| `trip_paused` | `{ tripId, rideId, driverId }` |
| `trip_resumed` | `{ tripId, rideId, driverId }` |
| `trip_completed` | `{ tripId, rideId, fareAmount, surgeMultiplier }` |
| `payment_updated` | `{ paymentId, rideId, status, amount }` |
| `driver_location_updated` | `{ driverId, lat, lng, status }` |
| `driver_status_updated` | `{ driverId, status }` |
| `ride_assignment_expired` | `{ rideId, reason }` |

---

## Security

- All routes are behind `helmet` (security headers) and a tiered rate limiter.
- `POST /v1/drivers/:id/location`: 600 req/min per IP.
- `POST /v1/payments`: 20 req/min per IP.
- All other routes: 300 req/min per IP.
- Production deployments should add JWT/OAuth2 authentication (the service layer is shaped to accept a `userId` from auth middleware).
- New Relic APM is integrated; set `NEW_RELIC_LICENSE_KEY` to enable it.
