# Technology Stack and Decisions

## Chosen technologies

| Concern            | Choice                         | Rationale                                                                     |
| ------------------ | ------------------------------ | ----------------------------------------------------------------------------- |
| Frontend           | React + TypeScript + Vite      | Fast local development, typed UI code, mature ecosystem                       |
| Styling            | Tailwind CSS                   | Consistent utility-first responsive design without a large custom CSS surface |
| Backend            | Node.js + Express + TypeScript | Productive HTTP layer with shared TypeScript vocabulary                       |
| Real time          | Socket.IO                      | Rooms, acknowledgements, connection recovery primitives, fallback transport   |
| Database           | MongoDB + Mongoose             | Flexible document models suited to content and match snapshots                |
| Auth               | JWT + bcrypt                   | Stateless access authentication and modern password hashing                   |
| Future cache/state | Redis                          | Shared state, distributed rate limits, Pub/Sub, Socket.IO adapter             |
| Containers         | Docker                         | Reproducible development and delivery environments                            |
| Version control    | Git + GitHub                   | Collaboration, review, CI, and portfolio visibility                           |

## Decision: modular monolith

The first deployment unit is one backend service. Internally it is separated into `auth`, `users`, `subjects`, `questions`, `quizzes`, `rooms`, `matches`, `analytics`, and `realtime/game` modules. Modules communicate through application services and well-defined interfaces rather than network calls.

This is intentionally not microservices. The product has one cohesive domain and early requirements uncertainty. Modules can be extracted only when operational evidence justifies it.

## Conventions

- Strict TypeScript across frontend and backend.
- REST version prefix: `/api/v1`.
- Socket.IO named events use `domain:action`.
- Public JSON fields use lower camelCase; IDs are strings in transport contracts.
- UTC timestamps use ISO-8601 strings.
- Environment-specific configuration is injected through validated environment variables.
- An executable OpenAPI document may be added once routes exist; Phase 1 Markdown contracts are the current planning source of truth.

## Deferred dependencies

Do not add Redis, Docker, a message queue, or a service-mesh dependency during Phase 1. The architecture accounts for them, but they are introduced only when they solve a demonstrated requirement.
