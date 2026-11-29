# Design Note: Club Gear Room (Assignment 2)

Idea #22, Student Club Equipment Lending. This note extends the Assignment 1 design note (see branch `assignment-1`).

## 1. User and problem

Same as Assignment 1. Members request club equipment; the equipment manager approves requests and checks items back in. Bookings must not overlap and the condition of returned items must be recorded.

Assignment 2 adds what the browser-only version could not do: data that survives a refresh and is shared between devices, and a server that decides who is allowed to do what.

## 2. WDLC for this stage

| Stage | What I did |
|---|---|
| Planning | Kept the same user and problem. Scope for A2: database, JSON API, Fetch UI, security. Roles and tests are small now and grow in A3. |
| Analysis | Found what must move to the server: storage, validation, conflict checks, permissions. Listed the records: users, items, reservations. |
| Design | Designed the schema and the JSON endpoints before writing UI code. Kept the A1 layout and colours so the app still looks like the same product. |
| Development | PHP + PDO for the API, vanilla JS with `fetch` and `async/await` for the UI. |
| Testing | `tests/run_tests.php` runs 40+ checks over real HTTP (validation, ownership, roles, CSRF, conflicts, injection). |
| Deployment | Runs with PHP's built-in server; optional Dockerfile for a hosted demo. |
| Maintenance | Assignment 3 extends this base (damage reports, deeper role checks). |

## 3. Browser (client) vs server

| Browser | Server (PHP) |
|---|---|
| Draw the page and states (loading, empty, error, success) | Store data in SQLite through PDO |
| Collect input, quick browser validation | Validate every request again (never trust the client) |
| Send `fetch()` requests with the CSRF header | Check the session, role, ownership and CSRF token |
| Remember the theme in `localStorage` | Conflict checks inside a transaction |
| Show messages from the server | Encode output, log unexpected errors |

## 4. Data model

```
users 1 ----< reservations >---- 1 items
```

- **users:** id, name, email (unique), student_id (unique, 6 digits), password_hash, role (member | manager)
- **items:** id, name, category, item_condition (Good | Fair | Needs repair)
- **reservations:** id, item_id, user_id, start_date, end_date, purpose, status (pending | approved | rejected | returned), created_at, updated_at, returned_at
- Item status (Available / Reserved / In use / Under repair) is calculated from condition and approved bookings, not stored.
- The database also enforces rules with `CHECK` constraints (valid enums, date format, `end_date >= start_date`) and foreign keys, as a second line of defence.

## 5. Request flow (reserve an item)

1. Browser: user submits the form; `reportValidity()` runs browser validation.
2. Browser: `fetch("api/reservations.php", {method: "POST", headers: {"X-CSRF-Token": ...}, body: JSON})`.
3. Server: method allowed? CSRF token valid? User logged in?
4. Server: validate fields (dates, ids, text length).
5. Server: inside `BEGIN IMMEDIATE`: item exists and is usable? dates free? then `INSERT` with a prepared statement and `user_id` taken from the session.
6. Server: JSON back (`201` or an error with `code` and per-field messages).
7. Browser: show the success or error message, then reload the list with `fetch`.

## 6. Design decisions

- **Same look as A1:** same colours, cards, and breakpoints (600px, 960px). Added a dark theme, which is the only thing stored in `localStorage`.
- **Every state is visible:** loading spinner, empty message, error with a "Try again" button, and success or error messages in `aria-live` regions.
- **Server is the authority:** hiding a button in the UI is not security. Every permission is checked in PHP, and the tests call the API directly to prove it.
- **Safe output:** DOM text uses `textContent`; PHP HTML output uses `htmlspecialchars`; JSON is hex-encoded for `< > & ' "`.
