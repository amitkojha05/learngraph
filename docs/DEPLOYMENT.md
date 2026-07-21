# Deployment

## The Vercel question, answered first

**Vercel can host only the `frontend/` (Next.js).** It cannot run this backend: Vercel is a serverless platform, and LearnGraph's backend is a long-lived NestJS process holding open connections to Neo4j (bolt), Kafka (a consumer group must stay subscribed), Redis, and Postgres. Kafka consumers in particular are fundamentally incompatible with request-scoped serverless functions.

So the production shape is a split deployment:

```
Vercel (frontend)  ──HTTPS──►  Railway/Render (backend container)
                                   ├── Neon (PostgreSQL)
                                   ├── Neo4j Aura Free (graph)
                                   ├── Upstash (Redis)
                                   └── Kafka: see options below
```

Everything below has a free tier, so a public demo costs ₹0.

## Step 1 — managed data services (~15 min)

1. **PostgreSQL — [Neon](https://neon.tech)** (free tier): create a project, copy the connection string → `DATABASE_URL`. Tables are created automatically on first boot (`synchronize: true`).
2. **Neo4j — [Aura Free](https://neo4j.com/cloud/aura/)**: create a free instance, save the generated password. `NEO4J_URI` will look like `neo4j+s://xxxx.databases.neo4j.io` (the `+s` scheme is required — the driver handles TLS).
3. **Redis — [Upstash](https://upstash.com)** (free tier): create a database, copy the `rediss://...` URL → `REDIS_URL`. (Optional — the backend degrades gracefully without Redis; you lose streaks and cached counters only.)
4. **Kafka — pick one:**
   - **Simplest for a demo:** set `EVENTS_DRIVER=memory`. The event contract, consumer logic, mastery engine, and analytics are identical; events just flow over an in-process bus instead of a broker. Your local Docker setup still demonstrates real Kafka.
   - **Real managed Kafka:** [Confluent Cloud](https://confluent.cloud) (free credits for a basic cluster) or [Redpanda Cloud](https://redpanda.com) serverless. Create a topic `learning.events`, set `EVENTS_DRIVER=kafka` and `KAFKA_BROKERS=<bootstrap servers>`. Note: SASL-authenticated clusters need credentials wired into the `Kafka` client config in `backend/src/events/event-bus.service.ts` (add `ssl: true` and a `sasl` block) — a 10-line change.

## Step 2 — backend on Railway (or Render)

**Railway** ([railway.app](https://railway.app)):

1. New Project → Deploy from GitHub repo → set **Root Directory** to `backend`. Railway auto-detects the `Dockerfile`.
2. Add variables: `DATABASE_URL`, `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `REDIS_URL`, `EVENTS_DRIVER`, `KAFKA_BROKERS` (if kafka), `JWT_SECRET` (long random string), `AI_PROVIDER` + the matching API key, `PORT=4000`.
3. Networking → Generate Domain. Verify: `https://<your-backend>.up.railway.app/api/health` returns `{"ok":true,"neo4j":true,...}`.

**Render** works identically: New → Web Service → repo → root dir `backend` → environment Docker → same variables → health check path `/api/health`.

**Fly.io** alternative: `cd backend && fly launch` (it picks up the Dockerfile), then `fly secrets set ...`.

## Step 3 — frontend on Vercel

1. [vercel.com](https://vercel.com) → Add New Project → import the repo.
2. **Root Directory: `frontend`** (Framework Preset: Next.js is auto-detected).
3. Environment variable: `NEXT_PUBLIC_API_URL = https://<your-backend>.up.railway.app/api` — set it **before** the first build (it's baked in at build time; change it later by redeploying).
4. Deploy. Done — the app is live at `https://<project>.vercel.app`.

CORS is already open (`origin: true`) in `backend/src/main.ts`; for production lock it to your Vercel domain:

```ts
app.enableCors({ origin: ['https://<project>.vercel.app'] });
```

## Alternative: Kubernetes

`infra/k8s/` contains manifests for a cluster deployment (2 replicas each, health probes, Prometheus scrape annotations, resources). Build and push the two images, create the secret described in `namespace.yaml`, then:

```bash
kubectl apply -f infra/k8s/namespace.yaml
kubectl apply -f infra/k8s/backend.yaml -f infra/k8s/frontend.yaml
```

Data services should stay managed (Aura/Neon/Upstash/Confluent) rather than self-hosted in the cluster.

## Production checklist

- Strong `JWT_SECRET`; CORS locked to your frontend origin.
- TypeORM: switch `synchronize: true` → generated migrations before real users.
- Kafka in production: enable SASL/TLS in the kafkajs config; consider one topic per event family + a transactional outbox (see ARCHITECTURE.md).
- Point Grafana/Prometheus (or Railway metrics) at `/api/metrics`.
