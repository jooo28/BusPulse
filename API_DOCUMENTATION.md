# BUSPULSE API

All answers are JSON unless noted. Times are ISO 8601 in UTC. Speeds are km/h.

Errors look like this, with `details` only for validation errors:

```json
{ "error": { "code": "validation_error", "message": "lat: must be a number", "details": [{ "field": "lat", "message": "must be a number" }] } }
```

| Status | Meaning |
|---|---|
| 400 | Invalid input |
| 401 | Missing or wrong key, or not signed in |
| 403 | Not allowed (wrong bus, paused, bad webhook signature) |
| 404 | Not found, or the bus is paused |
| 409 | The ID is already in use |
| 429 | Too many requests |
| 503 | Database unreachable, admin panel disabled, or too many live connections |

## Sending a location

### `GET /gps` or `POST /gps`

Made for GPSLogger. `POST` accepts JSON or a form body.

| Parameter | GPSLogger | Required | Notes |
|---|---|---|---|
| `lat`, `lng` | `%LAT`, `%LON` | yes | `lon` also works. `0,0` is rejected |
| `key` | | yes | Device key from the admin panel |
| `bus` | | no | If given, must be the bus the key belongs to |
| `speed` | `%SPD` | no | **Metres per second**, as GPSLogger sends it |
| `speed_kph` | `%SPD_KPH` | no | km/h. Used instead of `speed` when both are sent |
| `dir` | `%DIR` | no | Heading, 0 to 360 |
| `acc` | `%ACC` | no | Accuracy in metres |
| `batt` | `%BATT` | no | Phone battery percent. Shown to admins only |
| `time` or `timestamp` | `%TIME` or `%TIMESTAMP` | no | When the fix was taken. Default: now |

The key can also be sent as `Authorization: Bearer KEY`, `X-Device-Key: KEY`, or the password of HTTP Basic authentication.

Unusable optional values are ignored so that the location is still saved. A fix older than the newest one is kept in the history but does not move the bus. A time in the future is treated as now. A fix with an accuracy worse than 500 metres is stored, but it does not move the bus and is left out of its history. A fix recorded before tracking was last resumed is not stored: the answer is `200` with `"status": "ignored"`, so that the phone does not send it again.

```json
{ "status": "ok", "bus": "narsingdi-express", "latest": true,
  "location": { "lat": 23.82916, "lng": 90.60888, "speed": 36, "timestamp": "2026-01-01T06:00:00.000Z" } }
```

Limits: 240 per minute per bus; 30 rejected attempts per minute per address.

## Public endpoints

Limit: 300 requests per minute per address.

### `GET /api/buses`

```json
{
  "serverTime": "2026-01-01T06:00:10.000Z",
  "onlineSeconds": 120,
  "offlineSeconds": 600,
  "routesVersion": "1-1767225600000",
  "buses": [{
    "id": "narsingdi-express",
    "name": "Narsingdi Express",
    "plate": "ঢাকা মেট্রো-ব ১১-০০০১",
    "route": {
      "id": "dhaka-narsingdi", "name": "Dhaka – Narsingdi", "nameBn": "ঢাকা – নরসিংদী", "origin": "Dhaka", "destination": "Narsingdi",
      "stops": [{ "id": 2, "name": "Bhulta", "nameBn": "ভুলতা", "lat": 23.7845855, "lng": 90.5652836, "pathMetres": 18333.1 }]
    },
    "status": "online",
    "location": { "lat": 23.82916, "lng": 90.60888, "speedKmh": 36, "heading": 40, "accuracyM": 5, "recordedAt": "2026-01-01T06:00:00.000Z" },
    "progress": {
      "metres": 25200, "atStopId": null, "previousStopId": 2, "direction": "outbound",
      "nextStop": { "id": 3, "metres": 7538 }, "destination": { "id": 6, "metres": 17010 }
    }
  }]
}
```

`status` is `online`, `stale`, `offline` or `waiting` (no location yet). `route` and `location` can be `null`. Paused buses are left out.

`progress` is measured along the road, in metres. `metres` is the distance from the start of the route. `progress` is `null` when the bus is offline, away from its route's road, or on a route without one. `direction` is `outbound` (stop order) or `return`; it, `nextStop` and `destination` stay `null` until the bus has moved 300 m. `nextStop` is also `null` at the end of the line. `atStopId` is set within 250 m of a stop.

