/** Frontend view of the room API in docs/superpowers/specs/2026-11-19-room-flow-design.md. */
export const roomStatuses = ['LOBBY', 'READY', 'LIVE', 'ENDED', 'CANCELLED'] as const;
export type RoomStatus = typeof roomStatuses[number];
export type Side = 'FOR' | 'AGAINST';
export type InputMode = 'VOICE' | 'TYPE';
export type EndReason = 'MANUAL' | 'TIMER' | 'DISCONNECT' | 'CONCEDED' | 'MODERATED' | 'CANCELLED' | 'EXPIRED';
export type RoomFormat = 'FREE_FLOW' | 'TIMED_TURNS';

export interface Participant {
  user_id: string;
  display_name: string;
  side: Side | null;
  is_creator: boolean;
  ready: boolean;
  input: InputMode | null;
}

/** A request for 2 more minutes in free flow. An expired request reads DECLINED. */
export interface Extension { requested_by: string; status: 'PENDING' | 'ACCEPTED' | 'DECLINED'; expires_at: string }

export interface RoomSnapshot {
  id: string;
  code: string | null;
  status: RoomStatus;
  motion: string;
  format: RoomFormat;
  duration_seconds: number;
  expires_at: string;
  started_at: string | null;
  ended_at: string | null;
  end_reason: EndReason | null;
  ended_by: string | null;
  server_now: string;
  participants: Participant[];
  /** `null` until someone asks; missing when the server does not support it, and then it is never offered. */
  extension?: Extension | null;
  /** The server takes abuse reports for this room. Missing means it does not, and nothing is offered. */
  can_report?: boolean;
  /** Live speech-to-text. Missing means the server has none, and no captions are offered. */
  captions?: 'ON' | 'UNAVAILABLE';
  /** A finished debate with a transcript to read. */
  has_transcript?: boolean;
  /** The feedback report of a finished debate. Missing means the server makes none. */
  report_status?: 'READY' | 'PROCESSING' | 'UNAVAILABLE';
  /** The learner can ask for a report that could not be made again. */
  report_can_retry?: boolean;
  /** Read it through `audienceOf`. Missing means the server has no listeners, and nothing about them is offered. */
  audience?: unknown;
  /** The caller listens to this room and has no seat in it. */
  viewer?: 'LISTENER';
  /** Whether the judges' scores move both ratings (FR-66). Missing means the server has no ratings. */
  rated?: boolean;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isParticipant(value: unknown): value is Participant {
  return isRecord(value) && typeof value.user_id === 'string' && typeof value.display_name === 'string'
    && typeof value.is_creator === 'boolean' && typeof value.ready === 'boolean';
}

export function isRoomSnapshot(value: unknown): value is RoomSnapshot {
  return isRecord(value) && typeof value.id === 'string' && typeof value.motion === 'string'
    && roomStatuses.includes(value.status as RoomStatus)
    && Array.isArray(value.participants) && value.participants.every(isParticipant);
}

/** People who listen to a live debate (FR-60). A listener whose account is gone has no name. */
export interface AudienceListener { user_id: string; display_name: string | null }
export interface Audience {
  allowed: boolean;
  code: string | null;
  cap: number;
  /** By user id. Before the start it holds only the caller's own answer. */
  consent: Record<string, boolean | null>;
  /** The debater who stopped it, for the rest of the debate. */
  stopped_by: string | null;
  listeners: AudienceListener[];
}

const isTextOrNull = (value: unknown) => value === null || typeof value === 'string';

/** The room's audience, or `undefined` when the server sends none or one that cannot be trusted. */
export function audienceOf(room: RoomSnapshot): Audience | undefined {
  const { audience } = room;
  return isRecord(audience) && typeof audience.allowed === 'boolean' && isTextOrNull(audience.code) && typeof audience.cap === 'number'
    && isRecord(audience.consent) && Object.values(audience.consent).every(answer => answer === null || typeof answer === 'boolean')
    && isTextOrNull(audience.stopped_by)
    && Array.isArray(audience.listeners) && audience.listeners.every(person => isRecord(person) && typeof person.user_id === 'string' && isTextOrNull(person.display_name))
    ? audience as unknown as Audience : undefined;
}

export function bothAgreed(audience: Audience, room: RoomSnapshot): boolean {
  return room.participants.length === 2 && room.participants.every(person => audience.consent[person.user_id] === true);
}

/** What a listener code shows before listening. `room_id` is set only when the caller debates in that room. */
export interface WatchPreview {
  room_id: string | null;
  motion: string;
  format: RoomFormat;
  duration_seconds: number;
  debaters: string[];
  state: 'OPEN' | 'FULL' | 'CLOSED';
}

export function isWatchPreview(value: unknown): value is WatchPreview {
  return isRecord(value) && isTextOrNull(value.room_id) && typeof value.motion === 'string' && typeof value.duration_seconds === 'number'
    && Array.isArray(value.debaters) && value.debaters.every(name => typeof name === 'string')
    && ['OPEN', 'FULL', 'CLOSED'].includes(value.state as string);
}

/** Reasons for an abuse report, with the words people see. */
export const reportReasons = {
  HARASSMENT: 'Insults or harassment', HATE: 'Hate speech', SEXUAL: 'Sexual content', OTHER: 'Something else',
} as const;
export type ReportReason = keyof typeof reportReasons;

export interface ReportDraft { reason: ReportReason | ''; note: string }
/**
 * Kept by RoomPage, not the form: if the partner ends the debate mid-sentence, the same report continues on the wrap-up.
 * `undefined` is closed.
 */
export type ReportState = ReportDraft | 'sent' | undefined;
export const emptyReport: ReportDraft = { reason: '', note: '' };

export function isReportReceipt(value: unknown): value is { id: string } {
  return isRecord(value) && typeof value.id === 'string';
}

export interface Topic {
  id: string;
  motion: string;
  category: string;
  cefr_level: string;
  /** Useful words for the debate. Missing when the server does not send them. */
  vocabulary?: string[];
}

export interface CreateRoomInput {
  topic_id: string;
  format: RoomFormat;
  duration_minutes: number;
  side: Side | 'RANDOM';
  /** Sent only to a server that has ratings. */
  rated?: boolean;
}

/** What is chosen on Create room, as the words on the page. No `topicId` yet means the first motion. */
export interface RoomSetup { topicId?: string; length: string; format: string; side: string; kind: string }
export const defaultSetup: RoomSetup = { length: '10 min', format: 'Free flow', side: 'Random', kind: 'Practice' };

function isTopic(value: unknown): value is Topic {
  return isRecord(value) && typeof value.id === 'string' && typeof value.motion === 'string'
    && typeof value.category === 'string' && typeof value.cefr_level === 'string'
    && (value.vocabulary === undefined || (Array.isArray(value.vocabulary) && value.vocabulary.every(word => typeof word === 'string')));
}

export function isTopicList(value: unknown): value is { topics: Topic[] } {
  return isRecord(value) && Array.isArray(value.topics) && value.topics.every(isTopic);
}

/** One finished debate in the caller's own history. There is no score or result field. */
export interface DebateRow {
  room_id: string;
  motion: string;
  partner_name: string | null;
  side: Side;
  started_at: string;
  ended_at: string;
  end_reason: 'MANUAL' | 'TIMER' | 'DISCONNECT' | 'CONCEDED' | 'MODERATED';
  report_status: 'READY' | 'PROCESSING' | 'UNAVAILABLE';
  report_can_retry?: boolean;
  has_transcript?: boolean;
}

export interface DebatePage { debates: DebateRow[]; next_page: number | null }

function isDebateRow(value: unknown): value is DebateRow {
  return isRecord(value) && typeof value.room_id === 'string' && typeof value.motion === 'string'
    && typeof value.started_at === 'string' && typeof value.ended_at === 'string';
}

export function isDebatePage(value: unknown): value is DebatePage {
  return isRecord(value) && Array.isArray(value.debates) && value.debates.every(isDebateRow)
    && (value.next_page === null || typeof value.next_page === 'number');
}

/**
 * `unclear` lists the [start, end] character positions in `text` the recogniser was unsure of.
 * `flagged`: the speaker says these are not their words. Missing when the server does not support it, and then it is never offered.
 */
export interface TranscriptLine { id: string; user_id: string; at_ms: number; source: 'TYPED' | 'SPOKEN'; text: string; unclear?: [number, number][]; flagged?: boolean }
export interface Transcript {
  status: 'COMPLETE' | 'PARTIAL' | 'PROCESSING';
  motion: string;
  started_at: string;
  participants: { user_id: string; display_name: string | null; side: Side | null }[];
  lines: TranscriptLine[];
}

const isSpan = (value: unknown) => Array.isArray(value) && value.length === 2 && value.every(Number.isInteger);

export function isTranscriptLine(value: unknown): value is TranscriptLine {
  return isRecord(value) && typeof value.id === 'string' && typeof value.user_id === 'string' && typeof value.at_ms === 'number'
    && (value.source === 'TYPED' || value.source === 'SPOKEN') && typeof value.text === 'string'
    && (value.flagged === undefined || typeof value.flagged === 'boolean')
    && (value.unclear === undefined || (Array.isArray(value.unclear) && value.unclear.every(isSpan)));
}

export function isTranscript(value: unknown): value is Transcript {
  return isRecord(value) && ['COMPLETE', 'PARTIAL', 'PROCESSING'].includes(value.status as string)
    && typeof value.motion === 'string' && typeof value.started_at === 'string'
    && Array.isArray(value.participants) && value.participants.every(person => isRecord(person) && typeof person.user_id === 'string')
    && Array.isArray(value.lines) && value.lines.every(isTranscriptLine);
}

/** What an invite code shows before joining. `room_id` is set only when the caller is already seated. */
export interface RoomPreview {
  room_id: string | null;
  motion: string;
  creator_name: string;
  format: RoomFormat;
  duration_seconds: number;
  stance_mode: 'RANDOM' | 'CREATOR_PICKS';
  rated?: boolean;
}

/** The format and length, in words. */
export const lengthLine = ({ format, duration_seconds }: Pick<RoomPreview, 'format' | 'duration_seconds'>) =>
  format === 'TIMED_TURNS' ? 'Timed turns · about 7 min' : `Free flow · ${Math.round(duration_seconds / 60)} min`;

export function isRoomPreview(value: unknown): value is RoomPreview {
  return isRecord(value) && typeof value.motion === 'string' && typeof value.creator_name === 'string';
}

export interface MediaToken { token: string; url: string }

export function isMediaToken(value: unknown): value is MediaToken {
  return isRecord(value) && typeof value.token === 'string' && typeof value.url === 'string';
}

/** A typed debate turn. Turns are debate content, saved in the transcript. */
export interface TypedTurn { seq: number; user_id: string; text: string; at_ms: number }

export function isTypedTurn(value: unknown): value is TypedTurn {
  return isRecord(value) && Number.isInteger(value.seq) && typeof value.user_id === 'string' && typeof value.text === 'string';
}

export function isTurnList(value: unknown): value is { turns: TypedTurn[] } {
  return isRecord(value) && Array.isArray(value.turns) && value.turns.every(isTypedTurn);
}

/** Whether a finished debate has a report page worth opening. `retry`: there is no report, but its page can ask for one again. */
export function reportPage(debate: Pick<RoomSnapshot, 'report_status' | 'report_can_retry'>): 'open' | 'retry' | undefined {
  if (debate.report_status === 'READY' || debate.report_status === 'PROCESSING') return 'open';
  return debate.report_status === 'UNAVAILABLE' && debate.report_can_retry ? 'retry' : undefined;
}
