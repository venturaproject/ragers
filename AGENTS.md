# Agent instructions

## Working rules

- Keep changes within the requested scope and review the final diff for
  unrelated edits.
- Read the relevant guide in `doc/` before making substantial backend,
  frontend, or architecture changes.
- Preserve existing HTTP contracts, authorization, tenant isolation, and data
  invariants unless a task explicitly changes them.
- Update tests and documentation when behavior or architecture changes.

Before backend changes, consult:

- `doc/backend.md` for Rust structure, configuration, and checks.
- `doc/architecture.md` for system boundaries and RAG flows.
- `doc/design-principles.md` for project-specific design rules.

Before frontend changes, consult `doc/frontend.md`.

## Backend rules

- Keep the dependency direction `domain` → `application` → `infrastructure`;
  `bootstrap.rs` composes implementations. This is a pragmatic layered
  structure, not a mandate to introduce abstractions for every client.
- HTTP handlers should validate/translate transport data and delegate
  application workflows to `application/`.
- Keep repository contracts in `domain/`; persistence adapters live under
  `infrastructure/persistence/`.
- Preserve owner and document filters in all tenant-scoped retrieval paths.
- Keep provider credentials server-side. Never put them in `VITE_*` variables,
  source code, fixtures, logs, or test output.
- Embeddings stay compatible with the Qdrant collection. Changing the embedding
  model or dimensions requires an explicit reindex/new-collection plan.
- Keep provider failover isolated to answer generation; a provider must not
  bypass retrieval, citations, or authorization. Circuit-breaker behavior
  should have deterministic local tests.
- Test external integrations with local mocks by default. `cargo test` must not
  require live provider credentials or make external API calls.
- Run `cargo fmt --all -- --check`, `cargo test`, and
  `cargo clippy --all-targets -- -D warnings` from `backend/`.

## Frontend rules

- Keep API access in `frontend/src/services/`; do not call provider APIs from
  the browser.
- Follow the existing component and route structure and keep secrets out of
  client-side configuration.
- Run the frontend typecheck and lint after frontend changes.

These are incremental project rules, not permission for unrelated rewrites.
