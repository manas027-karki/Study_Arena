# Requirements

## MVP requirements

### Accounts and profiles

- Users can register with a unique email, display name, and password.
- Users can log in and receive short-lived access credentials plus a refresh mechanism.
- Authenticated users can view and update their profile (display name, avatar URL, and permitted preferences).
- Users can access only their own account data and private performance analytics.

### Learning content

- Administrators can create, edit, publish, and deactivate multiple-choice questions.
- Students can browse active subjects, topics, and available difficulties.
- Question selection supports subject, one or more topic IDs, difficulty, and requested count.
- The system rejects configurations that cannot be fulfilled with eligible published questions.

### Rooms and multiplayer play

- A user can create a private waiting room and receive a unique, human-friendly code.
- A room has one host, a capacity, player membership, and a game configuration.
- A user may join only an existing waiting room with capacity and appropriate authorization.
- The host alone can update configuration, remove a player, and initiate a game.
- Players can mark themselves ready; readiness resets after a material configuration change.
- The server sends every participant question prompts/options and an authoritative deadline.
- The server validates answers, prevents duplicates, computes score, and updates a live leaderboard.
- Completing a quiz creates an immutable match result and player attempts.

### Reporting

- Players can list their own completed match history with pagination.
- Players can view their own aggregate accuracy, average response time, and topic/difficulty breakdown.
- Results show a final rank and score for every participant in the match.

### Operational baseline

- APIs and socket payloads are validated, authenticated, authorized, and consistently error-shaped.
- The application logs actionable errors without logging credentials, tokens, or answer keys.
- Automated tests cover the game state machine, scoring, duplicate-answer behavior, and access control.

## Advanced requirements (after MVP)

| Area          | Feature                                                                          | Why it is deferred                                       |
| ------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Game state    | Redis-backed room state, pub/sub, distributed socket adapter                     | Needed for multi-instance scaling, not a single-node MVP |
| Deployment    | Docker images, Compose, CI/CD, managed MongoDB/Redis, monitoring                 | Infrastructure follows validated application behavior    |
| Learning      | Achievements, streaks, XP, levels, badges                                        | Requires stable match and analytics data                 |
| Content       | Question review/approval workflow, bulk import, media questions, tags            | Adds moderator/product complexity                        |
| Play          | Public matchmaking, spectator mode, rematch, bot players                         | Requires stronger abuse controls and game operations     |
| Analytics     | Trend charts, personalized recommendations, data exports                         | Depends on sufficient history and product validation     |
| Identity      | Email verification, password reset, OAuth/social login, refresh-token rotation   | Valuable security/UX extensions after core auth          |
| Accessibility | Expanded keyboard, screen-reader, reduced-motion audit                           | Planned throughout, completed against real UI            |
| Scale         | Rate-limit store in Redis, horizontal workers, idempotency/event replay strategy | Required once more than one server instance is used      |

## Acceptance boundaries

The MVP is complete only when a two-or-more-player private game can be configured, played, scored, persisted, and reviewed through the documented HTTP and Socket.IO interfaces. UI polish, deployment automation, and advanced gamification do not substitute for correct authoritative game behavior.
