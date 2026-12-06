# Frontend

The frontend is a React + TypeScript application built with Vite. Its source is
under `frontend/src/`.

## Structure

- `app-routes.tsx` and `routes/` define the authenticated admin routes.
- `pages/rag/` contains document ingestion and the ask/chat experience.
- `services/` contains API clients such as `rag-api.ts` and `chat-api.ts`.
- `providers.tsx` wires application-wide context and query providers.
- `config/env.ts` reads public `VITE_*` settings at build time.

The browser calls the Ragers API through the configured public API URL or the
development proxy. Provider credentials (NVIDIA, Groq, or other inference
secrets) belong only in the backend `.env`; they must never use a `VITE_*`
variable because frontend variables are bundled into public assets.

## Checks

The frontend uses pnpm:

```bash
pnpm tsc --noEmit
pnpm lint
pnpm format:check
pnpm build
```

`pnpm format:check` currently reports pre-existing formatting drift across the
legacy frontend source. Format files intentionally with `pnpm format`; avoid
mass reformatting unrelated code as part of a focused change.

See the root [README](../README.md) for Docker Compose development commands.
