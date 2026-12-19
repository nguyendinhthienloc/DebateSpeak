/** The latest live caption of each person, by user id. Pure functions: no DOM, no React. */
export interface Caption { segment: number; text: string; final: boolean; at: number }
export type Captions = Record<string, Caption | undefined>;

export const captionHoldMs = 8000;

/** Segments count up per person. An older one, a repeated final, or a partial after its final changes nothing. */
export function nextCaptions(state: Captions, event: { userId: string; segment: number; text: string; final: boolean }, nowMs: number): Captions {
  const last = state[event.userId];
  if (last && (event.segment < last.segment || (event.segment === last.segment && last.final))) return state;
  return { ...state, [event.userId]: { segment: event.segment, text: event.text, final: event.final, at: nowMs } };
}
