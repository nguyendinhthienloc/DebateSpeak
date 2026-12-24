import { isRecord } from './contracts';

/** The learner's last reports side by side (FR-51). Facts only: up, down or about the same, never better or worse. */
export const measureNames = ['words_per_minute', 'fillers_per_100_words', 'longest_pause_ms', 'lexical_diversity'] as const;
export type MeasureName = typeof measureNames[number];
export interface Progress {
  /** Oldest first, at most 5. */
  reports: { room_id: string; ended_at: string }[];
  /** One entry per report, in the same order; `null` is "not enough data". */
  metrics: Partial<Record<MeasureName, (number | null)[]>>;
  recurring: { kind: string; label: string; room_ids: string[] }[];
}

/** Trends need this many reports. */
export const enoughReports = 3;

const measures: Record<MeasureName, { label: string; unit: string; show: (value: number) => string }> = {
  words_per_minute: { label: 'Speaking speed', unit: 'words per minute', show: value => String(Math.round(value)) },
  fillers_per_100_words: { label: 'Filler words', unit: 'per 100 words', show: value => value.toFixed(1) },
  longest_pause_ms: { label: 'Longest pause', unit: 'seconds', show: value => (value / 1000).toFixed(1) },
  lexical_diversity: { label: 'Different words', unit: 'of all words', show: value => `${Math.round(value * 100)}%` },
};

const isText = (value: unknown) => typeof value === 'string';

export function isProgress(value: unknown): value is Progress {
  if (!isRecord(value) || !Array.isArray(value.reports) || !isRecord(value.metrics) || !Array.isArray(value.recurring)) return false;
  const count = value.reports.length;
  const metrics = value.metrics;
  return value.reports.every(report => isRecord(report) && isText(report.room_id) && isText(report.ended_at))
    && measureNames.every(name => metrics[name] === undefined || (Array.isArray(metrics[name]) && (metrics[name] as unknown[]).length === count
      && (metrics[name] as unknown[]).every(entry => entry === null || (typeof entry === 'number' && Number.isFinite(entry)))))
    && value.recurring.every(item => isRecord(item) && isText(item.kind) && isText(item.label)
      && Array.isArray(item.room_ids) && item.room_ids.every(isText));
}

/** One sentence per measure that has a value in at least 3 reports, comparing the first value with the last. */
export function measureLines(progress: Progress): string[] {
  return measureNames.flatMap(name => {
    const values = (progress.metrics[name] ?? []).filter((value): value is number => value !== null);
    if (values.length < enoughReports) return [];
    const { label, unit, show } = measures[name];
    const [first, last] = [values[0], values[values.length - 1]];
    // A change under 5% of the first value is noise at this sample size.
    if (Math.abs(last - first) < Math.abs(first) * 0.05) return [`${label}: about the same, ${show(first)} to ${show(last)} ${unit}.`];
    return [`${label}: ${last > first ? 'up' : 'down'} from ${show(first)} to ${show(last)} ${unit}.`];
  });
}

/** Patterns in 2 or more of the listed reports, at most 3. One that names a report not in the list is left out. */
export function recurringShown(progress: Progress): Progress['recurring'] {
  const known = new Set(progress.reports.map(report => report.room_id));
  return progress.recurring.filter(item => new Set(item.room_ids).size >= 2 && item.room_ids.every(id => known.has(id))).slice(0, 3);
}
