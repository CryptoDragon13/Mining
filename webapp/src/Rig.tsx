/**
 * The user's mining rig, drawn as the front of an ASIC miner.
 * Fans turn while the session runs and stop when it is full; the 8 lamps are the 8 hours of a session.
 */
export type RigState = 'running' | 'full' | 'off';

function Fan({ cx, spinning }: { cx: number; spinning: boolean }) {
  const blades = Array.from({ length: 7 }, (_, i) => (
    <path key={i} d="M0 -6 C 10 -10, 22 -6, 27 2 C 18 0, 9 2, 2 6 Z" transform={`rotate(${(i * 360) / 7})`} />
  ));
  return (
    <g transform={`translate(${cx} 74)`}>
      <circle r="44" className="fan-ring" />
      <circle r="38" className="fan-well" />
      <g className={`fan-blades ${spinning ? 'spin' : ''}`}>{blades}</g>
      <circle r="8" className="fan-hub" />
      {/* guard */}
      <circle r="24" className="fan-guard" />
      <path d="M-38 0 H38 M0 -38 V38" className="fan-guard" />
    </g>
  );
}

export default function Rig({ state, hoursDone, level }: { state: RigState; hoursDone: number; level: number }) {
  return (
    <svg className={`rig rig-${state}`} viewBox="0 0 300 190" role="img" aria-label={state}>
      <rect x="4" y="16" width="292" height="170" rx="10" className="rig-case" />
      <rect x="4" y="16" width="292" height="12" rx="6" className="rig-rail" />
      <Fan cx={84} spinning={state === 'running'} />
      <Fan cx={190} spinning={state === 'running'} />
      {/* PSU with vents */}
      <rect x="244" y="36" width="40" height="76" rx="4" className="rig-psu" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x="252" y={44 + i * 9} width="24" height="3" rx="1.5" className="rig-vent" />
      ))}
      {/* hour lamps */}
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x={22 + i * 27}
          y="136"
          width="21"
          height="8"
          rx="2"
          className={i < hoursDone ? 'lamp on' : 'lamp'}
        />
      ))}
      {/* nameplate */}
      <rect x="244" y="126" width="40" height="26" rx="3" className="plate" />
      <text x="264" y="144" textAnchor="middle" className="plate-text">L{level}</text>
      <circle cx="26" cy="166" r="4" className="status-led" />
      <rect x="40" y="163" width="200" height="6" rx="3" className="rig-rail" />
    </svg>
  );
}

/** Hexagonal level badge, stamped like an equipment plate */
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
