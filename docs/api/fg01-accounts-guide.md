# FG-01 backend integration guide

For the backend engineer working on accounts. The frontend calls every endpoint
below. The Spring Boot service `api/authify` (branch `backend-tai`) implements
all of them with PostgreSQL, verified end to end on 2026-11-14 (JDK 17, PostgreSQL 16, real browser)
([verification record](../../specs/002-fg01-accounts/tasks.md)).

[fg01-auth-contract.md](fg01-auth-contract.md) covers the first six endpoints (register,
login, verification and reset) and the shared field rules. This guide adds
the rest of FG-01 and the rules that tie them together. The source of truth for
what the frontend accepts is `web/src/auth/contracts.ts` and `web/src/auth/api.ts`.

## 1. Connection

- Prefix: `/api/v1`. The frontend reads `VITE_API_BASE_URL` (repo-root `.env`),
  default `/api/v1` on the same origin.
- Every request sends `Accept: application/json`, `X-DebateSpeak-Client: web`
  and `credentials: include`. Requests with a body also send
  `Content-Type: application/json`.
- CORS for a separate origin: allow the exact frontend origin (no `*`),
  credentials, methods `GET, POST, PUT, PATCH, DELETE`, and headers `Content-Type`,
  `Authorization`, `X-DebateSpeak-Client`, `Accept`. `SecurityConfig.java` allows the
  one origin in `FRONTEND_URL` (default `http://localhost:5173`) with credentials.
- The frontend times out after 15 seconds.

## 2. Integration map

What has to be built, and where the frontend already calls it. "Status" is
the backend status on 2026-11-14. Frontend paths are relative to `web/src/`.
Backend paths follow the layout in §7. "Built" means present in
`api/authify` on `backend-tai` and exercised in the 2026-11-14 end-to-end run.
The shared pieces were checked again on 2026-12-27 by reading the code.

### Endpoints

| # | Endpoint | Frontend function (`auth/api.ts`) | Called from (screen) | Backend file to create | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | `POST /auth/register` | `register()` | `pages/AccountPages.tsx` → `RegisterPage` (`#/register`) | `api/authify/.../controller/AuthController.java` | Built |
| 2 | `POST /auth/login` | `login()` | `pages/AccountPages.tsx` → `SignInPage` (`#/sign-in`) | `api/authify/.../controller/AuthController.java` | Built |
| 3 | `POST /auth/forgot-password` | `recoverAccount('forgot-password')` | `pages/RecoveryPage.tsx` (`#/forgot-password`) | `api/authify/.../controller/AuthController.java` | Built |
| 4 | `POST /auth/resend-verification` | `recoverAccount('resend-verification')` | `pages/RecoveryPage.tsx` (`#/verify-email`) | `api/authify/.../controller/AuthController.java` | Built |
| 5 | `POST /auth/verify-email` | `recoverAccount('verify-email')` | `pages/RecoveryPage.tsx` (`#/verify-email`) | `api/authify/.../controller/AuthController.java` | Built |
| 6 | `POST /auth/reset-password` | `recoverAccount('reset-password')` | `pages/RecoveryPage.tsx` (`#/reset-password`) | `api/authify/.../controller/AuthController.java` | Built |
| 7 | `POST /auth/refresh` | `refresh()` | `App.tsx` → `restoreOnce()` on page load, and the token-expiry handler | `api/authify/.../controller/AuthController.java` | Built |
| 8 | `POST /auth/logout` | `logout()` | `App.tsx` → `signOut()` (header, Profile, Sessions "Sign out here") | `api/authify/.../controller/AuthController.java` | Built |
| 9 | `GET /users/me` | `getProfile()` | `pages/AccountPages.tsx` → `SignedInProfile` (`#/profile`) | `api/authify/.../controller/AuthController.java` | Built |
| 10 | `PATCH /users/me` | `updateProfile()` | `pages/AccountPages.tsx` → `SignedInProfile` (`#/profile`) | `api/authify/.../controller/AuthController.java` | Built |
| 11 | `DELETE /users/me` | `deleteAccount()` | `pages/AccountSettingsPages.tsx` → `DeleteAccountPage` (`#/account/delete`) | `api/authify/.../controller/AuthController.java` | Built |
| 12 | `GET /auth/sessions` | `listSessions()` | `pages/AccountSettingsPages.tsx` → `SessionsPage` (`#/account/sessions`) | `api/authify/.../controller/AuthController.java` | Built |
| 13 | `DELETE /auth/sessions/{id}` | `revokeSession()` | `pages/AccountSettingsPages.tsx` → `SessionsPage` (`#/account/sessions`) | `api/authify/.../controller/AuthController.java` | Built |
| 14 | `GET /admin/users?email=` | `findUser()` | `pages/AdminPage.tsx` → `AdminUsersPage` (`#/admin/users`) | `api/authify/.../controller/AuthController.java` | Built |
| 15 | `POST /admin/users/{id}/suspend` | `setSuspended(id, true, reason)` | `pages/AdminPage.tsx` → `AdminUsersPage` (`#/admin/users`) | `api/authify/.../controller/AuthController.java` | Built |
| 16 | `POST /admin/users/{id}/reactivate` | `setSuspended(id, false)` | `pages/AdminPage.tsx` → `AdminUsersPage` (`#/admin/users`) | `api/authify/.../controller/AuthController.java` | Built |

