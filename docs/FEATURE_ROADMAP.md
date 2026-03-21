# LLM Gateway — Feature Roadmap

> Based on SRS v1.0 (March 21, 2026)
> Adapted for: **OpenAI + Groq** providers | **Python (uv)** backend | **Next.js** frontend

---

## Available API Keys

| Provider | Key | Role |
|----------|-----|------|
| OpenAI | `OPENAI_API_KEY` | Primary |
| OpenAI | `BACKUP_OPENAI_API_KEY` | Backup / Failover |
| Groq | `GROQ_KEY1` | Primary |
| Groq | `GROQ_KEY2` | Backup / Rotation |

---

## Phase 1 — Foundation (Week 1–2)

### 1.1 Backend Skeleton
- [x] Python project setup with `uv` package manager
- [ ] FastAPI application with CORS, health check (`/health`)
- [ ] Configuration management (`.env` loading via `pydantic-settings`)
- [ ] Structured JSON logging with correlation IDs
- [ ] Docker Compose for Redis + PostgreSQL (optional for POC, can start with in-memory)

### 1.2 Core Chat Completion Proxy
- [ ] `POST /v1/chat/completions` — unified endpoint accepting OpenAI-compatible requests
- [ ] Provider abstraction layer (OpenAI adapter, Groq adapter)
- [ ] Request/response model translation between providers
- [ ] Streaming support (SSE) for both providers
- [ ] Non-streaming JSON response support
- [ ] Model mapping table (e.g., `gpt-4o` → OpenAI, `llama-3.3-70b-versatile` → Groq)

### 1.3 Frontend Dashboard Shell
- [ ] Next.js app layout with TailwindCSS + sidebar navigation
- [ ] Dashboard home page with system overview cards
- [ ] Chat playground page (send requests through the gateway)
- [ ] API connection to backend

**Deliverable**: Send a chat request through the gateway, get a response from either provider.

---

## Phase 2 — Key Pool & Rotation (Week 2–3)

### 2.1 API Key Pool Manager
- [ ] Key registry with health state tracking (`active`, `rate-limited`, `degraded`, `disabled`)
- [ ] Least-loaded key selection algorithm
- [ ] Rate limit tracking per key (RPM, TPM from response headers)
- [ ] Automatic cooldown on 429 responses (respect `Retry-After` header)
- [ ] Key health degradation detection (>20% error rate in 5-min window)
- [ ] Manual key enable/disable via API

### 2.2 Key Management API
- [ ] `GET /v1/keys` — list all keys (masked, showing last 4 chars)
- [ ] `POST /v1/keys` — add a new key to the pool
- [ ] `PATCH /v1/keys/{id}` — enable/disable a key
- [ ] `GET /v1/keys/{id}/stats` — per-key usage statistics

### 2.3 Frontend — Key Pool Dashboard
- [ ] Key pool overview with health indicators (green/yellow/red)
- [ ] Per-key utilization gauges (RPM used vs. limit)
- [ ] Key status toggle (enable/disable)
- [ ] Add new key form

**Deliverable**: Multiple keys rotating automatically; dashboard shows real-time key health.

---

## Phase 3 — Request Queue & Concurrency Control (Week 3–4)

### 3.1 Request Queue Engine
- [ ] In-memory async queue (upgrade to Redis/BullMQ-equivalent later)
- [ ] Configurable max concurrency per provider (default: 10)
- [ ] Priority levels: `critical` > `high` > `normal` > `low` > `batch`
- [ ] Request lifecycle states: `received` → `queued` → `processing` → `streaming` → `completed` / `failed`
- [ ] Queue depth limits with back-pressure (503 when full)
- [ ] Request timeout enforcement (default: 30s for non-streaming, 120s for streaming)

### 3.2 Request Tracking API
- [ ] `GET /v1/requests` — paginated request history with filters
- [ ] `GET /v1/requests/{id}` — single request details (timing, retries, provider used)
- [ ] `GET /v1/queue/stats` — current queue depth, processing count, throughput

### 3.3 Frontend — Queue Monitor
- [ ] Real-time queue depth visualization (line chart)
- [ ] Per-priority breakdown bar chart
- [ ] Request explorer table (searchable, filterable, expandable rows)
- [ ] Request detail modal (timing breakdown, retry history)

