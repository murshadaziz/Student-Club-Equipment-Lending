# SPEC: Assignment 3 — Club Gear Room (MERN)

Repo: `https://github.com/murshadaziz/Student-Club-Equipment-Lending.git`
Idea #22: Student Club Equipment Lending. Course CS344 Web Engineering. Author: Murshad (NUST).
Deadline per the assignment doc: Fri 11 Dec 2026. 40 marks.

You are porting the working Assignment 2 app (PHP + SQLite + vanilla JS) to **React + Express + MongoDB**, then adding one new feature. Same problem, same users, same look.

---

## 0. Ground rules

1. Work **only** on a new branch `assignment-3`, created from `assignment-2`. Do not commit to `main`, `assignment-1` or `assignment-2`. Never rewrite their history.
2. First command: `git checkout assignment-2 && git checkout -b assignment-3`.
3. Make small, meaningful commits (at least 10) with clear messages. The graders look at the history.
4. Never commit secrets. `.env` is gitignored; commit `.env.example` only.
5. Read the existing A2 code first (`src/*.php`, `public/api/*.php`, `public/app.js`, `public/style.css`, `db/*`, `tests/run_tests.php`, `README.md`, `DESIGN.md`). **The PHP behaviour is the reference.** Every validation rule, status code, error code and business rule must carry over.
6. Keep the visual identity from `public/style.css` (colours, cards, breakpoints 600px and 960px, dark theme). Reuse it as the base CSS for the React app. No CSS framework.
7. Stack: Node 22 LTS, Express 4/5, Mongoose, React 18/19 + Vite, React Router. JavaScript is fine (no TypeScript required).

## 1. Assigned rule / variant

**TODO (Murshad fills this in):** the A2 README still says "TODO: Write the extra rule your instructor gave you". Put the real rule here, and implement + test it server-side. If it is not filled in when you start, ask me; do not invent one.

## 2. Repo layout (final state of branch)

```
client/                React app (Vite)
  src/
    api/               fetch wrapper (credentials: include, JSON, error mapping)
    components/        reusable UI (see §6)
    pages/             Inventory, MyReservations, ManagerDashboard, Reports, Login, Register
    context/           AuthContext
  vite.config.js       dev proxy /api -> http://localhost:5000
server/
  src/
    app.js             Express app (no listen, so tests can import it)
    server.js          connects DB, listens
    config.js          reads env, fails fast if required vars are missing
    models/            User, Item, Reservation, DamageReport
    routes/            auth, items, reservations, reports, summary
    middleware/        auth, requireRole, validate, errorHandler, rateLimit
    utils/             dates, itemStatus
  scripts/seed.js      drop + reseed demo data
  tests/               Jest + Supertest (+ mongodb-memory-server)
  .env.example
docs/
  api.md               REST API docs (or openapi.yaml)
  data-mapping.md      PHP/SQLite -> MongoDB mapping (required by the assignment)
  screenshots/
deploy/
  docker-compose.yml, nginx.conf, Dockerfile (server), Dockerfile (client build)
README.md  DESIGN.md
```

Remove the PHP source (`src/`, `public/`, `db/`, `tests/run_tests.php`, PHP Dockerfile) from this branch. It stays in the `assignment-2` branch. Keep the old screenshots only if still accurate; retake new ones.

## 3. Data model (MongoDB / Mongoose)

All schemas use `timestamps: true`, strict mode, and Mongoose validators that mirror the old SQLite `CHECK`s.

**users**
- `name` String, 2–80, required
- `email` String, required, unique, lowercase, valid format
- `studentId` String, required, unique, `/^\d{6}$/`
- `passwordHash` String, required (bcrypt, cost 12). Never returned by the API (`select: false`).
- `role` enum `member | manager`, default `member`

**items**
- `name` String 2–80, `category` String, `condition` enum `Good | Fair | Needs repair`
- Item **status** (`Available | Reserved | In use | Under repair`) is **computed**, not stored. Port `item_status()` exactly (needs repair → Under repair; today inside an approved range → In use; future approved range → Reserved; else Available).