Response shapes the frontend validates are the type guards in
`auth/contracts.ts`: `isUserResponse`, `isTokenResponse`, `isProfileResponse`,
`isSessionList` and `isAdminUser`. If a response fails these, the screen shows
"unexpected response" and nothing is saved in the UI.

### Shared backend pieces

| Piece | Used by | Backend path | Status |
| --- | --- | --- | --- |
| Routes under `/api/v1` | all | `controller/AuthController.java` | Built |
| CORS: exact frontend origin, credentials on | all | `config/SecurityConfig.java` | Built (`FRONTEND_URL`) |
| Bearer JWT → user, rejects suspended/deleted | #9–16 | `service/AuthService.java`, `JwtService.java` | Built |
| Admin role check; no self-suspension | #14–16 | `service/AuthService.java` | Built |
| Client-header and Origin check | #7, #8 | `controller/AuthController.java` | Built (refresh and logout only) |
| Password and code hashing, JWT, refresh rotation | #1–8 | `service/AuthService.java` | Built with BCrypt (architecture says Argon2id; open) |
| Email sending for codes | #3, #4 | `service/EmailService.java` | Built; SMTP credentials must come from env |
| Rate limiting | #2, #3, #4 | `service/AttemptLimiter.java` | Built for sign-in and code requests; a code stops after 5 wrong tries. Not built for #1 and #11 |
| Hard-delete job within 7 days | #11 | `service/DebatePrivacy.java` | Built: debates at once, the account after 6 days |
| Tables `users`, `user_goals`, `auth_sessions`, `auth_codes`, `account_suspensions` | all | `entity/`, `repository/` | Built; created by Hibernate, older databases are upgraded by `service/DatabaseUpgradeRunner.java` |

### Configuration

| Variable | Where | Note |
| --- | --- | --- |
| `VITE_API_BASE_URL` | repo-root `.env`, read by `web/` | e.g. `http://localhost:8000/api/v1`. Restart Vite after changing it. |
| `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD` | API environment | JDBC URL, e.g. `jdbc:postgresql://localhost:5432/debatespeak` to match `docker-compose.yml`. |
| `FRONTEND_URL` | API environment | Exact web origin for CORS and the Origin check; default `http://localhost:5173`. |
| `JWT_SECRET` or `APP_JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_SECONDS` | API environment | Must not be committed. `JWT_SECRET` is used first. The API does not start without a key of at least 32 characters. Architecture says 15-minute access tokens. |
| `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | API environment | SMTP sender for codes. Must not be committed. |

## 3. Tokens and sessions

| Token | Where it lives | Lifetime |
| --- | --- | --- |
| Access JWT | Response body only. The frontend keeps it in memory and sends `Authorization: Bearer <token>`. | `expires_in` seconds (spec: 15 min) |
| Refresh token | `HttpOnly; SameSite=Lax; Path=/api/v1/auth` cookie. `Secure` is not set yet. The frontend never reads it. | 7 days from sign-in; a refresh does not extend it |

- **Login** returns the access token and sets the refresh cookie.
- **Page load** calls `POST /auth/refresh`. 200 restores the session; a refusal
  such as 401 means signed out, and the frontend shows nothing. With no answer,
  408, 429 or 5xx, it asks again every 5 s.
- **Access-token expiry**: the frontend calls `/auth/refresh` a minute before
  the token expires, one call at a time. A request made with an expired token
  (for example after the computer slept) refreshes first. If the refresh is
  refused, the user sees "Your session expired"; a temporary failure is tried
  again every 5 s.
- **Any 401 on a Bearer request** ends the frontend session immediately. Do
  not use 401 for "wrong password" on signed-in endpoints (see delete account).
- **Rotation:** each refresh consumes the old token and issues a new one
  (`auth_sessions`, SOFTWARE_ARCHITECTURE_SPEC §13). Allow a short reuse
  grace window (30 s) before treating reuse as theft. Two tabs reloading
  together will otherwise revoke the family and sign the user out. The frontend
  gives up on a refresh after 15 s and asks again 5 s later, so 10 s was too
  short. The price: a stolen refresh token can be reused for 20 s longer.
- **Password reset** ends every session of the account. Access tokens issued
  before it get 401. Tokens carry whole seconds, so one from the same second
  still works until it expires.
- **CSRF:** cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`)
  must reject requests without `X-DebateSpeak-Client: web` or from an
  unexpected `Origin`.
