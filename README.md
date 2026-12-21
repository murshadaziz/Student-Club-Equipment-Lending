# Club Gear Room — Student Club Equipment Lending (MERN)

**Course:** CS344 Web Engineering  
**Assignment 3:** React + Express + MongoDB (ports Assignment 2)  
**Assigned idea:** #22 Student Club Equipment Lending  
**Assigned rule / data variant:** **TODO (Murshad fills this in):** `SPEC-assignment-3.md` section 1 still contains a placeholder. Add the instructor-assigned rule here, implement it server-side, and add tests for it.  
**Author:** Murshad Aziz, Software Engineering, NUST  
**Live URL:** _TODO: add `https://<your-service>.onrender.com` after deploying with [docs/deploy-render.md](docs/deploy-render.md)_

## Three-Stage Progression

| Assignment | Stack | Where to find it |
|---|---|---|
| 1: Client-side app | HTML + CSS + vanilla JS (`localStorage`) | Branch `assignment-1`, tag `a1-submission` |
| 2: Server-side app | PHP + SQLite + Fetch | Branch `assignment-2` |
| 3: Full-stack MERN | React + Vite + Express + MongoDB (single server) | This branch (`assignment-3`) |

## What's New in Assignment 3

- **Single-server MERN architecture:** Express 4 + Mongoose serves both `/api` and the built React 19 + Vite app (`client/dist`) on a single port (`0.0.0.0:3000` by default).
- **Self-registration:** `POST /api/auth/register` creates `member` accounts only (`role` field is stripped/ignored).
- **Damage & maintenance reports:** Any logged-in member can report problems on equipment (optionally linked to their own approved/returned reservation). Filing a `major` report automatically sets the item condition to `Needs repair`; managers can resolve reports and restore condition when the last open major report is resolved.
- **Manager summary dashboard:** `GET /api/summary` (manager-only) shows counts of items by computed status, reservations by status, open damage reports, and top 3 most-borrowed items.
- **Security:** JWT in `httpOnly` `SameSite=Lax` cookies, bcrypt cost 12, `helmet`, `express-rate-limit` on auth endpoints, 10 KB body limit, custom-header + JSON CSRF guard, and recursive MongoDB operator (`$` / `.`) rejection.
- **Deployment:** Single Node web service on **Render** (`render.yaml`) backed by **MongoDB Atlas** (free M0 cluster). Optional Docker Compose (`app` + `mongo`) is also included.

## Demo Accounts

Password for every demo account: `clubgear`

| Email | Role |
|---|---|
| `manager@club.test` | Manager (approve, reject, return, resolve reports, summary dashboard) |
| `armaghan@club.test` | Member |
| `rida@club.test` | Member |
| `manahil@club.test` | Member |
| `ali@club.test` | Member |

## Run It Locally (Single Server)

### Prerequisites
- Node.js 22 LTS
- MongoDB 7 (local or MongoDB Atlas)

### Production-style single command flow
```bash
cp server/.env.example server/.env
# Edit server/.env with your MONGODB_URI and a long random JWT_SECRET

npm install
npm run build     # builds client/dist
npm run seed      # loads demo data into MongoDB
npm start         # ONE Express process: React app + /api on http://0.0.0.0:3000
```
Open `http://localhost:3000` (or `http://<server-ip>:3000`).  
Health check: `GET /api/health`.

### Development mode (hot reload)
```bash
npm run dev       # runs nodemon (API on :3000) + Vite (:5173 proxying /api -> :3000)
```

### Root Scripts (`package.json`)

| Script | Does |
|---|---|
| `npm run dev` | Starts server (`nodemon`) + Vite dev server together via `concurrently` |
| `npm run build` | Ensures client dev dependencies are installed and runs `vite build` |
| `npm start` | Starts Express (`node server/src/server.js`) serving `/api` + `client/dist` on `0.0.0.0:$PORT` |
| `npm run seed` | Runs `server/scripts/seed.js` (refuses production unless `--force` is passed) |
| `npm test` | Runs server tests then client tests |

### Environment Variables (`server/.env.example`)

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `HOST` | Interface to bind | `0.0.0.0` |
| `PORT` | Listen port | `3000` |
| `MONGODB_URI` | MongoDB connection string (required) | — |
| `JWT_SECRET` | Secret key for signing JWTs (required) | — |
| `COOKIE_SECURE` | Set `true` in production over HTTPS (e.g. Render) | `false` |
| `TRUST_PROXY` | Override proxy trust outside production (always `1` when `NODE_ENV=production`) | `false` |

