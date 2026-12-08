# Database Design

## Modelling principles

MongoDB is the durable source of truth. Mongoose schemas enforce field-level validation and declared indexes, while application services enforce authorization and multi-document business rules.

Use references for independently owned, reusable, or unbounded entities: users, subjects, questions, matches, and attempts. Embed small, bounded snapshots where a document must retain historical context or be read atomically: subject topics, current room members, room configuration, and match results. Correct answers remain in protected server-side projections and are never serialized in learner-facing payloads before a question ends.

All collections use UTC dates and Mongoose timestamps unless a document is intentionally immutable. Public API IDs are strings.

## Relationship summary

```mermaid
erDiagram
    USERS ||--o{ ROOMS : hosts
    USERS ||--o{ ATTEMPTS : submits
    USERS ||--o{ MATCHES : participates_in
    SUBJECTS ||--o{ QUESTIONS : categorizes
    SUBJECTS ||--o{ QUIZZES : scopes
    QUESTIONS ||--o{ ATTEMPTS : answered_in
    QUIZZES ||--o{ ROOMS : configures
    ROOMS ||--o| MATCHES : launches
    MATCHES ||--o{ ATTEMPTS : contains
    USERS ||--o{ ACHIEVEMENTS : earns
```

## Users

**Purpose:** account identity, authorization role, profile attributes, and bounded preferences.

| Field                | Type            | Notes                                                        |
| -------------------- | --------------- | ------------------------------------------------------------ |
| \_id                 | ObjectId        | Primary key                                                  |
| email                | String          | Required, normalized lower case, unique                      |
| passwordHash         | String          | Required for password accounts; excluded from normal queries |
| displayName          | String          | Required, 3 to 40 characters                                 |
| avatarUrl            | String or null  | Optional HTTPS URL                                           |
| role                 | Enum            | STUDENT or ADMIN; defaults to STUDENT                        |
| preferences          | Embedded object | Bounded UI choices, such as sound and reduced motion         |
| lastLoginAt          | Date or null    | Audit and support signal                                     |
| createdAt, updatedAt | Date            | Timestamps                                                   |

**Relationships:** referenced by room hosts/members, match participants, attempts, question authors, and achievements.

**Indexes:** a unique ascending index on email; optional role plus createdAt index for administrator account queries.

**Validation:** email syntax/length, bcrypt hash only, trimmed display name, and optional bounded HTTPS avatar URL. Profile update rules must not permit a caller to change role or password hash directly.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2011",
  "email": "nithin@example.com",
  "passwordHash": "$2b$12$...",
  "displayName": "Nithin",
  "avatarUrl": null,
  "role": "STUDENT",
  "preferences": { "soundEnabled": true, "reducedMotion": false },
  "lastLoginAt": "2026-12-08T11:00:00.000Z"
}
```

## Subjects

**Purpose:** maintained learning taxonomy. Topics are embedded because they are small, always scoped to one subject, and commonly loaded with their parent.

| Field       | Type              | Notes                                            |
| ----------- | ----------------- | ------------------------------------------------ |
| \_id        | ObjectId          | Primary key                                      |
| name        | String            | Required, unique display name                    |
| slug        | String            | Required, unique URL/filter key                  |
| description | String            | Optional bounded description                     |
| topics      | Embedded array    | Each topic has stable \_id, name, slug, isActive |
| isActive    | Boolean           | Hides a subject without deleting history         |
| createdBy   | ObjectId to Users | Administrator audit reference                    |
| timestamps  | Date              | Standard timestamps                              |

**Relationships:** questions and templates reference subject ID and topic IDs. Historical matches copy subject/topic names so taxonomy edits do not rewrite old results.

**Indexes:** unique slug; unique normalized name; compound isActive plus name for learner browsing.

**Validation:** topic names/slugs are unique within the subject; topic array has a maximum length; topic IDs are stable across edits; only admins mutate subjects.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2101",
  "name": "Computer Networks",
  "slug": "computer-networks",
  "description": "Fundamentals of networking and protocols",
  "topics": [
    {
      "_id": "665a1d7a7727845c1bba2111",
      "name": "OSI Model",
      "slug": "osi-model",
      "isActive": true
    },
    { "_id": "665a1d7a7727845c1bba2112", "name": "TCP/IP", "slug": "tcp-ip", "isActive": true }
  ],
  "isActive": true,
  "createdBy": "665a1d7a7727845c1bba2001"
}
```

## Questions

**Purpose:** approved multiple-choice content. Answer keys are stored server-side and lifecycle metadata supports publication/deactivation.

