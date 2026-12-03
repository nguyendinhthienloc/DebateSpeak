/** FG-08 fact check of an ended debate. Contract: web/API_CONTRACT.md, specs/008-fg08-fact-check. */
import { clearSession, getAccessToken } from '../auth/session';
import { RoomApiError } from './api';

export const verdicts = ['SUPPORTED', 'PARTIALLY_SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT_EVIDENCE', 'NOT_VERIFIABLE'] as const;
export type Verdict = typeof verdicts[number];
export type Confidence = 'LOW' | 'MEDIUM' | 'HIGH';

export interface FactSource { title: string; url: string }

export interface CheckedClaim {
  seq: number;
  speaker_id: string;
  speaker_name: string;
  quote: string;
  claim: string;
  verdict: Verdict;
  confidence: Confidence;
  explanation: string;
  sources: FactSource[];
}

export interface FactCheck {
  room_id: string;
  mode: 'LIVE' | 'DEMO';
  checked_at: string;
  claims: CheckedClaim[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isSource(value: unknown): value is FactSource {
  return isRecord(value) && typeof value.title === 'string' && typeof value.url === 'string';
}

function isClaim(value: unknown): value is CheckedClaim {
  return isRecord(value) && typeof value.quote === 'string' && typeof value.claim === 'string'
    && typeof value.speaker_name === 'string' && typeof value.explanation === 'string'
    && verdicts.includes(value.verdict as Verdict) && ['LOW', 'MEDIUM', 'HIGH'].includes(value.confidence as string)
    && Array.isArray(value.sources) && value.sources.every(isSource);
}

export function isFactCheck(value: unknown): value is FactCheck {
  return isRecord(value) && (value.mode === 'LIVE' || value.mode === 'DEMO')
    && Array.isArray(value.claims) && value.claims.every(isClaim);
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL?.trim() || '/api/v1').replace(/\/+$/, '');

/** Runs the check, or returns the stored one. Safe to call again: the server checks a room once. */
export async function runFactCheck(roomId: string, signal: AbortSignal): Promise<FactCheck> {
  const token = await getAccessToken();
  if (!token) throw new RoomApiError(401);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/rooms/${encodeURIComponent(roomId)}/fact-check`, {
      method: 'POST', signal, cache: 'no-store', credentials: 'include',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, 'X-DebateSpeak-Client': 'web', 'Content-Type': 'application/json' },
      body: '{}',
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new RoomApiError(0);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (response.status === 401) clearSession(true);
  if (!response.ok) {
    const code = isRecord(payload) && typeof payload.code === 'string' ? payload.code : undefined;
    throw new RoomApiError(response.status, code);
  }
  if (!isFactCheck(payload)) throw new RoomApiError(response.status, 'unexpected_response');
  return payload;
}
