# QuizArena — Multiplayer Learning and Quiz Platform

QuizArena is a production-oriented, real-time learning platform where students create private rooms, invite friends, select topics, and compete in timed quizzes. It is being developed as a portfolio project with a modular-monolith architecture and separately deployable React and Node.js applications.

> **Current phase:** Phase 2 — development environment and project setup. The repository contains a frontend/backend foundation, but no authentication, database, quiz, or multiplayer feature implementation yet.

## What the product will do

- Let learners register, manage a profile, choose subjects/topics/difficulty, and play timed private multiplayer quizzes.
- Give hosts control over room setup and quiz configuration.
- Keep the backend authoritative for the game clock, answers, scoring, and leaderboard.
- Preserve match history and provide individual learning analytics.
- Give administrators a controlled workflow for maintaining the question bank.

## Planned stack

| Area                        | Technology                              |
| --------------------------- | --------------------------------------- |
| Web client                  | React, TypeScript, Vite, Tailwind CSS   |
| API and game server         | Node.js, Express, TypeScript, Socket.IO |
| Data                        | MongoDB, Mongoose                       |
| Authentication              | JWT, bcrypt                             |
| Advanced shared state/cache | Redis                                   |
| Delivery                    | Docker, GitHub Actions (future)         |

## Documentation map

| Document                                           | Contents                                               |
| -------------------------------------------------- | ------------------------------------------------------ |
| [Project overview](docs/PROJECT_OVERVIEW.md)       | Product scope, users, goals, and non-goals             |
| [Requirements](docs/REQUIREMENTS.md)               | MVP and advanced feature requirements                  |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Components, data flows, and Mermaid diagrams           |
| [Database design](docs/DATABASE_DESIGN.md)         | MongoDB collections, indexes, validation, and examples |
| [API specification](docs/API_SPECIFICATION.md)     | Preliminary REST resource contracts                    |
| [Socket events](docs/SOCKET_EVENTS.md)             | Real-time event contracts and validation               |
| [Game engine](docs/GAME_ENGINE.md)                 | Server-authoritative lifecycle and scoring design      |
| [Security](docs/SECURITY.md)                       | Authentication, abuse prevention, and data integrity   |
| [Development roadmap](docs/DEVELOPMENT_ROADMAP.md) | Delivery phases and definition of done                 |
| [Tech stack](docs/TECH_STACK.md)                   | Technology decisions and conventions                   |
| [Progress tracker](docs/PROGRESS_TRACKER.md)       | Current scope and completion tracker                   |

## Planned repository layout

    QuizArena/
    ├── docs/                 # Phase 1 architecture and planning documents
    ├── frontend/             # React + TypeScript + Vite + Tailwind client
    ├── backend/              # Express + TypeScript API foundation
    ├── docker/               # Introduced in the advanced phase
    └── .github/              # Introduced with CI

## Getting started

## Local development

### Prerequisites

- Node.js 22.12 through 25.x
- npm 11 or newer

### Install and run

```bash
npm install
npm run dev:backend
npm run dev:frontend
```

On PowerShell systems that block npm.ps1, use `npm.cmd` instead of `npm`. The applications run at:

- Client: http://localhost:5173
- API: http://localhost:4000
- API health check: http://localhost:4000/api/v1/health

Copy `backend/.env.example` to `backend/.env` only when overriding the safe local defaults. Never commit the resulting file.

### Quality checks

```bash
npm run check
npm run build
```

`check` runs formatting validation, linting, TypeScript checks, and both smoke-test suites. Dependencies have intentionally not been installed or locked in this repository by the setup commit; run `npm install` when registry access is available.

## Guiding engineering principles

1. Build a well-structured modular monolith before considering distributed services.
2. Treat the backend as the source of truth for every game-affecting action.
3. Design API and Socket.IO contracts before wiring UI components.
4. Favor validation, explicit state transitions, observability, and testability over premature feature breadth.
5. Keep secrets, answer keys, and authorization checks on the server.
