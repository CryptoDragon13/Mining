/**
 * The mining crystal: fills from the bottom as the session runs.
 * Side shards appear as the level grows (10, 50, 150), so a bigger holder sees a bigger cluster.
 */
export default function Crystal({ progress, level }: { progress: number; level: number }) {
  const p = Math.max(0, Math.min(progress, 1));
  const main = 'M100 8 L142 58 L142 186 L100 232 L58 186 L58 58 Z';
  const shards = [
    { min: 10, d: 'M44 232 L22 214 L18 150 L34 128 L52 150 L56 214 Z' },
    { min: 50, d: 'M156 232 L144 214 L148 162 L166 140 L182 162 L178 214 Z' },
    { min: 150, d: 'M70 236 L62 226 L62 200 L72 188 L82 200 L82 226 Z' },
  ].filter((s) => level >= s.min);
  const top = 232 - 224 * p;
  return (
    <svg className="crystal" viewBox="0 0 200 240" role="img" aria-label={`${Math.round(p * 100)}%`}>
      <defs>
        <linearGradient id="ore" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#3fb7c9" />
          <stop offset="1" stopColor="#9cf0f8" />
        </linearGradient>
        <clipPath id="main-clip"><path d={main} /></clipPath>
      </defs>
      {shards.map((s, i) => (
        <path key={i} d={s.d} className="shard" />
      ))}
      <path d={main} className="crystal-body" />
      <g clipPath="url(#main-clip)">
        <rect className="crystal-fill" x="0" y={top} width="200" height={240 - top} fill="url(#ore)" />
        <rect x="0" y={top} width="200" height="1.5" fill="#e9fdff" opacity=".9" />
      </g>
      <path d="M100 8 L116 58 L116 186 L100 232 M100 8 L84 58 L84 186 L100 232 M58 58 L84 58 M116 58 L142 58 M58 186 L84 186 M116 186 L142 186" className="facets" />
      <path d={main} className="crystal-edge" />
    </svg>
  );
}

/** Hexagonal level badge in ore copper */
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
