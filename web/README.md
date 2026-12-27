# DebateSpeak frontend

Responsive frontend using the design system in `../DESIGN.md`. Sign-up and
sign-in are API-ready forms using the existing G1 contract. The Spring Boot API
(`api/authify`) implements these endpoints, and the ones for profile, sessions, account
deletion, admin suspension, rooms, transcripts, reports, history and moderation; see
[the room API contract](API_CONTRACT.md). Transcription and AI feedback run in
`workers/` and need their own keys.

How it is built and how the audio works: [ARCHITECTURE.md](ARCHITECTURE.md).
How to review it: [REVIEW.md](REVIEW.md).

## Run

Use Node.js 20 or newer. From `web/`:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The default page is the welcome page. The
**Preview screen** selector (development only) is at the bottom of the app pages, not on
the welcome, sign-in and live debate pages. **Create account** and **Sign in** submit to the configured
API. Signed out, Profile is a labelled sample with saving disabled. Room screens
need a signed-in account and the room API.

## Connect the auth API

Use the [auth contract](../docs/api/fg01-auth-contract.md)
for all six endpoints, request/response examples, validation and errors.
The [Spec Kit baseline](../specs/001-frontend-baseline/spec.md) records current
scope; [tasks](../specs/001-frontend-baseline/tasks.md) distinguish completed
frontend work from remaining integration.

Set `VITE_API_BASE_URL` in the repo-root `.env` and restart Vite. It defaults to
`/api/v1`; include the full API prefix when overriding it. Never put secrets in
`VITE_` variables. See the contract for CORS requirements.

## Routes

Paths follow `/#/` so direct links and reload work on static hosting without
server rewrites. Browser back/forward, page titles and focus follow navigation.

| Hash path | Screen |
| --- | --- |
| `#/sign-in` | Sign in |
| `#/register` | Registration |
| `#/account-created` | Sign-in; confirmation only after a successful registration |
| `#/forgot-password` | Request a reset code (switched off) |
| `#/reset-password` | Set a new password with an email code (switched off) |
| `#/verify-email` | Verify email or request a code (switched off) |
| `#/welcome` | Welcome |
| `#/home` | Home: create, join with a code, topics |
| `#/topics` | Browse motions (signed in) |
| `#/rooms/new` | Create a room |
| `#/rooms/:id` | One room in every state: invite, agree, live debate, wrap up, closed |
| `#/join/:code` | Invite dialog over Home |
| `#/watch/:code` | Listener link dialog over Home |
| `#/transcripts/:id` | Transcript of one debate (signed in) |
| `#/feedback/:id` | Feedback report of one debate (signed in) |
| `#/profile` | Profile (real when signed in, sample otherwise) |
| `#/profile/history` | Debate history and progress (signed in) |
| `#/account/appearance` | Main colour and light or dark mode, kept in this browser (signed in) |
| `#/account/sessions` | Active sessions (signed in) |
| `#/account/delete` | Delete account (signed in) |
| `#/admin/users` | Suspend or reactivate accounts (admins) |
| `#/admin/reports` | Abuse reports (admins) |
| `#/admin/topics` | Manage motions (admins) |

Unknown routes show a recovery page. Shared controls live in `src/components/`,
page families in `src/pages/`, navigation in `src/routes.ts`, and visual tokens in
`src/index.css`. Inter and Archivo are bundled locally through `@fontsource`
packages.

## Verify

```sh
npm run build
npm run lint
npx playwright install chromium
npm run test:e2e
```

Browser checks intercept only the external HTTP boundary and exercise real forms,
request bodies/options, loading/errors, cancellation, session expiry and absence
of stored credentials. Existing checks cover history/reload, unknown routes,
keyboard controls and all routes at 320/390/1102/1440px. Room tests mock the room
API, the microphone and LiveKit; no microphone is requested before the learner clicks Test.
These tests verify the frontend contract, not database
persistence, password hashing, JWT security or complete FG-01 acceptance.
See [the approved auth scope](../docs/superpowers/specs/2026-11-12-auth-frontend-design.md).

## Frontend workflow and current scope

Frontend development is independent of both historical Figma links. Implement
from `src/`, [DESIGN.md](../DESIGN.md) and [Spec Kit](../specs/README.md), then
verify in the browser. Update Figma only when explicitly requested.

Login, registration and recovery are FG-01. FG-03 room screens follow
[the room flow spec](../docs/superpowers/specs/2026-11-19-room-flow-design.md).
FG-01 account management is frontend-ready; see "Not yet available" below and
[the accounts guide](../docs/api/fg01-accounts-guide.md).

Forgot password, reset password, verify email and Change password are switched off in
this build (`RECOVERY_ENABLED` in `src/pages/RecoveryPage.tsx`): the page says "Account
recovery is not available in this build". The API has the endpoints.

## Waiting on the backend

The API has every endpoint the frontend calls except the debate rating (N6).
Speaking measurements (N3) are still empty. See [API_CONTRACT.md](API_CONTRACT.md),
"Backend contract status". For the AI
parts (captions, transcript, report, progress), [AI_HANDOFF.md](AI_HANDOFF.md) says
who sends what and how to check an answer with `npm run check:contract`.

## Not yet available (FG-01, 2026-11-14)

The frontend now has screens for every FG-01 use case. What it cannot do yet:

- **Backend verified end to end on 2026-11-14** (JDK 17, PostgreSQL, real
  browser), except the recovery emails. Run it with
  [the 002 quickstart](../specs/002-fg01-accounts/quickstart.md). All account
  tests mock the HTTP boundary; none prove real persistence,
  password hashing, JWT signing, email delivery or session revocation.
- **Session restore depends on the refresh cookie.** Reload calls
  `/auth/refresh` once. Without a backend that sets the HttpOnly cookie, reload
  still signs you out. The API accepts the previous refresh token for
  30 seconds, so two tabs can reload together.
- **Unverified email at login is undecided.** There is no screen or redirect for
  "verify your email first".
- **Profile:** email cannot be changed. Native language is free text, not a list.
  Goals are free text, one per line. The `data_retention_days` setting (FR-04,
  FG-10) has no UI.
- **Change password while signed in** uses the email reset-code flow, which is switched off.
  There is no "current password + new password" form.
- **Active sessions:** the device label comes from the backend; there is no
  "sign out all other devices" button, only one at a time.
- **Account deletion:** no data export first, and no way to cancel during the
  7-day hard-delete window.
- **Admin:** lookup is by exact email only. There is no user list, audit-log
  view, role management or appeal flow. The use-case model says
  "Moderator / Admin" but the schema has only `LEARNER` and `ADMIN`; the
  frontend shows tools only for `ADMIN`.
- **Consent and data controls** listed under FG-01 in the Vision Document
  (N-02) are not in these screens.
