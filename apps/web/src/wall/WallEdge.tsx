import {
  BaseEdge,
  useInternalNode,
  useStore,
  type EdgeProps,
  type InternalNode,
} from '@xyflow/react';
import { memo } from 'react';
import type { BundleEdgeData, BundleFlowEdge, WallEdgeData, WallFlowEdge } from './mapping';
import { edgeVisual, linkLabel } from './visual';
import { bundleLabel, bundleTitle } from './zones';

/** Labels appear for every edge once zoomed in this far; otherwise only for emphasized edges. */
export const LABEL_ZOOM = 0.85;
const zoomedIn = (s: { transform: [number, number, number] }) => s.transform[2] >= LABEL_ZOOM;

/** Point where the segment from the node centre towards (tx, ty) leaves the node's box. */
function borderPoint(node: InternalNode, tx: number, ty: number) {
  const w = node.measured.width ?? 0;
  const h = node.measured.height ?? 0;
  const cx = node.internals.positionAbsolute.x + w / 2;
  const cy = node.internals.positionAbsolute.y + h / 2;
  const dx = tx - cx;
  const dy = ty - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const sx = dx !== 0 ? w / 2 / Math.abs(dx) : Infinity;
  const sy = dy !== 0 ? h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

function centre(node: InternalNode) {
  return {
    x: node.internals.positionAbsolute.x + (node.measured.width ?? 0) / 2,
    y: node.internals.positionAbsolute.y + (node.measured.height ?? 0) / 2,
  };
}

/**
 * Straight "floating" edge between card borders, styled by status (see `edgeVisual`): suggested
 * dashed, confirmed solid, disputed thick amber, rejected dotted red. Contested links get a soft
 * red/amber halo and a flag in the label.
 */
export const WallEdge = memo(function WallEdge({
  id,
  source,
  target,
  data,
  markerEnd,
  selected,
}: EdgeProps<WallFlowEdge>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  const zoomLabels = useStore(zoomedIn);
  if (!s || !t || !data) return null;
  const d = data as WallEdgeData;
  const a = borderPoint(s, centre(t).x, centre(t).y);
  const b = borderPoint(t, centre(s).x, centre(s).y);
  const path = 'M' + a.x + ',' + a.y + ' L' + b.x + ',' + b.y;
  const v = edgeVisual(d.link.status, { highlighted: d.highlighted || selected, dimmed: d.dimmed });
  const showLabel = !d.dimmed && (zoomLabels || d.emphasized || selected);
  const contested = d.link.contested;
  const text =
    (contested ? '⚑ ' : '') +
    linkLabel(d.link.type, d.link.qualifier) +
    (d.link.unsourced ? ' · unsourced' : '');
  return (
    <>
      {contested && !d.dimmed && (
        <path
          d={path}
          fill="none"
          stroke={contested.state === 'unresolved' ? '#ef4444' : '#f59e0b'}
          strokeWidth={v.strokeWidth + 6}
          strokeOpacity={0.22}
          strokeLinecap="round"
        />
      )}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={14}
        style={{
          stroke: v.stroke,
          strokeWidth: v.strokeWidth,
          strokeDasharray: v.strokeDasharray,
          opacity: v.opacity,
        }}
        label={showLabel ? text : undefined}
        labelX={(a.x + b.x) / 2}
        labelY={(a.y + b.y) / 2}
        labelStyle={{ fontSize: 10, fill: d.link.status === 'disputed' ? '#92400e' : '#334155' }}
        labelShowBg
        labelBgStyle={{
          fill: d.link.status === 'disputed' ? '#fffbeb' : '#ffffff',
          fillOpacity: 0.92,
          stroke: contested
            ? contested.state === 'unresolved'
              ? '#fca5a5'
              : '#fcd34d'
            : '#e2e8f0',
        }}
        labelBgPadding={[4, 2]}
        labelBgBorderRadius={3}
      />
    </>
  );
});

/**
 * Aggregate edge for links touching a collapsed zone (ADR-019): one per (collapsed zone, visible
 * card) or (collapsed zone, collapsed zone), styled by the strongest bundled status (disputed >
 * confirmed > suggested > rejected) and a little thicker with the count, with a red/amber halo
 * when any bundled link is contested. Labelled "N links" when N > 1; a single-link bundle is
 * labelled only when emphasized, to keep the canvas readable. No arrowheads (mixed directions).
 */
export const BundleEdge = memo(function BundleEdge({
  id,
  source,
  target,
  data,
}: EdgeProps<BundleFlowEdge>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t || !data) return null;
  const d = data as BundleEdgeData;
  const b = d.bundle;
  const p1 = borderPoint(s, centre(t).x, centre(t).y);
  const p2 = borderPoint(t, centre(s).x, centre(s).y);
  const path = 'M' + p1.x + ',' + p1.y + ' L' + p2.x + ',' + p2.y;
  const v = edgeVisual(b.status, { highlighted: d.highlighted, dimmed: d.dimmed });
  const width = v.strokeWidth + Math.min(3, Math.log2(b.count));
  // Single-link bundles are only labelled when emphasized: dozens of "1 link" labels around a
  // collapsed zone add clutter, not information (the tooltip still says "1 link").
  const showLabel = !d.dimmed && (b.count > 1 || d.emphasized);
  const disputed = b.status === 'disputed';
  return (
    <>
      {b.contested && !d.dimmed && (
        <path
          d={path}
          fill="none"
          stroke={b.contested === 'unresolved' ? '#ef4444' : '#f59e0b'}
          strokeWidth={width + 6}
          strokeOpacity={0.22}
          strokeLinecap="round"
        />
      )}
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={14}
        className="crw-bundle-edge"
        style={{
          stroke: v.stroke,
          strokeWidth: width,
          strokeDasharray: v.strokeDasharray,
          opacity: v.opacity,
        }}
        label={showLabel ? (b.contested ? '⚑ ' : '') + bundleLabel(b.count) : undefined}
        labelX={(p1.x + p2.x) / 2}
        labelY={(p1.y + p2.y) / 2}
        labelStyle={{ fontSize: 11, fontWeight: 700, fill: disputed ? '#92400e' : '#334155' }}
        labelShowBg
        labelBgStyle={{
          fill: disputed ? '#fef3c7' : '#f8fafc',
          fillOpacity: 0.95,
          stroke: b.contested ? (b.contested === 'unresolved' ? '#fca5a5' : '#fcd34d') : '#94a3b8',
        }}
        labelBgPadding={[5, 2]}
        labelBgBorderRadius={8}
      />
      <title>{bundleTitle(b)}</title>
    </>
  );
});
