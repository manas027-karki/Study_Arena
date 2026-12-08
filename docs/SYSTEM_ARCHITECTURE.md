# System Architecture

## Architectural approach

QuizArena begins as a **modular monolith**: one backend deployment owns the API, authentication, game engine, Socket.IO gateway, and MongoDB integration. Internally, those concerns are separated into feature modules with explicit interfaces. This provides fast development and simple transactions/observability without committing to premature microservices.

The browser client and backend remain separately built applications. The frontend uses REST for durable request/response operations and Socket.IO for room presence and live game events.

## High-level architecture

```mermaid
flowchart LR
    U[Student / Administrator] --> B[React + TypeScript SPA]
    B -->|HTTPS REST /api/v1| API[Express API]
    B <-->|WSS Socket.IO| RT[Socket.IO Gateway]

    subgraph BE[Node.js TypeScript Modular Monolith]
      API --> AUTH[Auth & User Module]
      API --> CONTENT[Subject / Question / Quiz Module]
      API --> ROOM[Room Module]
      API --> MATCH[Match & Analytics Module]
      RT --> ROOM
      RT --> GAME[Authoritative Game Engine]
      GAME --> MATCH
      AUTH --> POLICY[Authorization & Validation]
      CONTENT --> POLICY
      ROOM --> POLICY
      GAME --> POLICY
    end

    AUTH --> DB[(MongoDB)]
    CONTENT --> DB
    ROOM --> DB
    MATCH --> DB
    GAME --> DB

    REDIS[(Redis — future)] -. shared state, cache, adapter .-> RT
    REDIS -. locks / rate limits .-> GAME
```

## Component responsibilities

| Component                | Responsibilities                                                                                   | Must not own                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| React SPA                | Views, forms, local UI state, REST/socket clients, optimistic presentation only                    | Score authority, answer validation, game clock  |
| Express API              | Versioned REST routes, request validation, authorization, mapping HTTP errors                      | Long-lived in-memory game state                 |
| Socket.IO gateway        | Authenticated connections, room subscriptions, event schemas, acknowledgements, disconnect signals | Domain scoring or direct database logic         |
| Auth & user module       | Registration, password verification, token issuance/verification, profiles and roles               | Quiz content or room ownership logic            |
| Content module           | Subjects, topics, questions, quiz templates, eligible-question selection                           | Exposing answer keys to a client                |
| Room module              | Room code, host/members, readiness, configuration and room lifecycle                               | Accepting game answers or deriving score        |
| Game engine              | State machine, deadlines, ordering, submission eligibility, answer evaluation, score calculation   | Client trust or presentation rendering          |
| Match & analytics module | Persisted results, attempts, aggregates and history queries                                        | Mutating a live round outside game-engine rules |
| MongoDB adapter          | Mongoose models, repositories, indexes, atomic data writes                                         | HTTP/socket protocol behavior                   |
| Redis (future)           | Shared ephemeral state, cache, distributed rate limits/locks, Socket.IO adapter                    | System of record for historical results         |

## Backend module boundaries

```mermaid
flowchart TB
    ROUTES[REST routes / controllers] --> APP[Application services]
    SOCKETS[Socket handlers] --> APP
    APP --> AUTH[auth]
    APP --> USERS[users]
    APP --> CONTENT[subjects + questions + quizzes]
    APP --> ROOMS[rooms]
    APP --> GAME[game engine]
    APP --> MATCHES[matches + analytics]

    AUTH --> REPOS[Repository / Mongoose adapter]
    USERS --> REPOS
    CONTENT --> REPOS
    ROOMS --> REPOS
    GAME --> REPOS
    MATCHES --> REPOS
    REPOS --> MONGO[(MongoDB)]

    GAME --> CLOCK[Clock / scheduler abstraction]
    GAME --> SCORE[Scoring policy]
    GAME --> EVENTS[Domain event publisher]
    EVENTS --> SOCKETS
```

Routes and socket handlers are adapters: they authenticate, validate input, call a service, and translate its result to a transport response. Application services enforce use cases and permissions. The game engine is a focused domain module that is independent of Express and Socket.IO, making state transitions and scoring unit-testable.

## Frontend architecture

