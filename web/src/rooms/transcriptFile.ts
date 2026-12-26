import { formatClock } from './clock';
import type { Transcript } from './contracts';

/** Words for the parts of a transcript that are missing. They go on the page and into the files. */
export const transcriptGaps: Record<Transcript['status'], string> = {
  COMPLETE: '', PARTIAL: 'Part of this debate was not transcribed.', PROCESSING: 'The last lines are still being written.',
};

export const sideName = (side: 'FOR' | 'AGAINST' | null | undefined) => (side === 'FOR' ? 'For' : side === 'AGAINST' ? 'Against' : '');

// One line of the file is one person's words, so typed line breaks must not start a line that looks like someone else's.
const oneLine = (text: string) => text.replace(/\s*[\n\r\u2028\u2029]\s*/g, ' ');
const escapeMarkdown = (text: string) => oneLine(text.replace(/[\\`*_{}[\]()<>#+\-!|~]/g, '\\$&'));

/** The day it was where the reader is, as in Debate history. */
function localDate(iso: string) {
  const date = new Date(iso);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

/** The downloadable transcript. The file name is only the date, so it is safe anywhere and names nobody. */
export function transcriptFile(transcript: Transcript, kind: 'text' | 'markdown'): { name: string; type: string; content: string } {
  const markdown = kind === 'markdown';
  const plain = (text: string) => (markdown ? escapeMarkdown(text) : oneLine(text));
  const gap = transcriptGaps[transcript.status];
  const lines = transcript.lines.map(line => {
    const person = transcript.participants.find(item => item.user_id === line.user_id);
    const name = plain(person?.display_name ?? 'Partner');
    const about = [sideName(person?.side), line.source === 'TYPED' ? 'typed' : '', line.flagged ? 'marked as wrong by the speaker' : ''].filter(Boolean).join(', ');
    const time = formatClock(line.at_ms / 1000);
    return markdown ? `**${name}**${about && ` (${about})`}, ${time}: ${plain(line.text)}` : `[${time}] ${name}${about && ` (${about})`}: ${plain(line.text)}`;
  });
  const date = localDate(transcript.started_at);
  return {
    name: `debate-${date}.${markdown ? 'md' : 'txt'}`,
    type: markdown ? 'text/markdown' : 'text/plain',
    content: [`${markdown ? '# ' : ''}${plain(transcript.motion)}`, date, ...(gap ? [gap] : []), ...lines].join('\n\n') + '\n',
  };
}
