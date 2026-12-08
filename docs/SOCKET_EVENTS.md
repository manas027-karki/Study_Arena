# Socket.IO Event Contracts

## Protocol rules

- Every Socket.IO connection authenticates in the handshake with a valid short-lived JWT. The server derives user ID and role from that token; clients never supply an authoritative user ID.
- A connection joins a room channel only after the server confirms membership. Recommended channel names are room:{roomId} and user:{userId}.
- Client commands use acknowledgement callbacks. The server returns either a success object or an error object with code, message, and correlationId.
- Payloads use lower camelCase, ISO-8601 UTC strings, and string IDs. Each client command includes a clientRequestId UUID for tracing/idempotency diagnostics.
- The server emits authoritative state snapshots after accepted mutations. Clients do not infer a state transition solely from a successful local click.
- Correct answer keys and explanations are excluded from every event until question end.

## Connection lifecycle

### Handshake

**Direction:** client to server during Socket.IO connection.
**Auth payload:** { auth: { token: accessToken } }.
**Validation:** verify signature, expiration, issuer/audience, and that user account is active.
**Behavior:** reject with an authentication error before socket registration when invalid. The gateway stores a minimal principal on socket data.

### socket:error

**Direction:** server to client.
**Purpose:** asynchronous protocol or state error that cannot be returned through an acknowledgement.

```json
{
  "code": "ROOM_NOT_JOINABLE",
  "message": "This room is no longer accepting players.",
  "correlationId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "recoverable": true
}
```

The event contains no stack trace, raw database error, token, or answer data.

## Room and lobby events

### room:create

**Direction:** client to server.
**Purpose:** create a private waiting room; REST POST /rooms may call the same application service.
**Payload**

```json
{
  "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "config": {
    "quizId": "665a1d7a7727845c1bba2301",
    "subjectId": "665a1d7a7727845c1bba2101",
    "topicIds": ["665a1d7a7727845c1bba2112"],
    "difficulty": "MIXED",
    "questionCount": 10,
    "timePerQuestionSeconds": 20,
    "maxPlayers": 6
  }
}
```

**Validation:** authenticated user; schema-valid bounded config; subject/topics/template are active and compatible; enough eligible questions exist or can be checked at start.
**Behavior:** create WAITING room, add caller as host/member, join the creator socket to its room channel, acknowledge with room code/state, then emit room:state to room members.

### room:join

**Direction:** client to server.
**Purpose:** join an existing room by code.
**Payload**

```json
{ "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101", "code": "NET8KQ" }
```

**Validation:** authenticated user; normalized code; room exists/not expired; status is WAITING; capacity is available; user is not already a member (or request is treated idempotently).
**Behavior:** atomically add member, join socket channel, acknowledge safe room state, emit room:player:joined and room:state to all members. Code is a lookup convenience, not proof of access.

### room:leave

**Direction:** client to server.
**Purpose:** voluntarily leave a waiting lobby.
**Payload**

```json
{ "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101", "roomCode": "NET8KQ" }
```

**Validation:** caller is a member; room status is WAITING.
**Behavior:** atomically remove member/reset associated state, remove socket from channel, emit room:player:left and room:state. If host leaves, MVP cancels the empty/remaining lobby or explicitly transfers host according to a documented policy; it must never leave an ownerless room.

### room:player:ready:set

**Direction:** client to server.
**Purpose:** mark the caller ready or not ready.
**Payload**

```json
{
  "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "roomCode": "NET8KQ",
  "isReady": true,
  "expectedVersion": 4
}
```

**Validation:** caller is a member; room is WAITING; boolean readiness; expected version is current or safely reconciled.
**Behavior:** atomically update only caller membership, acknowledge the new version, emit room:player:ready:updated and room:state. It is idempotent for the same value.

### room:config:update

**Direction:** client to server.
**Purpose:** update host-controlled game configuration.
**Payload**

```json
{
  "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "roomCode": "NET8KQ",
  "expectedVersion": 4,
  "config": {
    "difficulty": "MEDIUM",
    "questionCount": 15,
    "timePerQuestionSeconds": 25,
    "maxPlayers": 8
  }
}
```

