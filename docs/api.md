# REST API Documentation — Club Gear Room (Assignment 3)

Base path: `/api`  
All requests and responses use JSON (`Content-Type: application/json`).

## Authentication & CSRF

- **Authentication:** JWT stored in an `httpOnly`, `SameSite=Lax` cookie (`clubgear_token`, 8-hour expiry). `Secure` is enabled when `COOKIE_SECURE=true` (HTTPS).
- **CSRF protection:** Every state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`) must include:
  - `Content-Type: application/json`
  - `X-Requested-With: club-gear`
  Missing or invalid headers return `403` with `code: "csrf"`.
- **Error response shape:**
  ```json
  {
    "error": "Please fix the highlighted fields.",
    "code": "validation",
    "fields": {
      "purpose": "Describe the purpose in 5 to 200 characters."
    }
  }
  ```
- **Error codes:** `validation` (422), `unauthorized` (401), `forbidden` (403), `csrf` (403), `not_found` (404), `bad_id` (400), `bad_input` (400), `bad_json` (400), `method` (405), `conflict` (409), `not_editable` (409), `not_cancellable` (409), `not_pending` (409), `not_approved` (409), `already_resolved` (409), `rate_limited` (429), `server` (500).

## Endpoints

| Method + path | Who | Success | Errors |
|---|---|---|---|
| `POST /api/auth/register` | Anyone | 201 | 409 duplicate email/studentId, 422, 429 |
| `POST /api/auth/login` | Anyone | 200 | 401, 422, 429 |
| `POST /api/auth/logout` | Logged in | 200 | 401 |
| `GET /api/auth/me` | Logged in | 200 | 401 |
| `GET /api/items?q=&condition=&status=` | Anyone | 200 | 422 |
| `GET /api/reservations?status=` | Logged in (own; manager all) | 200 | 401, 422 |
| `POST /api/reservations` | Logged in | 201 | 401, 409, 422 |
| `PUT /api/reservations/:id` | Owner, pending only | 200 | 400, 401, 403, 404, 409, 422 |
| `DELETE /api/reservations/:id` | Owner, pending only | 200 | 400, 401, 403, 404, 409 |
| `POST /api/reservations/:id/decision` | Manager | 200 | 400, 401, 403, 404, 409, 422 |
| `POST /api/reservations/:id/return` | Manager | 200 | 400, 401, 403, 404, 409, 422 |
| `POST /api/reports` | Logged in | 201 | 401, 403, 404, 422 |
| `GET /api/reports?status=&severity=` | Logged in (own; manager all) | 200 | 401, 422 |
| `PATCH /api/reports/:id/resolve` | Manager | 200 | 400, 401, 403, 404, 409, 422 |
| `GET /api/summary` | Manager | 200 | 401, 403 |
| `GET /api/health` | Anyone | 200 | — |

## Examples

### `POST /api/auth/register`
Creates a new `member` account (any `role` field in the request body is stripped/ignored) and sets the auth cookie.

Request:
```json
{
  "name": "Sara Khan",
  "email": "sara@club.test",
  "studentId": "200250",
  "password": "strongpassword"
}
```
Response (`201`):
```json
{
  "user": {
    "id": "6765...",
    "name": "Sara Khan",
    "email": "sara@club.test",
    "studentId": "200250",
    "role": "member"
  }
}
```

### `POST /api/auth/login`
Request:
```json
{
  "email": "armaghan@club.test",
  "password": "clubgear"
}
```
Response (`200`):
```json
{
  "user": {
    "id": "6765...",
    "name": "Armaghan Mehmood",
    "email": "armaghan@club.test",
    "studentId": "200101",
    "role": "member"
  }
}
```
Bad email or password returns `401` with the same message:
```json
{ "error": "Email or password is incorrect.", "code": "unauthorized" }
```

### `POST /api/auth/logout`
Requires auth cookie + write headers (`Content-Type: application/json`, `X-Requested-With: club-gear`).  
Response (`200`): `{ "ok": true }`

### `GET /api/auth/me`
Response (`200`): `{ "user": { "id": "...", "name": "...", "email": "...", "studentId": "...", "role": "member" } }`

### `GET /api/items?q=&condition=&status=`
Public inventory endpoint. Search text `q` is regex-escaped for literal matching. `condition` must be `Good | Fair | Needs repair`; `status` must be `Available | Reserved | In use | Under repair`.

Response (`200`):
```json
{
  "items": [
    {
      "id": "6765...",
      "name": "Canon DSLR camera",
      "category": "Media",
      "condition": "Good",
      "status": "Reserved"
    }
  ],
  "shown": 1,
  "total": 8
}
```

### `POST /api/reservations`
Request:
```json
{
  "itemId": "6765...",
  "startDate": "2026-12-25",
  "endDate": "2026-12-27",
  "purpose": "Society winter photoshoot"
}
```
Response (`201`):
```json
{
  "reservation": {
    "id": "6766...",
    "itemId": "6765...",
    "itemName": "Canon DSLR camera",
    "borrowerName": "Armaghan Mehmood",
    "studentId": "200101",
    "startDate": "2026-12-25",
    "endDate": "2026-12-27",
    "purpose": "Society winter photoshoot",
    "status": "pending",
    "returnedAt": null,
    "returnChecklist": null,
    "mine": true
  }
}
```

### `PUT /api/reservations/:id`
Owner only, `pending` status only. Same body shape as `POST /api/reservations`. Returns `200` with `{ reservation }`.

### `DELETE /api/reservations/:id`
Owner only, `pending` status only. Returns `200` with `{ "deleted": true, "id": "..." }`.

### `POST /api/reservations/:id/decision` (Manager)
Request:
```json
{ "decision": "approved" }
```
Response (`200`): `{ "reservation": { ..., "status": "approved" } }`

### `POST /api/reservations/:id/return` (Manager)
All four checklist booleans must be `true` when `condition` is `"Good"`.
Request:
```json
{
  "condition": "Fair",
  "checklist": [true, true, false, true]
}
```
Response (`200`): `{ "reservation": { ..., "status": "returned", "returnChecklist": { "items": [true, true, false, true], "conditionAfter": "Fair" } } }`

### `POST /api/reports`
`reservationId` is optional; if provided, it must belong to the caller, match `itemId`, and be `approved` or `returned`. Filing `severity: "major"` automatically sets the item's `condition` to `"Needs repair"`.
Request:
```json
{
  "itemId": "6765...",
  "severity": "major",
  "description": "Lens mount feels loose and focus motor stalls."
}
```
Response (`201`):
```json
{
  "report": {
    "id": "6767...",
    "itemId": "6765...",
    "itemName": "Canon DSLR camera",
    "itemCondition": "Needs repair",
    "reporterId": "...",
    "reporterName": "Armaghan Mehmood",
    "reporterStudentId": "200101",
    "reservationId": null,
    "description": "Lens mount feels loose and focus motor stalls.",
    "severity": "major",
    "status": "open",
    "resolvedByName": null,
    "resolvedAt": null,
    "resolutionNote": null,
    "createdAt": "2026-12-20T19:30:00.000Z"
  }
}
```

### `GET /api/reports?status=&severity=`
Members receive only their own reports; managers receive all reports.  
Response (`200`): `{ "reports": [...], "count": 3 }`

### `PATCH /api/reports/:id/resolve` (Manager)
Request:
```json
{
  "resolutionNote": "Tightened mount screw and tested autofocus.",
  "conditionAfter": "Good"
}
```
If resolving the last open `major` report on an item and `conditionAfter` is provided, the item's condition is updated.  
Response (`200`):
```json
{
  "report": { ..., "status": "resolved" },
  "itemUpdated": true,
  "itemCondition": "Good",
  "remainingOpenMajor": 0
}
```

### `GET /api/summary` (Manager)
Response (`200`):
```json
{
  "itemsByStatus": {
    "Available": 4,
    "Reserved": 2,
    "In use": 1,
    "Under repair": 1
  },
  "reservationsByStatus": {
    "pending": 2,
    "approved": 3,
    "rejected": 1,
    "returned": 1
  },
  "openDamageReports": 2,
  "openMajorReports": 1,
  "topBorrowedItems": [
    {
      "itemId": "6765...",
      "name": "Canon DSLR camera",
      "category": "Media",
      "borrowCount": 1
    }
  ],
  "totals": {
    "items": 8,
    "reservations": 7,
    "reports": 3
  }
}
```

### `GET /api/health`
Response (`200`):
```json
{
  "status": "ok",
  "db": "connected",
  "timestamp": "2026-12-20T19:30:00.000Z"
}
```
