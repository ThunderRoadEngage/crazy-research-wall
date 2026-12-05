import {
  sortContradictions,
  withdrawnLabelFor,
  type Contradiction,
  type ContradictionPair,
  type EvidenceSummary,
} from '@crw/shared';
import { Fragment, memo, useMemo } from 'react';

export interface ContradictionsPanelProps {
  contradictions: readonly Contradiction[];
  evidence: readonly EvidenceSummary[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSelectEntity: (kind: 'node' | 'link', id: string) => void;
}

function chipLabel(c: Contradiction): string {
  if (c.state === 'withdrawn') return c.withdrawnLabel ?? withdrawnLabelFor(c.withdrawnReason);
  return c.state;
}

function pairLabel(p: ContradictionPair): string {
  return p.pairState === 'withdrawn' ? withdrawnLabelFor(p.withdrawnReason) : p.pairState;
}

/**
 * Contradictions panel (ADR-006, ADR-013). Order is always unresolved, narrowed, resolved,
 * withdrawn. Unresolved topics are full cards and are never hidden: the wall's type, status and
 * search filters do not apply here. Narrowed, resolved and withdrawn topics are muted chips;
 * withdrawn ones read "withdrawn - CanAm only" and come last.
 */
export const ContradictionsPanel = memo(function ContradictionsPanel({
  contradictions,
  evidence,
  selectedId,
  onSelect,
  onSelectEntity,
}: ContradictionsPanelProps) {
  const sorted = useMemo(() => sortContradictions(contradictions), [contradictions]);
  const evById = useMemo(() => new Map(evidence.map((e) => [e.id, e])), [evidence]);
  const unresolved = sorted.filter((c) => c.state === 'unresolved');
  const muted = sorted.filter((c) => c.state !== 'unresolved');
  const counts = (s: string) => sorted.filter((c) => c.state === s).length;
  const selected = sorted.find((c) => c.id === selectedId) ?? null;
  // Details render inline under the selected topic, so they are visible without scrolling.
  const detail = selected && (
    <section className="crw-topic-detail" aria-label={'Contradiction ' + selected.id}>
      <h3>
        {selected.id} · {selected.title}{' '}
        <span className={'crw-state crw-state-' + selected.state}>{chipLabel(selected)}</span>
      </h3>
      {selected.gaps && <p className="crw-small">Gaps: {selected.gaps}</p>}
      {selected.resolutionNote && (
        <p className="crw-small">Resolution: {selected.resolutionNote}</p>
      )}
      {selected.settledBy.length > 0 && (
        <p className="crw-small">Settled by: {selected.settledBy.join(', ')}</p>
      )}
      <h4>Concerns ({selected.concerns.length})</h4>
      <ul className="crw-concerns">
        {selected.concerns.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="crw-linkish"
              onClick={() => onSelectEntity(t.kind === 'Assertion' ? 'link' : 'node', t.id)}
            >
              {t.id}
            </button>{' '}
            <span className="crw-small">{t.label ?? t.kind}</span>
          </li>
        ))}
      </ul>
      <h4>Pairs ({selected.pairs.length})</h4>
      <ul className="crw-pairs">
        {selected.pairs.map((p) => (
          <li key={p.id} className={p.pairState === 'withdrawn' ? 'is-muted' : ''}>
            <div>
              <b>{p.id}</b>{' '}
              <span className={'crw-state crw-state-' + p.pairState}>{pairLabel(p)}</span>
              {p.aspect && <span className="crw-small"> · {p.aspect}</span>}
            </div>
            <PairSide ev={evById.get(p.a)} id={p.a} /> <span className="crw-vs">vs</span>{' '}
            <PairSide ev={evById.get(p.b)} id={p.b} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="crw-contradictions" aria-label="Contradictions">
      <div className="crw-panel-head">
        <h2>Contradictions</h2>
        <div className="crw-counts">
          <span className="c-unresolved">{counts('unresolved')} unresolved</span>
          <span className="c-narrowed">{counts('narrowed')} narrowed</span>
          <span>{counts('resolved')} resolved</span>
          <span>{counts('withdrawn')} withdrawn</span>
        </div>
        <p className="crw-hint">
          Click a topic to highlight what it concerns. Filters never hide this list.
        </p>
      </div>

      <ol className="crw-unresolved-list" data-testid="unresolved-list">
        {unresolved.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={'crw-topic' + (c.id === selectedId ? ' is-selected' : '')}
              data-state={c.state}
              aria-pressed={c.id === selectedId}
              onClick={() => onSelect(c.id === selectedId ? null : c.id)}
            >
              <span className="crw-topic-id">{c.id}</span>
              <span className="crw-topic-title">{c.title}</span>
              <span className="crw-topic-meta">
                {c.concerns.length} concerned ·{' '}
                {c.pairs.filter((p) => p.pairState !== 'withdrawn').length} pairs
              </span>
            </button>
            {c.id === selectedId && detail}
          </li>
        ))}
      </ol>

      <div className="crw-chips" data-testid="muted-chips">
        {muted.map((c) => (
          <Fragment key={c.id}>
            <button
              type="button"
              className={
                'crw-chip crw-chip-' + c.state + (c.id === selectedId ? ' is-selected' : '')
              }
              data-state={c.state}
              aria-pressed={c.id === selectedId}
              title={c.title}
              onClick={() => onSelect(c.id === selectedId ? null : c.id)}
            >
              <b>{c.id}</b> {c.title} <em>{chipLabel(c)}</em>
            </button>
            {c.id === selectedId && detail}
          </Fragment>
        ))}
      </div>
    </div>
  );
});

function PairSide({ ev, id }: { ev: EvidenceSummary | undefined; id: string }) {
  if (!ev) return <span className="crw-small">{id}</span>;
  if (ev.excluded) {
    return (
      <span className="crw-pair-side is-excluded" title="Excluded source stub (ADR-012)">
        {id} · {ev.exclusionLabel}
      </span>
    );
  }
  return (
    <span className="crw-pair-side" title={ev.claim ?? ''}>
      {id} · {ev.independenceGroup ?? ev.sourceKey ?? 'source?'}
      {ev.locatorRaw ? ' · ' + ev.locatorRaw : ''}
      {ev.reliability !== null ? ' · r ' + ev.reliability.toFixed(2) : ''}
    </span>
  );
}
