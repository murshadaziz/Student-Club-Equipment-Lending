# Club Gear Room: Student Club Equipment Lending

**Course:** Web Technologies  
**Assignment 2:** PHP and Fetch Application (extends Assignment 1)  
**Assigned idea:** #22 Student Club Equipment Lending  
**Assigned rule / data variant:** TODO: Write the extra rule your instructor gave you here and explain where it is enforced.  
**Author:** Murshad, Software Engineering, NUST

| Assignment | Where to find it |
|---|---|
| 1: Client-side app | Branch `assignment-1`, tag `a1-submission` |
| 2: PHP + SQLite + Fetch | This branch, `assignment-2` |

## The Problem (unchanged from Assignment 1)

A student club shares equipment (cameras, microphones, projectors). Requests happen over chat, double bookings occur, and nobody knows what condition an item was returned in.

**Users:** Club members who request equipment, and the equipment manager who approves requests and checks items back in.

**Core workflow:** Browse inventory → Reserve an item → Manager approves or rejects → Item is returned with a checklist and its condition is updated.

## What Changed in Assignment 2

| Assignment 1 (browser only) | Assignment 2 (server) |
|---|---|
| Data in JavaScript arrays + `localStorage` | Data in SQLite through PHP PDO |
| Anyone could do anything | Login, sessions, roles, and ownership checks |
| Validation in the browser only | Validation again on the server |
| Page rebuilt from local state | Page loads data with `fetch()` + `async/await` from JSON endpoints |

## Requirements

- PHP 8.5 (also compatible with PHP 8.3 and 8.4).
- The `pdo_sqlite` extension.
- The test runner also requires the `curl` extension.

Check your PHP installation in PowerShell:

```powershell
php -v
php -m | findstr /i "PDO sqlite curl"
```

## Run It Locally

Clone the repository:

```powershell
git clone https://github.com/murshadaziz/Student-Club-Equipment-Lending.git
cd Student-Club-Equipment-Lending
git checkout assignment-2
```

Seed the database:

```powershell
php db/seed.php
```

Start the PHP development server:

```powershell
php -S localhost:8000 -t public
```

