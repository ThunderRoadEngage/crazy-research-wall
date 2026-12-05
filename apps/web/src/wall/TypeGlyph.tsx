import { memo } from 'react';
import { typeStyle } from './visual';

/**
 * Maltego-style drawn type glyphs: a coloured shape per entity type with a simple white
 * pictogram. Inline SVG, no icon library.
 */
function Shape({ type, color }: { type: string; color: string }) {
  switch (type) {
    case 'Person':
      return <circle cx="16" cy="16" r="15" fill={color} />;
    case 'Location':
      return (
        <path
          d="M16 1C9 1 4 6.2 4 12.6 4 21 16 31 16 31s12-10 12-18.4C28 6.2 23 1 16 1z"
          fill={color}
        />
      );
    case 'Event':
      return (
        <rect
          x="3"
          y="3"
          width="26"
          height="26"
          rx="7"
          transform="rotate(45 16 16) scale(0.86) translate(2.6 2.6)"
          fill={color}
        />
      );
    case 'Document':
      return <path d="M6 1h14l7 7v23H6z" fill={color} />;
    case 'Organization':
      return <path d="M16 1l13 7.5v15L16 31 3 23.5v-15z" fill={color} />;
    case 'Item':
      return <rect x="2" y="2" width="28" height="28" rx="4" fill={color} />;
    case 'Vehicle':
      return <rect x="1" y="5" width="30" height="22" rx="11" fill={color} />;
    default:
      return <circle cx="16" cy="16" r="15" fill={color} />;
  }
}

function Pictogram({ type }: { type: string }) {
  const p = {
    fill: 'none',
    stroke: '#fff',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  switch (type) {
    case 'Person':
      return (
        <g {...p}>
          <circle cx="16" cy="12" r="4.5" />
          <path d="M8 24c1.5-4.5 4.5-6.5 8-6.5s6.5 2 8 6.5" />
        </g>
      );
    case 'Location':
      return <circle cx="16" cy="12.5" r="4" {...p} />;
    case 'Event':
      return <path d="M17.5 8l-5 9h4.5l-2 7 6-10h-4.5z" fill="#fff" />;
    case 'Document':
      return (
        <g {...p}>
          <path d="M10 14h12M10 18.5h12M10 23h8" />
        </g>
      );
    case 'Organization':
      return (
        <g {...p}>
          <path d="M10 23V12h12v11M13 15h2M17 15h2M13 19h2M17 19h2" />
        </g>
      );
    case 'Item':
      return (
        <g {...p}>
          <path d="M9 12l7-4 7 4v8l-7 4-7-4zM9 12l7 4 7-4M16 16v8" />
        </g>
      );
    case 'Vehicle':
      return (
        <g {...p}>
          <path d="M7 19h18v-3l-3-4H11l-3 4z" />
          <circle cx="11.5" cy="20.5" r="1.6" />
          <circle cx="20.5" cy="20.5" r="1.6" />
        </g>
      );
    default:
      return <path d="M13 12.5a3 3 0 1 1 4 2.8c-.8.4-1 1-1 1.7M16 21v.5" {...p} />;
  }
}

export const TypeGlyph = memo(function TypeGlyph({
  type,
  size = 32,
}: {
  type: string;
  size?: number;
}) {
  const { color, name } = typeStyle(type);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label={name}
      className="crw-glyph"
    >
      <Shape type={type} color={color} />
      <Pictogram type={type} />
    </svg>
  );
});