**reservations**
- `item` ObjectId ref items, `user` ObjectId ref users
- `startDate`, `endDate` String `YYYY-MM-DD` (strings keep the A2 comparison logic identical). Validator: `endDate >= startDate`.
- `purpose` String 5–200
- `status` enum `pending | approved | rejected | returned`, default `pending`
- `returnedAt` Date, `returnChecklist` embedded `{ items: [Boolean x4], conditionAfter }` (set on return)
- Indexes: `{ item: 1, status: 1 }`, `{ user: 1 }`

**damageReports** (NEW, see §5)
- `item` ref, `reporter` ref users, `reservation` ref (optional)
- `description` String 10–500, `severity` enum `minor | major`
- `status` enum `open | resolved`, `resolvedBy` ref users, `resolvedAt` Date, `resolutionNote` String ≤200

## 4. Carry-over features (must all work)

- Browse inventory (public) with search `q`, filter by `condition` and by computed `status`. Escape regex special chars in `q` so it matches literally.
- Login / logout / "who am I".
- Reserve an item: validate dates (strict parse, not in the past, end ≥ start), item exists and is not `Needs repair`, no overlap with pending/approved bookings (409 `conflict`).
- Members: list, edit, cancel **their own pending** reservations. Managers see all.
- Manager: approve / reject pending bookings (approve re-checks overlap against approved ones, 409 on conflict).
- Manager: return an approved booking with a 4-item yes/no checklist and condition after return. Incomplete checklist cannot give `Good` (422). Return twice → 409. Item condition is updated.
- Same status codes and `code` values as A2: `validation` (422 with per-field `fields`), `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `not_approved` (409), method not allowed (405).
- Error body shape stays: `{ "error": "message", "code": "validation", "fields": { "purpose": "..." } }`.
- **Race condition:** MongoDB standalone has no `BEGIN IMMEDIATE`. Do the overlap check, insert, then re-check for an overlapping booking created earlier on the same item; if one exists, delete the new doc and return 409. Document this in DESIGN.md.

## 5. New in Assignment 3

### 5a. Role-aware access (required)
- Roles: `member`, `manager`. Middleware `requireAuth` and `requireRole('manager')`. Ownership checks in the route/service layer (member can only read/edit/cancel own reservations; others get 403 for write, hidden in lists).
- **Self-registration** (`POST /api/auth/register`): always creates `member`. Role can never be set from the request body (ignore/reject a `role` field). Managers are created only by the seed script.
- Authenticated identity always comes from the token, never from the request body.

### 5b. New feature: Damage & maintenance reports
Idea #22 lists damage/maintenance reports; this completes it.
- Any logged-in member can file a report on an item (`POST /api/reports`), optionally tied to one of their own returned/approved reservations.
- Member sees own reports. Manager sees all, can filter by `status`/`severity`, and can **resolve** a report with a note (`PATCH /api/reports/:id/resolve`, manager only).
- Filing a `major` report sets the item's condition to `Needs repair` automatically. Resolving the last open major report on an item lets the manager set the condition back (field `conditionAfter`, validated against the enum).
- UI: "Report a problem" button on an item card, and a Reports page.

### 5c. Summary view (required: search/filter or summary)
`GET /api/summary` (manager only) returns counts: items by computed status, reservations by status, open damage reports, and top 3 most-borrowed items. Show on the Manager Dashboard as simple cards (no chart library needed).

## 6. REST API (document in `docs/api.md`)

| Method + path | Who | Success | Errors |
|---|---|---|---|
| `POST /api/auth/register` | Anyone | 201 | 409 duplicate email/studentId, 422 |
| `POST /api/auth/login` | Anyone | 200 | 401 (same message for bad email or password), 422, 429 |
| `POST /api/auth/logout` | Logged in | 200 | 401 |
| `GET /api/auth/me` | Logged in | 200 | 401 |
| `GET /api/items?q=&condition=&status=` | Anyone | 200 | 422 |
| `GET /api/reservations` | Logged in (own, manager all) | 200 | 401 |
| `POST /api/reservations` | Logged in | 201 | 401, 409, 422 |
| `PUT /api/reservations/:id` | Owner, pending only | 200 | 401, 403, 404, 409, 422 |
| `DELETE /api/reservations/:id` | Owner, pending only | 200 | 401, 403, 404, 409 |
| `POST /api/reservations/:id/decision` | Manager | 200 | 401, 403, 404, 409, 422 |
| `POST /api/reservations/:id/return` | Manager | 200 | 401, 403, 404, 409, 422 |
| `POST /api/reports` | Logged in | 201 | 401, 404, 422 |
| `GET /api/reports` | Logged in (own, manager all) | 200 | 401 |
| `PATCH /api/reports/:id/resolve` | Manager | 200 | 401, 403, 404, 409, 422 |
| `GET /api/summary` | Manager | 200 | 401, 403 |
| `GET /api/health` | Anyone | 200 | — |

Invalid `:id` (not an ObjectId) → 400/404, never a 500.

## 7. Security requirements

- bcrypt password hashing (`bcryptjs` or `bcrypt`). Min password length 8 on register.
- Auth: JWT in an **httpOnly, SameSite=Lax cookie** (`Secure` in production when served over HTTPS). Expiry 8h. Secret from `JWT_SECRET`.
- CSRF: require `Content-Type: application/json` on writes plus a custom header `X-Requested-With: club-gear` (client wrapper adds it). Reject otherwise with 403 `csrf`.
- `helmet`, `express-rate-limit` (strict on login/register), `express.json({ limit: '10kb' })`.
- Validate every request body server-side (use `zod` or `express-validator`). Whitelist fields. Reject Mongo operator injection (`$`/`.` keys) with `express-mongo-sanitize` or manual checks.
- CORS: not needed in production (same origin via Nginx). In dev use the Vite proxy.
- React never uses `dangerouslySetInnerHTML`.
- Generic error message to the client for unexpected errors; log details server-side.
- `localStorage` only for the theme preference.

## 8. React client requirements

- Reusable components, at minimum: `ItemCard`, `ItemFilters`, `ReservationForm`, `ReservationList`, `StatusBadge`, `ReturnChecklistModal`, `ReportForm`, `Loading`, `EmptyState`, `ErrorState` (with Retry), `Toast/Alert` (`aria-live`), `ProtectedRoute`.
- Every data-loading view shows **loading, empty, error and success** states.
- Role-aware UI: manager-only controls hidden for members (the server still enforces).
- Routes: `/` inventory, `/reservations`, `/reports`, `/dashboard` (manager), `/login`, `/register`. Unknown route → 404 page.
- Responsive at 600px / 960px, accessible (labels, headings, focus states, aria-live), dark theme toggle.
- Forms: browser validation + show server per-field errors under the fields.

## 9. Seed data

`npm run seed` (in `server/`) drops and recreates collections. Port the A2 data: same 5 users (manager `manager@club.test`, members `armaghan@`, `rida@`, `manahil@`, `ali@club.test`, password `clubgear`), same 8 items, same 7 reservations with dates relative to today. Add 3 sample damage reports (one open major, one open minor, one resolved). Seed refuses to run when `NODE_ENV=production` unless `--force` is passed.

## 10. Tests (required: normal + unauthorized)

Jest + Supertest against the Express app with `mongodb-memory-server`. `npm test` from `server/`. Port every A2 case (TC1–TC11 in the old README) and add:

- Register: success, duplicate email 409, role field ignored (user is `member`), weak password 422.
- Login: success sets cookie, wrong password 401, rate limit 429.
- Unauthorized: no cookie → 401 on protected routes; member calls manager routes → 403; member edits someone else's reservation → 403.
- NoSQL injection payload (`{"email": {"$ne": null}}`) → 422/400, not a login.
- Overlap booking → 409. Return with incomplete checklist → 422.
- Reports: member files report (201), `major` flips item to `Needs repair`, member cannot resolve (403), manager resolves (200), resolve twice (409).
- Summary: manager 200, member 403.
- Assigned rule from §1.

Add at least 3 React component tests with Vitest + Testing Library (ItemCard, ReservationForm validation, ProtectedRoute redirect).

## 11. Docs to write

- `README.md`: assigned idea + rule, three-stage table (A1 branch `assignment-1`, A2 branch `assignment-2`, A3 this branch), setup, env vars, demo accounts, test commands, screenshots (mobile/tablet/desktop + test run), live URL, **AI assistance disclosure**, attributions.
- `docs/data-mapping.md`: table mapping SQLite tables/columns to Mongo collections/fields (users, items, reservations → same; `item_condition` → `condition`; `user_id`/`item_id` → ObjectId refs; `datetime('now')` → timestamps; `BEGIN IMMEDIATE` → insert-then-recheck; CHECK constraints → Mongoose validators; computed status unchanged; new `damageReports`).
- `docs/api.md`: the table in §6 with request/response examples.
- `DESIGN.md`: A3 design note (WDLC, client vs server, architecture, decisions).

## 12. Environment variables (`server/.env.example`)

```
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/clubgear
JWT_SECRET=change-me-to-a-long-random-string
COOKIE_SECURE=false
```

`config.js` must exit with a clear error if `JWT_SECRET` or `MONGODB_URI` is missing.

## 13. Deployment: Azure VM (Ubuntu 22.04/24.04)

Single VM, one public origin, Docker Compose. Build these files in `deploy/` and a root `docker-compose.yml` (or reference `deploy/`):

- **mongo**: `mongo:7`, data in a named volume, **not exposed** to the host or internet, auth enabled via `MONGO_INITDB_ROOT_USERNAME/PASSWORD` from `.env`.
- **api**: Node 22 image running `server/` (`node src/server.js`), reads env from `.env`, `restart: unless-stopped`, healthcheck on `/api/health`.
- **web**: Nginx serving the built React app (`client/dist`) and proxying `/api/` to `api:5000`. SPA fallback (`try_files $uri /index.html`). Listens on port 80.
- `.env.production.example` with the Mongo and JWT variables. Real `.env` is created on the VM only.

Add `docs/deploy-azure.md` with exact steps for me:

1. Create Ubuntu VM in Azure (B1s/B2s is enough). Open **inbound ports 22 and 80** in the NSG (443 later if I add a domain). **Do not open 27017 or 5000.**
2. SSH in; install Docker + Compose plugin.
3. `git clone` the repo, `git checkout assignment-3`.
4. `cp .env.production.example .env`, fill in strong secrets.
5. `docker compose up -d --build`
6. Seed demo data once: `docker compose exec api node scripts/seed.js --force`
7. Open `http://<VM public IP>`. Verify `/api/health`.
8. Update procedure: `git pull && docker compose up -d --build`.
9. Optional HTTPS: point a domain at the VM, use Caddy or certbot, then set `COOKIE_SECURE=true`.
10. Note: the cookie `Secure` flag must stay `false` while serving plain HTTP on the IP, otherwise login will silently fail.
11. Remind to **stop/deallocate the VM** after grading to save credits.

## 14. Acceptance checklist

- [ ] On branch `assignment-3`; `assignment-1`/`assignment-2` untouched
- [ ] `npm run seed`, `npm test` (server) and client tests all pass
- [ ] Every A2 feature works in React
- [ ] Registration, roles and ownership enforced on the server
- [ ] Damage reports + summary dashboard work
- [ ] Assigned rule (§1) implemented and tested
- [ ] No secrets in git (`git log -p | grep -i secret` is clean); `.env` ignored
- [ ] `docker compose up -d --build` works from a clean clone
- [ ] README, DESIGN.md, `docs/api.md`, `docs/data-mapping.md`, screenshots done
- [ ] Final commit tagged `a3-submission`