**Deliverable**: Concurrent requests queued and processed with controlled parallelism.

---

## Phase 4 — Retry & Failover (Week 4–5)

### 4.1 Retry Engine
- [ ] Exponential backoff with decorrelated jitter
- [ ] Configurable max retries per priority level (critical=5, normal=3, batch=1)
- [ ] Retryable error classification (429, 500, 502, 503, 529, timeouts)
- [ ] Non-retryable errors pass through immediately (400, 401, 403)
- [ ] Budget-based retry limiting (max 20% of traffic can be retries)

### 4.2 Multi-Provider Failover
- [ ] Circuit breaker per provider (closed → open → half-open)
  - Open after 5 failures in 60 seconds
  - Half-open probe after 30 seconds
  - Close after 3 consecutive successes
- [ ] Failover chain: Primary Provider → Secondary Provider → Backup Keys → Error
- [ ] Automatic provider preference based on model requested
- [ ] Cross-provider request translation (OpenAI ↔ Groq format mapping)

### 4.3 Frontend — Provider Health
- [ ] Provider status cards with circuit breaker state indicators
- [ ] Failover event timeline
- [ ] Retry rate chart (retries vs. total requests)

**Deliverable**: System survives a provider outage by automatically failing over.

---

## Phase 5 — Caching (Week 5)

### 5.1 Exact-Match Cache
- [ ] Cache key generation: hash of (model, messages, temperature, top_p, max_tokens)
- [ ] Configurable TTL (default: 1 hour)
- [ ] In-memory LRU cache (upgrade to Redis later)
- [ ] Cache bypass header (`X-Cache-Control: no-cache`)
- [ ] Cache hit/miss tracking

### 5.2 Cache Management API
- [ ] `GET /v1/cache/stats` — hit rate, entry count, memory usage
- [ ] `DELETE /v1/cache` — flush entire cache
- [ ] `DELETE /v1/cache/{key}` — invalidate specific entry

### 5.3 Frontend — Cache Dashboard
- [ ] Cache hit rate gauge (real-time)
- [ ] Cache size and entry count
- [ ] Recent cache hits/misses log

**Deliverable**: Repeated identical requests served from cache with <5ms latency.

---

## Phase 6 — Observability & Load Shedding (Week 5–6)

### 6.1 Metrics & Monitoring
- [ ] Prometheus-compatible `/metrics` endpoint
- [ ] Key metrics: request count, latency histograms (TTFT, total), error rates, queue depth, cache hit rate
- [ ] Per-provider, per-model, per-key breakdowns
- [ ] Health check endpoint (`/health`) with detailed system status

### 6.2 Load Shedding
- [ ] System load levels: `normal` → `elevated` → `high` → `critical`
- [ ] Graceful degradation: reject low-priority requests first
- [ ] Configurable thresholds based on queue depth and error rate

### 6.3 Frontend — Full Observability Dashboard
- [ ] System overview: request throughput, avg latency, error rate, active users
- [ ] Latency distribution charts (P50, P95, P99)
- [ ] Provider comparison view
- [ ] Real-time WebSocket updates for live metrics
- [ ] Alert/event log

**Deliverable**: Complete observability into system behavior under load.

---

## Tech Stack Summary

| Layer | Technology |
|-------|-----------|
| **Backend** | Python 3.12+, FastAPI, uv (package manager) |
| **Queue** | asyncio Queue (POC) → BullMQ/Redis (production) |
| **Cache** | In-memory LRU (POC) → Redis (production) |
| **Database** | SQLite (POC) → PostgreSQL (production) |
| **Frontend** | Next.js 16, React 19, TailwindCSS, Recharts |
| **Providers** | OpenAI (GPT-4o, GPT-4o-mini), Groq (Llama 3.3 70B, Mixtral) |

---

## Quick Start (after setup)

```bash
# Backend
cd backend
uv run fastapi dev main.py

# Frontend
cd frontend
npm run dev
```

Open `http://localhost:3000` for the dashboard, backend runs on `http://localhost:8000`.
