# Security and Engineering Requirements

## Security posture

QuizArena treats all browser input, Socket.IO payloads, client clocks, and client-side score calculations as untrusted. The backend authenticates identity, authorizes every resource action, validates every boundary payload, and remains authoritative for live game outcomes.

Security controls are layered: browser/UI validation improves usability, request/event schema validation protects the boundary, domain services enforce authorization/state rules, MongoDB constraints prevent impossible duplicates, and observability makes abuse/failure diagnosable.

## Identity and credentials

### Password hashing

- Hash passwords with bcrypt using a configurable cost calibrated for production hardware (start around 12, benchmark before release).
- Never store, log, return, compare, or transmit plaintext passwords after receipt.
- Validate length and permit long passphrases; do not impose arbitrary low maximums that encourage weak password reuse.
- Use constant-time bcrypt comparison through the library.
- Keep password-reset/email-verification flows outside MVP until their token lifecycle and abuse controls are designed.

### JWT authentication

- Issue short-lived signed access tokens containing only minimal claims: subject/user ID, role, issued/expiry time, issuer, and audience.
- Validate signature, algorithm allowlist, issuer, audience, expiration, and token type on every HTTP request and Socket.IO handshake.
- Do not put password hashes, email addresses, answer data, or sensitive profile fields in token claims.
- Prefer refresh credentials in Secure, httpOnly, SameSite cookies for browser applications; add CSRF protection appropriate to the final cross-origin deployment.
- Rotate signing keys using key IDs and an explicit key-rotation plan. Store keys only in managed secret/environment configuration.
- Invalidate refresh sessions on logout/password-reset compromise; keep access-token expiry short to bound exposure.

## Input validation and output safety

- Validate HTTP bodies, query strings, route parameters, Socket.IO events, and environment configuration with typed schemas.
- Reject unknown fields, invalid enum values, malformed ObjectIds, oversized strings/arrays, invalid URLs, and unbounded pagination.
- Normalize email, room codes, and slugs consistently before lookup.
- Apply allowlist DTOs and response projections. Never serialize Mongoose documents directly to the client.
- Escape/render user-provided display names safely in the React UI; do not render untrusted HTML.
- Use safe error messages. Clients receive stable error codes and request IDs, while detailed diagnostics remain server-side.

## Authorization and room access

| Action                               | Required server-side check                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| View/edit own profile                | JWT subject equals target user                                                       |
| Manage question/quiz/subject content | Principal role is ADMIN                                                              |
| Read a room                          | Principal is a current member, unless a deliberately limited pre-join route is added |
| Join room                            | Waiting state, not expired, capacity, authenticated identity, atomic membership add  |
| Update config/start/kick             | Principal is current room host and room is WAITING                                   |
| Submit answer                        | Principal is a participant in the active match and question is current               |
| Read result/leaderboard              | Principal participated in match, or is ADMIN for support                             |

Room codes are convenient identifiers, not passwords or authorization. A guessed code must still pass every membership/state rule. Consider an explicit room password/invite-token feature only if product requirements demand it; do not misrepresent short codes as strong access secrets.

## Authoritative fairness and anti-cheating

- Send only prompt, option IDs/text, position, and server deadline for an active question.
- Never send correctOptionId, explanation, answer hash, future question list, or server selection seed before question end.
- Choose and snapshot the question set/order server-side at game start. Clients cannot request a replacement or reorder questions.
- Evaluate correctness and calculate score exclusively from server-held snapshots.
- Ignore client-reported answer timestamps, remaining time, score, rank, readiness of other users, or completed state.
- Limit one valid attempt per player/question with both application guard and unique database index.
- Reject submissions for stale match/question IDs, state changes, invalid option IDs, or deadline expiry.
- Log anomalous patterns such as malformed events, repeated duplicates, rapid joins, and impossible answer bursts; use them for rate limits/abuse investigation, not unproven automatic accusations.

Correct answers may be returned only after the engine commits the round to QUESTION_ENDED, and only to authorized match participants. Match review returns answer keys only after FINISHED.

## Race conditions and data consistency