| Field                | Type                 | Notes                                                       |
| -------------------- | -------------------- | ----------------------------------------------------------- |
| \_id                 | ObjectId             | Primary key                                                 |
| subjectId            | ObjectId to Subjects | Required                                                    |
| topicId              | ObjectId             | Required; must exist in that subject topics array           |
| prompt               | String               | Required question text                                      |
| options              | Embedded array       | Exactly 2 to 6 id/text options                              |
| correctOptionId      | String               | Required; matches an option ID; never sent before round end |
| explanation          | String or null       | Optional post-question feedback                             |
| difficulty           | Enum                 | EASY, MEDIUM, HARD                                          |
| status               | Enum                 | DRAFT, PUBLISHED, ARCHIVED                                  |
| version              | Number               | Incremented on content/answer changes                       |
| createdBy, updatedBy | ObjectId to Users    | Admin audit references                                      |
| timestamps           | Date                 | Standard timestamps                                         |

**Relationships:** selected into templates/matches by reference; attempts preserve enough outcome information for history and analytics.

**Indexes:** compound subjectId, topicId, difficulty, status for selection; status plus updatedAt for admin work; optional text index on prompt for admin search.

**Validation:** bounded prompt; option IDs and normalized option texts are unique; correct option appears exactly once; only admin writes; archived questions remain readable for history but cannot appear in a new match.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2201",
  "subjectId": "665a1d7a7727845c1bba2101",
  "topicId": "665a1d7a7727845c1bba2112",
  "prompt": "Which protocol provides reliable, ordered byte-stream delivery?",
  "options": [
    { "id": "A", "text": "UDP" },
    { "id": "B", "text": "TCP" },
    { "id": "C", "text": "ICMP" },
    { "id": "D", "text": "ARP" }
  ],
  "correctOptionId": "B",
  "explanation": "TCP provides reliable ordered delivery using acknowledgements and sequencing.",
  "difficulty": "EASY",
  "status": "PUBLISHED",
  "version": 3,
  "createdBy": "665a1d7a7727845c1bba2001",
  "updatedBy": "665a1d7a7727845c1bba2001"
}
```

## Quizzes

**Purpose:** reusable host-selectable quiz templates. Templates store selection rules rather than a mutable permanent answer set. Each match captures the exact ordered questions at start.

| Field                  | Type                 | Notes                                    |
| ---------------------- | -------------------- | ---------------------------------------- |
| \_id                   | ObjectId             | Primary key                              |
| title                  | String               | Required title                           |
| description            | String or null       | Optional                                 |
| subjectId              | ObjectId to Subjects | Required                                 |
| topicIds               | ObjectId array       | One or more subject-local topic IDs      |
| difficulty             | Enum or MIXED        | Eligibility policy                       |
| questionCount          | Number               | Planned range 5 to 50                    |
| timePerQuestionSeconds | Number               | Planned range 5 to 120                   |
| selectionMode          | Enum                 | RANDOM_FROM_FILTER or FIXED_QUESTION_IDS |
| questionIds            | ObjectId array       | Required only for fixed templates        |
| isActive               | Boolean              | Learner/host visibility                  |
| createdBy              | ObjectId to Users    | Administrator audit reference            |
| timestamps             | Date                 | Standard timestamps                      |

**Relationships:** rooms may select a template; matches embed a configuration snapshot and ordered question snapshots.

**Indexes:** subjectId, isActive, title; isActive, updatedAt. For fixed templates, service validation confirms every referenced question remains published and compatible.

**Validation:** each topic belongs to the selected subject; fixed question IDs are unique and match questionCount; a random filter must yield enough published questions at game start; only admins manage shared templates. Hosts may create an ephemeral room configuration without storing a Quiz.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2301",
  "title": "TCP/IP Fundamentals",
  "description": "Core transport and internet-layer questions",
  "subjectId": "665a1d7a7727845c1bba2101",
  "topicIds": ["665a1d7a7727845c1bba2112"],
  "difficulty": "MIXED",
  "questionCount": 10,
  "timePerQuestionSeconds": 20,
  "selectionMode": "RANDOM_FROM_FILTER",
  "questionIds": [],
  "isActive": true,
  "createdBy": "665a1d7a7727845c1bba2001"
}
```

## Rooms

**Purpose:** durable private-lobby metadata and membership. The high-frequency current-question cursor and deadline are an engine concern, initially held in one server process and later in Redis; they are not repeatedly rewritten to MongoDB.

