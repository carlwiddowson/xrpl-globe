import { explorerTx, shortAddress, type FeedItem } from '../model';
import { PALETTE } from '../globe/palette';
import { useStore } from '../store';
import { CATEGORY_LABELS } from '../xrpl/types';

function timeAgo(t: number): string {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return s + 's';
  return Math.floor(s / 60) + 'm';
}

export function FeedRow({ item, selected, onSelect }: { item: FeedItem; selected: boolean; onSelect: () => void }) {
  const pal = PALETTE[item.category];
  return (
    <li className={'feed-row' + (selected ? ' is-selected' : '')}>
      <button type="button" className="feed-main" onClick={onSelect}>
        <span className="feed-cat" style={{ color: pal.ui, borderColor: pal.ui }}>
          {CATEGORY_LABELS[item.category]}
        </span>
        <span className="feed-body">
          <span className="feed-line">
            <b>{item.unit.tx.TransactionType}</b>
            {item.amountText && <span className="feed-amount">{item.amountText}</span>}
          </span>
          <span className="feed-sub">
            {item.fromLoc.code} → {item.toLoc?.code ?? '·'} · {shortAddress(item.from)}
            {item.unit.batchIndex !== undefined && ' · batch ' + (item.unit.batchIndex + 1) + '/' + item.unit.batchSize}
          </span>
        </span>
        <span className="feed-time">{timeAgo(item.unit.time)}</span>
      </button>
      <a className="feed-link" href={explorerTx(item.unit.hash)} target="_blank" rel="noreferrer" aria-label="View transaction on XRPL explorer">
        ↗
      </a>
    </li>
  );
}

export function LiveFeed() {
  const feed = useStore((s) => s.feed);
  const selectedId = useStore((s) => s.selectedId);
  const select = useStore((s) => s.select);
  const demo = useStore((s) => s.demo);
  return (
    <section className="feed" aria-label="Live transaction feed">
      <header className="feed-head">
        <span>Live feed</span>
        <span className="feed-count">{demo ? 'Demo replay' : 'Mainnet'} · {feed.length}</span>
      </header>
      {feed.length === 0 ? (
        <p className="feed-empty">Waiting for transactions…</p>
      ) : (
        <ul>
          {feed.map((item) => (
            <FeedRow
              key={item.unit.id}
              item={item}
              selected={item.unit.id === selectedId}
              onSelect={() => select(item.unit.id === selectedId ? null : item.unit.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
