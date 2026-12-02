# SupplySphere — Local Setup

## Requirements

- Node.js 18 or newer (VPS already has Node v18.19.1)
- npm
- MongoDB running locally, or a MongoDB Atlas connection string
- Docker and Docker Compose (for the full stack, optional for local dev)

## 1. Clone the repository

```bash
git clone https://github.com/mehdi-110/SupplySphere.git
cd SupplySphere
```

## 2. Backend setup

```bash
cd server
cp .env.example .env
```

Edit `server/.env` and set the values below. Do not commit the real
`.env` file. It is in `.gitignore`.

| Variable | Example | Notes |
| --- | --- | --- |
| `PORT` | `5000` | Backend port |
| `MONGODB_URI` | `mongodb://localhost:27017/supplysphere` | Local MongoDB, or Atlas URI |
| `JWT_SECRET` | `change-this-to-a-long-random-string` | Long random string, keep secret |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_URL` | `http://localhost:5173` | Frontend origin for CORS |
| `OLLAMA_URL` | `http://localhost:11434` | Local Ollama, optional for dev |
| `CHATWOOT_URL` | `http://localhost:3000` | Local Chatwoot, optional for dev |

```bash
npm install
npm run dev
```

The backend runs on `http://localhost:5000` by default.

## 3. Frontend setup

Open a second terminal:

```bash
cd client
cp .env.example .env
```

| Variable | Example | Notes |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:5000/api` | Backend API base URL |

```bash
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` by default (Vite).

## 4. MongoDB

Local option:

```bash
docker run -d --name supplysphere-mongo -p 27017:27017 \
  -v supplysphere-mongo-data:/data/db mongo:7
```

Or use the `mongo` service in `docker-compose.yml`.

## 5. Docker Compose (full stack, optional)

```bash
docker compose up -d
```

This starts MongoDB, the backend, the frontend, Chatwoot and Ollama
as defined in `docker-compose.yml`. The file is a skeleton in Step 1;
service images and health checks are added as the services are built.

## 6. Chatwoot and Ollama (optional for local dev)

- Chatwoot: self-hosted on Docker. See the Chatwoot documentation for
  its own environment variables. No paid plan or API key is used.
- Ollama: install Ollama, then pull a small model, for example:

```bash
ollama pull llama3.2:3b
```

Do not pull a large (70B-class) model on a small disk.

## 7. WhatsApp notifications (optional for local dev)

- whatsapp-web.js is unofficial and free. It logs in by QR code scan.
- Use a separate test number, never a personal main number.
- Session files are in `.gitignore` and must never be committed.

## Troubleshooting

- `npm: command not found` — Node is installed without npm on the VPS.
  Install npm for the matching Node version, or install Node via nvm.
- `docker: command not found` — Docker is not installed on the VPS yet.
  Install Docker Engine and the Compose plugin before deploying.
- MongoDB connection refused — check `MONGODB_URI` and that MongoDB
  is running on the expected port.
- CORS errors in the browser — check `CLIENT_URL` in `server/.env`
  matches the frontend origin.