| Field         | Type                        | Notes                                                             |
| ------------- | --------------------------- | ----------------------------------------------------------------- |
| \_id          | ObjectId                    | Primary key                                                       |
| code          | String                      | Required, unique uppercase human-friendly code                    |
| hostId        | ObjectId to Users           | Required current host                                             |
| status        | Enum                        | WAITING, STARTING, IN_PROGRESS, FINISHED, CANCELLED               |
| members       | Embedded bounded array      | userId, displayNameSnapshot, joinedAt, isReady, disconnectedAt    |
| config        | Embedded snapshot           | Subject/topics/difficulty/count/timer/capacity/template reference |
| activeMatchId | ObjectId to Matches or null | Current or completed game link                                    |
| expiresAt     | Date                        | TTL cleanup for abandoned waiting rooms                           |
| timestamps    | Date                        | Standard timestamps                                               |

**Relationships:** host and members reference users; config can reference a quiz template; the launched match references this room.

**Indexes:** unique code; status, updatedAt for cleanup/admin work; a zero-second TTL index on expiresAt; hostId, status for host room lists. TTL cleanup is eventual, so services must also reject an expired room.

**Validation:** 4 to 8 safe code characters; planned capacity 2 to 10; no duplicated member user ID; one member is host; config respects quiz bounds; no configuration mutation after STARTING. Service methods enforce member uniqueness through atomic filters rather than trusting the embedded array alone.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2401",
  "code": "NET8KQ",
  "hostId": "665a1d7a7727845c1bba2011",
  "status": "WAITING",
  "members": [
    {
      "userId": "665a1d7a7727845c1bba2011",
      "displayNameSnapshot": "Nithin",
      "joinedAt": "2026-12-08T11:10:00.000Z",
      "isReady": true,
      "disconnectedAt": null
    },
    {
      "userId": "665a1d7a7727845c1bba2012",
      "displayNameSnapshot": "Asha",
      "joinedAt": "2026-12-08T11:11:00.000Z",
      "isReady": true,
      "disconnectedAt": null
    }
  ],
  "config": {
    "quizId": "665a1d7a7727845c1bba2301",
    "subjectId": "665a1d7a7727845c1bba2101",
    "topicIds": ["665a1d7a7727845c1bba2112"],
    "difficulty": "MIXED",
    "questionCount": 10,
    "timePerQuestionSeconds": 20,
    "maxPlayers": 6
  },
  "activeMatchId": null,
  "expiresAt": "2026-12-09T11:10:00.000Z"
}
```

## Matches

**Purpose:** immutable record of one launched game. It retains participant/configuration snapshots and ordered question snapshots so results remain explainable if a profile or question later changes.

| Field                    | Type                   | Notes                                                        |
| ------------------------ | ---------------------- | ------------------------------------------------------------ |
| \_id                     | ObjectId               | Primary key                                                  |
| roomId, roomCodeSnapshot | ObjectId, String       | Source-lobby traceability                                    |
| status                   | Enum                   | STARTING, IN_PROGRESS, FINISHED, CANCELLED                   |
| hostId                   | ObjectId to Users      | Host at start                                                |
| configSnapshot           | Embedded object        | Subject/topic names and IDs, timing, scoring version         |
| questionSnapshots        | Embedded bounded array | Ordered question ID/version/options and protected answer key |
| participants             | Embedded bounded array | User ID, display snapshot, score, rank, result flags         |
| startedAt, completedAt   | Date                   | Server times                                                 |
| version                  | Number                 | Game/scoring schema version                                  |
| timestamps               | Date                   | Standard timestamps                                          |

**Relationships:** references room/users; attempts reference the match and player. Question snapshots are embedded to preserve historical correctness and avoid mutable joins while resolving a match. The protected answer key is excluded from all learner projections.

**Indexes:** participants.userId, completedAt for player history (or a materialized participantIds array if query plans require it); status, startedAt for recovery; unique roomId if one game per room is enforced.

**Validation:** participant roster is bounded and matches eligible starters; question IDs are unique per match; time order is valid; ranks exist only after finalization; finished matches are immutable except controlled repair tooling.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2501",
  "roomId": "665a1d7a7727845c1bba2401",
  "roomCodeSnapshot": "NET8KQ",
  "status": "FINISHED",
  "hostId": "665a1d7a7727845c1bba2011",
  "configSnapshot": {
    "subject": { "id": "665a1d7a7727845c1bba2101", "name": "Computer Networks" },
    "topicIds": ["665a1d7a7727845c1bba2112"],
    "timePerQuestionSeconds": 20,
    "scoringPolicyVersion": 1
  },
  "questionSnapshots": [
    {
      "position": 1,
      "questionId": "665a1d7a7727845c1bba2201",
      "questionVersion": 3,
      "optionIds": ["A", "B", "C", "D"],
      "correctOptionId": "B"
    }
  ],
  "participants": [
    {
      "userId": "665a1d7a7727845c1bba2011",
      "displayNameSnapshot": "Nithin",
      "score": 950,
      "rank": 1,
      "completionStatus": "COMPLETED"
    },
    {
      "userId": "665a1d7a7727845c1bba2012",
      "displayNameSnapshot": "Asha",
      "score": 850,
      "rank": 2,
      "completionStatus": "COMPLETED"
    }
  ],
  "startedAt": "2026-12-08T11:15:00.000Z",
  "completedAt": "2026-12-08T11:19:00.000Z",
  "version": 1
}
```