**Validation:** caller is host; room is WAITING; fields are schema-valid and compatible; selected question count is feasible.
**Behavior:** atomically apply config, increment room version, clear all ready flags if material data changed, acknowledge and emit room:config:updated plus room:state. Non-host requests receive FORBIDDEN.

### room:state

**Direction:** server to room members.
**Purpose:** canonical safe lobby snapshot after join/config/readiness/presence change.

```json
{
  "room": {
    "id": "665a1d7a7727845c1bba2401",
    "code": "NET8KQ",
    "status": "WAITING",
    "version": 5,
    "hostId": "665a1d7a7727845c1bba2011",
    "members": [
      {
        "userId": "665a1d7a7727845c1bba2011",
        "displayName": "Nithin",
        "isReady": true,
        "isConnected": true
      }
    ],
    "config": { "questionCount": 15, "timePerQuestionSeconds": 25, "maxPlayers": 8 }
  }
}
```

No future question list or answer data appears in this payload.

## Game lifecycle events

### game:start

**Direction:** client to server.
**Purpose:** host requests a game start.
**Payload**

```json
{
  "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "roomCode": "NET8KQ",
  "expectedVersion": 5
}
```

**Validation:** caller is current host; room is WAITING; minimum two members (MVP rule); all required members are ready; question filter yields exact count; no active match exists; version/state compare-and-set succeeds.
**Behavior:** create a match/question snapshot, set room STARTING, schedule server countdown, acknowledge match ID/start time, then emit game:starting to participants. Duplicate requests return existing start state rather than creating a second match.

### game:starting

**Direction:** server to room members.
**Purpose:** announce the authoritative countdown before question one.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "state": "STARTING",
  "startsAt": "2026-12-08T11:15:05.000Z",
  "serverNow": "2026-12-08T11:15:00.000Z"
}
```

Clients render the countdown from startsAt. They do not start a local game independently.

### game:question

**Direction:** server to active participants.
**Purpose:** deliver one playable question once the engine enters QUESTION_ACTIVE.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "question": {
    "position": 1,
    "totalQuestions": 10,
    "questionId": "665a1d7a7727845c1bba2201",
    "prompt": "Which protocol provides reliable, ordered byte-stream delivery?",
    "options": [
      { "id": "A", "text": "UDP" },
      { "id": "B", "text": "TCP" }
    ]
  },
  "questionStartsAt": "2026-12-08T11:15:05.000Z",
  "questionEndsAt": "2026-12-08T11:15:25.000Z",
  "serverNow": "2026-12-08T11:15:05.000Z"
}
```

**Behavior:** client replaces the active prompt and displays countdown derived from questionEndsAt. Correct option, explanation, and score delta are absent.

### game:answer:submit

**Direction:** client to server.
**Purpose:** submit one answer for the currently active question.
**Payload**

```json
{
  "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101",
  "matchId": "665a1d7a7727845c1bba2501",
  "questionId": "665a1d7a7727845c1bba2201",
  "selectedOptionId": "B"
}
```

**Validation:** socket principal is a match participant; match state is QUESTION_ACTIVE; question ID equals server current question; server receipt time is at/before deadline; option belongs to snapshot; no prior attempt exists for match/user/question.
**Behavior:** record answer through a unique database constraint, calculate result server-side, acknowledge accepted/rejected status and server receipt timestamp. The acknowledgement does not reveal correctness until question end. Duplicate delivery returns idempotent already-submitted status without changing score.

### game:answer:accepted

**Direction:** server acknowledgement to submitting client.
**Purpose:** confirm receipt only.

```json
{
  "accepted": true,
  "questionId": "665a1d7a7727845c1bba2201",
  "receivedAt": "2026-12-08T11:15:07.250Z"
}
```

### game:question:ended

