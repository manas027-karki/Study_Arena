# Contributor Guide for QuizArena

## Scope and architecture

- Keep QuizArena a modular monolith while it is a single product and deployment unit.
- Maintain separate `frontend/` and `backend/` applications once Phase 2 begins.
- Organize backend code by feature/module, not by technical layer alone. A feature may contain its route, controller, service, repository/model adapter, validation, and tests.
- Treat REST endpoints and Socket.IO events as public contracts; update their documentation when their behavior changes.

## TypeScript and quality conventions

- Use strict TypeScript. Avoid `any`; model request, response, domain, and socket payloads explicitly.
- Keep controllers/socket handlers thin. Put business rules in application services and domain/game-engine modules.
- Validate all untrusted input at boundaries. Do not rely on client-side validation for security.
- Return predictable error shapes and never leak stack traces or implementation secrets to clients.
- Prefer dependency injection through module factories or constructors where it improves testability; do not introduce a framework solely for injection.

## Security and multiplayer rules

- Never expose question answer keys or explanations until the active question has ended.
- The client may request an action; only the backend determines room state, deadlines, accepted answers, scores, and rankings.
- Authenticate both HTTP requests and Socket.IO handshakes with verified JWTs.
- Authorize every room operation: ownership, membership, room status, and allowed state transition must be checked server-side.
- Make answer submission idempotent per player/question and use a database uniqueness constraint as the final guard.
- Do not commit `.env` files, JWT secrets, database URIs, production logs, or user data.

## Data and API conventions

- Use UTC ISO-8601 timestamps at system boundaries.
- MongoDB documents use `ObjectId` references unless a small immutable snapshot is explicitly embedded.
- Paginate collections, set bounded query limits, and use indexes for every commonly queried filter/sort path.
- Version REST APIs under `/api/v1`.
- Use lower camelCase JSON fields, plural resource routes, and named Socket.IO events (`room:create`, `game:answer:submit`).

## Testing expectations (from Phase 2)

- Unit-test scoring, time calculation, authorization, and state transitions.
- Integration-test REST endpoints and Socket.IO event flows against an isolated test database.
- Add regression tests whenever fixing a multiplayer or security defect.
- Run lint, type-check, tests, and production build before considering a feature complete.

## Documentation discipline

- Update `docs/API_SPECIFICATION.md` for REST contract changes.
- Update `docs/SOCKET_EVENTS.md` and `docs/GAME_ENGINE.md` for game protocol or lifecycle changes.
- Update `docs/DATABASE_DESIGN.md` for model/index/validation changes.
- Keep `docs/PROGRESS_TRACKER.md` accurate at the end of each delivery phase.