`routesVersion` changes when any route does; fetch `GET /api/routes` again then.

| Endpoint | Returns |
|---|---|
| `GET /api/buses/:id` | One bus, as above |
| `GET /api/buses/:id/history?minutes=120` | `{ points: [{ lat, lng, speedKmh, recordedAt }] }`, oldest first, at most 1440 minutes and the newest 1500 points |
| `GET /api/buses/:id/place?lang=en` | `{ name }` of the last location, or `null`. `lang` is `en` or `bn` |
| `GET /api/routes` | `{ routes: [{ id, name, nameBn, origin, destination, stops, path }] }`. `path` is the road as `[[lat, lng], …]`, or `null` when it is not known |
| `GET /api/overview` | `{ counts, updatesLast24h, recent }` for the Operations page |
| `GET /api/activity?minutes=60` | When each bus was heard from: `{ endsAt, minutes, buses: { "ID": [{ age, updates, speedKmh }] } }`. `age` counts minutes back from `endsAt`; silent minutes are left out. 10 to 180 minutes |
| `GET /api/location?bus=ID` | The original endpoint: `{ lat, lng, speed, timestamp }`, plus `bus` and `status`. Without `bus`, the bus heard from most recently |

### `GET /api/stream`

Server-Sent Events.

| Event | Data |
|---|---|
| `snapshot` | Same as `GET /api/buses`. Sent on connecting and after a route changes |
| `update` | One bus, when it moves or is edited |
| `remove` | `{ "id": "…" }`, when a bus is deleted or paused |

Nothing is sent when a bus merely goes quiet. Work out its status from `recordedAt`, `onlineSeconds` and `offlineSeconds`.

## Admin endpoints

Sign in, then send `Authorization: Bearer TOKEN` with every request. Sessions last 12 hours.

| Endpoint | Purpose |
|---|---|
| `POST /api/admin/login` | `{ username, password }` → `{ token, username, expiresAt }`. 10 failed attempts per 15 minutes per address |
| `GET /api/admin/session` | Who is signed in |
| `POST /api/admin/logout` | End the session |
| `GET /api/admin/buses` | All buses, including paused ones, with admin fields |
| `POST /api/admin/buses` | Add a bus → `{ bus, deviceKey }`. The key is returned only here |
| `PUT /api/admin/buses/:id` | Replace a bus's details |
| `DELETE /api/admin/buses/:id` | Delete a bus and its history |
| `POST /api/admin/buses/:id/device-key` | Replace the key → `{ bus, deviceKey }` |
| `GET`, `POST /api/admin/routes` | List or add routes |
| `PUT`, `DELETE /api/admin/routes/:id` | Replace or delete a route |
| `GET /api/admin/monitoring` | Uptime, database, viewers, GPS counts, Messenger setup |

Bus: `{ id, name, plate?, aliases?: string[], routeId?, trackingEnabled? }`.
Route: `{ id, name, nameBn?, origin, destination, stops?: [{ id?, name, nameBn?, lat?, lng? }] }`, stops in travel order.
Send back a stop's `id` to keep it when editing. The answer has `path: null` if the road could not be found; the route is still saved.
An `id` is 2 to 40 lowercase letters, numbers and dashes, and cannot change. `PUT` replaces every field, so send them all.

## Messenger webhook

| Endpoint | Purpose |
|---|---|
| `GET /webhook` | Meta's verification. Returns `hub.challenge` as plain text when `hub.verify_token` matches, otherwise 403 |
| `POST /webhook` | Message events. Checks `X-Hub-Signature-256` (in production, 403 without `APP_SECRET`), answers `EVENT_RECEIVED` at once, then replies to the passenger |

## Other pages

| Endpoint | Purpose |
|---|---|
| `GET /` | Status message, as in the original bot |
| `GET /track?bus=ID` | Redirects to the web app, or shows the original page when `FRONTEND_URL` is not set |
| `GET /health` | The process is running. Used by Render |
| `GET /health/ready` | The database answers too, otherwise 503. Rate limited, unlike `/health` |