Open [http://localhost:8000](http://localhost:8000).

To reset the database at any time, run `php db/seed.php` again.

## Demo Accounts

Password for every account: `Gear#2026`

| Email | Role |
|---|---|
| `manager@club.test` | Manager (approve, reject, return) |
| `armaghan@club.test` | Member |
| `rida@club.test` | Member |
| `manahil@club.test` | Member |
| `ali@club.test` | Member |

## Run the Tests

```powershell
php tests/run_tests.php
```

The script:
- Builds a temporary database.
- Starts its own server on port 8765 (`TEST_PORT` can change this).
- Runs every check over real HTTP with cookies and the CSRF header.
- Deletes everything afterward.

Your actual database is not affected.

| # | What it checks | Expected |
|---|---|---|
| TC1 | Empty, past, impossible, and unknown input; wrong password | 422 with per-field errors, 401 for bad login |
| TC2 | Create a reservation, update it, then read it back | 201, 200, change persisted |
| TC3 | Calling the API without logging in | 401 |
| TC4 | Another member edits, deletes, or lists someone else's reservation | 403, 403, hidden |
| TC5 | Member tries to approve or return; manager approves; editing after approval | 403, 403, 200, 409 |
| TC6 | Missing or wrong CSRF token | 403 `csrf` |
| TC7 | Booking dates that overlap an existing booking | 409 `conflict` |
| TC8 | Return with incomplete checklist, malformed checklist, valid return, return twice | 422, 422, 200, 409 |
| TC9 | Cancel own pending reservation, cancel twice, bad ID | 200, 404, 400 |
| TC10 | SQL injection text, LIKE wildcards, unknown filter, `<script>` text, wrong HTTP method | Treated as text, 422, 405 |
| TC11 | Session info, logout | Role reported, 401 after logout |

### Test Results

<img src="docs/screenshots/testcases.png" width="300">

## Screenshots

| Mobile | Tablet | Desktop |
|---|---|---|
| ![Mobile](docs/screenshots/mobile.png) | ![Tablet](docs/screenshots/tablet.png) | ![Desktop](docs/screenshots/laptop.png) |

## Project Structure

```text
public/                 The only folder the web server exposes
  index.php             Main page (PHP so the CSRF token is HTML-encoded into it)
  app.js                Fetch UI: loading, empty, success and error states
  style.css             Same look as Assignment 1, plus dark theme
  api/
    session.php         GET    who am I + CSRF token
    login.php           POST   log in
    logout.php          POST   log out
    items.php           GET    inventory with search/filter (public)
    reservations.php    GET / POST / PUT / DELETE reservation CRUD
    decide.php          POST   approve or reject (manager)
    return.php          POST   check item back in (manager)

src/                    PHP code the browser can never request directly
  bootstrap.php         PDO connection, sessions, CSRF, JSON helpers, error handling
  validation.php        Server-side validators
  reservations.php      Conflict check, item status, response shaping

db/
  schema.sql            Tables, constraints, indexes
  seed.php              Creates the database and loads sample data

tests/
  run_tests.php         End-to-end API tests

DESIGN.md               Design note
Dockerfile              Docker deployment configuration
```

## JSON API

All responses are JSON.

Example error response:

```json
{
  "error": "message",
  "code": "validation",
  "fields": {
    "purpose": "..."
  }
}
```

Every `POST`, `PUT`, and `DELETE` request requires an `X-CSRF-Token` header (obtained from `GET api/session.php`).

| Endpoint | Who | Success | Errors |
|---|---|---|---|
| `GET api/items.php?q=&condition=&status=` | Anyone | 200 | 422 |
| `GET api/reservations.php` | Logged in (members see own, manager sees all) | 200 | 401 |
| `POST api/reservations.php` | Logged in | 201 | 401, 403 CSRF, 409 conflict, 422 |
| `PUT api/reservations.php?id=N` | Owner, pending only | 200 | 401, 403, 404, 409, 422 |
| `DELETE api/reservations.php?id=N` | Owner, pending only | 200 | 401, 403, 404, 409 |
| `POST api/decide.php` | Manager | 200 | 401, 403, 404, 409, 422 |
| `POST api/return.php` | Manager | 200 | 401, 403, 404, 409, 422 |

## Security Notes

- **Prepared statements:** Every query that includes user input uses PDO prepared statements with native (non-emulated) preparation. Search text is also escaped for `LIKE` wildcards.
- **Server-side validation:** Dates are parsed strictly, IDs and enums are whitelisted, and text lengths are checked. Browser validation is only a convenience.
- **Output encoding:** The browser builds the page with `textContent`, never `innerHTML`. PHP uses `htmlspecialchars` through `e()` for HTML output. JSON is encoded with `JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT`, so `<` becomes `\u003C`.
- **Sessions:** Cookies use `HttpOnly` and `SameSite=Lax`; strict mode is enabled; the session ID is regenerated at login and logout. User identity always comes from the session, never from the request.
- **Ownership:** Members can only see, edit, and cancel their own reservations. This check is performed in PHP on every request.
- **Roles:** Approve, reject, and return operations are manager-only on the server, not just hidden in the UI.
- **CSRF:** A random per-session token must be sent in the `X-CSRF-Token` header and is compared using `hash_equals`. Requests must also use `application/json`.
- **Passwords:** Passwords are stored using `password_hash` and checked using `password_verify`. Login gives the same error for an incorrect email or password.
- **Race conditions:** Writes use `BEGIN IMMEDIATE`, so two requests cannot book the same item at the same time.
- **Errors:** Unexpected errors are logged on the server, and the browser only receives a generic message.
- **Browser storage:** Holds one non-sensitive value: the light/dark theme (`clubGear.theme`).

**Known limitations (planned for Assignment 3):** No login rate limiting, no self-registration, and no password change.

## Deploying

GitHub Pages cannot run PHP.

For a hosted demo, use any PHP-compatible host or the included `Dockerfile` on Render/Railway.

SQLite data may reset when the container restarts. `db/seed.php` runs at build time so the demo always starts with sample data.