- One **session** in the UI = one refresh-token family.

## 4. Endpoints

All paths are under the prefix. "Bearer" means a valid access token is required.

| Method & path | Auth | Request body | Success | Errors the UI handles |
| --- | --- | --- | --- | --- |
| `POST /auth/register` | none | see fg01-auth-contract | 201 User | 409, 422, 429 |
| `POST /auth/login` | none | `email`, `password` | 200 Login | 401, 403 suspended, 422, 429 |
| `POST /auth/forgot-password` | none | `email` | 202 `{"status":"accepted"}` | 422, 429 |
| `POST /auth/resend-verification` | none | `email` | 202 `{"status":"accepted"}` | 422, 429 |
| `POST /auth/verify-email` | none | `email`, `code` | 200 `{"status":"verified"}` | 400/401/410, 422, 429 |
| `POST /auth/reset-password` | none | `email`, `code`, `password` | 200 `{"status":"reset"}` | 400/401/410, 422, 429 |
| `POST /auth/refresh` | refresh cookie | none | 200 Login, new cookie | 401 (no or invalid cookie) |
| `POST /auth/logout` | refresh cookie | none | **204**, cookie cleared | Must be idempotent: 204 even with no cookie |
| `GET /users/me` | Bearer | none | 200 Profile | 401 |
| `PATCH /users/me` | Bearer | any of `display_name`, `native_language`, `goals`, `cefr_level` | 200 Profile | 401, 422 |
| `DELETE /users/me` | Bearer | `{"password": "..."}` | **202** `{"status":"scheduled"}` | **403** wrong password, 401, 409 `open_report`: an abuse report by or about the person is undecided, 429 |
| `GET /auth/sessions` | Bearer + refresh cookie | none | 200 `{"sessions":[Session]}` | 401 |
| `DELETE /auth/sessions/{id}` | Bearer | none | **204** | 401, 404 (already ended) |
| `GET /admin/users?email=` | Bearer, ADMIN | none | 200 AdminUser | 401, 403, 404 |
| `POST /admin/users/{id}/suspend` | Bearer, ADMIN | `{"reason": "..."}` | 200 AdminUser | 401, 403, 404, 422 |
| `POST /admin/users/{id}/reactivate` | Bearer, ADMIN | none | 200 AdminUser | 401, 403, 404 |

The frontend checks the **exact** success status. A 200 where 204 or 202 is
expected is shown as "unexpected response".

### Login response (also returned by `/auth/refresh`)

```json
{
  "access_token": "eyJ...",
  "token_type": "bearer",
  "expires_in": 900,
  "user": {
    "id": "d817b684-08e9-49c0-806a-a045fb7f060c",
    "email": "learner@example.com",
    "display_name": "Linh",
    "cefr_level": "B1",
    "created_at": "2026-11-14T08:00:00Z",
    "role": "LEARNER"
  }
}
```

`role` is `LEARNER` or `ADMIN`. It is optional (missing means learner), but
send it: admins only see "Manage accounts" when it is `ADMIN`.

### Profile (`GET` / `PATCH /users/me`)

The User object plus:

```json
{ "native_language": "Vietnamese", "goals": ["Reduce filler words", "Improve rebuttal structure"] }
```

- `native_language`: `null` or 1–64 characters.
- `goals`: array of 0–5 strings, each 1–120 characters. Never `null`.
- PATCH: the frontend currently sends all four fields, trimmed, with empty goal
  lines removed and `native_language: ""` when blank. Empty text clears it; `null`
  or a missing field leaves it as it is. Treat it as a partial update anyway.
  Email and role are not editable here; reject them with 422.

### Session (`GET /auth/sessions`)

```json
{ "sessions": [
  { "id": "uuid", "created_at": "2026-11-14T08:00:00Z", "last_used_at": "2026-11-14T09:00:00Z",
    "device": "Chrome on Windows", "current": true }
] }
```

- `id` is the refresh family id (UUID). `device` is `null` or up to 120
  characters, derived from User-Agent at login. Never return the raw
  User-Agent or IP address.
- `current` is true for the family of the refresh cookie on this request.
- Revoking the current session from the API is allowed, but the UI uses
  `/auth/logout` for it.

### AdminUser