`server/src/config.js` exits immediately if `MONGODB_URI` or `JWT_SECRET` is missing, and `server/src/server.js` logs a warning if `NODE_ENV=production` with `COOKIE_SECURE=false`.

## Deployment (Render + MongoDB Atlas)

See the step-by-step guide in [docs/deploy-render.md](docs/deploy-render.md). Summary:

1. Create a free **MongoDB Atlas M0** cluster, database user, and add `0.0.0.0/0` in Network Access.
2. Seed Atlas from your local machine (PowerShell):
   ```powershell
   $env:MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/clubgear?retryWrites=true&w=majority"
   $env:JWT_SECRET="temp"
   npm run seed -- --force
   ```
3. Create a **Render** web service from branch `assignment-3` (or use the root [`render.yaml`](render.yaml) Blueprint):
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
   - Env vars: `NODE_ENV=production`, `NODE_VERSION=22`, `COOKIE_SECURE=true`, plus secret `MONGODB_URI` and `JWT_SECRET` in the dashboard.
4. Open your `https://<service>.onrender.com` URL and check `/api/health`.

> **Free tier note:** Render sleeps after ~15 minutes idle; the first load after sleeping is slow (30–60s).
>
> **Optional Docker:** `Dockerfile`, `docker-compose.yml` (`app` + `mongo`), and `.env.production.example` are kept as an optional containerized local setup. They are not required for Render.

## Running Tests

```bash
npm test                                  # runs server tests then client tests
npm --prefix server test -- tests/unit.test.js   # DB-free server unit & security checks
npm --prefix client test                  # Vitest + Testing Library component tests
```

## Documentation

- [REST API Reference](docs/api.md)
- [SQLite → MongoDB Data Mapping](docs/data-mapping.md)
- [Design Note](DESIGN.md)
- [Render + MongoDB Atlas Deployment Guide](docs/deploy-render.md)

## Screenshots

> **Note:** Existing screenshots in `docs/screenshots/` are from Assignment 2. Retake mobile, tablet, desktop, and test-run screenshots after running or deploying the Assignment 3 app.

## Project Layout

```text
package.json          Root scripts (dev, build, start, seed, test)
render.yaml           Render web service Blueprint (branch assignment-3)
Dockerfile            Optional multi-stage build (client + server in one container)
docker-compose.yml    Optional two-service stack: app + mongo
.env.production.example  Optional env template for Docker Compose
client/               React 19 + Vite + React Router frontend
  public/theme.js     Pre-paint theme script (external for strict CSP)
  src/
    api/              fetch wrapper (credentials: include, X-Requested-With, error mapping)
    components/       ItemCard, ItemFilters, ReservationForm, ReservationList, StatusBadge,
                      ReturnChecklistModal, ReportForm, Loading, EmptyState, ErrorState,
                      Toast, ProtectedRoute
    context/          AuthContext
    pages/            Inventory, MyReservations, Reports, ManagerDashboard, Login, Register, NotFound
    test/             Vitest + Testing Library component tests
server/               Express 4 + Mongoose backend (also serves client/dist)
  src/
    models/           User, Item, Reservation, DamageReport
    routes/           auth, items, reservations, reports, summary
    middleware/       auth, requireRole, csrf, sanitize, validate, errorHandler, rateLimit
    utils/            dates, itemStatus
  scripts/seed.js     Drops and reseeds demo data (refuses production without --force)
  tests/              Jest + Supertest API and unit tests
docs/                 api.md, data-mapping.md, deploy-render.md, screenshots/
```

## AI Assistance Disclosure

AI coding assistance was used to port the Assignment 2 PHP/SQLite/vanilla-JS codebase to MERN (Express routes, Mongoose models, React components, test suites, single-server deployment setup, and documentation), following `SPEC-assignment-3.md` and `SPEC-fix-assignment-3.md` with the Assignment 2 PHP logic and CSS as the reference specification. All code and tests should be reviewed, understood, and verified by the author before final submission.

## Attributions

- Based on Assignment 1 and Assignment 2 of Club Gear Room (Murshad Aziz, NUST).
- Built with React, Vite, React Router, Express, Mongoose, Zod, bcryptjs, jsonwebtoken, helmet, express-rate-limit, Jest, Supertest, mongodb-memory-server, Vitest, and Testing Library.
