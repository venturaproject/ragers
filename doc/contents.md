# Documentation contents

Ragers' technical documentation and GitHub Pages landing page live together in
this directory.

## Documents

- [Project landing page](index.html) — overview and quick start.
- [System architecture](architecture.md) — components, RAG flows, persistence,
  and operational trade-offs.
- [Design principles](design-principles.md) — boundaries and conventions used
  when extending the project.
- [Backend guide](backend.md) — Rust layers, configuration, providers, and
  testing.
- [Frontend guide](frontend.md) — React application structure and API boundary.

GitHub Pages deploys this directory on pushes to `main` through
`.github/workflows/pages.yml`. The repository-level [README](../README.md)
remains the quick-start and feature overview.
