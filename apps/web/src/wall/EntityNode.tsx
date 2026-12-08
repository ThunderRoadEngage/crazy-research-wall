import type { GraphNode } from '@crw/shared';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { createContext, memo, useContext } from 'react';
import type { EntityFlowNode, GroupFlowNode, ZoneFlowNode } from './mapping';
import { TypeGlyph } from './TypeGlyph';
import { typeStyle } from './visual';
import type { ZoneSummary } from './zones';

/** Stable callbacks for cards, provided once by the wall (keeps node data plain and memo-friendly). */
export interface CardActions {
  togglePin: (id: string) => void;
  /** Collapse or expand a type zone (ADR-019). */
  toggleZone: (zoneKey: string) => void;
}
export const CardActionsContext = createContext<CardActions>({
  togglePin: () => {},
  toggleZone: () => {},
});

export interface EntityCardProps {
  entity: GraphNode;
  pinned: boolean;
  dimmed: boolean;
  highlighted: boolean;
  selected: boolean;
  onTogglePin?: () => void;
}

/**
 * The card body, without React Flow handles, so it can be rendered and tested on its own.
 * Private witnesses arrive with a role-first label (ADR-009) and are marked "by role".
 * The contested badge appears only when the payload says a live contradiction concerns this
 * entity (ADR-006 §6): red for unresolved, amber for narrowed.
 */
export function EntityCard({
  entity,
  pinned,
  dimmed,
  highlighted,
  selected,
  onTogglePin,
}: EntityCardProps) {
  const ts = typeStyle(entity.type);
  const cls = [
    'crw-card',
    dimmed ? 'is-dimmed' : '',
    highlighted ? 'is-highlighted' : '',
    selected ? 'is-selected' : '',
    entity.contested ? 'is-contested-' + entity.contested.state : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} style={{ borderLeftColor: ts.color }} data-testid={'card-' + entity.id}>
      <TypeGlyph type={entity.type} />
      <div className="crw-card-body">
        <div className="crw-card-label" title={entity.label}>
          {entity.label}
        </div>
        <div className="crw-card-meta">
          <span className="crw-card-id">{entity.id}</span>
          <span title="usable evidence rows">ev {entity.evidenceCount}</span>
          {entity.privacy === 'private_witness' && (
            <span
              className="crw-chip-role"
              title="Private witness: shown by role, not name (ADR-009)"
            >
              by role
            </span>
          )}
          <span
            className={'crw-node-status s-' + entity.status}
            title={'entity status: ' + entity.status}
          />
        </div>
      </div>
      {entity.contested && (
        <span
          className={'crw-badge crw-badge-' + entity.contested.state}
          title={
            'Contested (' +
            entity.contested.state +
            '): ' +
            entity.contested.contradictionIds.join(', ')
          }
        >
          contested
        </span>
      )}
      <button
        type="button"
        className={'nodrag crw-pin' + (pinned ? ' is-pinned' : '')}
        aria-pressed={pinned}
        aria-label={pinned ? 'Unpin card' : 'Pin card'}
        title={pinned ? 'Pinned: click to unpin' : 'Pin this card in place'}
        onClick={(ev) => {
          ev.stopPropagation();
          onTogglePin?.();
        }}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
          <path
            d="M10 1l5 5-2 1-3 3 .5 3.5L9 15 6 12l-4 4-1-1 4-4-3-3 1.5-1.5L6 7l3-3z"
            fill="currentColor"
          />
        </svg>
      </button>
    </div>
  );
}

export const EntityNode = memo(function EntityNode({
  id,
  data,
  selected,
}: NodeProps<EntityFlowNode>) {
  const { togglePin } = useContext(CardActionsContext);
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className="crw-handle" />
      <EntityCard
        entity={data.entity}
        pinned={data.pinned}
        dimmed={data.dimmed}
        highlighted={data.highlighted}
        selected={selected}
        onTogglePin={() => togglePin(id)}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="crw-handle"
      />
    </>
  );
});

export interface ZoneHeaderProps {
  title: string;
  count: number;
  width: number;
  collapsed: boolean;
  forcedOpen: boolean;
  onToggle: () => void;
}

/**
 * Zone header: name, member count and a collapse/expand toggle (a real button, so it is
 * keyboard accessible, with aria-expanded). While a zone is open only for search hits the toggle
 * is disabled: clearing the search returns it to its saved collapsed state.
 */
export function ZoneHeader({
  title,
  count,
  width,
  collapsed,
  forcedOpen,
  onToggle,
}: ZoneHeaderProps) {
  const label = (collapsed ? 'Expand ' : 'Collapse ') + title + ' (' + count + ')';
  return (
    <div className={'crw-zone' + (collapsed ? ' is-collapsed' : '')} style={{ width }}>
      <button
        type="button"
        className="nodrag nopan crw-zone-toggle"
        aria-expanded={!collapsed}
        aria-label={forcedOpen ? title + ': open for search hits' : label}
        title={
          forcedOpen
            ? 'Open while the search has hits here; clear the search to collapse it again'
            : label
        }
        disabled={forcedOpen}
        onClick={(ev) => {
          ev.stopPropagation();
          onToggle();
        }}
      >
        <span className="crw-zone-caret" aria-hidden="true">
          {collapsed ? '▸' : '▾'}
        </span>
        {title} <span className="crw-zone-count">{count}</span>
        {forcedOpen && <em className="crw-zone-note">search</em>}
      </button>
    </div>
  );
}

