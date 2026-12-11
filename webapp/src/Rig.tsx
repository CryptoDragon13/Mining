/**
 * The mining core: a ring of 8 segments (the 8 hours of a session) that fill with gold,
 * around a fan that turns while the session runs. The level sits on the fan's hub.
 */
export type RigState = 'running' | 'full' | 'off';

const R = 122;
const C = 2 * Math.PI * R;
const SEG = C / 8;
const GAP = 7;

export default function Rig({ state, progress, level }: { state: RigState; progress: number; level: number }) {
  const filled = Math.min(Math.max(progress, 0), 1) * 8;
  const blades = Array.from({ length: 9 }, (_, i) => (
    <path key={i} d="M0 -14 C 22 -26, 52 -22, 70 -2 C 48 -8, 26 -2, 6 12 Z" transform={`rotate(${i * 40})`} />
  ));
  return (
    <svg className={`core core-${state}`} viewBox="0 0 300 300" role="img" aria-label={state}>
      <defs>
        <radialGradient id="core-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--glow)" stopOpacity=".45" />
          <stop offset="70%" stopColor="var(--glow)" stopOpacity=".06" />
          <stop offset="100%" stopColor="var(--glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="core-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFD77A" />
          <stop offset="100%" stopColor="#FF9F1C" />
        </linearGradient>
        <linearGradient id="core-disc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#212B48" />
          <stop offset="100%" stopColor="#121a2e" />
        </linearGradient>
      </defs>
      <circle cx="150" cy="150" r="150" fill="url(#core-glow)" />
      <g transform="translate(150 150)">
        {/* hour segments */}
        {Array.from({ length: 8 }, (_, i) => {
          const part = Math.min(Math.max(filled - i, 0), 1);
          const rot = i * 45 - 90;
          return (
            <g key={i} transform={`rotate(${rot})`}>
              <circle r={R} className="core-track" strokeDasharray={`${SEG - GAP} ${C}`} />
              {part > 0 && <circle r={R} className="core-seg" strokeDasharray={`${(SEG - GAP) * part} ${C}`} />}
            </g>
          );
        })}
        <circle r="100" fill="url(#core-disc)" className="core-disc" />
        <circle r="90" className="core-well" />
        <g className={`core-blades${state === 'running' ? ' spin' : ''}`}>{blades}</g>
        <circle r="64" className="core-guard" />
        <circle r="40" className="core-guard" />
        <circle r="30" className="core-hub" />
        <text y="3" className="core-lv-label" textAnchor="middle">LV</text>
        <text y="21" className="core-lv" textAnchor="middle">{level}</text>
      </g>
    </svg>
  );
}

/** Hexagonal level badge */
export function LevelBadge({ level, size = 34 }: { level: number; size?: number }) {
  return (
    <span className="badge" style={{ width: size, height: size }}>
      <svg viewBox="0 0 34 34" aria-hidden>
        <path d="M17 2 L30 9.5 L30 24.5 L17 32 L4 24.5 L4 9.5 Z" />
      </svg>
      <b>{level}</b>
    </span>
  );
}
