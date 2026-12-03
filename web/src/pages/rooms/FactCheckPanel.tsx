import { useEffect, useState } from 'react';
import { runFactCheck, type CheckedClaim, type FactCheck, type Verdict } from '../../rooms/factCheck';
import './factCheck.css';

const verdictLabel: Record<Verdict, string> = {
  SUPPORTED: 'Supported',
  PARTIALLY_SUPPORTED: 'Partially supported',
  CONTRADICTED: 'Contradicted',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  NOT_VERIFIABLE: 'Not verifiable',
};

const confidenceLabel = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' } as const;

type State = { kind: 'loading' } | { kind: 'unavailable' } | { kind: 'done'; result: FactCheck };

function Claim({ claim }: { claim: CheckedClaim }) {
  return <li className="fact-claim">
    <div className="fact-claim-head">
      <span className={`fact-verdict fact-verdict-${claim.verdict.toLowerCase()}`}>{verdictLabel[claim.verdict]}</span>
      <span className="fact-speaker">{claim.speaker_name} said</span>
    </div>
    <blockquote className="fact-quote">“{claim.quote}”</blockquote>
    {claim.claim !== claim.quote && <p className="fact-small">Checked as: {claim.claim}</p>}
    <p>{claim.explanation}</p>
    <p className="fact-small">Confidence: {confidenceLabel[claim.confidence]}</p>
    {claim.sources.length > 0
      ? <ul className="fact-sources" aria-label="Sources">
        {claim.sources.map(source => <li key={source.url}>
          <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
        </li>)}
      </ul>
      : <p className="fact-small">No sources.</p>}
  </li>;
}

/** FG-08 results on the wrap-up screen. Runs the check once; the server stores it for both debaters. */
export function FactCheckPanel({ roomId }: { roomId: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: 'loading' });
    runFactCheck(roomId, controller.signal)
      .then(result => setState({ kind: 'done', result }))
      .catch(() => { if (!controller.signal.aborted) setState({ kind: 'unavailable' }); });
    return () => controller.abort();
  }, [roomId, attempt]);

  return <section className="fact-panel" aria-labelledby="fact-title" data-testid="fact-check">
    <h2 id="fact-title" className="fact-title">Fact check</h2>
    <div aria-live="polite">
      {state.kind === 'loading' && <p>Checking the facts in this debate. This can take up to a minute.</p>}
      {state.kind === 'unavailable' && <div className="fact-stack">
        <p>Fact-checking is unavailable right now.</p>
        <button type="button" className="action action-secondary fact-retry" onClick={() => setAttempt(n => n + 1)}>Try again</button>
      </div>}
      {state.kind === 'done' && <div className="fact-stack">
        {state.result.mode === 'DEMO' && <p className="fact-demo">Demo mode: these results come from an offline fake, not a real search. Do not rely on them.</p>}
        {state.result.claims.length === 0
          ? <p>No checkable factual claims were found in this debate.</p>
          : <ul className="fact-claims">{state.result.claims.map(claim => <Claim key={`${claim.seq}-${claim.quote}`} claim={claim} />)}</ul>}
        <p className="fact-small">Verdicts reflect only the sources found, not absolute truth.</p>
      </div>}
    </div>
  </section>;
}
