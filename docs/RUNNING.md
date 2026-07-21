# Running LearnGraph

Two ways to run it: **Path A** (everything in Docker, one command) and **Path B** (infra in Docker, apps on your machine with hot reload — best for development).

## Prerequisites

- Docker Desktop (or Docker Engine 24+ with Compose v2)
- For Path B additionally: Node.js 20+

No API keys are required. Without keys the app runs in **mock AI mode**: concept extraction uses markdown headings / term frequency, and quizzes are generated from the graph structure itself. Everything else (Neo4j, Kafka, mastery engine, SM-2 scheduling, analytics) is fully real. To use real AI, put `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY=sk-ant-...` (or `AI_PROVIDER=openai` + `OPENAI_API_KEY`) in `.env`.

## Path A — full stack in Docker

```bash
git clone <your-repo-url> learngraph && cd learngraph
cp .env.example .env          # edit if you want real AI
docker compose up --build
```

First build takes a few minutes (Neo4j and Kafka images are large). When logs settle:

| URL | What |
|---|---|
| http://localhost:3000 | LearnGraph UI |
| http://localhost:4000/api/health | Backend health (`neo4j: true`, `eventsDriver: "kafka"` expected) |
| http://localhost:7474 | Neo4j Browser (neo4j / learngraph) |
| http://localhost:9090 | Prometheus |
| http://localhost:3001 | Grafana (admin / admin — add Prometheus datasource `http://prometheus:9090`) |

**Smoke test (2 minutes):**

1. Register an account at http://localhost:3000.
2. **Content → Load sample content.** Status flips `processing → ready` within a few seconds; 10 concepts land in Neo4j.
3. **Graph** — the prerequisite chain from Arrays to System Design renders; click a node.
4. **Quiz → Let the engine pick** — answer a few questions. Each answer publishes `QuestionAnswered` to the `learning.events` Kafka topic.
5. **Dashboard** — mastery, due reviews, and streak have updated (that's the Kafka consumer, not the request path).
6. **Path** — target `System Design Basics`; you get a topologically sorted plan with your mastery overlaid.
7. **Tutor** — ask "What should I learn before Dynamic Programming?" and expand the reasoning trace.
8. **Analytics** — bottleneck bars (Cypher traversal) and event counters.

Verify events are really flowing through Kafka:

```bash
docker compose exec kafka /opt/bitnami/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 --topic learning.events --from-beginning
```

## Path B — infra-lite development (hot reload)

Run only the data services in Docker, apps on your machine:

```bash
docker compose up -d postgres neo4j redis        # kafka optional, see below
```

Backend:

```bash
cd backend
npm install
EVENTS_DRIVER=memory npm run start:dev           # in-process event bus, same contract as Kafka
# or, with Kafka running via `docker compose up -d kafka`:
# EVENTS_DRIVER=kafka KAFKA_BROKERS=localhost:9092 npm run start:dev
```

Note: the compose Kafka advertises `kafka:9092` (container-network name). For host access add `127.0.0.1 kafka` to `/etc/hosts`, or just use `EVENTS_DRIVER=memory` during development — the mastery engine consumes the identical event contract either way.

Frontend:

```bash
cd frontend
npm install
npm run dev            # http://localhost:3000, talks to http://localhost:4000/api
```

## Environment variables

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `4000` | Backend port |
| `JWT_SECRET` | `dev-secret` | Set a real value outside dev |
| `DATABASE_URL` | `postgresql://learngraph:learngraph@localhost:5432/learngraph` | Tables auto-sync on boot |
| `NEO4J_URI` / `NEO4J_USER` / `NEO4J_PASSWORD` | `bolt://localhost:7687` / `neo4j` / `learngraph` | Aura URIs use `neo4j+s://` |
| `REDIS_URL` | `redis://localhost:6379` | Optional — app degrades gracefully without it |
| `EVENTS_DRIVER` | `memory` | `kafka` or `memory` |
| `KAFKA_BROKERS` | `localhost:9092` | Comma-separated |
| `AI_PROVIDER` | `mock` | `mock`, `anthropic`, or `openai` |
| `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` | — | Required for the matching provider |
| `AI_MODEL` | provider default | Override the LLM model |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api` | Frontend → backend URL (build-time for the frontend) |

## Troubleshooting

**`/api/health` shows `neo4j: false`** — Neo4j takes 30–60s to accept connections on first boot; the backend probes once at startup, so restart it after Neo4j is up: `docker compose restart backend`.

**Kafka logs `falling back to in-memory bus`** — Kafka wasn't reachable at boot. Same fix: `docker compose restart backend` once Kafka is up. The app keeps working either way.

**Port already in use** — 3000/4000/5432/6379/7474/7687/9092 must be free, or edit the port mappings in `docker-compose.yml`.

**Quiz says a concept "is not in your knowledge graph yet"** — ingest content covering it first (the generator refuses to invent nodes; questions must reference real graph nodes).

**PDF text comes out empty** — scanned/image-only PDFs have no extractable text layer; paste the text or use markdown instead (OCR is out of scope for v1).

**Real AI returns malformed output** — the backend logs a warning and falls back to mock generation for that request; nothing crashes.

**Wipe all data** — `docker compose down -v` removes the Postgres and Neo4j volumes.
