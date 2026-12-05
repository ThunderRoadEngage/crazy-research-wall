import type { LinkStatus, NodeType } from '@crw/shared';

/** Per-type accent colour and short display name. `fallback` covers types added later. */
export const TYPE_STYLE: Record<
  NodeType | 'fallback',
  { color: string; tint: string; name: string }
> = {
  Person: { color: '#2563eb', tint: '#eff6ff', name: 'Person' },
  Location: { color: '#059669', tint: '#ecfdf5', name: 'Location' },
  Event: { color: '#7c3aed', tint: '#f5f3ff', name: 'Event' },
  Item: { color: '#b45309', tint: '#fffbeb', name: 'Item' },
  Document: { color: '#475569', tint: '#f8fafc', name: 'Document' },
  Organization: { color: '#0d9488', tint: '#f0fdfa', name: 'Organization' },
  Vehicle: { color: '#0891b2', tint: '#ecfeff', name: 'Vehicle' },
  fallback: { color: '#64748b', tint: '#f8fafc', name: 'Entity' },
};

export function typeStyle(type: string) {
  return TYPE_STYLE[type as NodeType] ?? TYPE_STYLE.fallback;
}

/** Edge colour per link status (also used for arrowheads and the legend). */
export const STATUS_COLOR: Record<LinkStatus, string> = {
  confirmed: '#334155',
  suggested: '#6366f1',
  disputed: '#d97706',
  rejected: '#dc2626',
};

export interface EdgeVisual {
  stroke: string;
  strokeWidth: number;
  /** `undefined` means a solid line. */
  strokeDasharray: string | undefined;
  opacity: number;
}

/**
 * Edge styling by status (pure; unit-tested):
 * - suggested: dashed indigo (unreviewed)
 * - confirmed: solid slate
 * - disputed: thick amber, solid, so it stands out
 * - rejected: thin dotted red, faded (only drawn when the "rejected" filter is on)
 * Highlight thickens, dimming fades; neither changes the status encoding.
 */
export function edgeVisual(
  status: LinkStatus,
  opts: { highlighted?: boolean; dimmed?: boolean } = {},
): EdgeVisual {
  const base: Record<LinkStatus, EdgeVisual> = {
    confirmed: {
      stroke: STATUS_COLOR.confirmed,
      strokeWidth: 1.3,
      strokeDasharray: undefined,
      opacity: 0.75,
    },
    suggested: {
      stroke: STATUS_COLOR.suggested,
      strokeWidth: 1.3,
      strokeDasharray: '6 4',
      opacity: 0.85,
    },
    disputed: {
      stroke: STATUS_COLOR.disputed,
      strokeWidth: 2.6,
      strokeDasharray: undefined,
      opacity: 0.95,
    },
    rejected: {
      stroke: STATUS_COLOR.rejected,
      strokeWidth: 1,
      strokeDasharray: '2 4',
      opacity: 0.55,
    },
  };
  const v = { ...base[status] };
  if (opts.highlighted) {
    v.strokeWidth += 1.6;
    v.opacity = 1;
  }
  if (opts.dimmed) v.opacity = 0.08;
  return v;
}

export const STATUS_LABEL: Record<LinkStatus, string> = {
  suggested: 'suggested',
  confirmed: 'confirmed',
  disputed: 'disputed',
  rejected: 'rejected',
};

/** Human-readable link label: wall type plus qualifier (ADR-003). */
export function linkLabel(type: string, qualifier: string | null): string {
  const t = type.replace(/_/g, ' ').toLowerCase();
  return qualifier ? t + ' · ' + qualifier.replace(/_/g, ' ') : t;
}
