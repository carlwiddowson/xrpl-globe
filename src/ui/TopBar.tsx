import { useStore } from '../store';

const STATUS_TEXT = {
  connecting: 'CONNECTING',
  live: 'LIVE',
  reconnecting: 'RECONNECTING',
  demo: 'DEMO',
  paused: 'PAUSED',
} as const;

export function TopBar() {
  const status = useStore((s) => s.status);
  const paused = useStore((s) => s.paused);
  const demo = useStore((s) => s.demo);
  const knownOnly = useStore((s) => s.knownOnly);
  const tps = useStore((s) => s.tps);
  const ledger = useStore((s) => s.ledgerIndex);
  const endpoint = useStore((s) => s.endpoint);
  const setPaused = useStore((s) => s.setPaused);
  const setDemo = useStore((s) => s.setDemo);
  const setKnownOnly = useStore((s) => s.setKnownOnly);
  const shown = paused ? 'paused' : status;

  return (
    <header className="topbar">
      <div className="brand">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="#8fb7ff" strokeWidth="1.5" />
          <ellipse cx="12" cy="12" rx="9" ry="3.6" fill="none" stroke="#489bff" strokeWidth="1" transform="rotate(-25 12 12)" />
          <circle cx="12" cy="12" r="2" fill="#4a9aff" />
        </svg>
        <span>XRPL GLOBE</span>
      </div>
      <div className="topbar-stats">
        <span className={'status status-' + shown} title={demo ? 'Replaying a recorded mainnet sample' : endpoint}>
          <i /> {STATUS_TEXT[shown]}
        </span>
        <span className="stat">
          <b>{tps.toFixed(1)}</b> tx/s
        </span>
        <span className="stat stat-ledger">
          Ledger <b>{ledger ? ledger.toLocaleString('en-US') : '—'}</b>
        </span>
      </div>
      <div className="topbar-controls">
        <button
          type="button"
          className={'toggle' + (knownOnly ? ' is-on' : '')}
          aria-pressed={knownOnly}
          onClick={() => setKnownOnly(!knownOnly)}
          title="Show only transactions touching a known issuer or entity"
        >
          Known entities only
        </button>
        <button
          type="button"
          className={'toggle' + (demo ? ' is-on' : '')}
          aria-pressed={demo}
          onClick={() => setDemo(!demo)}
          title="Replay a recorded mainnet sample (works offline)"
        >
          Demo
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-pressed={paused}
          aria-label={paused ? 'Resume' : 'Pause'}
          onClick={() => setPaused(!paused)}
        >
          {paused ? (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="m5 3 7 5-7 5z" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path d="M5 3v10M11 3v10" stroke="currentColor" strokeWidth="2" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
