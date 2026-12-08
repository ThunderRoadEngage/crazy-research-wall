import {
  LINK_STATUS_TRANSITIONS,
  NODE_STATUS_TRANSITIONS,
  REVIEW_REASON_MAX,
  reasonRequiredFor,
  type AuditEntry,
  type ContradictionRef,
  type Corroboration,
  type EvidenceDetail,
  type LinkDetail,
  type LinkStatus,
  type MediaMeta,
  type NodeDetail,
} from '@crw/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { TypeGlyph } from '../wall/TypeGlyph';
import { linkLabel } from '../wall/visual';

export function StatusPill({ status }: { status: LinkStatus }) {
  return (
    <span className={'crw-status crw-status-' + status} data-status={status}>
      {status}
    </span>
  );
}

function Section({
  title,
  children,
  count,
}: {
  title: string;
  children: ReactNode;
  count?: number;
}) {
  return (
    <section className="crw-section">
      <h4>
        {title}
        {count !== undefined && <span className="crw-count">{count}</span>}
      </h4>
      {children}
    </section>
  );
}

function pages(p: number[] | null): string {
  if (!p || p.length === 0) return '';
  return (p.length === 1 ? ' p.' : ' pp.') + p.join(', ');
}

export function EvidenceList({
  evidence,
  corroboration,
}: {
  evidence: EvidenceDetail[];
  corroboration: Corroboration;
}) {
  if (evidence.length === 0) {
    return <p className="crw-gap">No usable evidence attached.</p>;
  }
  return (
    <>
      <p className="crw-small">
        {corroboration.independentSources} independent source group
        {corroboration.independentSources === 1 ? '' : 's'} · corroboration{' '}
        {corroboration.score.toFixed(2)}{' '}
        <span title="ADR-010: noisy-OR over distinct independence groups, best reliability per group">
          ⓘ
        </span>
      </p>
      <ul className="crw-evidence">
        {evidence.map((e) => (
          <li key={e.id}>
            <div className="crw-ev-head">
              <b>{e.id}</b>
              <span className="crw-tag" title="independence group (ADR-010)">
                {e.independenceGroup ?? e.sourceKey ?? '—'}
              </span>
              <span className="crw-tag" title="reliability">
                r {e.reliability.toFixed(2)}
              </span>
              {e.sourceType && <span className="crw-tag">{e.sourceType}</span>}
            </div>
            <p className="crw-claim">{e.claim}</p>
            <div className="crw-small">
              {e.sourceUrl ? (
                <a href={e.sourceUrl} target="_blank" rel="noreferrer noopener">
                  {e.sourceTitle ?? e.sourceUrl}
                </a>
              ) : (
                <span>{e.sourceTitle ?? e.sourceRef ?? 'source'}</span>
              )}
              {e.sourceDateRaw && <span> · {e.sourceDateRaw}</span>}
              {e.sourceAccess === 'restricted_local' && (
                <span className="crw-tag" title="Held locally; never served (ADR-007)">
                  restricted copy
                </span>
              )}
            </div>
            {(e.locatorRaw || e.document || e.sections.length > 0) && (
              <div className="crw-small crw-locator">
                {e.locatorRaw && <span>📍 {e.locatorRaw}</span>}
                {e.sections.map((s) => (
                  <span key={s.id} className="crw-tag" title={s.label ?? ''}>
                    section {s.id}
                    {pages(s.pages)}
                  </span>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function ContradictionRefs({
  items,
  onSelect,
}: {
  items: ContradictionRef[];
  onSelect: (id: string) => void;
}) {
  if (items.length === 0) return <p className="crw-small">None.</p>;
  return (
    <ul className="crw-refs">
      {items.map((k) => (
        <li key={k.id}>
          <button type="button" className="crw-linkish" onClick={() => onSelect(k.id)}>
            {k.id}
          </button>{' '}
          {k.title}{' '}
          <span className={'crw-state crw-state-' + k.state}>
            {k.state === 'withdrawn' ? (k.withdrawnLabel ?? 'withdrawn') : k.state}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Media metadata (ADR-008). Sensitive media is hidden behind an intentional click; even then this
 * PR shows only a placeholder and the caption, never an image or thumbnail. The audited reveal is
 * future work.
 */
export function MediaList({ media }: { media: MediaMeta[] }) {
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  if (media.length === 0) return <p className="crw-small">None.</p>;
  return (
    <ul className="crw-media">
      {media.map((m) => {
        const hidden = m.sensitive || m.displayDefault === 'hidden';
        const isRevealed = revealed.has(m.id);
        return (
          <li key={m.id} className={hidden ? 'is-sensitive' : ''}>
            <div className="crw-media-placeholder" aria-hidden="true">
              {hidden ? '🔒' : '🖼'}
            </div>
            <div>
              <div>
                <b>{m.id}</b> <span className="crw-small">{m.relation.toLowerCase()}</span>
              </div>
              {hidden && !isRevealed ? (
                <>
                  <p className="crw-small">
                    Sensitive media hidden by default
                    {m.sensitivityReason ? ' (' + m.sensitivityReason.replace(/_/g, ' ') + ')' : ''}
                    .
                  </p>
                  <button
                    type="button"
                    className="crw-btn crw-btn-small"
                    onClick={() => setRevealed((s) => new Set(s).add(m.id))}
                  >
                    Reveal details…
                  </button>
                </>
              ) : (
                <>
                  {m.caption && <p className="crw-small">{m.caption}</p>}
                  {m.contentNote === 'minor_victim_portrait' && (
                    <p className="crw-small">Note: portrait of a child victim.</p>
                  )}
                  <p className="crw-small crw-muted">
                    Image not loaded: the wall serves metadata only
                    {hidden ? '; the audited reveal of sensitive files is future work' : ''}.
                  </p>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SeedTable({ seed }: { seed: Record<string, unknown> }) {
  const entries = Object.entries(seed);
  if (entries.length === 0) return <p className="crw-small">No seed fields.</p>;
  return (
    <dl className="crw-kv">
      {entries.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{Array.isArray(v) ? v.join(', ') : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActorHint({ actor }: { actor: string }) {
  return actor.trim() ? (
    <span className="crw-small">as {actor}</span>
  ) : (
    <span className="crw-gap">Enter your name in “Acting as” to edit.</span>
  );
}

// ---------------------------------------------------------------------------------------------
// Review status control and history (links and entities; ADR-017 §5, ADR-018)
// ---------------------------------------------------------------------------------------------

const STATUS_VERB: Record<LinkStatus, string> = {
  suggested: 'Mark suggested',
  confirmed: 'Confirm',
  disputed: 'Dispute',
  rejected: 'Reject',
};

export interface StatusReviewProps {
  /** 'link' or 'entity', used in prompts and labels. */
  noun: 'link' | 'entity';
  id: string;
  status: LinkStatus;
  transitions: Readonly<Record<LinkStatus, readonly LinkStatus[]>>;
  actor: string;
  onChange: (to: LinkStatus, reason: string | null) => Promise<void>;
}

/**
 * Buttons for the allowed transitions only. Choosing one opens an inline form; for `rejected` and
 * `disputed` the reason textarea is required and submit stays disabled until it has text
 * (ADR-018 §2). Rejecting asks for confirmation first, since rejected is terminal.
 */
export function StatusReview({
  noun,
  id,
  status,
  transitions,
  actor,
  onChange,
}: StatusReviewProps) {
  const [target, setTarget] = useState<LinkStatus | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setTarget(null);
    setReason('');
    setError(null);
  }, [id, status]);
  const options = transitions[status];

  if (options.length === 0) {
    return (
      <p className="crw-small">
        Rejected {noun === 'link' ? 'links' : 'entities'} are final and kept for audit
        {noun === 'link' ? ' (ADR-001 §4)' : ' (ADR-018)'}.
      </p>
    );
  }

  const required = target !== null && reasonRequiredFor(target);
  const trimmed = reason.trim();
  const canSubmit = !busy && actor.trim() !== '' && (!required || trimmed !== '');

  const submit = async () => {
    if (!target || !canSubmit) return;
    if (
      target === 'rejected' &&
      !window.confirm(
        'Reject ' +
          id +
          '? Rejected is final' +
          (noun === 'link' ? ' (a new link is needed to revive it).' : '.'),
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onChange(target, trimmed || null);
      setTarget(null);
      setReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="crw-form" data-testid={noun + '-status-control'}>
      <div className="crw-row">
        {options.map((to) => (
          <button
            key={to}
            type="button"
            className={'crw-btn crw-btn-status-' + to + (target === to ? ' is-active' : '')}
            aria-pressed={target === to}
            disabled={busy || !actor.trim()}
            onClick={() => {
              setTarget(to);
              setError(null);
            }}
          >
            {STATUS_VERB[to]}
          </button>
        ))}
      </div>
      <ActorHint actor={actor} />
      {target && (
        <div className="crw-reason-box">
          <label>
            {required
              ? 'Reason (required to mark ' + target + ')'
              : 'Reason (optional, e.g. evidence id)'}
            <textarea
              rows={3}
              value={reason}
              maxLength={REVIEW_REASON_MAX}
              aria-required={required}
              placeholder={
                required ? 'Why? e.g. which evidence contradicts it' : 'e.g. EV012 confirms'
              }
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <div className="crw-row">
            <button
              type="button"
              className={'crw-btn crw-btn-primary crw-btn-status-' + target}
              disabled={!canSubmit}
              onClick={() => void submit()}
            >
              {STATUS_VERB[target]} {noun}
            </button>
            <button type="button" className="crw-btn" onClick={() => setTarget(null)}>
              Cancel
            </button>
            {required && !trimmed && <span className="crw-small">A reason is required.</span>}
          </div>
        </div>
      )}
      {error && <p className="crw-error">{error}</p>}
    </div>
  );
}

function describeAudit(a: AuditEntry): string {
  if (a.action === 'node.card_edit') return a.to ? 'label edited' : 'notes edited';
  return (a.from ?? '—') + ' → ' + (a.to ?? '—');
}

/** Detail-panel history, newest first, with the reason for each decision. */
export function AuditHistory({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) return <p className="crw-small crw-muted">No review history.</p>;
  return (
    <ul className="crw-audit" data-testid="audit-history">
      {entries.map((a) => (
        <li key={a.id} className="crw-small">
          <span>
            {a.at.slice(0, 16).replace('T', ' ')} · {a.actorId}: {describeAudit(a)}
          </span>
          {a.reason && <q className="crw-audit-reason">{a.reason}</q>}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------------------------
// Node detail
// ---------------------------------------------------------------------------------------------

export interface NodeDetailViewProps {
  detail: NodeDetail;
  actor: string;
  onEdit: (body: { label?: string; notes?: string }) => Promise<void>;
  onChangeStatus: (to: LinkStatus, reason: string | null) => Promise<void>;
  onSelectLink: (id: string) => void;
  onSelectNode: (id: string) => void;
  onSelectContradiction: (id: string) => void;
}

export function NodeDetailView({
  detail,
  actor,
  onEdit,
  onChangeStatus,
  onSelectLink,
  onSelectNode,
  onSelectContradiction,
}: NodeDetailViewProps) {
  const n = detail.node;
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(n.label);
  const [notes, setNotes] = useState(n.investigatorNotes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLabel(n.label);
    setNotes(n.investigatorNotes ?? '');
    setEditing(false);
    setError(null);
  }, [n.id, n.label, n.investigatorNotes]);

  const isPrivate = n.privacy === 'private_witness';
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body: { label?: string; notes?: string } = {};
      if (label.trim() !== n.label) body.label = label.trim();
      if (notes !== (n.investigatorNotes ?? '')) body.notes = notes;
      if (body.label === undefined && body.notes === undefined) {
        setEditing(false);
        return;
      }
      await onEdit(body);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="crw-detail" aria-label={'Entity ' + n.id}>
      <header className="crw-detail-head">
        <TypeGlyph type={n.type} size={36} />
        <div>
          <h2 data-testid="detail-title">{n.label}</h2>
          <div className="crw-small">
            {n.id} · {n.type} · <StatusPill status={n.status} />
          </div>
        </div>
      </header>

      {isPrivate && (
        <p className="crw-privacy" data-testid="privacy-note">
          Private witness: shown by role, not by name (ADR-009). Name reveal is not available in
          this view; an audited reveal is future work.
        </p>
      )}
      {n.privacyBasis === 'official_or_responder_public' && (
        <p className="crw-small" data-testid="privacy-note">
          Official / responder: shown by recorded name (ADR-016 §7).
        </p>
      )}
      {n.privacy === 'public_role_only' && (
        <p className="crw-small">Shown in their public role only (ADR-009 §4).</p>
      )}
      {n.aliases.length > 0 && (
        <p className="crw-small">
          Also referred to as:{' '}
          {n.aliases.map((a) => a.alias + (a.kind ? ' (' + a.kind + ')' : '')).join(', ')}
        </p>
      )}
      {n.originalLabel && n.originalLabel !== n.label && (
        <p className="crw-small">Original label: {n.originalLabel}</p>
      )}

      <Section title="Review status">
        <StatusReview
          noun="entity"
          id={n.id}
          status={n.status}
          transitions={NODE_STATUS_TRANSITIONS}
          actor={actor}
          onChange={onChangeStatus}
        />
        <AuditHistory entries={detail.audit} />
      </Section>

      <Section title="Card">
        {editing ? (
          <div className="crw-form">
            <label>
              Label
              <input value={label} maxLength={300} onChange={(e) => setLabel(e.target.value)} />
            </label>
            {isPrivate && (
              <p className="crw-gap">Role-first title: do not enter a private witness's name.</p>
            )}
            <label>
              Investigator notes
              <textarea
                rows={4}
                value={notes}
                maxLength={10000}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            {error && <p className="crw-error">{error}</p>}
            <div className="crw-row">
              <button
                type="button"
                className="crw-btn crw-btn-primary"
                disabled={busy || !actor.trim() || !label.trim()}
                onClick={save}
              >
                Save
              </button>
              <button type="button" className="crw-btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <ActorHint actor={actor} />
            </div>
          </div>
        ) : (
          <>
            {n.investigatorNotes ? (
              <p className="crw-notes">{n.investigatorNotes}</p>
            ) : (
              <p className="crw-small crw-muted">No investigator notes.</p>
            )}
            <button
              type="button"
              className="crw-btn crw-btn-small"
              onClick={() => setEditing(true)}
            >
              Edit label / notes
            </button>{' '}
            {n.updatedBy && <span className="crw-small">last edited by {n.updatedBy}</span>}
          </>
        )}
      </Section>

      <Section title="Evidence" count={detail.evidence.length}>
        <EvidenceList evidence={detail.evidence} corroboration={detail.corroboration} />
      </Section>

      <Section title="Contradictions concerning this entity" count={detail.contradictions.length}>
        <ContradictionRefs items={detail.contradictions} onSelect={onSelectContradiction} />
      </Section>

      <Section title="Links" count={detail.links.length}>
        <ul className="crw-refs">
          {detail.links.map((l) => (
            <li key={l.id}>
              <button type="button" className="crw-linkish" onClick={() => onSelectLink(l.id)}>
                {l.direction === 'out' ? '→' : '←'} {linkLabel(l.type, l.qualifier)}
              </button>{' '}
              <button
                type="button"
                className="crw-linkish crw-muted"
                onClick={() => onSelectNode(l.other.id)}
              >
                {l.other.label}
              </button>{' '}
              <StatusPill status={l.status} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Supporting documents" count={detail.documents.length}>
        <ul className="crw-refs">
          {detail.documents.map((d) => (
            <li key={d.id}>
              <button type="button" className="crw-linkish" onClick={() => onSelectNode(d.id)}>
                {d.id}
              </button>{' '}
              <span className="crw-small">{d.label}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Media" count={detail.media.length}>
        <MediaList media={detail.media} />
      </Section>

      <Section title="Properties">
        <SeedTable seed={n.properties} />
        {n.seedNotes && <p className="crw-small">Seed notes: {n.seedNotes}</p>}
      </Section>
      <Section title="Seed">
        <SeedTable seed={n.seed} />
      </Section>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Link detail
// ---------------------------------------------------------------------------------------------

export interface LinkDetailViewProps {
  detail: LinkDetail;
  actor: string;
  onChangeStatus: (to: LinkStatus, reason: string | null) => Promise<void>;
  onSelectNode: (id: string) => void;
  onSelectContradiction: (id: string) => void;
}

export function LinkDetailView({
  detail,
  actor,
  onChangeStatus,
  onSelectNode,
  onSelectContradiction,
}: LinkDetailViewProps) {
  const l = detail.link;

  return (
    <div className="crw-detail" aria-label={'Link ' + l.id}>
      <header className="crw-detail-head">
        <div>
          <h2 data-testid="detail-title">{linkLabel(l.type, l.qualifier)}</h2>
          <div className="crw-small">
            {l.id} · <StatusPill status={l.status} /> · confidence {l.confidence ?? '—'} · by{' '}
            {l.createdBy}
          </div>
        </div>
      </header>
      <p className="crw-endpoints">
        <button
          type="button"
          className="crw-linkish"
          onClick={() => onSelectNode(detail.source.id)}
        >
          {detail.source.label}
        </button>{' '}
        → <b>{l.type}</b>
        {l.qualifier ? ' (' + l.qualifier + ')' : ''} →{' '}
        <button
          type="button"
          className="crw-linkish"
          onClick={() => onSelectNode(detail.target.id)}
        >
          {detail.target.label}
        </button>
      </p>
      {l.unsourced && (
        <p className="crw-gap">Confirmed without usable evidence: this is a gap to source.</p>
      )}

      <Section title="Review status">
        <StatusReview
          noun="link"
          id={l.id}
          status={l.status}
          transitions={LINK_STATUS_TRANSITIONS}
          actor={actor}
          onChange={onChangeStatus}
        />
        <AuditHistory entries={detail.audit} />
      </Section>

      <Section title="Evidence" count={detail.evidence.length}>
        <EvidenceList evidence={detail.evidence} corroboration={detail.corroboration} />
      </Section>
      <Section title="Contradictions concerning this link" count={detail.contradictions.length}>
        <ContradictionRefs items={detail.contradictions} onSelect={onSelectContradiction} />
      </Section>
      <Section title="Supporting documents" count={detail.documents.length}>
        <ul className="crw-refs">
          {detail.documents.map((d) => (
            <li key={d.id}>
              <button type="button" className="crw-linkish" onClick={() => onSelectNode(d.id)}>
                {d.id}
              </button>{' '}
              <span className="crw-small">{d.label}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Seed">
        <SeedTable seed={detail.seed} />
      </Section>
    </div>
  );
}
