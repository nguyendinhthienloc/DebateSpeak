import { clearSession, getAccessToken } from '../auth/session';
import { isFeedback, type Feedback } from './feedback';
import { isProgress, type Progress } from './progress';
import { isDebatePage, isMediaToken, isReportReceipt, isRoomPreview, isRoomSnapshot, isTopicList, isTranscript, isTranscriptLine, isTurnList, isTypedTurn, isWatchPreview, type CreateRoomInput, type DebatePage, type InputMode, type MediaToken, type ReportReason, type RoomPreview, type RoomSnapshot, type Topic, type Transcript, type TranscriptLine, type TypedTurn, type WatchPreview } from './contracts';

const baseUrl = (import.meta.env.VITE_API_BASE_URL?.trim() || '/api/v1').replace(/\/+$/, '');

/** A failed room request. `status` 0 means the server could not be reached. */
export class RoomApiError extends Error {
  constructor(public readonly status: number, public readonly code?: string) {
    super(`Room request failed (${status}${code ? `, ${code}` : ''})`);
    this.name = 'RoomApiError';
  }
}

async function request<T>(path: string, method: string, valid: (value: unknown) => value is T, signal: AbortSignal, body?: object): Promise<T> {
  const token = await getAccessToken().catch(() => { throw new RoomApiError(0); });
  if (!token) throw new RoomApiError(401);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  const timeout = window.setTimeout(cancel, 15_000);
  let response: Response;
  let payload: unknown;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method, signal: controller.signal, cache: 'no-store', credentials: 'include',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-DebateSpeak-Client': 'web', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    payload = await response.json().catch(error => { if (controller.signal.aborted) throw error; return null; });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new RoomApiError(0);
  } finally {
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
  if (response.status === 401) clearSession(true);
  if (!response.ok) {
    const code = typeof payload === 'object' && payload !== null && typeof (payload as { code?: unknown }).code === 'string'
      ? (payload as { code: string }).code : undefined;
    throw new RoomApiError(response.status, code);
  }
  if (!valid(payload)) throw new RoomApiError(response.status, 'unexpected_response');
  return payload;
}

export function getRoom(id: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}`, 'GET', isRoomSnapshot, signal);
}

export async function listTopics(signal: AbortSignal): Promise<Topic[]> {
  return (await request('/topics', 'GET', isTopicList, signal)).topics;
}

export function listDebates(page: number, signal: AbortSignal): Promise<DebatePage> {
  return request(`/me/debates?page=${page}`, 'GET', isDebatePage, signal);
}

export function getProgress(signal: AbortSignal): Promise<Progress> {
  return request('/me/progress', 'GET', isProgress, signal);
}

export function getTranscript(roomId: string, signal: AbortSignal): Promise<Transcript> {
  return request(`/rooms/${encodeURIComponent(roomId)}/transcript`, 'GET', isTranscript, signal);
}

/** The speaker marks their own line as not their words, or takes that back. */
export function flagLine(roomId: string, lineId: string, flagged: boolean, signal: AbortSignal): Promise<TranscriptLine> {
  return request(`/rooms/${encodeURIComponent(roomId)}/transcript/${encodeURIComponent(lineId)}/flag`, flagged ? 'PUT' : 'DELETE', isTranscriptLine, signal);
}

/** The caller's own feedback report. */
export function getFeedback(roomId: string, signal: AbortSignal): Promise<Feedback> {
  return request(`/rooms/${encodeURIComponent(roomId)}/feedback`, 'GET', isFeedback, signal);
}

/** Asks for the missing parts only. */
export function retryFeedback(roomId: string, signal: AbortSignal): Promise<Feedback> {
  return request(`/rooms/${encodeURIComponent(roomId)}/feedback/retry`, 'POST', isFeedback, signal, {});
}

export function createRoom(input: CreateRoomInput, signal: AbortSignal): Promise<RoomSnapshot> {
  return request('/rooms', 'POST', isRoomSnapshot, signal, input);
}

export function lookupRoom(code: string, signal: AbortSignal): Promise<RoomPreview> {
  return request('/rooms/lookup', 'POST', isRoomPreview, signal, { code });
}

export function joinRoom(code: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request('/rooms/join', 'POST', isRoomSnapshot, signal, { code });
}

/** The creator allows listeners, or takes that back, before the debate. */
export function setAudience(id: string, allowed: boolean, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/audience`, 'PUT', isRoomSnapshot, signal, { allowed });
}

/** One debater's own answer. During the debate, `false` stops every listener for good. */
export function setAudienceConsent(id: string, consent: boolean, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/audience/consent`, 'PUT', isRoomSnapshot, signal, { consent });
}

export function lookupWatch(code: string, signal: AbortSignal): Promise<WatchPreview> {
  return request('/rooms/watch/lookup', 'POST', isWatchPreview, signal, { code });
}

export function watchRoom(code: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request('/rooms/watch', 'POST', isRoomSnapshot, signal, { code });
}

export function cancelRoom(id: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/cancel`, 'POST', isRoomSnapshot, signal, {});
}

export function leaveRoom(id: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/leave`, 'POST', isRoomSnapshot, signal, {});
}

/** Ready includes consent: the server refuses Ready without it. */
export function setReady(id: string, input: InputMode, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/ready`, 'PUT', isRoomSnapshot, signal, { consent: true, input });
}

export function clearReady(id: string, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/ready`, 'DELETE', isRoomSnapshot, signal);
}

/** A short-lived LiveKit token, issued only while the room is LIVE. */
export function getMediaToken(id: string, signal: AbortSignal): Promise<MediaToken> {
  return request(`/rooms/${encodeURIComponent(id)}/token`, 'POST', isMediaToken, signal, {});
}

export function endRoom(id: string, reason: 'MANUAL' | 'DISCONNECT' | 'CONCEDED', signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/end`, 'POST', isRoomSnapshot, signal, { reason });
}

export type ExtensionAction = 'REQUEST' | 'ACCEPT' | 'DECLINE';

export function extendRoom(id: string, action: ExtensionAction, signal: AbortSignal): Promise<RoomSnapshot> {
  return request(`/rooms/${encodeURIComponent(id)}/extension`, 'POST', isRoomSnapshot, signal, { action });
}

/** Always about the other participant: the server works out both people. */
export function reportRoom(id: string, reason: ReportReason, note: string, signal: AbortSignal): Promise<{ id: string }> {
  return request(`/rooms/${encodeURIComponent(id)}/reports`, 'POST', isReportReceipt, signal, { reason, note });
}

export function sendTurn(id: string, text: string, signal: AbortSignal): Promise<TypedTurn> {
  return request(`/rooms/${encodeURIComponent(id)}/turns`, 'POST', isTypedTurn, signal, { text });
}

export async function listTurns(id: string, after: number, signal: AbortSignal): Promise<TypedTurn[]> {
  return (await request(`/rooms/${encodeURIComponent(id)}/turns?after=${after}`, 'GET', isTurnList, signal)).turns;
}
