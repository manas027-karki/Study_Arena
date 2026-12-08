# REST API Specification

## Conventions

- Base path: /api/v1
- Content type: application/json
- Protected routes require Authorization: Bearer accessToken unless noted otherwise.
- IDs in routes and JSON are ObjectId strings. Dates are ISO-8601 UTC strings.
- A normal successful response has a data field. List results include pagination metadata.
- Input is validated at the boundary. Unknown or unpermitted fields are rejected rather than silently accepted.
- Learner-facing game/question responses never include correctOptionId before the question has ended.

### Response shapes

```json
{
  "data": {},
  "meta": { "requestId": "req_01J..." }
}
```

```json
{
  "data": [],
  "pagination": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 },
  "meta": { "requestId": "req_01J..." }
}
```

```json
{
  "error": {
    "code": "ROOM_NOT_JOINABLE",
    "message": "This room is no longer accepting players.",
    "details": [{ "field": "code", "reason": "invalidState" }],
    "requestId": "req_01J..."
  }
}
```

Expected status codes: 200 (read/update), 201 (created), 204 (no content), 400 (malformed request), 401 (not authenticated), 403 (not authorized), 404 (not found), 409 (state/conflict), 422 (validation), and 429 (rate limited).

## Service health

### GET /health

**Purpose:** report that the HTTP API process is available. This is an operational endpoint added during Phase 2; it does not check MongoDB or Redis because neither integration exists yet.  
**Authentication:** none.

**Response — 200**

```json
{
  "data": {
    "status": "ok",
    "service": "quizarena-api",
    "timestamp": "2026-12-08T11:00:00.000Z"
  }
}
```

## Authentication

### POST /auth/register

**Purpose:** create a student account.
**Authentication:** none.

**Request**

```json
{
  "email": "nithin@example.com",
  "password": "A-long-unique-passphrase",
  "displayName": "Nithin"
}
```

**Response — 201**

```json
{
  "data": {
    "user": {
      "id": "665a1d7a7727845c1bba2011",
      "email": "nithin@example.com",
      "displayName": "Nithin",
      "role": "STUDENT"
    },
    "accessToken": "eyJ...",
    "expiresInSeconds": 900
  }
}
```

A secure, httpOnly refresh credential is set by the response rather than included in JSON. The service normalizes email and returns a generic validation/conflict message without exposing password details.

### POST /auth/login

**Purpose:** verify credentials and issue a short-lived access token plus secure refresh credential.
**Authentication:** none.

**Request**

```json
{ "email": "nithin@example.com", "password": "A-long-unique-passphrase" }
```

**Response — 200**

```json
{
  "data": {
    "user": { "id": "665a1d7a7727845c1bba2011", "displayName": "Nithin", "role": "STUDENT" },
    "accessToken": "eyJ...",
    "expiresInSeconds": 900
  }
}
```

Invalid email/password returns one generic 401 response to reduce account enumeration.

### POST /auth/refresh

**Purpose:** exchange a valid refresh credential for a new access token; rotate refresh state when implemented.
**Authentication:** valid httpOnly refresh cookie.

**Request:** no JSON body; browser sends the secure refresh cookie with appropriate CSRF protections.

**Response — 200**

```json
{ "data": { "accessToken": "eyJ...", "expiresInSeconds": 900 } }
```

### POST /auth/logout

**Purpose:** revoke or invalidate the current refresh session and clear its cookie.
**Authentication:** authenticated user and/or valid refresh credential.

**Request:** no body.
**Response — 204:** no body.

## User management

### GET /users/me

**Purpose:** retrieve the caller's safe account profile.
**Authentication:** required.

**Response — 200**

```json
{
  "data": {
    "id": "665a1d7a7727845c1bba2011",
    "email": "nithin@example.com",
    "displayName": "Nithin",
    "avatarUrl": null,
    "role": "STUDENT",
    "preferences": { "soundEnabled": true, "reducedMotion": false },
    "createdAt": "2026-12-01T10:00:00.000Z"
  }
}
```

