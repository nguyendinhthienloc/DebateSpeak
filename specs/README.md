# Product specifications

[001 — Frontend baseline](001-frontend-baseline/spec.md) records the first
account forms and room/profile previews (November 2026).
[002 — FG-01 accounts end to end](002-fg01-accounts/spec.md) adds the Spring Boot
API and PostgreSQL half (PA3 Part E). Start with its
[short backend handoff](../docs/api/fg01-auth-contract.md) to connect auth.
[003 — UI refresh](003-ui-refresh/spec.md) adds display type, motion, two-step
registration, shorter copy and a main menu (SCRUM-53).
[004 — Welcome page and contrast system](004-welcome-contrast/spec.md) adds the
signed-out landing page and replaces the low-contrast surface rules.
[005 — Sign-in and sign-up on the stage](005-auth-stage/spec.md) remakes the
auth flow in the welcome page's stage and adds a three-step registration.
[006 — FG-03 Room & Live Session Management](006-fg03-rooms/spec.md) adds the
Spring Boot Room lifecycle state machine, 8-character invite code, and mutual readiness lobby (PA4 Increment 2).
[007 — FG-04 Real-Time Audio Communication](007-fg04-audio/spec.md) adds the
LiveKit WebRTC audio integration, token provisioning, dual-consent safety, and deterministic track attribution (PA4 Increment 2).
[008 — FG-05 Speech-to-Text & Speaker Attribution](008-fg05-transcription/spec.md) adds the
hidden LiveKit worker, VAD and STT adapters. Persistence, flagging and export remain integration targets.
[009 — FG-06 English Language Analysis](009-fg06-language/spec.md) adds
deterministic speaking metrics and the CEFR-aware Language Coach with verbatim Grounding Guard verification (PA5 Build 4).

[010 — Arguments](010-fg07-arguments/spec.md), [011 — Fact-checking](011-fg08-factcheck/spec.md), [012 — Consensus](012-fg09-consensus/spec.md) and [013 — Reports](013-fg10-reports/spec.md) specify the remaining analysis stages. Check the [implementation map](../docs/pa5/khoa/IMPLEMENTATION_MAP.md) before treating a target as available.

Spec Kit was already installed in `.specify/`; frontend adoption starts with this
retrospective baseline on 2026-11-14. Earlier `docs/superpowers/` documents remain
historical context, not evidence that Spec Kit was used before implementation.

For future work, update or create the feature’s `spec.md`, `plan.md` and `tasks.md`
before coding. Update its contract when requests/responses change. Keep contracts
short, written for the developer connecting the services, with examples and
outstanding integration work plainly stated. Keep architecture/proposal in sync.

Spec Kit’s selected feature is local `.specify/feature.json`. To check this
baseline explicitly from PowerShell at the repository root:

```powershell
$env:SPECIFY_FEATURE_DIRECTORY = 'specs/001-frontend-baseline'
& ./.specify/scripts/powershell/check-prerequisites.ps1 -RequireSpec -RequireTasks -IncludeTasks
```
