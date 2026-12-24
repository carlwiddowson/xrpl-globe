import { create } from 'zustand';
import { emptyCounts, toFeedItem, type Counts, type FeedItem } from './model';
import { DemoReplay } from './xrpl/demo';
import { XrplStream, type ConnStatus } from './xrpl/client';
import type { Filter, TxUnit } from './xrpl/types';

const FEED_LIMIT = 50;
const RECENT_LIMIT = 400;
const UI_INTERVAL = 250; // feed/stat refresh ~4 Hz
const ARC_RATE_DESKTOP = 14; // new arcs per second
const ARC_RATE_MOBILE = 7;

export interface GlobeHandle {
  addArc: (item: FeedItem) => void;
  clearArcs: () => void;
  pruneArcs: (keep: (item: FeedItem) => boolean) => void;
  setSelected: (id: string | null) => void;
  setPaused: (p: boolean) => void;
}

interface State {
  status: ConnStatus;
  endpoint: string;
  demo: boolean;
  paused: boolean;
  filter: Filter;
  knownOnly: boolean;
  feed: FeedItem[];
  counts: Counts;
  tps: number;
  ledgerIndex: number;
  selectedId: string | null;
  selected: FeedItem | null;
  droppedArcs: number;
  reducedMotion: boolean;
}

interface Actions {
  init: () => void;
  attachGlobe: (g: GlobeHandle | null) => void;
  setFilter: (f: Filter) => void;
  setKnownOnly: (v: boolean) => void;
  setDemo: (v: boolean) => void;
  setPaused: (v: boolean) => void;
  select: (id: string | null) => void;
}

let live: XrplStream | null = null;
let demoReplay: DemoReplay | null = null;
let globe: GlobeHandle | null = null;
let pendingFeed: FeedItem[] = [];
let recent = new Map<string, FeedItem>();
let pendingCounts = emptyCounts();
let arrivals: number[] = [];
let pendingLedger = 0;
let arcTokens = ARC_RATE_DESKTOP;
let lastTokenRefill = performance.now();
let dropped = 0;
let uiTimer: ReturnType<typeof setInterval> | undefined;
let initialized = false;

const isMobile = () => typeof window !== 'undefined' && window.innerWidth < 810;

export function matchesFilter(item: FeedItem, filter: Filter, knownOnly: boolean): boolean {
  if (knownOnly && !item.knownOnly) return false;
  return filter === 'all' || item.category === filter;
}

export const useStore = create<State & Actions>((set, get) => {
  const ingest = (units: TxUnit[], ledgerIndex: number) => {
    const s = get();
    if (s.paused) return;
    if (ledgerIndex > pendingLedger) pendingLedger = ledgerIndex;
    const now = performance.now();
    arcTokens = Math.min(
      isMobile() ? ARC_RATE_MOBILE : ARC_RATE_DESKTOP,
      arcTokens + ((now - lastTokenRefill) / 1000) * (isMobile() ? ARC_RATE_MOBILE : ARC_RATE_DESKTOP),
    );
    lastTokenRefill = now;

    for (const u of units) {
      const item = toFeedItem(u);
      pendingCounts.all++;
      pendingCounts[item.category]++;
      arrivals.push(now);
      pendingFeed.push(item);
      recent.set(item.unit.id, item);
      if (recent.size > RECENT_LIMIT) recent.delete(recent.keys().next().value!);
      if (!matchesFilter(item, s.filter, s.knownOnly)) continue;
      if (arcTokens >= 1) {
        arcTokens -= 1;
        globe?.addArc(item);
      } else {
        dropped++;
      }
    }
    if (pendingFeed.length > RECENT_LIMIT) pendingFeed = pendingFeed.slice(-RECENT_LIMIT);
  };

  const flush = () => {
    const s = get();
    const now = performance.now();
    arrivals = arrivals.filter((t) => now - t < 5000);
    const tps = Math.round((arrivals.length / 5) * 10) / 10;
    let feed = s.feed;
    if (pendingFeed.length) {
      const fresh = pendingFeed.filter((i) => matchesFilter(i, s.filter, s.knownOnly)).reverse();
      pendingFeed = [];
      if (fresh.length) feed = [...fresh, ...s.feed].slice(0, FEED_LIMIT);
    }
    const counts = { ...s.counts };
    for (const k of Object.keys(pendingCounts) as (keyof Counts)[]) counts[k] += pendingCounts[k];
    pendingCounts = emptyCounts();
    const selected = s.selectedId ? (recent.get(s.selectedId) ?? s.selected) : null;
    set({
      feed,
      counts,
      tps: s.paused ? 0 : tps,
      ledgerIndex: pendingLedger || s.ledgerIndex,
      droppedArcs: dropped,
      selected,
    });
  };

  const refilter = () => {
    const s = get();
    pendingFeed = [];
    const items = [...recent.values()].reverse().filter((i) => matchesFilter(i, s.filter, s.knownOnly));
    set({ feed: items.slice(0, FEED_LIMIT) });
    globe?.pruneArcs((a) => {
      const item = recent.get(a.unit.id);
      return !!item && matchesFilter(item, s.filter, s.knownOnly);
    });
  };

  const startSource = () => {
    const s = get();
    live?.stop();
    demoReplay?.stop();
    if (s.demo) {
      demoReplay ??= new DemoReplay({ onUnits: ingest });
      void demoReplay.start();
      set({ status: 'demo' });
    } else {
      live ??= new XrplStream({
        onUnits: ingest,
        onStatus: (status, endpoint) => {
          if (!get().demo) set({ status, endpoint });
        },
      });
      live.start();
    }
  };

  return {
    status: 'connecting',
    endpoint: '',
    demo: false,
    paused: false,
    filter: 'all',
    knownOnly: false,
    feed: [],
    counts: emptyCounts(),
    tps: 0,
    ledgerIndex: 0,
    selectedId: null,
    selected: null,
    droppedArcs: 0,
    reducedMotion: false,

    init: () => {
      if (initialized) return;
      initialized = true;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offline) set({ demo: true });
      set({ reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });
      uiTimer = setInterval(flush, UI_INTERVAL);
      void uiTimer;
      startSource();
      window.addEventListener('offline', () => {
        if (!get().demo) get().setDemo(true);
      });
    },
    attachGlobe: (g) => {
      globe = g;
      g?.setPaused(get().paused);
    },
    setFilter: (filter) => {
      set({ filter });
      refilter();
    },
    setKnownOnly: (knownOnly) => {
      set({ knownOnly });
      refilter();
    },
    setDemo: (demo) => {
      pendingLedger = 0;
      set({ demo, status: demo ? 'demo' : 'connecting', ledgerIndex: 0 });
      globe?.clearArcs();
      startSource();
    },
    setPaused: (paused) => {
      set({ paused });
      globe?.setPaused(paused);
    },
    select: (id) => {
      const selected = id ? (recent.get(id) ?? null) : null;
      set({ selectedId: selected ? id : null, selected });
      globe?.setSelected(selected ? id : null);
    },
  };
});