## Attempts

**Purpose:** one immutable answer outcome per participant per question. Attempts make score calculation auditable and support learner analytics without repeatedly parsing entire match documents.

| Field                | Type                  | Notes                                |
| -------------------- | --------------------- | ------------------------------------ |
| \_id                 | ObjectId              | Primary key                          |
| matchId              | ObjectId to Matches   | Required                             |
| userId               | ObjectId to Users     | Required                             |
| questionId           | ObjectId to Questions | Required historical reference        |
| questionPosition     | Number                | Required one-based position in match |
| selectedOptionId     | String or null        | Null represents timeout/no answer    |
| submittedAt          | Date or null          | Server receipt time                  |
| responseTimeMs       | Number or null        | Derived from server timestamps       |
| isCorrect            | Boolean               | Server evaluated                     |
| scoreAwarded         | Number                | Server evaluated and nonnegative     |
| submissionStatus     | Enum                  | ANSWERED, TIMED_OUT, DISCONNECTED    |
| scoringPolicyVersion | Number                | Supports audit/explanation           |
| timestamps           | Date                  | Standard timestamps                  |

**Relationships:** each attempt references exactly one match, player, and source question. The historical answer key lives in the protected match question snapshot; the attempt does not duplicate it.

**Indexes:** unique compound matchId, userId, questionId is the final duplicate-submission guard; userId, createdAt supports analytics/history; matchId, questionPosition supports match review; userId, questionId can be added for per-question aggregate analysis.

**Validation:** question belongs to the match snapshot; selected option is valid for the snapshot; response time is nonnegative and bounded by configured duration plus controlled transport tolerance; only server code calculates isCorrect and scoreAwarded; no user-facing update after creation.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2601",
  "matchId": "665a1d7a7727845c1bba2501",
  "userId": "665a1d7a7727845c1bba2011",
  "questionId": "665a1d7a7727845c1bba2201",
  "questionPosition": 1,
  "selectedOptionId": "B",
  "submittedAt": "2026-12-08T11:15:07.250Z",
  "responseTimeMs": 7250,
  "isCorrect": true,
  "scoreAwarded": 950,
  "submissionStatus": "ANSWERED",
  "scoringPolicyVersion": 1
}
```

## Achievements (future scope)

**Purpose:** idempotent record that a player earned an achievement. The achievement catalog can begin as server code; add an achievement-definition collection only when administrators need to manage the catalog.

| Field           | Type                        | Notes                                       |
| --------------- | --------------------------- | ------------------------------------------- |
| \_id            | ObjectId                    | Primary key                                 |
| userId          | ObjectId to Users           | Required                                    |
| achievementCode | String                      | Required stable code, for example FIRST_WIN |
| awardedAt       | Date                        | Required                                    |
| sourceMatchId   | ObjectId to Matches or null | Optional evidence                           |
| metadata        | Embedded object             | Small safe progress/snapshot payload        |
| timestamps      | Date                        | Standard timestamps                         |

**Indexes:** unique userId, achievementCode for one-time awards; userId, awardedAt for profile display; sourceMatchId for audit.

**Validation:** code comes from a server allowlist/definition; service awards it from durable outcomes; metadata has key/size restrictions; there is no client-controlled award endpoint.

**Example**

```json
{
  "_id": "665a1d7a7727845c1bba2701",
  "userId": "665a1d7a7727845c1bba2011",
  "achievementCode": "FIRST_WIN",
  "awardedAt": "2026-12-08T11:19:00.000Z",
  "sourceMatchId": "665a1d7a7727845c1bba2501",
  "metadata": { "rank": 1, "participantCount": 2 }
}
```

## Consistency and transaction strategy

- Use atomic find-one-and-update filters for room membership, readiness, and status changes. The expected state belongs in the query predicate, not only in application memory.
- Attempt insertion relies on the unique compound index. A duplicate-key error becomes an idempotent already-submitted response, never a second score.
- At match completion, use a MongoDB transaction when the deployment supports it: insert final timeout attempts, aggregate participant totals, update match status/ranks, and update the room. The game engine must tolerate retryable transaction errors.
- Keep matches and attempts immutable after FINISHED. Data corrections require a controlled administrator repair/audit path, not normal player-facing updates.
- In the single-instance MVP, active in-memory state is recoverable from persisted match/configuration/attempt records after a process restart. Phase 9 moves coordination state to Redis before multi-instance game servers are introduced.