```json
{ "id": "uuid", "email": "other@example.com", "display_name": "Minh",
  "role": "LEARNER", "is_suspended": false, "created_at": "2026-11-10T08:00:00Z" }
```

### Errors

Use the shapes in fg01-auth-contract.md: `422` with
`{"code":"validation_error","errors":[{"field":"goals","message":"..."}]}` (or
a `detail[].loc` list). Field names the UI maps: `email`, `password`,
`display_name`, `cefr_level`, `code`, `native_language`, `goals`, `reason`.
The UI never shows server message text, only its own copy.

Special bodies the UI reads:

| Case | Status | Body |
| --- | --- | --- |
| Login to a suspended account | 403 | `{"code":"account_suspended"}` |
| Wrong password on delete | 403 | anything, e.g. `{"code":"invalid_password"}` |

## 5. Required server behaviour

- **Passwords:** Argon2id per architecture (the PA3 build uses BCrypt). 12–128 Unicode characters, spaces kept.
- **Code requests** (`forgot-password`, `resend-verification`) return the same
  202 for known and unknown emails. Never reveal account existence.
- **Password reset** revokes every refresh family for that user.
- **Logout** revokes the current family and clears the cookie (`Max-Age=0`,
  same `Path`).
- **Delete account:** verify the password, set `users.deleted_at`, revoke all
  families, return 202. The account's debates, transcripts and reports are erased at
  once, and the user row by an hourly job after 6 days (FR-04). While an abuse report
  by or about the person is open, the answer is 409 and nothing is deleted; the job
  waits for it too. Deleted users cannot log in.
- **Suspend:** check `role = ADMIN` on the server (never trust the frontend),
  set `is_suspended`, revoke all families, write an audit row (admin id, target
  id, reason, time). Login then returns 403 `account_suspended`; refresh
  returns 401. Admins must not be able to suspend themselves.
- **Reactivate:** clear `is_suspended`, audit it. No sessions are restored.
- **Rate limits (429):** built for sign-in and code requests
  ([limits](fg01-auth-contract.md#limits)). Verify and reset are limited by 5 wrong
  tries on a code. Register and delete account have none yet.
- **Secrets:** JWT secret, mail credentials and database password come from
  environment variables; add placeholders to `.env.example` only.

## 6. Data model

| Table | Columns |
| --- | --- |
| `users` | id, email, password_hash, display_name, cefr_level, role, email_verified, is_suspended, native_language, created_at, deleted_at, password_reset_at (empty until the first reset) |
| `user_goals` | user_id, goal_order, goal |
| `auth_sessions` | family_id, user_id, current_token, previous_token, rotated_at, device, created_at, last_used_at, expires_at, revoked |
| `auth_codes` | id, email, purpose (`VERIFY` or `RESET`), code_hash, expires_at, consumed_at, failed_attempts |
| `account_suspensions` | id, user_id, admin_id, reason, created_at, lifted_at |

Hibernate creates the tables and adds new columns; `DatabaseUpgradeRunner` changes the old ones.

A verification code must never pass as a reset code.

## 7. Spring Boot layout

```text
api/authify/src/main/java/org/debatespeak/authify/
  controller/AuthController.java   account, session and account-admin routes
  service/AuthService.java         accounts, sessions, codes, admin
  service/JwtService.java          access tokens
  service/EmailService.java        code emails
  entity/, repository/             JPA entities and Spring Data repositories
  dto/                             request and response records
  exception/                       error bodies (422, 403 account_suspended)
  config/SecurityConfig.java       CORS, client header, BCrypt
```

Run it with `.\mvnw spring-boot:run` from `api/authify` (JDK 17 or newer); see
[specs/002 quickstart](../../specs/002-fg01-accounts/quickstart.md).

## 8. Checking your backend against the frontend

1. Start the database and API (002 quickstart), set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in the
   repo-root `.env`, and run `npm run dev` in `web/`.
2. Walk through: register → verify email → sign in → reload (still signed in)
   → Account → edit and save profile → Active sessions (sign in in a second
   browser, revoke it there) → Sign out → sign in → Delete account.
3. Make an account `ADMIN` in the database, open Account → Manage accounts,
   suspend the second account, confirm it cannot sign in, then reactivate it.
4. Browser DevTools: no tokens in `localStorage`, `sessionStorage`, URLs or
   readable cookies; the refresh cookie is `HttpOnly`.
5. The exact request bodies and responses the UI expects are in
   `web/tests/auth.spec.ts`, `web/tests/recovery.spec.ts` and
   `web/tests/account-management.spec.ts`. These tests mock the API, so a green run
   does not prove your backend works; step 2 does.

Record results in [quickstart.md](../../specs/001-frontend-baseline/quickstart.md).
