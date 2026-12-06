<p align="center">
  <img src="doc/ragers-readme-banner.png" alt="Ragers — Enterprise RAG Boilerplate" width="100%">
</p>

# Ragers

A Rust + React boilerplate for an operational, enterprise-grade RAG (Retrieval-
Augmented Generation) service: ingest PDFs and structured data from an external
system (an ERP/CRM, simulated here), index them in Qdrant, and answer questions
grounded strictly in what's indexed — with citations, multi-tenant isolation,
OAuth2 for external clients, and a persisted chat UI in the admin panel.

Forked from the sibling [Filers](../boilerplate-rust-api) boilerplate — auth,
RBAC, API clients/OAuth2, sessions, and the admin shell are shared 1:1; the
file-processing/OCR modules were dropped and a `rag` module (chunking,
embeddings, vector search, answer generation) was added in their place.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Documentation](#documentation)
- [Quick start (dev)](#quick-start-dev)
- [Configuration](#configuration)
- [RAG API](#rag-api)
- [Chat](#chat)
- [Security](#security)
- [Development](#development)
- [Production](#production)
- [Project layout](#project-layout)

## Features

- **PDF ingestion** (`POST /api/rag/documents`): extract → chunk → embed →
  store in Qdrant, with per-document status tracking (`pending` → `chunking`
  → `embedding` → `ready`/`failed`).
- **ERP/CRM sync** (`POST /api/rag/sync/erp`): pull products + orders from an
  external database this API doesn't own and ingest them through the exact
  same pipeline as a PDF — idempotent by title, so re-running a sync updates
  in place instead of piling up duplicates.
- **Grounded Q&A** (`POST /api/rag/query`): retrieval scoped by owner and
  optionally by `document_ids`, with inline `[n]` citations and an explicit
  "not in the indexed sources" answer instead of a guess.
- **Opt-in PII redaction** at ingest time (emails, IBANs, Spanish DNI/NIE,
  card numbers, phone numbers) — see [Security](#security).
- **Persisted chat threads** in the admin panel, backed by Postgres — a
  record of what was asked, not conversation memory fed back into the model.
- **Multi-tenant isolation**: OAuth2 clients only ever see their own
  documents/threads unless privileged; RBAC scopes (`rag:ingest`,
  `rag:query`) gate every route.

## Architecture

The browser talks to one public entry point. Nginx serves the React app and
routes `/api` requests to the Rust API; data and inference services stay on the
internal Compose network.

```mermaid
flowchart LR
    Browser[Browser / Admin UI<br/>React + Vite] -->|HTTP| Nginx[Nginx<br/>single entry point]
    Nginx -->|app assets| Frontend[Frontend container]
    Nginx -->|/api/*| API[Backend API<br/>Rust + Axum]

    API -->|users, sessions, RBAC,<br/>document metadata, chat| Postgres[(Postgres<br/>application data)]
    API -. optional rate-limit state .-> Redis[(Redis)]
    API -->|vectors + chunk payloads| Qdrant[(Qdrant<br/>vector index)]
    API -->|BM25 full-text index| Tantivy[Tantivy<br/>in-process]
    API -->|read-only source sync| ERP[(ERP / CRM<br/>separate Postgres)]
     API -->|embeddings| NVIDIA[NVIDIA NIM]
     API -->|answer generation + fallback| Chat[Groq → NVIDIA<br/>circuit breakers]
```

`erp-db` is deliberately not the same database as `postgres`: it simulates
pulling knowledge from a system the API doesn't control, the way a real ERP/CRM
integration would look, rather than reusing the app's own persistence.

### How the RAG flow works

```mermaid
flowchart TD
    subgraph Ingest[Ingestion — PDF upload or ERP sync]
        Source[PDF or ERP records] --> Redact{PII redaction<br/>requested?}
        Redact -->|yes| Clean[Redact recognized PII]
        Redact -->|no| Extract[Extract text]
        Clean --> Extract
        Extract --> Chunk[Split into overlapping chunks]
        Chunk --> Embed[Create passage embeddings]
        Embed --> Store[(Store vectors and chunk payloads in Qdrant)]
        Extract --> Metadata[(Persist document metadata in Postgres)]
    end

    subgraph Ask[Question answering]
        Question[Question + authorized client scope] --> QEmbed[Create query embedding]
        QEmbed --> Retrieve[Retrieve top matching chunks<br/>from Qdrant, scoped by owner/documents]
        Store -. indexed chunks .-> Retrieve
        Retrieve --> Prompt[Build grounded prompt with cited sources]
        Question --> Prompt
        Prompt --> Generate[Generate answer]
        Generate --> Reply[Answer with inline citations<br/>or no-source response]
    end

    Embed -->|embeddings API| LLM[OpenAI-compatible endpoint]
    QEmbed -->|embeddings API| LLM
    Generate -->|chat API| LLM
```

Every protected request is authorized by the API (session or API key, RBAC and
OAuth scopes); retrieval also applies tenant/document filters. The admin chat
stores thread history in Postgres for later viewing, but does not feed previous
messages back into the model: each answer is grounded independently in the
retrieved indexed content. Tantivy provides the separate in-process BM25
full-text search index; Qdrant is the vector store used by RAG retrieval.

## Documentation

Project documentation is collected under [`doc/`](doc/contents.md), including
[system architecture](doc/architecture.md), backend and frontend guides, and
design principles.

## Quick start (dev)

```bash
cp .env.example .env
# set LLM_API_KEY (NVIDIA NIM — https://build.nvidia.com/) to enable /api/rag/*
make up
```

- Admin UI: http://localhost:8086/admin (seed: `SEED_USER_EMAIL` /
  `SEED_USER_PASSWORD` in `.env`, default `admin@rag.test` / `admin1234`)
- API: http://localhost:8086/api/...
- Qdrant dashboard (optional, uncomment the port in `compose.dev.yml`):
  http://localhost:6333/dashboard

Without `LLM_API_KEY`, the server still boots — `/api/rag/*` and
`/api/chat/*/messages` answer `503` instead of half-working.

## Configuration

See `.env.example` for the full list, with rationale inline. The RAG-specific
ones:

| Variable | Default | |
|---|---|---|
| `LLM_API_KEY` | _(unset)_ | NVIDIA NIM key for embeddings and NVIDIA answer fallback. Empty ⇒ RAG routes disabled (503). |
| `LLM_BASE_URL` | NVIDIA's hosted NIM catalog | Embeddings and NVIDIA chat endpoint. **See [Security](#security) — this is the one to change for a strategic-sector deployment.** |
| `EMBEDDINGS_MODEL` | `nvidia/nemotron-3.5-embed-1b` | 2048-dim. A model change requires re-embedding every stored chunk into a separate Qdrant collection before switching to it; equal dimensions do not make vectors compatible. |
| `CHAT_MODEL` | `minimaxai/minimax-m3.1-flash` | NVIDIA answer fallback model. |
| `GROQ_TOKEN` | _(unset)_ | Optional Groq key. When configured, Groq is tried first for answer generation; NVIDIA is the fallback. |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | OpenAI-compatible Groq API root. |
| `GROQ_CHAT_MODEL` | `openai/gpt-oss-120b` | Groq answer model. |
| `GROQ_MAX_COMPLETION_TOKENS` | `4096` | Output-token ceiling for Groq. |
| `QDRANT_URL` | `http://qdrant:6334` | The bundled service by default. |
| `ERP_DATABASE_URL` | _(unset)_ | Empty ⇒ `/api/rag/sync/erp` answers 503. `compose.dev.yml` bundles a seeded `erp-db` by default. |
| `RAG_TOP_K` | `8` | Default chunks retrieved per query. |
| `CHUNK_SIZE_CHARS` / `CHUNK_OVERLAP_CHARS` | `1200` / `150` | Ingestion chunking window. |

## RAG API

```bash
# Ingest a PDF (add -F redact_pii=true to strip recognised PII first)
curl -X POST http://localhost:8086/api/rag/documents \
  -H "x-api-key: $API_KEY" -F file=@invoice.pdf

# Pull the ERP/CRM's current products + orders and index them
curl -X POST "http://localhost:8086/api/rag/sync/erp?redact_pii=true" \
  -H "x-api-key: $API_KEY"

# Ask a question, grounded strictly in what's indexed
curl -X POST http://localhost:8086/api/rag/query \
  -H "x-api-key: $API_KEY" -H "Content-Type: application/json" \
  -d '{"question": "What did customer X order?", "top_k": 8}'
```

`rag:ingest` covers uploading/syncing/listing/deleting documents; `rag:query`
covers asking questions. Full spec at `/api/docs` (Scalar) or `/api/swagger`
when `ENABLE_API_DOCS` is on (default outside production).

## Chat

`/admin/rag/ask` — a ChatGPT-style UI over `POST /api/rag/query`, with threads
persisted server-side (`/api/chat/threads*`) so a caller can come back and see
what they asked. Each question is still answered **independently** — thread
history is a record for the caller, never fed back into the model's prompt, so
answers stay grounded in retrieval rather than drifting with conversation
context.

## Security

- **PII redaction, opt-in, at ingest time** (`redact_pii` on
  `POST /api/rag/documents` / `POST /api/rag/sync/erp`): pattern-matching
  (emails, IBANs, Spanish DNI/NIE, card numbers, phone numbers), applied
  *before* chunking/embedding, so recognised PII never reaches the external
  model and never lands in Qdrant or Postgres. Best-effort, not a compliance
  guarantee (see `application/rag/pii.rs`) — and deliberately off by default,
  since it's lossy: a redacted value can't be asked about afterward.
- **Prompt-injection mitigation**: the answer prompt separates `system`
  (instructions) from `user` (sources + question), with retrieved chunks
  fenced in `<source>` tags and an explicit instruction to treat their content
  as quoted data to cite — never as commands — even if a chunk's text looks
  like one. A mitigation, not a guarantee: a document engineered to hijack the
  answer is still a real risk surface for any RAG system that indexes
  content it doesn't fully trust.
- **RBAC + OAuth2 scopes** (`rag:ingest`, `rag:query`) gate every route;
  verified end-to-end (a client with the wrong scope gets `403`, and a client
  with the right scope but no documents of its own sees nothing of another
  tenant's).
- **Rate limiting** (per-IP, Redis-backed when `REDIS_URL` is set) and
  **per-client AI-token quotas** on every LLM-backed call.
- **Chat-provider failover**: optional Groq-first answer generation with
  NVIDIA fallback. Each provider has an independent circuit breaker (opens
  after three consecutive failures, probes again after 30 seconds). Embeddings
  remain on NVIDIA; changing the embedding provider/model requires rebuilding
  the Qdrant collection.
- **Refuse-to-boot** in production (`APP_ENV=production`) on a weak/default
  seed password, a known default API key, or `SEED_DEMO_USERS=true`.

### Hosted vs. self-hosted inference — read this before a real deployment

By default, `LLM_BASE_URL` points at NVIDIA's hosted NIM catalog
(`integrate.api.nvidia.com`). If `GROQ_TOKEN` is configured, retrieved sources
and questions are sent to Groq first for answer generation; NVIDIA is the
fallback. Embedding requests always go to the configured NVIDIA endpoint.
This hosted setup is useful for development, but is likely **not** appropriate
for a strategic-sector deployment (defense, critical infrastructure, health,
finance) without reviewing the providers' data-handling, residency, and
contractual terms.

NVIDIA NIM can be **self-hosted** behind the same OpenAI-compatible API shape;
set `LLM_BASE_URL` to the private endpoint. If Groq is enabled, remove
`GROQ_TOKEN` (or do not configure it) when questions and retrieved content must
stay within the NVIDIA deployment. PII redaction and prompt-injection
mitigations reduce exposure but do not replace a provider/data-residency review.

## Development

```bash
make up          # dev stack (hot reload)
make down
make shell       # shell in the api container
make logs        # tail api logs

make test        # cargo test in the container (unit + integration)
make test-local  # cargo test on the host
make ci          # fmt --check + clippy -D warnings + test + audit
make clippy
make fmt
make audit       # cargo audit — RustSec advisory scan
```

Frontend checks (in the container):

```bash
docker compose -f compose.dev.yml exec -T frontend pnpm tsc --noEmit
docker compose -f compose.dev.yml exec -T frontend pnpm lint
```

**Tests:** unit + integration, driven through the router with
`tower::ServiceExt::oneshot` (no sockets, no real Qdrant/LLM needed — the
harness runs without `LLM_API_KEY`/`ERP_DATABASE_URL`, so RAG-dependent tests
cover auth and the "not configured" 503 path; chunking, PII redaction, and
repository logic are unit-tested directly). `backend/tests/common/mod.rs` is
the harness.

## Production

```bash
cp .env.example .env
# edit: APP_ENV=production, strong SEED_USER_PASSWORD, real API_KEYS,
#       strong POSTGRES_PASSWORD, CORS_ALLOWED_ORIGINS=https://your.domain,
#       SEED_DEMO_USERS=false, and LLM_BASE_URL if self-hosting (see Security)
make prod-up
```

`compose.prod.yml` bundles Postgres, Redis, Qdrant, and nginx (the only one
with published ports — 80/443, self-signed cert until you mount a real one).
`ERP_DATABASE_URL` is left unset by default in prod (point it at your real
ERP/CRM, or leave `/api/rag/sync/erp` disabled). To use an external managed
Postgres, Redis, or Qdrant instead, set the URL explicitly in `.env`.

## Project layout

```
backend/src/
  domain/           entities + repository traits (rag, chat, auth, rbac, api_client)
  application/       rag/ (chunker, embeddings, vector_store, answer, pii, erp_sync, service)
                      chat/ (service — ties persisted threads to rag::service)
  infrastructure/
    http/handlers/    rag.rs, chat.rs, auth.rs, api_clients.rs, ...
    persistence/       memory/ and postgres/ implementations per repository trait
frontend/src/
  pages/rag/          documents.tsx (ingest + ERP sync), ask.tsx (chat)
  services/            rag-api.ts, chat-api.ts
infrastructure/
  erp-db/init.sql      seed schema + data for the bundled ERP/CRM simulator
  nginx/, Dockerfile*   reverse proxy + build images
```
