# Club Gear Room — Student Club Equipment Lending (MERN)

**Course:** CS344 Web Engineering  
**Assignment 3:** React + Express + MongoDB (ports Assignment 2)  
**Assigned idea:** #22 Student Club Equipment Lending  
**Assigned rule / data variant:** **TODO (Murshad fills this in):** `SPEC-assignment-3.md` section 1 still contains a placeholder. Add the instructor-assigned rule here, implement it server-side, and add tests for it.  
**Author:** Murshad Aziz, Software Engineering, NUST  
**Live URL:** _TODO: add `http://<Azure VM Public IP>` after deploying with [docs/deploy-azure.md](docs/deploy-azure.md)_

## Three-Stage Progression

| Assignment | Stack | Where to find it |
|---|---|---|
| 1: Client-side app | HTML + CSS + vanilla JS (`localStorage`) | Branch `assignment-1`, tag `a1-submission` |
| 2: Server-side app | PHP + SQLite + Fetch | Branch `assignment-2` |
| 3: Full-stack MERN | React + Vite + Express + MongoDB + Docker | This branch (`assignment-3`) |

## What's New in Assignment 3

- **MERN architecture:** Express 4 + Mongoose REST API, React 19 + Vite + React Router client.
- **Self-registration:** `POST /api/auth/register` creates `member` accounts only (`role` field is stripped/ignored).
- **Damage & maintenance reports:** Any logged-in member can report problems on equipment (optionally linked to their own approved/returned reservation). Filing a `major` report automatically sets the item condition to `Needs repair`; managers can resolve reports and restore condition when the last open major report is resolved.
- **Manager summary dashboard:** `GET /api/summary` (manager-only) shows counts of items by computed status, reservations by status, open damage reports, and top 3 most-borrowed items.
- **Security upgrades:** JWT in `httpOnly` `SameSite=Lax` cookies, bcrypt cost 12, `helmet`, `express-rate-limit` on auth endpoints, 10 KB body limit, custom-header + JSON CSRF guard, and recursive MongoDB operator (`$` / `.`) rejection.
- **Deployment:** Single-origin Docker Compose + Nginx setup for an Azure Ubuntu VM.

## Demo Accounts

Password for every demo account: `clubgear`

| Email | Role |
|---|---|
| `manager@club.test` | Manager (approve, reject, return, resolve reports, summary dashboard) |
| `armaghan@club.test` | Member |
| `rida@club.test` | Member |
| `manahil@club.test` | Member |
| `ali@club.test` | Member |

## Local Development Setup

### Prerequisites
- Node.js 22 LTS (Node 20+ supported)
- MongoDB 7 (local or Atlas)

### 1. Server (`server/`)
```bash
cd server
cp .env.example .env
# Edit .env with your MONGODB_URI and a long random JWT_SECRET
npm install
npm run seed
npm run dev
```
The API listens on `http://localhost:5000` (health check: `GET /api/health`).

### 2. Client (`client/`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:5000`.

### Environment Variables (`server/.env.example`)

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `PORT` | Express listen port | `5000` |
| `MONGODB_URI` | MongoDB connection string (required) | — |
| `JWT_SECRET` | Secret key for signing JWTs (required) | — |
| `COOKIE_SECURE` | Set `true` only when served over HTTPS | `false` |

`server/src/config.js` exits immediately with a clear error if `MONGODB_URI` or `JWT_SECRET` is missing.  
For Docker Compose production deployment, see [`.env.production.example`](.env.production.example) and [docs/deploy-azure.md](docs/deploy-azure.md).

## Running Tests

### Server API tests (Jest + Supertest + `mongodb-memory-server`)
No running MongoDB instance is required.
```bash
cd server
npm test
```

### Client component tests (Vitest + Testing Library)
```bash
cd client
npm test
```

### Production client build
```bash
cd client
npm run build
```

## Documentation

- [REST API Reference](docs/api.md)
- [SQLite → MongoDB Data Mapping](docs/data-mapping.md)
- [Design Note](DESIGN.md)
- [Azure VM Deployment Guide](docs/deploy-azure.md)

## Screenshots

> **Note:** Existing screenshots in `docs/screenshots/` are from Assignment 2. Retake mobile, tablet, desktop, and test-run screenshots after deploying or running the Assignment 3 React app locally.

## Project Layout

```text
client/               React 19 + Vite + React Router frontend
  src/
    api/              fetch wrapper (credentials: include, X-Requested-With, error mapping)
    components/       ItemCard, ItemFilters, ReservationForm, ReservationList, StatusBadge,
                      ReturnChecklistModal, ReportForm, Loading, EmptyState, ErrorState,
                      Toast, ProtectedRoute
    context/          AuthContext
    pages/            Inventory, MyReservations, Reports, ManagerDashboard, Login, Register, NotFound
    test/             Vitest + Testing Library component tests
server/               Express 4 + Mongoose backend
  src/
    models/           User, Item, Reservation, DamageReport
    routes/           auth, items, reservations, reports, summary
    middleware/       auth, requireRole, csrf, sanitize, validate, errorHandler, rateLimit
    utils/            dates, itemStatus
  scripts/seed.js     Drops and reseeds demo data (refuses production without --force)
  tests/              Jest + Supertest + mongodb-memory-server API suite
deploy/               Dockerfile.server, Dockerfile.client, nginx.conf
docs/                 api.md, data-mapping.md, deploy-azure.md, screenshots/
docker-compose.yml    mongo:7 + api + nginx web stack
```

## AI Assistance Disclosure

AI coding assistance was used to port the Assignment 2 PHP/SQLite/vanilla-JS codebase to MERN (Express routes, Mongoose models, React components, test suites, Docker/Nginx configuration, and documentation), following `SPEC-assignment-3.md` and reusing the Assignment 2 PHP logic and CSS as the reference specification. All code and tests should be reviewed, understood, and verified by the author before final submission.

## Attributions

- Based on Assignment 1 and Assignment 2 of Club Gear Room (Murshad Aziz, NUST).
- Built with React, Vite, React Router, Express, Mongoose, Zod, bcryptjs, jsonwebtoken, helmet, express-rate-limit, Jest, Supertest, mongodb-memory-server, Vitest, Testing Library, and Nginx.