The Phase 2 frontend will use feature-oriented folders such as:

    src/
    ├── app/                 # router, providers, application bootstrap
    ├── features/
    │   ├── auth/
    │   ├── profile/
    │   ├── lobby/
    │   ├── room/
    │   ├── quiz-game/
    │   ├── history/
    │   └── admin-content/
    ├── components/          # reusable presentational components
    ├── services/            # HTTP/socket client adapters
    ├── hooks/
    └── types/

Feature state distinguishes server data, connection state, and local UI state. A server-provided `questionEndsAt` timestamp drives the visible countdown. The UI may estimate remaining seconds but never determines whether an answer is late.

## REST API communication

REST is used for durable resources and operations where a request/response model is suitable:

- register/login/refresh/logout and profile changes;
- subjects, topics, question administration, and quiz templates;
- room creation/configuration/listing where a live event is not needed;
- historical matches, analytics, and paginated leaderboards.

Every protected request uses `Authorization: Bearer <accessToken>`. Express authentication middleware verifies the token, attaches a minimal principal, and authorization policies check role and resource ownership/membership. API responses use a consistent envelope or problem shape defined in the API specification.

## Socket.IO communication

Socket.IO is used after authentication for low-latency room and match events:

- lobby membership/readiness and host configuration broadcasts;
- game start/countdown, question delivery, timer expiry, answer acknowledgements;
- score/leaderboard updates, completion, disconnect, and reconnection.

The client supplies an access token during the Socket.IO handshake. Gateway middleware verifies it before accepting the connection, then maps the socket to a user identity. Handlers validate payloads, invoke the same room/game services used by REST where relevant, and emit only audience-safe data to room channels.

## Authentication flow

```mermaid
sequenceDiagram
    participant C as React Client
    participant A as Express Auth Module
    participant D as MongoDB
    participant S as Socket.IO Gateway

    C->>A: POST /api/v1/auth/login (email, password)
    A->>D: Find user by normalized email
    D-->>A: User with password hash and role
    A->>A: bcrypt compare; create signed tokens
    A-->>C: Access token + refresh mechanism
    C->>A: Protected REST request with Bearer token
    A->>A: Verify token and authorize action
    A-->>C: Authorized resource / error
    C->>S: Socket handshake with access token
    S->>S: Verify token and attach principal
    S-->>C: Authenticated socket connection
```

Access tokens are short-lived. Refresh credentials should be held using a secure design selected in Phase 4 (prefer an httpOnly secure cookie for browser refresh flow); refresh rotation/revocation is an advanced hardening step. Password hashes and raw tokens are never returned in profile responses or logs.

## MongoDB integration

Mongoose schemas encode field rules, references, indexes, timestamps, and conversions. Repository methods should make the query intent explicit and centralize projection rules—particularly excluding `correctOptionId` from learner-facing question data.

MongoDB is the system of record for users, content, room metadata, completed matches, and answer attempts. Live match state may begin in process for a single server but must be persisted at meaningful transitions and finalized atomically enough to reproduce results. The data model is detailed in [DATABASE_DESIGN.md](DATABASE_DESIGN.md).

## Authoritative game engine

1. The host requests a start; the room service validates host, state, player readiness, and question availability.
2. The engine snapshots ordered question IDs and configuration into a match.
3. The engine records a server start/deadline and broadcasts only safe question fields.
4. Answer submission checks connection identity, room membership, current question, deadline, and duplicate submission before reading the answer key server-side.
5. On expiry or when all eligible players submit, the engine finalizes the question, persists attempts/scores, and emits a leaderboard snapshot.
6. When no questions remain, it finalizes rankings and persists match completion.

Timers are scheduled by the server. Each event carries an absolute `endsAt` UTC timestamp, so clients can render a consistent countdown despite late arrival. The engine's state transitions are defined in [GAME_ENGINE.md](GAME_ENGINE.md).

## Future Redis integration

Redis is deliberately deferred until multi-instance deployment or measured cache pressure justifies it. The intended responsibilities are:

- shared ephemeral room/game state and short-lived reconnect reservations;
- Socket.IO Redis adapter so events reach sockets connected to different instances;
- distributed rate-limit counters and carefully scoped locks/idempotency keys;
- cache for relatively stable active subjects/topics or precomputed aggregates.

MongoDB remains authoritative for completed match records and durable account/content data. Redis outages must degrade gracefully for nonessential cache reads; once Redis is required for distributed game state, availability and recovery rules must be designed and tested before enabling multiple game-server instances.