| Risk                                    | Required control                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------- |
| Concurrent join/leave/config operations | Atomic database update with status/version predicates                               |
| Host starts twice                       | One guarded state transition; one active match per room                             |
| Duplicate/retried socket answer         | Idempotency-aware handler plus unique matchId/userId/questionId index               |
| Answer at deadline                      | Server receipt time and guarded state/revision decide outcome                       |
| Stale timer callback                    | Include match ID, question position, revision; callback becomes no-op when stale    |
| Partial match finalization              | Transaction for attempts, scores/ranks, match/room status when supported            |
| Question edits after start              | Immutable match question snapshot/version                                           |
| Process restart                         | Recover active state from match snapshot and attempts before accepting new commands |

All write paths define expected current state rather than read-then-write without a predicate. Final results must be reproducible from immutable attempts and stored scoring-policy version.

## Timer synchronization and network latency

- Broadcast absolute server deadlines and serverNow rather than only a duration.
- Display a locally smooth countdown using estimated clock offset, but decide acceptance solely on server time.
- Acknowledge answer receipt promptly and disable/relabel the answer UI after acknowledgement.
- Do not add arbitrary client-specific grace time; it is unfair and exploitable.
- If all players submit early, server may finish the round early. Otherwise only the server timer ends the round.
- Reconnection sends the active safe question/deadline only if it remains active; it does not reset the clock.
- Measure server event-loop delay and timer drift. Under load, deadline checks at submission/finalization remain authoritative even if an emit is delayed.

## Disconnections

- On socket disconnect, mark ephemeral presence false and broadcast safe presence information.
- Do not pause the game for an individual player.
- Preserve participant identity for a bounded reconnect window and require a newly verified JWT on reconnect.
- On deadline, record a timeout/disconnected attempt if no answer exists.
- If the server itself restarts, reconcile persisted active matches against current server time before reopening actions.
- Define a controlled administrator operational-abort path; do not silently discard partial results.

## Rate limiting and abuse resistance

Apply per-IP and per-account limits with separate buckets for:

- registration, login, refresh, and failed authentication;
- room creation, join attempts, and invalid room-code guesses;
- configuration/readiness churn;
- answer submissions (allow one plus a small retry budget, then reject);
- expensive analytics/search requests and Socket.IO invalid-event bursts.

Use a local limiter for a single-node MVP; use Redis-backed shared counters before multiple backend instances. Return 429 with a retry hint where appropriate. Add payload-size limits, connection limits, CORS allowlists, and reverse-proxy TLS/HTTP hardening in deployment.

## Error handling and observability

- Use a central Express error mapper and a Socket.IO error mapper with stable codes such as UNAUTHENTICATED, FORBIDDEN, VALIDATION_ERROR, ROOM_NOT_JOINABLE, INVALID_GAME_STATE, ANSWER_TOO_LATE, and ALREADY_SUBMITTED.
- Include a request/correlation ID in client-safe errors; log the cause server-side with redaction.
- Never expose stack traces, database connection strings, JWTs, password hashes, internal answer keys, or raw validation-library internals.
- Record structured audit events for admin content changes, authentication security events, host controls, game lifecycle transitions, and corrective operations.
- Track metrics for authentication failures, rate-limit events, active sockets/rooms, state-transition failures, timer lag, answer rejection reasons, and database errors.

## Data protection and operations

- Use TLS for every browser/API/socket connection in non-local environments.
- Store database URI, JWT keys, cookie secrets, and third-party credentials outside source control. The repository ignores .env files and may include a safe .env.example later.
- Apply least-privilege database users, network allowlists, backups, retention rules, and tested restore procedures.
- Set appropriate MongoDB indexes, query projections, max result limits, and timeouts to avoid data leakage and resource exhaustion.
- Pin dependencies, scan for known vulnerabilities, patch regularly, and use lockfiles in Phase 2.
- Use separate development/test/production credentials and datasets. Production data must never be copied casually to local environments.

## Security verification checklist

Before MVP release, verify through automated tests and review that:

- [ ] Passwords are bcrypt hashes and never appear in responses/logs.
- [ ] Expired/invalid JWTs fail for both REST and Socket.IO.
- [ ] A student cannot call an ADMIN route or alter another profile.
- [ ] A non-member cannot inspect, configure, start, or read a private room/match.
- [ ] A player cannot submit twice, answer after deadline, or answer a different question.
- [ ] Correct answers are absent from active-game REST/socket payloads.
- [ ] Concurrent start/join/answer attempts cannot produce duplicate matches/attempts/scores.
- [ ] Disconnect/reconnect preserves fairness and does not extend time.
- [ ] Rate limits and safe errors work under invalid-event bursts.
- [ ] Completed scores/ranks reproduce from persisted attempts and policy version.
