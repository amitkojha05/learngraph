# Architecture

## Module map (backend)

```
src/
├── ai/         LLM providers (Anthropic/OpenAI via raw fetch) + deterministic mock mode + embeddings
├── auth/       JWT auth (register/login/me), bcrypt hashing
├── content/    Ingestion pipeline: chunk → embed → extract concepts → Neo4j upsert → DocumentIngested event
├── graph/      Neo4j driver + Cypher: upserts, prerequisite closure, bottleneck traversals, neighborhoods
├── quiz/       Graph-grounded question generation, adaptive selection, grading → QuestionAnswered event
├── events/     Event bus: Kafka producer + `mastery-engine` consumer group, or in-process bus (same contract)
├── mastery/    Event consumer: EMA mastery scores, SM-2 scheduling, streaks/counters in Redis
├── path/       Prerequisite closure → Kahn topological sort → mastery overlay
├── tutor/      LangGraph-style pipeline: match-concepts → vector-retrieve → graph-context → mastery-lookup → synthesize
├── analytics/  Cypher bottlenecks + Postgres struggle stats + Redis event counters
└── common/     Auth guard, Redis wrapper (graceful degradation), Prometheus registry, health/metrics
```

## The event-driven core

The request path never mutates mastery. Grading a quiz answer does exactly two things synchronously: persist the `Attempt` row and publish an event.

```
POST /quiz/answer
   └─ grade → save Attempt → publish QuestionAnswered ──► topic learning.events
                                                              │
                                       consumer group `mastery-engine`
                                                              │
                        ┌─────────────────────────────────────┼───────────────────────┐
                  EMA mastery update                  SM-2 rescheduling         Redis streaks +
                  (may emit ConceptMastered /         (dueAt for reviews)       per-type counters +
                   ConceptForgotten — new events)                               Prometheus counters
```

Event types: `SessionStarted`, `DocumentIngested`, `QuestionGenerated`, `QuestionAnswered`, `HintRequested`, `ConceptMastered`, `ConceptForgotten`, `TutorAsked`. All share one topic (`learning.events`) keyed by `userId`, so a user's events stay ordered within a partition.

`EVENTS_DRIVER=memory` swaps the transport for an in-process emitter behind the same `publish`/`subscribe` interface — the consumer code is byte-identical. This keeps the demo deployable on free tiers and makes the transport an infrastructure decision rather than an architectural one.

## Mastery math

**Score** is an exponential moving average clamped to [0,1]:
`score ← score + w·(outcome − score)` with `w` = 0.2 (easy), 0.3 (medium), 0.4 (hard/interview) and outcome ∈ {0,1}. Thresholds: ≥ 0.8 mastered, < 0.5 weak. Threshold crossings emit `ConceptMastered` / `ConceptForgotten` — events producing events, which is how "forgotten concepts" resurface in the adaptive queue.

**Scheduling** is textbook SM-2: quality q = 5 (correct < 20s), 4 (correct), 2 (incorrect). q < 3 resets reps and schedules a 10-minute retry; otherwise intervals go 1 day → 6 days → `round(interval × EF)` with `EF ← max(1.3, EF + 0.1 − (5−q)(0.08 + (5−q)·0.02))`. The adaptive picker (`GET /quiz/next`) serves due reviews first, then the weakest concept, then recent material.

## Graph model

One label, one relationship: `(:Concept {userId, name, summary})-[:REQUIRES]->(:Concept)`, with a uniqueness constraint on `(userId, name)`. Everything interesting is a traversal:

- **Learning path**: `(target)-[:REQUIRES*0..12]->()` closure, then Kahn's algorithm in the service (Cypher collects the subgraph; the sort stays in TypeScript where it's testable).
- **Bottlenecks**: `(c)<-[:REQUIRES*1..8]-(d)` — concepts with the largest transitive dependent sets.
- **Failure-prone prerequisites**: graph output joined against Postgres mastery/attempt stats in the service layer (each store answers the question it's good at).

## Tutor pipeline

Five explicit nodes, each appending to a trace the UI renders:

1. **match-concepts** — exact-name match of graph concepts in the question, falling back to embedding similarity over concept names.
2. **vector-retrieve** — cosine top-k over the learner's own chunks.
3. **graph-context** — one-hop `REQUIRES` neighborhood (prereqs + unlocks) of matched concepts.
4. **mastery-lookup** — live scores for matched concepts *and their prerequisites* (so the tutor can say "you're weak on the prerequisite, not the topic").
5. **synthesize** — LLM completion over the assembled context (mock mode returns the grounded context itself).

This is deliberately LangGraph-*style* rather than LangGraph: the state machine is ~80 lines and fully visible. Swapping node 5 (or the whole pipeline) for `@langchain/langgraph`'s `StateGraph` requires no changes elsewhere — the trace contract stays the same.

## MVP shortcuts and their production upgrades

Honest list — useful in interviews, since each shortcut was a conscious trade:

| v1 choice | Why | Production upgrade |
|---|---|---|
| Embeddings as Postgres `float8[]`, cosine in TypeScript | Zero extensions, runs anywhere, fine at demo scale | pgvector + HNSW index; move similarity into SQL |
| Hashed bag-of-words embeddings in mock mode | Deterministic, offline | Real embedding model (already wired for OpenAI) |
| Single Kafka topic, one consumer group | Simple ops, per-user ordering via key | Topic per event family; separate consumer groups for mastery / analytics / notifications; schema registry |
| Publish-after-commit (no outbox) | Acceptable for learning events | Transactional outbox + Debezium for exactly-once semantics |
| TypeORM `synchronize: true` | Fast iteration | Generated migrations in CI |
| Hand-rolled tutor state machine | Transparent, traceable | `@langchain/langgraph` StateGraph at the documented seam |
| JWT in localStorage | Simple demo auth | httpOnly refresh cookies + short-lived access tokens |
| Inline `await` for LLM calls in ingestion (fire-and-forget task) | One process | Dedicated worker consuming `DocumentUploaded` events; retries + DLQ |

## Frontend

Next.js 14 App Router, all data via a 40-line fetch wrapper against the REST API. The knowledge graph view is d3-force in an SVG (no chart framework). Design system: ink/panel dark palette, Space Grotesk + IBM Plex Sans/Mono, mastery encoded as node border color (gray untested → rose weak → amber learning → teal mastered), animated dashed `REQUIRES` edges (disabled under `prefers-reduced-motion`).
