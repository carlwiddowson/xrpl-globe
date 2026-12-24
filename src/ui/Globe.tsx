import { useEffect, useRef } from 'react';
import { GlobeEngine, type GlobeArc } from '../globe/engine';
import { useStore, type GlobeHandle } from '../store';
import type { FeedItem } from '../model';

export function Globe() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    const engine = new GlobeEngine(stage, {
      landUrl: import.meta.env.BASE_URL + 'land-mask.png',
      onSelect: (id) => useStore.getState().select(id),
    });
    engine.setMaxArcs(window.innerWidth < 810 ? 50 : 120);
    const items = new Map<string, FeedItem>();
    const handle: GlobeHandle = {
      addArc: (item) => {
        items.set(item.unit.id, item);
        if (items.size > 600) items.delete(items.keys().next().value!);
        const arc: GlobeArc = {
          id: item.unit.id,
          category: item.category,
          from: item.fromLoc,
          to: item.toLoc,
          label: item.fromLoc.code + '›' + (item.toLoc?.code ?? ''),
          weight: Math.min(1, Math.log10(1 + Math.max(0, item.magnitude)) / 6),
        };
        engine.addArc(arc);
      },
      clearArcs: () => engine.clearArcs(),
      pruneArcs: (keep) =>
        engine.pruneArcs((a) => {
          const item = items.get(a.id);
          return !!item && keep(item);
        }),
      setSelected: (id) => engine.setSelected(id),
      setPaused: (p) => engine.setPaused(p),
    };
    useStore.getState().attachGlobe(handle);
    stage.dataset.renderer = 'ready';
    return () => {
      useStore.getState().attachGlobe(null);
      engine.destroy();
    };
  }, []);

  return <div ref={ref} className="globe-stage" />;
}
