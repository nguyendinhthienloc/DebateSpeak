# DebateSpeak AI — Database Specification & Schema Architecture

**Document Version:** 1.0.0  
**Target RDBMS:** PostgreSQL 16+  
**Target Subsystems:** 10 Distinct Functional Groups (FG-1 to FG-10)  
**Lead Author:** Backend & Real-Time Media Lead (Nguyễn Hồng Tấn Tài)

---

## 1. Executive Architecture Summary

The API stores accounts, rooms, transcripts and finished reports in PostgreSQL 16. Unfinished analysis lives in Redis.

### Core Database Conventions
- **Primary Keys:** UUIDs made by the Java service. `topics.id` is text. `user_goals` uses (`user_id`, `goal_order`).
- **Timestamps:** `timestamp(6) with time zone`, set by the Java service. Columns have no defaults, except `debatespeak_schema_migrations.applied_at`.
- **JSON:** Stored as text: `feedback_reports.body`, `transcript_segments.words` and `unclear`, `topics.vocabulary`.
- **Naming Convention:** `snake_case` for all table and column names.
- **Links and Deletion:** One foreign key only, `user_goals` to `users`. `DebatePrivacy` deletes the rows of a debate or an account.

## Current Java Service Physical Schema

The physical schema is owned by the JPA entities in
[`api/authify`](../../authify/src/main/java/org/debatespeak/authify/entity/). The
full DDL is in [architecture 13.2](../../../docs/architecture/SOFTWARE_ARCHITECTURE_SPEC.md#132-postgresql-schema).
`ddl-auto=update` creates missing tables and columns; `DatabaseUpgradeRunner`
performs the PostgreSQL upgrades listed here.

| Table | Physical schema notes |
|---|---|
| `users`, `user_goals` | `email` (unique), `password_hash`, `display_name`, `cefr_level`, `role`, `email_verified`, `is_suspended`, `native_language`, `created_at`, `deleted_at`, `password_reset_at`; goals are separate rows |
| `auth_sessions` | One row per refresh-token family; `current_token` and `previous_token` are 64-character SHA-256 digests; device, last rotation and use, expiry and revoked flag |
| `auth_codes` | Email verification/reset codes stored as hashes with expiry and consumption timestamps, and `failed_attempts` |
| `account_suspensions` | `user_id`, `admin_id`, `reason varchar(500)`, creation and lift timestamps |
| `topics` | Text ID, motion, category, CEFR level, active flag, revision and vocabulary |
| `debate_rooms` | Room code/state/format/duration, original motion and end metadata; N4 extension requester/status/expiry; N5 audience enabled/code/stopped-by |
| `room_participants` | Debater side/readiness/input and nullable `audience_consent` |
| `room_listeners` | Unique room/user pair, join time, active state, pending LiveKit-removal state and nullable `removed_at` |
| `debate_sessions` | One analysis dispatch/session per room: `analysis_dispatch`, `analysis_job`, `dispatch_attempts`, `next_attempt_at`, `retry_at` |
| `transcript_segments` | Speaker/source/timing and text; `seq` is the order in the room; spoken lines also have `session_id`, `speaker_seq`, `words` and `unclear`; `flagged`; `text` is PostgreSQL `text`, not `varchar(500)` |
| `feedback_reports` | One finished report per room/user with job ID, status, JSON body and creation time |
| `abuse_reports` | Room, reporter/reported users, reason/note, last line at that time (`last_seq`), moderator, review decision and timestamps |
| `pending_remote_erasure` | Cleanup still to do outside PostgreSQL: `media` (LiveKit room) or `analysis` (job in Redis); the row goes when it is done |
| `debatespeak_schema_migrations` | One row per upgrade that has run: `version`, `applied_at` |

The PostgreSQL upgrade runner widens `transcript_segments.text` to `text` and
`account_suspensions.reason` to `varchar(500)`. It revokes legacy sessions and
replaces their plaintext refresh tokens before narrowing both token columns to
`varchar(64)`. It adds `feedback_reports.status` and fills it from the saved report.
All steps have one version in `debatespeak_schema_migrations` and run once.

## Not Built

- **Argon2id:** the architecture names it for passwords. The service uses BCrypt; the choice is still open.
