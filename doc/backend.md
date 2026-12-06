# Backend

The backend is a Rust 2024 Axum service. Its source is under
`backend/src/`.

## Main areas

- `domain/`: entities and repository traits.
- `application/`: use cases, including RAG ingestion, retrieval, and answers.
- `infrastructure/http/`: Axum routes, handlers, middleware, and OpenAPI.
- `infrastructure/persistence/`: in-memory and PostgreSQL repository adapters.
- `bootstrap.rs`: service wiring and startup.

## RAG pipeline

PDFs and ERP records converge on `application/rag/service.rs`: extract text,
optionally redact PII, chunk, create NVIDIA embeddings, and store vectors in
Qdrant. Queries embed the question, retrieve tenant/document-scoped chunks,
then generate a cited answer.

Chat generation tries Groq first when `GROQ_TOKEN` is configured and then
NVIDIA. Groq uses `GROQ_CHAT_MODEL` and its GPT-OSS request parameters; NVIDIA
uses `CHAT_MODEL` and remains the embeddings provider. Each answer provider has
an independent circuit breaker: three consecutive failures open the circuit
for 30 seconds; after that, one request probes recovery. If all providers fail,
the API returns `503`.

## Configuration and secrets

See [`.env.example`](../.env.example). Keep provider keys server-side:

- `LLM_API_KEY` and `LLM_BASE_URL` configure NVIDIA embeddings and its answer
  fallback.
- `GROQ_TOKEN`, `GROQ_BASE_URL`, and `GROQ_CHAT_MODEL` enable Groq-first
  generation.
- The Qdrant collection uses the configured embedding model's dimensions.
  Changing that model requires a new collection or a planned reindex.

The API never returns upstream credentials to a caller. Do not log tokens or
include them in tests or fixtures.

## Checks

From `backend/`:

```bash
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test
```

Tests use local/in-memory dependencies and do not require provider credentials,
Qdrant, or PostgreSQL.