**Direction:** server to active participants.
**Purpose:** end the current question after the server deadline or all eligible submissions.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "position": 1,
  "endedAt": "2026-12-08T11:15:25.000Z",
  "correctOptionId": "B",
  "explanation": "TCP provides reliable ordered delivery."
}
```

**Behavior:** only now may clients show the correct answer. The server creates timeout/disconnection attempts as needed, finalizes the round, then transitions to next question or FINISHED.

### game:score:update

**Direction:** server to one participant.
**Purpose:** report that participant's safe post-round score result.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "position": 1,
  "score": 950,
  "scoreDelta": 950,
  "isCorrect": true
}
```

The event is private because detailed correctness/score deltas may reveal unnecessary opponent information.

### game:leaderboard:update

**Direction:** server to active participants.
**Purpose:** broadcast the sorted safe standings after a finalized round.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "position": 1,
  "entries": [
    { "userId": "665a1d7a7727845c1bba2011", "displayName": "Nithin", "score": 950, "rank": 1 },
    { "userId": "665a1d7a7727845c1bba2012", "displayName": "Asha", "score": 850, "rank": 2 }
  ],
  "updatedAt": "2026-12-08T11:15:25.000Z"
}
```

### game:completed

**Direction:** server to active participants.
**Purpose:** announce final persisted match result.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "state": "FINISHED",
  "completedAt": "2026-12-08T11:19:00.000Z",
  "leaderboard": [
    { "userId": "665a1d7a7727845c1bba2011", "displayName": "Nithin", "score": 8300, "rank": 1 }
  ]
}
```

Clients then load detailed result/history via authorized REST endpoints.

## Disconnection and reconnection

### player:disconnected

**Direction:** server to active room participants.
**Purpose:** communicate a participant's connection status without removing them from the match.

```json
{
  "roomCode": "NET8KQ",
  "userId": "665a1d7a7727845c1bba2012",
  "disconnectedAt": "2026-12-08T11:16:00.000Z",
  "graceEndsAt": "2026-12-08T11:16:30.000Z"
}
```

**Behavior:** socket disconnect sets ephemeral presence false. The game timer continues. The engine may reserve rejoin for a bounded grace period; it never pauses for one player.

### player:reconnect

**Direction:** client to server after a newly authenticated handshake.
**Purpose:** request resubscription and recovery of authorized live state.

```json
{ "clientRequestId": "4f7c0ca7-8bdc-4efc-9f5e-870655889101", "matchId": "665a1d7a7727845c1bba2501" }
```

**Validation:** principal is a participant; match is active or completed; reconnect window/policy is valid.
**Behavior:** server re-adds the socket to channels and emits game:reconnected plus a current safe state snapshot. For an active round, it sends the current question only if the server deadline has not passed; it never grants elapsed time or replays private opponent submissions.

### game:reconnected

**Direction:** server to reconnected participant.
**Purpose:** confirm recovery.

```json
{
  "matchId": "665a1d7a7727845c1bba2501",
  "state": "QUESTION_ACTIVE",
  "serverNow": "2026-12-08T11:16:10.000Z",
  "questionEndsAt": "2026-12-08T11:16:25.000Z",
  "hasSubmittedCurrentQuestion": false
}
```

## Validation and delivery matrix

| Concern            | Required behavior                                                                      |
| ------------------ | -------------------------------------------------------------------------------------- |
| Authentication     | Gateway rejects invalid/expired token before events are handled                        |
| Authorization      | Service checks room host/member/match participant from socket principal                |
| Schema             | Validate payload type, fields, sizes, enums, UUIDs, and IDs before service call        |
| State              | Expected state/version appears in atomic update or engine transition check             |
| Duplicate delivery | clientRequestId plus unique attempt index make retry safe                              |
| Ordering           | Match/question ID and server state prevent stale client commands from applying         |
| Rate limits        | Bound joins, readiness/config changes, answer attempts, and invalid-event bursts       |
| Audience           | Emit room data only to authorized channels; send private score details to user channel |
| Recovery           | A reconnect gets authoritative snapshot, not client-supplied state                     |

## Versioning rule

Breaking event-payload or behavior changes require a new event name or protocol version negotiated during connection. Additive optional fields are acceptable only when old clients can safely ignore them.
