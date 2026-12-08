# Project Overview

## Product vision

QuizArena turns solo quiz practice into a focused social learning experience. Students can invite peers into a private room, agree on a subject, topic, difficulty, and question count, then compete against the same timed questions with a live score board. Afterward they can inspect their own accuracy, speed, and topic-level progress.

The portfolio value is deliberate: it combines a TypeScript full-stack application, authentication, document modelling, real-time communication, state-machine design, security boundaries, and production-minded testing.

## Primary users

| User           | Core need                                         | Typical actions                                       |
| -------------- | ------------------------------------------------- | ----------------------------------------------------- |
| Student/player | Practise and compare learning progress with peers | Register, join room, answer questions, review history |
| Room host      | Run a fair quiz session                           | Create room, configure quiz, start only when ready    |
| Administrator  | Keep content accurate and safe                    | Create, review, update, deactivate questions          |

## Product goals

1. Make private multiplayer quizzes simple to start and fair to play.
2. Deliver consistent shared timing and server-validated results.
3. Offer useful post-match feedback rather than only a rank.
4. Preserve a maintainable codebase that can later add Redis, Docker, and horizontal scaling.

## Non-goals for the initial MVP

- Public matchmaking, chat, payments, social feeds, or a mobile-native client.
- Complex adaptive-learning algorithms or AI question generation.
- Microservices, event streaming, or distributed game orchestration.
- Offline game play or cross-device resume of an in-progress match.

## Key product flows

### Private multiplayer quiz

1. An authenticated host creates a room and receives a short unique room code.
2. Invited authenticated players join with that code while the room is waiting.
3. The host selects a subject, topics, difficulty, question count, and timer.
4. Every player marks ready; the host starts the countdown.
5. The server broadcasts question metadata and a shared deadline, validates one submitted answer per player, and publishes safe score/leaderboard updates.
6. The server persists the final match and attempts, then participants view results.

### Individual progress review

1. A student opens profile analytics or match history.
2. The server returns only that student's authorized aggregate metrics and paginated match summaries.
3. The client displays accuracy, speed, selected topic performance, and recent trends.

## Success measures for the MVP

- A private room can start and finish a quiz with at least two authenticated users.
- All connected players receive the same server deadline for each question.
- The server accepts at most one answer per player per question.
- The final leaderboard is deterministic from persisted attempts.
- A player can review a completed match without seeing another player's private profile data.

## Assumptions

- Initial content is multiple-choice, single-correct-answer questions.
- A quiz has a bounded question count and no question repetition within a match.
- Users have a stable clock only for display; the server deadline decides whether an answer is on time.
- Room codes improve usability but are not secrets; room membership and authorization remain server-enforced.
