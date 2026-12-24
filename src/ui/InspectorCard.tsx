import { explorerAccount, explorerTx, shortAddress, shortHash } from '../model';
import { locationLabel } from '../geo/locate';
import { PALETTE } from '../globe/palette';
import { useStore } from '../store';
import { CATEGORY_LABELS } from '../xrpl/types';

export function InspectorCard() {
  const item = useStore((s) => s.selected);
  const select = useStore((s) => s.select);
  if (!item) return null;
  const pal = PALETTE[item.category];
  const tx = item.unit.tx;
  return (
    <aside className="hud-card" aria-label="Transaction details" style={{ ['--cat' as string]: pal.ui }}>
      <button type="button" className="hud-close" onClick={() => select(null)} aria-label="Close details">
        ×
      </button>
      <header className="hud-meta">
        <span style={{ color: pal.ui }}>
          {CATEGORY_LABELS[item.category]}
          {item.rwaName ? ' · ' + item.rwaName : ''}
        </span>
        <span className="hud-net">XRPL</span>
      </header>
      <div className="hud-route">
        <h2>
          {item.fromLoc.city} {item.toLoc && <span aria-hidden="true">→ {item.toLoc.city}</span>}
        </h2>
        <a className="hud-id" href={explorerTx(item.unit.hash)} target="_blank" rel="noreferrer">
          {shortHash(item.unit.hash)}
        </a>
      </div>
      <dl className="hud-stats">
        <div>
          <dt>Type</dt>
          <dd>
            {tx.TransactionType}
            {item.unit.batchIndex !== undefined && ' (batch ' + (item.unit.batchIndex + 1) + '/' + item.unit.batchSize + ')'}
          </dd>
        </div>
        <div>
          <dt>Amount</dt>
          <dd>{item.amountText || '—'}</dd>
        </div>
        <div>
          <dt>From</dt>
          <dd>
            <a href={explorerAccount(item.from)} target="_blank" rel="noreferrer">
              {shortAddress(item.from)}
            </a>
            <small className={'loc loc-' + item.fromLoc.kind}>{locationLabel(item.fromLoc)}</small>
          </dd>
        </div>
        {item.to && item.toLoc && (
          <div>
            <dt>To</dt>
            <dd>
              <a href={explorerAccount(item.to)} target="_blank" rel="noreferrer">
                {shortAddress(item.to)}
              </a>
              <small className={'loc loc-' + item.toLoc.kind}>{locationLabel(item.toLoc)}</small>
            </dd>
          </div>
        )}
        <div>
          <dt>Ledger</dt>
          <dd>{item.unit.ledgerIndex.toLocaleString('en-US')}</dd>
        </div>
      </dl>
      <footer className="hud-footer">
        <span>{new Date(item.unit.time).toISOString().replace('T', ' ').slice(0, 19)} UTC</span>
        <a href={explorerTx(item.unit.hash)} target="_blank" rel="noreferrer">
          Open transaction ↗
        </a>
      </footer>
    </aside>
  );
}
