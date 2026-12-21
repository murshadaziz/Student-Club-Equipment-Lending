# SPEC (fix pass): Assignment 3 — single-server deployment + audit

Applies on top of `SPEC-assignment-3.md`. Where this file and that one disagree, **this file wins**. Stay on branch `assignment-3`. Do not touch `main`, `assignment-1` or `assignment-2`.

## 1. Goal

One command starts everything, and I open `http://<server-ip>:<port>` in a browser. No separate client server, no Nginx, no second terminal.

```
npm install
npm run build     # builds the React client into client/dist
npm run seed      # demo data (needs MongoDB reachable)
npm start         # ONE Express process: API + React app on one port
```

## 2. Required changes

### 2a. Express serves the React build (production)
- In `server/src/app.js`, when `NODE_ENV=production` (or `client/dist` exists), serve `client/dist` with `express.static`.
- Mount all API routes under `/api` **before** the static handler.
- SPA fallback: any `GET` that does not start with `/api` and is not a file returns `client/dist/index.html` (so refreshing `/reservations` works).
- Unknown `/api/*` routes return JSON 404 (`{error, code:"not_found"}`), never the HTML page.
- Same origin means no CORS config is needed in production. Remove any CORS setup that is only there for separate hosting; keep it off by default.

### 2b. Root scripts
Add a root `package.json` (npm workspaces or plain scripts) with:

| Script | Does |
|---|---|
| `npm run dev` | server (nodemon) + Vite dev server together (use `concurrently`). Vite proxies `/api` to the server. Dev only. |
| `npm run build` | installs client deps if needed and runs `vite build` |
| `npm start` | `node server/src/server.js` (serves API + built client) |
| `npm run seed` | runs `server/scripts/seed.js` |
| `npm test` | server tests then client tests |

`npm start` must print the URL and port it is listening on, and listen on `0.0.0.0` (not only localhost) so the IP address works.

### 2c. Port and host
- `PORT` from env. Default `3000`.
- Production instructions use **port 80** so the URL is just `http://<ip>`. Document both ways:
  - Easy: `PORT=3000` and open port 3000 in the Azure NSG, visit `http://<ip>:3000`.
  - Port 80: `sudo setcap 'cap_net_bind_service=+ep' $(which node)` then `PORT=80`.
- Trust proxy setting only if actually behind a proxy. Not needed now.

### 2d. Remove the extra deployment pieces
- Delete Nginx config, the separate client Dockerfile, and any compose service for the web client.
- Replace `docker-compose.yml` with two services only: `app` (one Dockerfile: multi-stage, builds client, then runs the server serving it) and `mongo` (`mongo:7`, volume, auth, not exposed to the host).
- Also support a **no-Docker path** for the VM: install Node 22, run MongoDB via Docker (`docker run -d --name mongo -p 127.0.0.1:27017:27017 -v mongo_data:/data/db mongo:7`) or use a MongoDB Atlas URI in `MONGODB_URI`, then `npm install && npm run build && npm run seed && npm start`. Show `pm2` commands to keep it running after logout (`pm2 start npm --name clubgear -- start`, `pm2 save`, `pm2 startup`).

### 2e. Cookies over plain HTTP
- `COOKIE_SECURE` env controls the `Secure` flag. Default `false`. If it is `true` while the site is served over plain HTTP, login breaks silently, so log a warning at startup when `NODE_ENV=production` and `COOKIE_SECURE=true`.
- Cookie stays `httpOnly`, `SameSite=Lax`.

### 2f. Rewrite `docs/deploy-azure.md`
Short, exact, copy-paste steps for an Ubuntu VM:
1. Create VM, open inbound **22** and **3000** (or **80**) in the NSG. Never open 27017.
2. Install Node 22 and Docker (for Mongo only).
3. `git clone`, `git checkout assignment-3`.
4. `cp server/.env.example server/.env`, set `JWT_SECRET` and `MONGODB_URI`.
5. `npm install && npm run build && npm run seed && npm start`.
6. Visit `http://<public-ip>:<port>`. Check `/api/health`.
7. Keep alive with pm2. Update with `git pull && npm install && npm run build && pm2 restart clubgear`.
8. Stop/deallocate the VM after grading.
Update the README run section to match.

## 3. Audit pass (do this before reporting done)

Go through `SPEC-assignment-3.md` section by section and **verify, don't assume**. Fix anything missing or broken. Specifically check:

- [ ] Every A2 behaviour: validation rules, status codes (`validation` 422, `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409, `not_approved` 409, 405), error body shape.
- [ ] Overlap booking returns 409 and the insert-then-recheck race guard exists.
- [ ] Item status is computed (not stored) and matches the A2 rules.
- [ ] Regex special characters in item search `q` are escaped.
- [ ] Register always creates `member`; a `role` in the body is ignored. Passwords bcrypt-hashed, `passwordHash` never in any response.
- [ ] `{"email": {"$ne": null}}` on login does NOT log in.
- [ ] Members cannot read/edit/cancel others' reservations; members get 403 on manager routes.
- [ ] Damage reports: file, list (own vs all), resolve (manager only, twice → 409), major report sets item to `Needs repair`.
- [ ] `GET /api/summary` manager-only and shown on the dashboard.
- [ ] Invalid ObjectId in `:id` returns 400/404, never 500.
- [ ] Rate limit on login/register, `helmet`, body size limit, CSRF header check.
- [ ] Client: loading, empty, error and success states on every data view; role-aware UI; 404 page; responsive at 600/960px; dark theme; no `dangerouslySetInnerHTML`.
- [ ] `.env` is gitignored, no secrets in git history.
- [ ] `npm test` passes (server + client). Add any missing tests from the original spec section 10.
- [ ] `docs/api.md`, `docs/data-mapping.md`, `DESIGN.md`, `README.md` exist and match the final code (no mention of Nginx or two servers). Keep the AI-disclosure section and the TODO for the assigned rule if I haven't given it.

## 4. Verify the single-server flow yourself

From a clean clone: `npm install && npm run build && npm run seed && npm start`, then confirm with curl:
- `GET /` returns the React HTML
- `GET /reservations` returns the same HTML (SPA fallback)
- `GET /api/health` returns JSON 200
- `GET /api/nope` returns JSON 404
- login as `manager@club.test` / `clubgear` works and the cookie is set

Report the results of those five checks in your final message, plus any checklist item you could not complete.

## 5. Commits
Small commits with clear messages (e.g. "Serve React build from Express", "Add root scripts", "Replace nginx compose with app+mongo", "Rewrite Azure deploy doc"). Tag the final commit `a3-submission`.
