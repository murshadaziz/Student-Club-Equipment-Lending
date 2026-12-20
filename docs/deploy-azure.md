# Deploying Club Gear Room on an Azure Ubuntu VM

One Express process serves both the built React app (`client/dist`) and `/api` on a single port.

## Option A: No-Docker app path (Node 22 + pm2 + MongoDB)

1. **Create an Ubuntu VM in Azure** (`B1s` or `B2s`). In the Network Security Group (NSG), open **inbound ports 22 and 3000** (or **80** if using port 80 below). **Never open port 27017.**

2. **SSH in and install Node 22 and Docker (for MongoDB only):**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs git curl
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   # Log out and back in so the docker group takes effect
   ```
   Start MongoDB bound to localhost only:
   ```bash
   docker run -d --name mongo --restart unless-stopped \
     -p 127.0.0.1:27017:27017 \
     -v mongo_data:/data/db \
     mongo:7
   ```
   *(Alternatively, skip Docker and paste a MongoDB Atlas connection string into `MONGODB_URI`.)*

3. **Clone the repository and check out `assignment-3`:**
   ```bash
   git clone https://github.com/murshadaziz/Student-Club-Equipment-Lending.git
   cd Student-Club-Equipment-Lending
   git checkout assignment-3
   ```

4. **Configure environment variables:**
   ```bash
   cp server/.env.example server/.env
   openssl rand -hex 32
   nano server/.env
   ```
   Set:
   - `NODE_ENV=production`
   - `PORT=3000` (or `80` — see port 80 note below)
   - `MONGODB_URI=mongodb://127.0.0.1:27017/clubgear` (or your Atlas URI)
   - `JWT_SECRET=<output of openssl rand -hex 32>`
   - `COOKIE_SECURE=false` *(must stay `false` over plain HTTP, otherwise login cookies are blocked)*

5. **Install, build, seed, and start:**
   ```bash
   npm install
   npm run build
   NODE_ENV=development npm run seed
   npm start
   ```
   *(In production `NODE_ENV=production`, pass `--force`: `node server/scripts/seed.js --force`.)*

6. **Verify:**
   Open `http://<VM-public-ip>:3000` (or `http://<VM-public-ip>` on port 80) and check `http://<VM-public-ip>:3000/api/health`.

7. **Keep alive with pm2 & update procedure:**
   ```bash
   sudo npm install -g pm2
   pm2 start npm --name clubgear -- start
   pm2 save
   pm2 startup
   ```
   To update later:
   ```bash
   git pull && npm install && npm run build && pm2 restart clubgear
   ```

   **Optional — serve on port 80 (`http://<VM-public-ip>`):**
   ```bash
   sudo setcap 'cap_net_bind_service=+ep' $(which node)
   ```
   Set `PORT=80` in `server/.env`, open port `80` in the Azure NSG, and run `pm2 restart clubgear --update-env`.

8. **Stop/deallocate the VM** in the Azure portal after grading to save credits.

## Option B: Docker Compose (`app` + `mongo` only)

1. Open inbound ports **22** and **3000** (or **80**) in the NSG. Never open `27017`.
2. Install Docker + Compose plugin, clone repo, `git checkout assignment-3`.
3. Copy and edit env:
   ```bash
   cp .env.production.example .env
   nano .env   # set strong MONGO_INITDB_ROOT_PASSWORD, matching MONGODB_URI, and JWT_SECRET
   ```
   *(Set `PORT=80` in `.env` if you want `http://<VM-public-ip>` with no port number.)*
4. Start both services:
   ```bash
   docker compose up -d --build
   docker compose exec app node server/scripts/seed.js --force
   ```
5. Verify `http://<VM-public-ip>:<port>` and `/api/health`.
6. Update later: `git pull && docker compose up -d --build`.
7. Stop/deallocate the VM after grading.