### PATCH /users/me

**Purpose:** update allowed profile fields.
**Authentication:** required.

**Request**

```json
{
  "displayName": "Nithin K",
  "avatarUrl": "https://cdn.example.com/avatar.png",
  "preferences": { "soundEnabled": false, "reducedMotion": true }
}
```

**Response — 200:** returns the same safe profile shape as GET /users/me. Role, email, and password are intentionally separate flows and cannot be patched here.

### GET /users/me/analytics

**Purpose:** return the caller's personal aggregate learning performance.
**Authentication:** required.

**Query:** optional subjectId, topicId, from, to, and a bounded window such as last30d.

**Response — 200**

```json
{
  "data": {
    "matchesPlayed": 14,
    "matchesWon": 5,
    "questionsAnswered": 126,
    "accuracyPercent": 72.2,
    "averageResponseTimeMs": 8530,
    "byTopic": [
      {
        "subjectId": "665a1d7a7727845c1bba2101",
        "topicId": "665a1d7a7727845c1bba2112",
        "attempts": 30,
        "accuracyPercent": 80.0
      }
    ]
  }
}
```

The endpoint exposes only the authenticated user's data; aggregate calculations use approved completed match records.

## Subjects and topics

### GET /subjects

**Purpose:** list active subjects and their active topics for room configuration.
**Authentication:** required.

**Query:** page, limit (maximum 100), search; ADMIN may pass includeInactive=true.

**Response — 200**

