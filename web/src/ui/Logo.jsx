import './ui.css';

/** BenchMate soft-joint mark + wordmark. */
export function Logo({ href = '/', label = 'BenchMate', size = 28 }) {
  return (
    <a className="bm-logo" href={href} aria-label={`${label} home`}>
      <svg width={size} height={size} viewBox="48 48 160 160" aria-hidden="true">
        <g fill="currentColor">
          <path d="M64 48H136A8 8 0 0 1 144 56V88H96A8 8 0 0 0 88 96V104A8 8 0 0 0 96 112H112V144A8 8 0 0 1 104 152H48V64A16 16 0 0 1 64 48Z" />
          <path d="M64 48H136A8 8 0 0 1 144 56V88H96A8 8 0 0 0 88 96V104A8 8 0 0 0 96 112H112V144A8 8 0 0 1 104 152H48V64A16 16 0 0 1 64 48Z" transform="rotate(180 128 128)" />
        </g>
      </svg>
      <span className="bm-logo__word">{label}</span>
    </a>
  );
}
