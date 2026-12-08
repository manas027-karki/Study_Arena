# Multiplayer Game Engine

## Core rule: server authority

The client is an interface, not a referee. The backend is the sole authority for game state, question ordering, server time, deadlines, answer acceptance, correctness, score, rank, and match completion. A client may request an action, but no client timestamp, calculated score, selected question, or claimed readiness is trusted without server verification.

The engine is a domain module with a clock/scheduler abstraction and repository interfaces. Express routes and Socket.IO handlers call it; neither transport contains scoring or lifecycle logic.

## State machine

```mermaid
stateDiagram-v2
    [*] --> WAITING: room created
    WAITING --> WAITING: join / leave / ready / host config change
    WAITING --> STARTING: host start accepted
    STARTING --> QUESTION_ACTIVE: server start deadline reached
    STARTING --> WAITING: start cancelled before first question
    QUESTION_ACTIVE --> QUESTION_ENDED: server deadline OR all eligible players submitted
    QUESTION_ENDED --> QUESTION_ACTIVE: next question scheduled
    QUESTION_ENDED --> FINISHED: final question finalized
    FINISHED --> [*]: results persisted and room closed
    WAITING --> CANCELLED: expiry / host cancellation
    STARTING --> CANCELLED: unrecoverable setup failure
    QUESTION_ACTIVE --> CANCELLED: controlled operational abort only
    CANCELLED --> [*]
```

| State           | Allowed actions                                           | Server-owned data                                         | Exit condition                                        |
| --------------- | --------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------- |
| WAITING         | join, leave, host config update, ready toggle, host start | Room membership/config/version                            | Valid host start or cancellation/expiry               |
| STARTING        | reconnect; controlled cancellation                        | Match snapshot, start deadline, scheduled transition      | Server start time reached                             |
| QUESTION_ACTIVE | one answer submit per eligible player; reconnect          | Current position, question deadline, accepted submissions | Deadline reached or all eligible submissions accepted |
| QUESTION_ENDED  | none that mutate answer                                   | Finalized attempts, per-player score deltas               | Next question scheduled or final result finalized     |
| FINISHED        | result/history reads, optional rematch request later      | Immutable rankings/results                                | Terminal                                              |
| CANCELLED       | result/support reads only                                 | Reason and partial audit data                             | Terminal                                              |

State is stored with a monotonically increasing version/revision. Every transition checks both expected state and version. An incoming late event is rejected or answered with the current safe snapshot rather than reviving an old state.

## Game start workflow

1. The host requests start with room code and expected room version.
2. Room service atomically verifies host, WAITING state, minimum roster, member readiness, and configuration feasibility.
3. Content service selects exactly the requested count of PUBLISHED eligible questions. Random ordering occurs once on the server.
4. The engine creates a Match containing immutable configuration and ordered question snapshots, including protected answer keys. It creates no learner-visible answer key.
5. It moves Room to STARTING, writes activeMatchId, calculates a small countdown start time, and emits game:starting with startsAt.
6. At startsAt, one guarded transition moves to QUESTION_ACTIVE, records questionStartsAt/questionEndsAt, and broadcasts game:question.

If exact selection cannot succeed, the room remains WAITING and the host receives an actionable configuration error. No partial match must be published.

## Authoritative timing

Each round uses server timestamps:

- questionStartsAt is set by the engine only.
- questionEndsAt equals questionStartsAt plus configured duration.
- A client displays remaining time from questionEndsAt and an optional serverNow supplied in the event.
- An answer is on time only when its server receipt timestamp is not after questionEndsAt.
- The engine schedules expiry from its own monotonic/UTC clock and rechecks deadline before accepting every submission.

Clients can estimate server-clock offset from serverNow events to render smoothly. That visual estimate never extends an answer deadline. A late network packet is rejected fairly according to arrival at the authoritative server, not a client-reported click time.

## Answer acceptance algorithm

For game:answer:submit, the engine performs these checks in this order:

1. Socket principal maps to an active match participant.
2. Match state is QUESTION_ACTIVE and requested questionId equals current snapshot question ID.
3. Server receipt time is not after the persisted deadline.
4. selectedOptionId belongs to the current snapshot options.
5. The player has not already submitted this match/question.
6. The match state/deadline has not changed during persistence.
7. Persist the attempt using unique index matchId plus userId plus questionId.
8. Evaluate selected option against server-only correctOptionId and compute score.
9. Return receipt acknowledgement without revealing correctness before the round ends.