```json
{
  "data": [
    {
      "id": "665a1d7a7727845c1bba2101",
      "name": "Computer Networks",
      "slug": "computer-networks",
      "topics": [{ "id": "665a1d7a7727845c1bba2112", "name": "TCP/IP", "slug": "tcp-ip" }]
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### GET /subjects/:subjectId

**Purpose:** retrieve one active subject and available topic metadata.
**Authentication:** required.

**Response — 200:** the single subject shape shown above. A non-admin cannot retrieve inactive taxonomy entries.

## Question management

All question-management endpoints require ADMIN. Learners receive questions only through an active game event, never through an unrestricted question-bank read route.

### GET /questions

**Purpose:** paginate/filter questions for administrative management.
**Authentication:** ADMIN.

**Query:** subjectId, topicId, difficulty, status, search, page, limit.

**Response — 200**

```json
{
  "data": [
    {
      "id": "665a1d7a7727845c1bba2201",
      "subjectId": "665a1d7a7727845c1bba2101",
      "topicId": "665a1d7a7727845c1bba2112",
      "prompt": "Which protocol provides reliable, ordered byte-stream delivery?",
      "options": [
        { "id": "A", "text": "UDP" },
        { "id": "B", "text": "TCP" }
      ],
      "correctOptionId": "B",
      "difficulty": "EASY",
      "status": "PUBLISHED",
      "version": 3
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### POST /questions

**Purpose:** create a draft question.
**Authentication:** ADMIN.

**Request**

```json
{
  "subjectId": "665a1d7a7727845c1bba2101",
  "topicId": "665a1d7a7727845c1bba2112",
  "prompt": "Which protocol provides reliable, ordered byte-stream delivery?",
  "options": [
    { "id": "A", "text": "UDP" },
    { "id": "B", "text": "TCP" },
    { "id": "C", "text": "ICMP" }
  ],
  "correctOptionId": "B",
  "explanation": "TCP supplies reliable ordered delivery.",
  "difficulty": "EASY"
}
```

**Response — 201:** administrative question representation with status DRAFT, version 1, and audit timestamps.

### GET /questions/:questionId

**Purpose:** retrieve one question for administration.
**Authentication:** ADMIN.
**Response — 200:** administrative question representation, including correctOptionId.

### PATCH /questions/:questionId

**Purpose:** edit allowed question fields or change status.
**Authentication:** ADMIN.

**Request**

```json
{ "status": "PUBLISHED", "difficulty": "MEDIUM" }
```

**Response — 200:** updated administrative question. The service increments version if prompt/options/answer changes and blocks unsafe alterations while active matches hold a snapshot.

### DELETE /questions/:questionId

**Purpose:** archive a question rather than destroy historical content.
**Authentication:** ADMIN.
**Response — 200**

```json
{ "data": { "id": "665a1d7a7727845c1bba2201", "status": "ARCHIVED" } }
```

## Quiz templates

### GET /quizzes

**Purpose:** list active host-selectable templates.
**Authentication:** required.

**Query:** subjectId, topicId, difficulty, page, limit; ADMIN may include inactive templates.

**Response — 200**

```json
{
  "data": [
    {
      "id": "665a1d7a7727845c1bba2301",
      "title": "TCP/IP Fundamentals",
      "subjectId": "665a1d7a7727845c1bba2101",
      "topicIds": ["665a1d7a7727845c1bba2112"],
      "difficulty": "MIXED",
      "questionCount": 10,
      "timePerQuestionSeconds": 20
    }
  ]
}
```

### POST /quizzes

**Purpose:** create an administrator-managed quiz template.
**Authentication:** ADMIN.

**Request**

```json
{
  "title": "TCP/IP Fundamentals",
  "subjectId": "665a1d7a7727845c1bba2101",
  "topicIds": ["665a1d7a7727845c1bba2112"],
  "difficulty": "MIXED",
  "questionCount": 10,
  "timePerQuestionSeconds": 20,
  "selectionMode": "RANDOM_FROM_FILTER"
}
```

**Response — 201:** created template.

### PATCH /quizzes/:quizId

**Purpose:** update template configuration/visibility.
**Authentication:** ADMIN.
**Request:** partial version of the POST body.
**Response — 200:** updated template. Existing matches retain their snapshots.

## Private rooms

REST operations establish durable room state. The same state changes are broadcast to connected room members through Socket.IO; clients should treat the socket broadcast as the live UI update.

### POST /rooms

**Purpose:** create a private waiting room. The caller becomes its host and first member.
**Authentication:** required.

**Request**

```json
{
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

**Response — 201**

```json
{
  "data": {
    "id": "665a1d7a7727845c1bba2401",
    "code": "NET8KQ",
    "status": "WAITING",
    "hostId": "665a1d7a7727845c1bba2011",
    "members": [
      { "userId": "665a1d7a7727845c1bba2011", "displayName": "Nithin", "isReady": false }
    ],
    "config": { "questionCount": 10, "timePerQuestionSeconds": 20, "maxPlayers": 6 }
  }
}
```

### GET /rooms/:roomCode

**Purpose:** retrieve a room lobby state for a member.
**Authentication:** required and caller must be a room member, except an optional limited pre-join preview may be designed later.

**Response — 200:** room representation as above, including safe member/readiness/configuration data. It never includes selected question IDs or answer keys.

### POST /rooms/:roomCode/join

**Purpose:** join a waiting private room by code.
**Authentication:** required.

**Request**

```json
{ "code": "NET8KQ" }
```

**Response — 200:** current safe room representation. The service atomically checks room state, expiry, capacity, and duplicate membership. A successful join also subscribes the socket connection through the realtime flow.

### POST /rooms/:roomCode/leave

**Purpose:** leave a waiting room.
**Authentication:** required room member.

**Request:** no body.
**Response — 204:** no body.

The host cannot silently abandon an active game. For a waiting room, a defined policy must either transfer host to the earliest member or cancel the room; MVP preference is to cancel when the host leaves.

### PATCH /rooms/:roomCode/config

**Purpose:** update lobby quiz configuration.
**Authentication:** required host; only allowed in WAITING.

**Request**

```json
{
  "topicIds": ["665a1d7a7727845c1bba2112"],
  "difficulty": "MEDIUM",
  "questionCount": 15,
  "timePerQuestionSeconds": 25,
  "maxPlayers": 8
}
```

**Response — 200:** updated safe room representation. A material update clears every member ready flag and broadcasts room:config:updated.

### POST /rooms/:roomCode/kick

**Purpose:** remove a non-host member from a waiting room.
**Authentication:** required host; only allowed in WAITING.

**Request**

```json
{ "userId": "665a1d7a7727845c1bba2012" }
```

**Response — 204:** no body. The removed player receives a room:kicked socket event and is removed from the socket room.

### POST /rooms/:roomCode/start

**Purpose:** request transition from WAITING to STARTING.
**Authentication:** required host.

**Request**

```json
{ "expectedRoomVersion": 4 }
```

**Response — 202**

```json
{
  "data": {
    "matchId": "665a1d7a7727845c1bba2501",
    "status": "STARTING",
    "startsAt": "2026-12-08T11:15:05.000Z"
  }
}
```

The service validates minimum player count, readiness, question availability, host ownership, and expected state before creating a match snapshot. The live countdown/questions are then delivered by Socket.IO.

## Match history and results

### GET /matches

**Purpose:** list the authenticated user's completed/cancelled match summaries.
**Authentication:** required.

**Query:** page, limit, subjectId, from, to, status. The route always scopes to the caller; it does not accept arbitrary userId.

**Response — 200**

```json
{
  "data": [
    {
      "id": "665a1d7a7727845c1bba2501",
      "status": "FINISHED",
      "subject": { "id": "665a1d7a7727845c1bba2101", "name": "Computer Networks" },
      "questionCount": 10,
      "participantCount": 2,
      "score": 950,
      "rank": 1,
      "completedAt": "2026-12-08T11:19:00.000Z"
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 14, "totalPages": 1 }
}
```

### GET /matches/:matchId

**Purpose:** retrieve an authorized completed-match result and the caller's answer review.
**Authentication:** required participant; ADMIN may access for support/audit.

**Response — 200**

```json
{
  "data": {
    "id": "665a1d7a7727845c1bba2501",
    "status": "FINISHED",
    "startedAt": "2026-12-08T11:15:00.000Z",
    "completedAt": "2026-12-08T11:19:00.000Z",
    "result": { "score": 950, "rank": 1, "accuracyPercent": 80.0 },
    "questions": [
      {
        "position": 1,
        "prompt": "Which protocol provides reliable, ordered byte-stream delivery?",
        "options": [
          { "id": "A", "text": "UDP" },
          { "id": "B", "text": "TCP" }
        ],
        "selectedOptionId": "B",
        "correctOptionId": "B",
        "isCorrect": true,
        "responseTimeMs": 7250,
        "explanation": "TCP supplies reliable ordered delivery."
      }
    ]
  }
}
```

CorrectOptionId and explanation are permitted here only because the match is finished. Other participants' individual answers are not included.

## Leaderboards

### GET /matches/:matchId/leaderboard

**Purpose:** retrieve a final or current safe ranking snapshot for a participant.
**Authentication:** required match participant; ADMIN for support.

**Response — 200**

```json
{
  "data": {
    "matchId": "665a1d7a7727845c1bba2501",
    "status": "FINISHED",
    "entries": [
      { "userId": "665a1d7a7727845c1bba2011", "displayName": "Nithin", "score": 950, "rank": 1 },
      { "userId": "665a1d7a7727845c1bba2012", "displayName": "Asha", "score": 850, "rank": 2 }
    ],
    "updatedAt": "2026-12-08T11:19:00.000Z"
  }
}
```

During an active game, the socket leaderboard:update event is preferred for freshness. This endpoint is useful for initial page load, reconnect recovery, and completed-result display.

## API implementation notes

- Route handlers call application services; they do not calculate score, read answer keys into HTTP responses, or mutate socket state directly.
- Write operations use authorization checks based on the authenticated principal and resource state, not a client-supplied user ID.
- All collection endpoints use a maximum page size and stable sort order.
- Idempotency/expected-version controls are used where retries or concurrent room actions can otherwise cause conflicting transitions.
- Socket handlers reuse the same room/game application services so REST and real-time commands cannot diverge in validation behavior.
