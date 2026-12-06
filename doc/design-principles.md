# Design principles

Ragers uses a pragmatic layered architecture rather than enforcing a complete
DDD or Clean Architecture implementation.

## Boundaries

- `domain/` owns business entities and repository contracts.
- `application/` owns use cases and workflow orchestration.
- `infrastructure/` adapts HTTP, persistence, external APIs, and runtime
  services.
- `bootstrap.rs` is the composition root: it selects implementations and
  assembles application state.

Keep protocol-specific concerns at the edge. For example, HTTP handlers should
validate/extract requests and translate results; RAG orchestration belongs in
`application/rag/`.

## Persistence and external services

- PostgreSQL is the durable store for application and document metadata.
- Qdrant stores embeddings and retrieval payloads; owner/document filters are
  part of the tenant-isolation boundary.
- External providers are server-side integrations. Never expose their API keys
  to the browser or caller.
- Embedding model changes require re-embedding stored chunk text into a
  separate Qdrant collection, validating the new index, then switching to it.
  Do not silently mix vector spaces, even if dimensions match.

## Reliability and failure behavior

- Optional capabilities should fail explicitly rather than accept work they
  cannot complete.
- Keep partial failures diagnosable; PostgreSQL and Qdrant do not share a
  transaction.
- Chat providers use independent circuit breakers and failover. Retrieval and
  citations remain based on the authorized Qdrant result, regardless of which
  provider generates the answer.
- Avoid silently weakening authorization or tenant filters to make a workflow
  succeed.

## Tests

Prefer focused unit tests beside application modules and router-level tests in
`backend/tests/`. External provider tests should use local mocks by default;
live API calls belong in explicit, opt-in smoke tests and must never be needed
for `cargo test`.
