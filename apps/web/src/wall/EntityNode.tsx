import type { GraphNode } from '@crw/shared';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { createContext, memo, useContext } from 'react';
import type { EntityFlowNode, ZoneFlowNode } from './mapping';
import { TypeGlyph } from './TypeGlyph';
import { typeStyle } from './visual';

/** Stable callbacks for cards, provided once by the wall (keeps node data plain and memo-friendly). */
export interface CardActions {
  togglePin: (id: string) => void;
}
export const CardActionsContext = createContext<CardActions>({ togglePin: () => {} });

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

export const ZoneNode = memo(function ZoneNode({ data }: NodeProps<ZoneFlowNode>) {
  return (
    <div className="crw-zone" style={{ width: data.width }}>
      {data.title} <span>{data.count}</span>
    </div>
  );
});
