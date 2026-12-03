# Live captions and the transcript — design

Date: 2026-12-03. Ticket: SCRUM-xx (no Jira ID yet). Branch: `feature/SCRUM-xx-transcript`.
Covers the screens for FR-26 (UC-05-01) and FR-27 (UC-05-02). The speech-to-text itself (FR-23 to FR-25) is not
built: `workers/audio_pipeline.py` has the pipeline classes, but nothing joins a LiveKit room to listen.

## Live captions

- **Off by default.** Reading yourself while speaking in a second language adds load, and PRODUCT.md keeps criticism
  for after the debate. A debater turns them on in audio settings ("Show captions"). The choice lasts for this
  debate on this device and is never told to the partner.
- **Offered only when the server says so:** the snapshot has `captions: "ON"`. Missing means no speech-to-text.
- **Where:** under the speaker's name in the spotlight, where a typed turn already shows. Two people speaking get
  one line each. Partial words are White 70%, final words White. The last three lines at most; it goes after 8
  seconds without news. It is not a live region: a screen reader must not talk over the debate.
- **Order:** each person's segments are numbered. An older segment, a repeated final, or a partial after its final
  changes nothing.
- **Who may send them:** captions arrive as LiveKit data on topic `caption`. The browser ignores one that comes
  from another debater (`participant` is set), so nobody can put words in the partner's mouth.
- **When it breaks** (`captions: "UNAVAILABLE"`): the stage says "Transcription stopped. The debate goes on." and the
  badge reads "Not transcribing". Audio is not touched.

This replaces the WebSocket in architecture §14.2 for captions: the LiveKit connection is already open, signed in
and reconnecting by itself. Final segments still go to the database; the transcript is read over HTTP.

## Transcript (`#/transcripts/{room id}`)

- Opened from the wrap-up and from a history row, only when `has_transcript` is true.
- One list in time order: name, side, time, words, and "Typed" for a typed turn. Nothing is merged or cleaned up;
  fillers stay.
- Words the recogniser was unsure about have a dotted underline and "(unclear)" for screen readers.
- Spoken lines bring one notice: "Spoken lines are written by a computer from each person's own microphone. They
  can be wrong."
- `PARTIAL`: "Part of this debate was not transcribed." `PROCESSING`: "The last lines are still being written." with
  Check again. No lines: "Nothing was transcribed." Nothing is ever filled in.
- Download as text or Markdown, made in the browser. The page says the file has both people's words. The file
  name is the date only, and Markdown characters in names and words are escaped.
- Step 11 puts the same list inside the report page.

Not in this step: flagging a wrong line (architecture §7.5). It matters once feedback is built on the lines.

## Needs from the backend

In `web/API_CONTRACT.md`, question 6, for Tài and Khoa.
