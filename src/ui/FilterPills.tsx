import { PALETTE } from '../globe/palette';
import { useStore } from '../store';
import { CATEGORY_LABELS, FILTERS } from '../xrpl/types';

export function FilterPills() {
  const filter = useStore((s) => s.filter);
  const counts = useStore((s) => s.counts);
  const setFilter = useStore((s) => s.setFilter);
  return (
    <div className="pills" role="group" aria-label="Filter transactions by category">
      {FILTERS.map((f) => {
        const color = f === 'all' ? '#f1f6f7' : PALETTE[f].ui;
        const label = f === 'all' ? 'All' : CATEGORY_LABELS[f];
        return (
          <button
            key={f}
            type="button"
            className={'pill' + (filter === f ? ' is-active' : '')}
            aria-pressed={filter === f}
            style={{ ['--pill' as string]: color }}
            onClick={() => setFilter(f)}
          >
            <i style={{ background: color }} />
            <span>{label}</span>
            <b>{counts[f].toLocaleString('en-US')}</b>
          </button>
        );
      })}
    </div>
  );
}
