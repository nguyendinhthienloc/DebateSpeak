// A made-up feedback report for two seeded debates. No AI wrote it; it only fills the page. Development only.
interface Line { id: string; user_id: string; text: string }

/** `age` 0 is the newest seeded debate; older ones are a little slower, with more fillers, so the progress section has something to compare. */
export const sampleMetrics = (age: number) => ({
  words: 212, words_per_minute: 118 - age * 6, fillers_per_100_words: Math.round((4.2 + age * 1.6) * 10) / 10, pauses: 9,
  longest_pause_ms: 2400 + age * 40, talk_share: 0.54, lexical_diversity: Math.round((0.61 - age * 0.03) * 100) / 100, words_per_sentence: 9.5,
});
const score = (name: string, value: number, reason: string, contested = false) => ({ name, score: value, reason, contested });

/** `lines` are Linh, Sam, Linh, Sam, Linh. Each person gets notes on their own lines only. */
export function sampleFeedback(lines: Line[], motion: string, me: string, complete: boolean, age = 0) {
  const metrics = sampleMetrics(age);
  const quote = (index: number, words = lines[index].text) => ({ line_id: lines[index].id, text: words });
  const first = lines[0].user_id === me;
  const own = first ? 0 : 1;
  const firstWords = (index: number) => lines[index].text.split(' ').slice(0, 5).join(' ');
  const missing = { status: 'UNAVAILABLE' };
  return {
    motion, can_retry: !complete,
    summary: {
      status: 'READY', judge: 'sample judge, no AI', evaluators: 1,
      text: 'Sample report, not written by AI. Your position was clear from the first line. One of your points had no evidence, and you did not come back to it.',
      scores: [
        score('ARGUMENT_QUALITY', 62, 'Sample reason: one point of two was developed.'), score('RELEVANCE', 80, 'Sample reason: every line was about the motion.'),
        score('EVIDENCE', 41, 'Sample reason: one number, with no source.'), score('REASONING', 58, 'Sample reason: the link from the example to the motion was left out.'),
        score('REBUTTAL', 48, 'Sample reason: one answer, given late.', true), score('COUNTERARGUMENTS', 45, 'Sample reason: none was raised before your partner did.'),
      ],
    },
    language: {
      status: 'READY', metrics: complete ? metrics : { ...metrics, words: 38, pauses: null, longest_pause_ms: null, lexical_diversity: null },
      notes: [{ id: 'language-1', kind: 'CLARITY', quote: quote(own, firstWords(own)), problem: 'Sample note. The sentence starts before the main idea is ready.', repair: 'Say the claim first, then the reason: “I think …, because …”' }],
      scores: [score('GRAMMAR', 64, 'Sample reason.'), score('VOCABULARY', 57, 'Sample reason.'), score('FLUENCY', 52, 'Sample reason.'), score('CLARITY', 60, 'Sample reason.')],
    },
    argument: {
      status: 'READY',
      points: [
        { id: 'point-1', quote: quote(0), outcome: 'ANSWERED', answer: quote(1), comment: 'Sample comment. The answer speaks to the point but gives no example.' },
        { id: 'point-2', quote: quote(2), outcome: 'NO_ANSWER', answer: null, comment: '' },
      ],
      notes: [
        { id: 'argument-1', kind: 'EVIDENCE', quote: quote(own + 2), problem: 'Sample note. Nothing backs this up.', repair: 'Add one fact and where it comes from.' },
        // On purpose: these words are in no line, so the page must leave this note out and say so.
        { id: 'argument-2', kind: 'FALLACY', quote: quote(own, 'Words nobody said.'), problem: 'Must not be shown.', repair: 'Must not be shown.' },
      ],
    },
    evidence: !complete ? missing : {
      status: 'READY',
      claims: [
        { id: 'claim-1', quote: quote(2), claim: 'Sample claim with a source.', verdict: 'PARTIALLY_SUPPORTED', contested: true,
          assessments: [
            { by: 'EVALUATOR', verdict: 'PARTIALLY_SUPPORTED', confidence: 0.7, reason: 'Sample reason: the source supports the first half.' },
            { by: 'SKEPTIC', verdict: 'INSUFFICIENT_EVIDENCE', confidence: 0.6, reason: 'Sample reason: the source is about another country.' },
          ],
          sources: [{ title: 'Sample source', publisher: 'example.org', url: 'https://example.org/', snippet: 'This is where the quoted sentence from the source goes.' }] },
        { id: 'claim-2', quote: quote(1), claim: 'Sample claim without a source.', verdict: 'CONTRADICTED', contested: false,
          assessments: [{ by: 'EVALUATOR', verdict: 'CONTRADICTED', confidence: 0.5, reason: 'Must not be shown.' }], sources: [] },
      ],
    },
    practice: !complete ? { status: 'PROCESSING' } : {
      status: 'READY', drills: [{ id: 'drill-1', title: 'Claim, then reason', task: 'Say three opinions about school. Give the claim first and one reason after “because”.', note_id: 'language-1' }],
    },
  };
}
