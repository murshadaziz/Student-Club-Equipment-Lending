# Deploying Club Gear Room on Render (with MongoDB Atlas)

One Node web service on Render serves both the built React app (`client/dist`) and `/api` on a single HTTPS origin (`https://<service>.onrender.com`).

A Blueprint file (`render.yaml`) is included at the repo root.

## 1. Set up MongoDB Atlas (free M0 cluster)

1. Sign in at [https://www.mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free **M0** cluster.
2. Under **Database Access**, create a database user (for example `clubgear_app`) with a strong password and **Read and write to any database** permissions.
3. Under **Network Access**, add **`0.0.0.0/0`** (allow access from anywhere) so Render's dynamic outbound IPs can connect.
4. Click **Connect → Drivers** on the cluster and copy your connection string:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/clubgear?retryWrites=true&w=majority
   ```
   *(Make sure the database name `clubgear` is included before the `?`, and URL-encode any special characters in the password.)*

## 2. Seed Atlas from your local machine

Run the seed script once from PowerShell on your computer:

```powershell
$env:MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/clubgear?retryWrites=true&w=majority"
$env:JWT_SECRET="temp"
npm run seed -- --force
```

This creates the 5 demo users (password `clubgear`), 8 items, 7 relative-date reservations, and 3 sample damage reports.

*(On macOS/Linux bash: `MONGODB_URI="..." JWT_SECRET="temp" npm run seed -- --force`.)*

## 3. Create the Render web service

1. Sign in at [https://render.com](https://render.com) and connect your GitHub repository (`murshadaziz/Student-Club-Equipment-Lending`).
2. Either click **New → Blueprint** (which reads `render.yaml` automatically), **or** click **New → Web Service** with these settings:
   - **Branch:** `assignment-3`
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Set these **Environment Variables** in the Render dashboard:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` |
| `COOKIE_SECURE` | `true` |
| `MONGODB_URI` | Your Atlas connection string from Step 1 *(never commit this)* |
| `JWT_SECRET` | A long random string (e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) *(never commit this)* |

*(Render injects `PORT` automatically and routes HTTPS traffic to the Express server listening on `0.0.0.0:$PORT`.)*

## 4. Verify the deployment

1. Wait for the first deploy to finish and report **Live**.
2. Open `https://<your-service>.onrender.com/api/health` — it should return HTTP `200` with JSON `{"status":"ok","db":"connected",...}`.
3. Open `https://<your-service>.onrender.com` and log in with `manager@club.test` / `clubgear` (or register a new member).
4. Refresh `/reservations` or `/reports` directly to confirm SPA fallback works.

## Notes

- **Free tier cold starts:** Render's free web services sleep after **~15 minutes of inactivity**. The first request after sleeping can take 30–60 seconds while the container wakes up.
- **Trust proxy & cookies:** In production (`NODE_ENV=production`), Express enables `app.set('trust proxy', 1)` so Render's HTTPS reverse proxy works correctly with rate limiting and `COOKIE_SECURE=true` (`httpOnly`, `SameSite=Lax`, `Secure` cookies).
- **Secrets:** Never commit `.env`, `MONGODB_URI`, or `JWT_SECRET` to git. `render.yaml` marks both secrets as `sync: false`.

## Optional: Local Docker Compose

The repo also includes an **optional** `Dockerfile`, `docker-compose.yml` (`app` + `mongo:7`), and `.env.production.example` for running locally in containers if you prefer:

```bash
cp .env.production.example .env
# Edit .env with strong values for MONGO_INITDB_ROOT_PASSWORD, MONGODB_URI, and JWT_SECRET
docker compose up -d --build
docker compose exec app node server/scripts/seed.js --force
```

Docker is not required for Render deployment.
