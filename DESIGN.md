# Design Note: Club Gear Room (Assignment 3 — MERN)

Idea #22: Student Club Equipment Lending. Course: CS344 Web Engineering. Author: Murshad (NUST).  
This note extends the Assignment 1 (`assignment-1`) and Assignment 2 (`assignment-2`) design notes.

## 1. User and problem

Same problem and users as Assignments 1 and 2. Student club members browse and reserve shared equipment; the equipment manager approves/rejects requests and checks returned items back in with a 4-item checklist. Assignment 3 ports the entire stack to **React + Express + MongoDB**, adds self-registration, damage & maintenance reports, and a manager summary dashboard, and deploys as a single Node web service on Render backed by MongoDB Atlas.

## 2. WDLC for Assignment 3

| Stage | What was done |
|---|---|
| Planning | Port A2 PHP + SQLite + vanilla JS app to MERN without losing any validation rule, status code, error code, or visual identity. Scope additions: self-registration, damage reports, summary dashboard, single-server deployment (`npm start` + Docker Compose `app` + `mongo`). |
| Analysis | Mapped every SQLite table/constraint to Mongoose schemas (`docs/data-mapping.md`) and every PHP endpoint to RESTful Express routes (`docs/api.md`). Identified standalone MongoDB concurrency difference (`BEGIN IMMEDIATE` → insert-then-recheck). |
| Design | Designed 4 Mongoose collections (`users`, `items`, `reservations`, `damageReports`), JWT httpOnly cookie + custom-header CSRF strategy, reusable React components, and a single-origin Express server serving both `/api` and `client/dist`. |
| Development | Express 4 + Mongoose + Zod backend with modular routes/middleware; React 19 + Vite + React Router client reusing A2's CSS variables, cards, dark theme, and 600px/960px breakpoints. |
| Testing | Jest + Supertest + `mongodb-memory-server` API suite covering A2 TC1–TC11 plus registration, rate limiting, NoSQL injection, damage reports, and summary; DB-free unit/middleware suite; Vitest + Testing Library tests for React components. |
| Deployment | Single Node web service on Render (`render.yaml`, `npm install && npm run build`, `npm start`) backed by MongoDB Atlas. Optional Docker Compose (`app` + internal `mongo:7`) is kept for local container runs — see [docs/deploy-render.md](docs/deploy-render.md). |
| Maintenance | Healthcheck endpoint (`/api/health`), structured error handling, strict env validation (`config.js` fails fast if required vars are missing). |

## 3. Client vs server responsibilities

| React Client (`client/`) | Express + MongoDB Server (`server/`) |
|---|---|
| Routing, responsive UI, dark/light theme (`localStorage`) | Persistent storage in MongoDB via Mongoose |
| Browser form hints + inline server per-field error rendering | Authoritative validation (Zod + Mongoose validators) |
| Sends `credentials: 'include'`, `Content-Type: application/json`, and `X-Requested-With: club-gear` | Verifies JWT httpOnly cookie, role, ownership, and CSRF header |
| Loading, empty, error (with Retry), and `aria-live` toast states | Conflict checks, status computation, bcrypt hashing, rate limiting |
| Hides manager controls from members (UX only) | Enforces RBAC and ownership on every endpoint (security) |

## 4. Architecture

```
Browser  ──HTTPS──>  Render Proxy  ──HTTP :$PORT──>  Express (single Node process)
                                                      ├── /api/*  -> REST API ──> MongoDB Atlas
                                                      └── /*      -> static React build (client/dist) + SPA fallback
```

In local development, `npm run dev` runs `nodemon` (Express on `:3000`) and Vite (`:5173`, proxying `/api` to `localhost:3000`). In production, one Express process serves both the API and the built React app from the same origin, so no CORS setup is needed.

## 5. Data model

```
users 1 ----< reservations >---- 1 items
  │                                  │
  └────< damageReports >─────────────┘
               │
               └── (optional) reservation
```

See [docs/data-mapping.md](docs/data-mapping.md) for the complete SQLite → MongoDB mapping table.

- Item status (`Available | Reserved | In use | Under repair`) remains **computed** on read from `condition` and approved reservation date ranges.
- Dates stay `YYYY-MM-DD` strings (in `Asia/Karachi` timezone) so range comparisons match A2 exactly.

## 6. Key design decisions

- **Standalone MongoDB race safety (insert-then-recheck):** Because standalone MongoDB does not support multi-document transactions like SQLite's `BEGIN IMMEDIATE`, reservation creation performs an overlap check, inserts the `pending` document, and immediately re-checks for any *earlier* overlapping `pending`/`approved` booking on the same item (`createdAt` + `_id` tie-breaker). If a conflict appeared concurrently, the newly inserted document is deleted and `409 conflict` is returned. Updates and manager approvals use atomic conditional `findOneAndUpdate` filters (`{ status: 'pending' }`) followed by a re-check and rollback if needed.
- **Role-based security & self-registration:** `POST /api/auth/register` uses Zod `.strip()` and forces `role: 'member'`. Manager accounts can only be created via the seed script. Identity always comes from the verified JWT cookie (`req.user`), never from the request body.
- **Same visual identity, zero CSS framework:** `client/src/styles.css` directly carries over A2's color palette, safety-yellow accent, card borders, badges, dark theme toggle, and 600px/960px breakpoints.
- **CSRF without server session state:** All write endpoints require both `Content-Type: application/json` and `X-Requested-With: club-gear` alongside `SameSite=Lax` cookies, rejecting otherwise with `403 code: 'csrf'`.
- **NoSQL injection defense:** A custom middleware rejects `$`-prefixed or dotted keys in `body`, `query`, and `params` before route handlers run, and inventory search text `q` is regex-escaped so it matches literally.
- **Error contract parity:** Every error uses `{ error, code, fields? }` with the same status codes and `code` strings as Assignment 2.
