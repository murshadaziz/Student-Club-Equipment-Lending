# Deploying Club Gear Room on an Azure Ubuntu VM

This guide deploys the full MERN stack (`mongo`, `api`, `web`) using Docker Compose on a single Ubuntu 22.04 or 24.04 VM behind one public origin (Nginx on port 80).

## Steps

1. **Create an Ubuntu VM in Azure** (`B1s` or `B2s` is enough). In the Network Security Group (NSG), open **inbound ports 22 and 80** (and 443 later if you add a domain with HTTPS). **Do not open ports 27017 or 5000.**

2. **SSH into the VM and install Docker + Compose plugin:**
   ```bash
   sudo apt update
   sudo apt install -y ca-certificates curl
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   # Log out and back in so docker group takes effect, then verify:
   docker --version
   docker compose version
   ```

3. **Clone the repository and check out `assignment-3`:**
   ```bash
   git clone https://github.com/murshadaziz/Student-Club-Equipment-Lending.git
   cd Student-Club-Equipment-Lending
   git checkout assignment-3
   ```

4. **Create `.env` from `.env.production.example` and fill in strong secrets:**
   ```bash
   cp .env.production.example .env
   openssl rand -hex 32   # use for JWT_SECRET
   openssl rand -base64 24 # use for MONGO_INITDB_ROOT_PASSWORD (URL-safe chars recommended)
   nano .env
   ```
   Make sure the password inside `MONGODB_URI` matches `MONGO_INITDB_ROOT_PASSWORD`, and keep `COOKIE_SECURE=false` while serving plain HTTP on the VM IP.

5. **Build and start the stack:**
   ```bash
   docker compose up -d --build
   docker compose ps
   ```

6. **Seed the demo data once:**
   ```bash
   docker compose exec api node scripts/seed.js --force
   ```

7. **Verify the deployment:**
   - Open `http://<VM public IP>` in your browser.
   - Check `http://<VM public IP>/api/health` — it should return `{"status":"ok","db":"connected",...}`.
   - Test logging in with `manager@club.test` / `clubgear` (or register a new member).

8. **Updating later:**
   ```bash
   git pull && docker compose up -d --build
   ```

9. **Optional HTTPS (with a domain):**
   Point a domain's `A` record to the VM's public IP, terminate TLS using Caddy or Certbot (opening port 443 in the NSG), then set `COOKIE_SECURE=true` in `.env` and restart:
   ```bash
   docker compose up -d
   ```

10. **Important cookie note:**
    `COOKIE_SECURE` **must stay `false`** while serving plain HTTP on the public IP. If set to `true` over HTTP, browsers will refuse to send the auth cookie and login will silently fail.

11. **Cost reminder:**
    **Stop/deallocate the VM** in the Azure portal after grading finishes to save credits.