The unique compound index is the ultimate defense against concurrent duplicate events. A duplicate-key result is converted to idempotent already-submitted acknowledgment. The engine must not award score twice even if a mobile network retries or a socket reconnects.

## Scoring policy

The first version should be simple, transparent, and deterministic:

    basePoints = 1000
    minimumCorrectPoints = 300
    durationMs = timePerQuestionSeconds * 1000
    timeBonus = round((basePoints - minimumCorrectPoints) * max(0, durationMs - responseTimeMs) / durationMs)
    scoreAwarded = isCorrect ? minimumCorrectPoints + timeBonus : 0

Score uses the server-derived responseTimeMs and a versioned scoring policy stored in the match/attempt. A ranking sorts by:

1. total score descending;
2. number of correct answers descending;
3. total response time for correct answers ascending;
4. stable deterministic participant ordering as final tie-breaker.

The policy/version belongs in the persisted match so a future scoring adjustment does not alter historic results.

## Round completion workflow

The engine moves a round to QUESTION_ENDED exactly once when either:

- the authoritative deadline fires; or
- every currently eligible player has an accepted submission.

The transition is guarded by match ID, question position, state, and revision. The winning transition:

1. rejects further answers;
2. writes timeout/disconnection attempts for participants who did not submit;
3. finalizes correct/incorrect/score outcomes;
4. emits game:question:ended with correct answer/explanation;
5. emits private game:score:update and public safe game:leaderboard:update;
6. schedules the next question or finalizes the match.

If all players answer early, the engine may end the question early; it must cancel/ignore the old timer through revision checks so it cannot finalize the next round accidentally.

## Match finalization

After the last QUESTION_ENDED:

1. Aggregate attempts using the stored scoring policy.
2. Calculate deterministic ranks.
3. In a MongoDB transaction where supported, persist final participant scores/ranks, set Match to FINISHED/completedAt, and set Room to FINISHED.
4. Emit game:completed only after durable final state succeeds.
5. Release in-memory timers/state and retain only recovery cache appropriate to the deployment.

If persistence fails, no completion event is emitted. The engine retries safely or reports an operational failure while preserving the non-final state for recovery.

## Player disconnection and reconnection

| Situation                              | Behavior                                                                                                               |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Disconnect in WAITING                  | Mark presence false; host may manage lobby according to room policy                                                    |
| Disconnect in STARTING/QUESTION_ACTIVE | Do not pause timer or remove player; mark disconnected and allow bounded reconnect                                     |
| Deadline while disconnected            | Create timeout/disconnected attempt with zero score                                                                    |
| Reconnect before deadline              | Authenticate again, verify same participant, restore room channel, send current safe question/deadline if still active |
| Reconnect after deadline               | Send current/recent safe state; never reopen an expired answer window                                                  |
| Reconnect after FINISHED               | Send final safe summary and rely on REST for detailed review                                                           |

This policy favors fairness to all connected players. A grace period reserves identity/channel state; it does not grant more time.

## Race-condition controls

| Risk                                | Control                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Two host start commands             | Atomic room state/version compare-and-set; unique active match rule                                                |
| Join versus game start              | Start transition freezes roster in one atomic state change; join checks WAITING                                    |
| Double answer from click/retry      | Unique attempt index and idempotent acknowledgement                                                                |
| Deadline and answer arrive together | Compare server receipt timestamp/deadline in guarded state transition                                              |
| Timer fires after early round end   | Timer callback carries match ID/position/revision and no-ops if stale                                              |
| Two backend instances (future)      | Redis coordination/lock or single owner per match before horizontal scaling                                        |
| Process restart                     | Reconstruct game state from persisted match snapshot/attempts; reconcile missed deadline before accepting commands |

## Recovery and observability

The game engine should emit structured logs and metrics for state changes, start failures, question delivery, accepted/rejected answer reasons, late submissions, duplicate submissions, timer drift, disconnects, and finalization failures. Logs use match/room/user correlation identifiers but never include tokens, passwords, or answer keys.

For the single-instance MVP, the game server must prevent silent corruption after restart by loading active matches, determining whether deadlines passed, and finalizing/reissuing the correct next transition. Horizontal deployment is explicitly postponed until Redis-backed shared ownership, Socket.IO adapter, and recovery testing are complete.
