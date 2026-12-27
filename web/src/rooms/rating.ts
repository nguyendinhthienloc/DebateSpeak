import { cefrLevels, type CefrLevel } from '../auth/contracts';
import { isRecord } from './contracts';

/** A learner's private debate rating (FR-66). It follows the judges' scores and never says who won. */
export const noRatingReasons = {
  PRACTICE: 'This was a practice debate.',
  TOO_SHORT: 'One of you said or typed fewer than 100 words, which is too little to rate.',
  MODERATED: 'A moderator ended this debate.',
  JUDGES_DISAGREE: 'The AI judges disagreed too much about your score.',
  NO_RESULT: 'The AI judges gave no result for this debate.',
} as const;
export type RatingResult =
  | { status: 'PROCESSING' }
  | { status: 'NOT_RATED'; reason: keyof typeof noRatingReasons }
  | { status: 'RATED'; before: number; after: number; change: number };

/** What a report says about the rating, or `undefined` when the server sends none or one that does not add up. */
export function ratingResultOf(report: { rating?: unknown }): RatingResult | undefined {
  const { rating } = report;
  if (!isRecord(rating)) return undefined;
  const { status, reason, before, after, change } = rating;
  const valid = status === 'PROCESSING'
    || (status === 'NOT_RATED' && typeof reason === 'string' && Object.prototype.hasOwnProperty.call(noRatingReasons, reason))
    || (status === 'RATED' && [before, after, change].every(Number.isInteger) && (before as number) + (change as number) === after);
  return valid ? rating as unknown as RatingResult : undefined;
}

/** The learner's own rating. Missing means the server has no ratings, and nothing about them is offered. */
export const ratingOf = (profile: { rating?: unknown }): number | undefined =>
  Number.isInteger(profile.rating) ? profile.rating as number : undefined;

/** The next level up when the server suggests it. A suggestion to stay, skip a level or move down is never shown. */
export function suggestedLevel(profile: { cefr_level: CefrLevel; suggested_level?: unknown }): CefrLevel | undefined {
  const next = cefrLevels[cefrLevels.indexOf(profile.cefr_level) + 1];
  return next !== undefined && profile.suggested_level === next ? next : undefined;
}

/** Such as "+12" or "−8", with a real minus sign. */
export const signed = (change: number) => (change < 0 ? `−${-change}` : `+${change}`);