export const ZoneNode = memo(function ZoneNode({ data }: NodeProps<ZoneFlowNode>) {
  const { toggleZone } = useContext(CardActionsContext);
  return (
    <ZoneHeader
      title={data.title}
      count={data.count}
      width={data.width}
      collapsed={data.collapsed}
      forcedOpen={data.forcedOpen}
      onToggle={() => toggleZone(data.zoneKey)}
    />
  );
});

export interface GroupCardProps {
  title: string;
  types: readonly string[];
  summary: ZoneSummary;
  highlighted: boolean;
  dimmed: boolean;
  onExpand?: () => void;
}

const STATUS_ORDER = ['suggested', 'confirmed', 'disputed', 'rejected'] as const;

/**
 * A collapsed zone drawn as one compact card (ADR-019). It shows counts only (members, entity
 * status, contested members, links inside) and never a member's label, so a private witness's
 * name cannot appear through an aggregate (ADR-009). The contested badge shows when any member
 * (or a link hidden inside the zone) is concerned by an unresolved (red) or narrowed (amber)
 * contradiction (ADR-006 §6). Clicking the card or its button expands the zone.
 */
export function GroupCard({
  title,
  types,
  summary,
  highlighted,
  dimmed,
  onExpand,
}: GroupCardProps) {
  const ts = typeStyle(types[0] ?? 'fallback');
  const contestedMembers = summary.contestedUnresolved + summary.contestedNarrowed;
  const cls = [
    'crw-card crw-group',
    dimmed ? 'is-dimmed' : '',
    highlighted ? 'is-highlighted' : '',
    summary.contested ? 'is-contested-' + summary.contested : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls} style={{ borderLeftColor: ts.color }} data-testid={'group-' + title}>
      <div className="crw-group-head">
        <TypeGlyph type={types[0] ?? 'fallback'} size={20} />
        <div className="crw-group-title">
          {title}
          <span className="crw-group-count">{summary.members}</span>
        </div>
        <button
          type="button"
          className="nodrag nopan crw-group-expand"
          aria-expanded={false}
          aria-label={'Expand ' + title + ' (' + summary.members + ' cards)'}
          onClick={(ev) => {
            ev.stopPropagation();
            onExpand?.();
          }}
        >
          ▸ Expand
        </button>
      </div>
      <div className="crw-group-statuses" aria-label="cards by review status">
        {STATUS_ORDER.filter((s) => summary.byStatus[s] > 0).map((s) => (
          <span key={s} className="crw-group-status" title={summary.byStatus[s] + ' ' + s}>
            <i className={'crw-node-status s-' + s} aria-hidden="true" />
            {summary.byStatus[s]} {s}
          </span>
        ))}
      </div>
      <div className="crw-group-line">
        {contestedMembers > 0 ? (
          <span
            className={
              'crw-group-contested s-' + (summary.contestedUnresolved ? 'unresolved' : 'narrowed')
            }
            title="Cards concerned by an unresolved or narrowed contradiction"
          >
            ⚑ {contestedMembers} contested
            <span className="crw-group-split">
              {[
                summary.contestedUnresolved ? summary.contestedUnresolved + ' unresolved' : '',
                summary.contestedNarrowed ? summary.contestedNarrowed + ' narrowed' : '',
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          </span>
        ) : (
          <span>no contested cards</span>
        )}
      </div>
      <div className="crw-group-line">
        <span title="Links with both ends in this zone, hidden while it is collapsed">
          {summary.internalLinks} {summary.internalLinks === 1 ? 'link' : 'links'} inside
          {summary.internalContested ? ' · ⚑ ' + summary.internalContested + ' contested' : ''}
        </span>
        {summary.filtered > 0 && <span> · {summary.filtered} filtered</span>}
        {summary.hits > 0 && <b className="crw-group-hits"> · {summary.hits} hits</b>}
      </div>
      {summary.contested && (
        <span
          className={'crw-badge crw-badge-' + summary.contested}
          title={'Contested (' + summary.contested + ') items inside this collapsed zone'}
        >
          contested
        </span>
      )}
    </div>
  );
}

export const GroupNode = memo(function GroupNode({ data }: NodeProps<GroupFlowNode>) {
  const { toggleZone } = useContext(CardActionsContext);
  return (
    <>
      <Handle type="target" position={Position.Top} isConnectable={false} className="crw-handle" />
      <GroupCard
        title={data.title}
        types={data.types}
        summary={data.summary}
        highlighted={data.highlighted}
        dimmed={data.dimmed}
        onExpand={() => toggleZone(data.zoneKey)}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="crw-handle"
      />
    </>
  );
});
