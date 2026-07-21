# LearnGraph — Adaptive Learning Graph Engine

An AI-powered learning platform that builds a **knowledge graph** from your educational content, identifies **prerequisite gaps**, generates **adaptive quizzes**, and continuously updates a **mastery model** through an **event-driven backend**.

Upload notes → concepts and `REQUIRES` edges land in Neo4j → quizzes are generated against the graph → every answer becomes a `QuestionAnswered` event on Kafka → a consumer updates mastery (EMA) and spaced-repetition schedules (SM-2) → learning paths and a graph-aware tutor adapt in real time.

**Runs end-to-end with zero API keys** (deterministic mock AI mode). Set `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` to switch to real LLM extraction, quiz generation, and tutoring.

## Architecture

```
                PDFs / Markdown / Pasted notes
                            │
                    Content Ingestion  ──────► chunks + embeddings (PostgreSQL)
                            │
                LLM / heuristic extraction
                            │
              Knowledge Graph (Neo4j: Concept ─REQUIRES→ Concept)
                            │
        ┌───────────────────┼──────────────────────┐
        │                   │                      │
  Quiz Generator      Path Planner           Graph-aware Tutor
  (graph-grounded)    (topo sort +           (concepts + vectors +
        │              mastery overlay)       mastery → LLM)
        │
  QuestionAnswered / ConceptMastered / DocumentIngested / ...
        │
   Kafka topic `learning.events`  (or in-process bus in infra-lite mode)
        │
   Mastery Engine consumer ──► EMA scores + SM-2 review schedule (PostgreSQL)
                            └─► streaks + counters (Redis)
                            └─► Prometheus metrics (/api/metrics)
```

## Features

| Plan feature | Where it lives |
|---|---|
| Knowledge graph generation (PDF/markdown/text) | `backend/src/content` → `backend/src/graph` (Neo4j) |
| AI quiz generator, 5 difficulty levels, graph-node grounded | `backend/src/quiz` + `backend/src/ai` |
| Adaptive learning via events (mastery, weak/forgotten concepts, review schedule) | `backend/src/events` + `backend/src/mastery` |
| Learning path planner (prerequisite closure → topological order) | `backend/src/path` |
| AI tutor reasoning over Neo4j + vector search + mastery + mistakes | `backend/src/tutor` (LangGraph-style node pipeline with visible trace) |
| Graph analytics (bottlenecks, failure-prone prerequisites) | `backend/src/analytics` + Cypher in `graph.service.ts` |
| Event-driven backend (Kafka producers/consumers) | `backend/src/events/event-bus.service.ts` |
| Observability | Prometheus counters/histograms at `/api/metrics`, Grafana in compose |

## Quickstart (Docker Compose)

Requires Docker Desktop (or Docker Engine + Compose v2).

```bash
cp .env.example .env        # optional: add ANTHROPIC_API_KEY for real AI
docker compose up --build
```

Then open **http://localhost:3000**, create an account, click **Content → Load sample content**, and watch the graph, quizzes, paths, tutor, and analytics come alive. Neo4j Browser: http://localhost:7474 (neo4j / learngraph) · Prometheus: http://localhost:9090 · Grafana: http://localhost:3001 (admin / admin).

Full run instructions, an infra-lite dev mode, and troubleshooting: **[docs/RUNNING.md](docs/RUNNING.md)**
Hosting (Vercel + managed services): **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**
Design decisions and scaling notes: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**

## Tech stack

**Backend** NestJS · TypeScript · PostgreSQL (TypeORM) · Neo4j · Kafka (kafkajs) · Redis · Prometheus
**AI** Anthropic / OpenAI APIs via raw HTTPS, embeddings + cosine retrieval, deterministic mock mode
**Frontend** Next.js 14 (App Router) · React 18 · Tailwind · d3-force graph visualization
**Infra** Docker Compose · Kubernetes manifests · GitHub Actions CI · Grafana

## API surface

All routes are prefixed with `/api`; everything except `/auth/*`, `/health`, `/metrics` requires `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login` | JWT auth |
| GET | `/auth/me` | Current user |
| POST | `/content/text` · `/content/upload` · `/content/sample` | Ingest markdown/text, PDF/MD/TXT file, or bundled sample |
| GET | `/content` · `/content/:id` | List documents / poll ingestion status |
| GET | `/graph` · `/graph/concepts` | Nodes + `REQUIRES` edges / concept names |
| POST | `/quiz/generate` | Generate questions for a concept + difficulty |
| GET | `/quiz/next` | Adaptive pick: due reviews → weakest concept → recent |
| POST | `/quiz/answer` | Grade + publish `QuestionAnswered` event |
| GET | `/mastery` | Per-concept scores, statuses, due reviews |
| GET | `/path?target=X` | Prerequisite-first learning path with mastery overlay |
| POST | `/tutor/ask` | Graph-aware tutoring with reasoning trace |
| GET | `/analytics/overview` | Bottlenecks, struggles, event counters |
| POST | `/events/:type` | Client-publishable events (`SessionStarted`, `HintRequested`) |
| GET | `/health` · `/metrics` | Liveness + Prometheus |

## Scope: what's real vs. simplified

This is a working v1 built for depth over breadth — and it's honest about its shortcuts (each has a documented upgrade path in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)):

- **Vector search** stores embeddings as Postgres float arrays with cosine similarity computed in the service — correct and fast at demo scale; the production upgrade is pgvector with an HNSW index.
- **Tutor orchestration** is a hand-rolled, LangGraph-*style* pipeline of explicit named nodes with a visible trace. The synthesize step is the documented swap-in point for `@langchain/langgraph`.
- **Mock AI mode** uses deterministic heuristics (markdown headings → concept chain; graph-grounded template questions) so the entire event pipeline is demoable offline.
- **Schema** uses TypeORM `synchronize: true` for dev; production should switch to migrations.

## Roadmap (stretch goals from the original plan)

Multi-agent study planner (LangGraph) · FSRS scheduling upgrade · streaming AI responses · voice tutor · collaborative study groups · real-time analytics dashboard · offline sync.

## License

MIT © 2026 Amit Kumar Ojha
