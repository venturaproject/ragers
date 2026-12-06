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
- The default embedding model is NVIDIA `nvidia/nemotron-3.5-embed-1b`
  (2048 dimensions). Changing embedding models requires re-embedding every
  stored chunk into a separate Qdrant collection, validating its point count,
  and only then switching `QDRANT_COLLECTION`. Equal vector dimensions do not
  make vectors from different models compatible; retain the old collection
  until the new index has been verified.

For a deployment migration, back up PostgreSQL and Qdrant first. Re-embed the
stored text of every `ready` document into a newly named collection, preserving
each chunk ID and its `owner`/`document_id` payload. Confirm the new collection
has one point per stored ready chunk, then set `EMBEDDINGS_MODEL` and
`QDRANT_COLLECTION` together and restart the API. Keep the old collection for
rollback; do not delete it until retrieval has been validated.

The API never returns upstream credentials to a caller. Do not log tokens or
include them in tests or fixtures.

## Memory safety and bounds

- Prefer safe Rust APIs. Keep `unsafe` blocks small and local; document the
  invariants that make each operation valid, including pointer validity,
  allocation size, initialization, and aliasing. Do not assume `unsafe` disables
  slice bounds checks; raw-pointer operations still require explicit bounds
  guarantees.
- Review every size, offset, and capacity calculation for overflow before
  allocating or copying. Use `checked_add`/`checked_mul` when overflow should be
  rejected, and saturating arithmetic only when clamping is the intended
  behavior.
- When preparing buffers for FFI or a C string, account for every byte written,
  including a trailing NUL. Keep the allocation, copy length, and terminator
  index consistent.
- Add boundary tests for empty and minimal inputs, exact capacity, and extreme
  sizes. Clippy and compilation are useful checks, but they do not prove memory
  safety or replace reviewing the bounds and invariants.

## Checks

From `backend/`:

```bash
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings
cargo test
```

Tests use local/in-memory dependencies and do not require provider credentials,
Qdrant, or PostgreSQL.
