import type { Category } from '../xrpl/types';
import type { Location } from '../geo/locate';
import {
  ARC_SEGMENTS,
  arcPointAt,
  arcPoints,
  basisFrom,
  clamp,
  project,
  smoothstep,
  toVec,
  type Basis,
  type Vec3,
  type View,
} from './math';
import { PALETTE } from './palette';
import { create2DSurface, createWebGLSurface, type GlobeSurface } from './shader';

export interface GlobeArc {
  id: string;
  category: Category;
  from: Location;
  to?: Location;
  label: string;
  /** 0..1 relative size, controls width and lift. */
  weight: number;
}

interface ActiveArc extends GlobeArc {
  born: number;
  a: Vec3;
  b?: Vec3;
  raised: Vec3[];
  ground: Vec3[];
  screen: { x: number; y: number; visible: boolean }[];
}

interface Marker {
  p: Vec3;
  loc: Location;
  category: Category;
  last: number;
}

export interface EngineOptions {
  onSelect?: (id: string | null) => void;
  onHover?: (id: string | null) => void;
  landUrl: string;
}

const TRAVEL = 3.2; // seconds for the comet to cross
const LIFE = 7.5; // seconds an arc stays visible
const FADE = 1.6;

export class GlobeEngine {
  private stage: HTMLElement;
  private surfaceCanvas: HTMLCanvasElement;
  private overlay: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private surface: GlobeSurface | null = null;
  private land = new Image();
  private opts: EngineOptions;

  private view: View = { width: 0, height: 0, radius: 0, x: 0, y: 0, scale: 1 };
  private basis: Basis = basisFrom(22, 18);
  private time = 0;
  private last = 0;
  private raf = 0;
  private needsDraw = true;
  private paused = false;
  private reduced = false;
  private visible = true;
  private mobile = false;

  private yaw = 22;
  private pitch = 18;
  private drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;

  private arcs: ActiveArc[] = [];
  private maxArcs = 120;
  private selected: string | null = null;
  private hovered: string | null = null;
  private disposers: (() => void)[] = [];

  constructor(stage: HTMLElement, opts: EngineOptions) {
    this.stage = stage;
    this.opts = opts;
    this.surfaceCanvas = document.createElement('canvas');
    this.overlay = document.createElement('canvas');
    for (const c of [this.surfaceCanvas, this.overlay]) {
      Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
      stage.append(c);
    }
    this.surfaceCanvas.setAttribute('aria-hidden', 'true');
    this.overlay.style.cursor = 'grab';
    this.overlay.style.touchAction = 'pan-y';
    this.overlay.setAttribute('role', 'img');
    this.overlay.setAttribute('aria-label', 'Interactive globe showing recent XRP Ledger transactions as arcs');
    this.ctx = this.overlay.getContext('2d')!;
    this.land.decoding = 'async';
    this.land.src = opts.landUrl;
    this.bind();
    this.resize();
  }

  get surfaceKind(): 'webgl' | '2d' | null {
    return this.surface?.kind ?? null;
  }

  private listen(
    el: HTMLElement | Window | Document | MediaQueryList,
    type: string,
    fn: (e: never) => void,
    options?: AddEventListenerOptions,
  ) {
    el.addEventListener(type, fn as EventListener, options);
    this.disposers.push(() => el.removeEventListener(type, fn as EventListener, options));
  }

  private bind() {
    const c = this.overlay;
    this.listen(c, 'pointerdown', (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return;
      this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moved: false };
      c.setPointerCapture(e.pointerId);
      c.style.cursor = 'grabbing';
    });
    this.listen(c, 'pointermove', (e: PointerEvent) => {
      if (this.drag) {
        if (!e.isPrimary) return;
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
        this.yaw = this.drag.yaw - (dx * 78) / Math.max(1, this.view.radius);
        this.pitch = clamp(this.drag.pitch + (dy * 53) / Math.max(1, this.view.radius), -70, 60);
        this.needsDraw = true;
        return;
      }
      const hit = this.hitTest(e.offsetX, e.offsetY);
      if (hit !== this.hovered) {
        this.hovered = hit;
        c.style.cursor = hit ? 'pointer' : 'grab';
        this.opts.onHover?.(hit);
        this.needsDraw = true;
      }
    });
    const end = (e: PointerEvent) => {
      if (!this.drag) return;
      const wasClick = !this.drag.moved;
      this.drag = null;
      c.style.cursor = 'grab';
      this.last = 0;
      if (wasClick && e.type === 'pointerup') {
        const rect = c.getBoundingClientRect();
        const hit = this.hitTest(e.clientX - rect.left, e.clientY - rect.top);
        this.opts.onSelect?.(hit);
      }
      this.needsDraw = true;
    };
    this.listen(c, 'pointerup', end);
    this.listen(c, 'pointercancel', end);
    this.listen(c, 'pointerleave', () => {
      if (this.hovered) {
        this.hovered = null;
        this.opts.onHover?.(null);
        this.needsDraw = true;
      }
    });

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.stage);
    this.disposers.push(() => ro.disconnect());

    const io = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting;
      this.wake();
    });
    io.observe(this.stage);
    this.disposers.push(() => io.disconnect());

    this.listen(document, 'visibilitychange', () => {
      this.last = 0;
      this.wake();
    });

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = mq.matches;
    this.listen(mq, 'change', () => {
      this.reduced = mq.matches;
      this.wake();
    });

    this.listen(this.surfaceCanvas, 'webglcontextlost', (e: Event) => {
      e.preventDefault();
      this.surface = null;
    });
    this.listen(this.surfaceCanvas, 'webglcontextrestored', () => {
      this.surface = null;
      this.needsDraw = true;
      this.wake();
    });
    this.land.addEventListener('load', () => {
      this.needsDraw = true;
      this.wake();
    });
  }

  setPaused(p: boolean) {
    this.paused = p;
    this.last = 0;
    this.needsDraw = true;
    this.wake();
  }

  setSelected(id: string | null) {
    this.selected = id;
    this.needsDraw = true;
    this.wake();
  }

  setMaxArcs(n: number) {
    this.maxArcs = n;
    while (this.arcs.length > n) this.arcs.shift();
  }

  clearArcs() {
    this.arcs = [];
    this.needsDraw = true;
    this.wake();
  }

  /** Remove arcs that no longer match (e.g. after a filter change). */
  pruneArcs(keep: (a: GlobeArc) => boolean) {
    this.arcs = this.arcs.filter(keep);
    this.needsDraw = true;
    this.wake();
  }

  addArc(arc: GlobeArc) {
    const a = toVec(arc.from.lat, arc.from.lon);
    const b = arc.to ? toVec(arc.to.lat, arc.to.lon) : undefined;
    const lift = 0.12 + 0.2 * arc.weight;
    const geo = b ? arcPoints(a, b, lift, ARC_SEGMENTS) : { raised: [], ground: [] };
    this.arcs.push({ ...arc, born: this.time, a, b, raised: geo.raised, ground: geo.ground, screen: [] });
    while (this.arcs.length > this.maxArcs) this.arcs.shift();
    this.needsDraw = true;
    this.wake();
  }

  private resize() {
    const rect = this.stage.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.mobile = w < 810;
    const v = this.view;
    v.width = w;
    v.height = h;
    v.scale = dpr;
    for (const c of [this.surfaceCanvas, this.overlay]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    if (this.mobile) {
      v.radius = Math.min(w * 0.46, h * 0.4);
      v.x = w * 0.5;
      v.y = h * 0.47;
    } else {
      v.radius = Math.min(w * 0.31, h * 0.5);
      v.x = w * 0.72;
      v.y = h * 0.54;
    }
    this.needsDraw = true;
    this.wake();
  }

  private wake() {
    if (!this.raf && this.visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.visible || document.hidden) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    const animate = !this.paused && !this.reduced;
    if (animate) this.time += dt;

    const before = this.arcs.length;
    this.arcs = this.arcs.filter((a) => a.id === this.selected || this.time - a.born < LIFE);
    if (this.arcs.length !== before) this.needsDraw = true;

    if (animate || this.needsDraw || this.drag) {
      this.draw();
      this.needsDraw = false;
    }
    if (animate || this.needsDraw) this.wake();
  };

  private draw() {
    const v = this.view;
    if (!v.radius) return;
    const sway = this.paused || this.reduced ? 0 : 5 * Math.sin(this.time * 0.092);
    this.basis = basisFrom(this.yaw + sway, this.pitch);

    if (!this.surface && this.land.complete) {
      let s: GlobeSurface | null = null;
      try {
        s = createWebGLSurface(this.surfaceCanvas, this.land);
      } catch {
        s = null;
      }
      this.surface = s ?? create2DSurface(this.surfaceCanvas, this.land);
    }
    this.surface?.draw(v, this.basis, this.time);

    const ctx = this.ctx;
    ctx.setTransform(v.scale, 0, 0, v.scale, 0, 0);
    ctx.clearRect(0, 0, v.width, v.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const markers = new Map<string, Marker>();
    // Draw unselected first so the selected arc sits on top.
    const ordered = [...this.arcs.filter((a) => a.id !== this.selected), ...this.arcs.filter((a) => a.id === this.selected)];
    for (const arc of ordered) this.drawArc(arc, markers);
    const labels: { x: number; y: number; w: number; h: number }[] = [];
    const sorted = [...markers.values()].sort((m, n) => n.last - m.last);
    for (const m of sorted) this.drawMarker(m, labels);
  }

  private stroke(points: Vec3[], style: string | CanvasGradient, width: number, screen?: ActiveArc['screen']) {
    const ctx = this.ctx;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < points.length; i++) {
      const d = project(points[i], this.view, this.basis);
      // Points on the raised arc can be visible slightly past the limb.
      const vis = d.z > -0.02 || Math.hypot(d.x - this.view.x, d.y - this.view.y) > this.view.radius;
      if (screen) screen[i] = { x: d.x, y: d.y, visible: vis };
      if (!vis) {
        pen = false;
        continue;
      }
      if (pen) ctx.lineTo(d.x, d.y);
      else ctx.moveTo(d.x, d.y);
      pen = true;
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  private drawArc(arc: ActiveArc, markers: Map<string, Marker>) {
    const ctx = this.ctx;
    const pal = PALETTE[arc.category];
    const age = this.time - arc.born;
    const selected = arc.id === this.selected;
    const hovered = arc.id === this.hovered;
    let alpha = selected ? 1 : clamp(age / 0.25, 0, 1) * clamp((LIFE - age) / FADE, 0, 1);
    if (this.selected && !selected) alpha *= 0.35;
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;

    const base = this.mobile ? 1.6 : 2.4;
    const width = base * (0.75 + 0.6 * arc.weight) * (selected ? 1.5 : hovered ? 1.25 : 1);

    const mark = (p: Vec3, loc: Location) => {
      const key = loc.code + '|' + loc.kind + '|' + Math.round(loc.lat) + ',' + Math.round(loc.lon);
      const prev = markers.get(key);
      if (!prev || prev.last < arc.born) markers.set(key, { p, loc, category: arc.category, last: arc.born });
    };

    if (!arc.b) {
      // Single-account event: a pulse at the account's location.
      mark(arc.a, arc.from);
      const d = project(arc.a, this.view, this.basis);
      if (d.z > 0.02) {
        const t = this.reduced ? 0.5 : (age * 0.7) % 1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 5 + t * 22, 0, Math.PI * 2);
        ctx.strokeStyle = pal.marker;
        ctx.globalAlpha = alpha * (1 - t) * 0.9;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }

    this.stroke(arc.ground, 'rgba(170,150,220,.22)', 0.85);
    const pa = project(arc.raised[0], this.view, this.basis);
    const pb = project(arc.raised[arc.raised.length - 1], this.view, this.basis);
    const grad = ctx.createLinearGradient(pa.x, pa.y, pb.x, pb.y);
    grad.addColorStop(0, pal.start);
    grad.addColorStop(0.5, pal.mid);
    grad.addColorStop(1, pal.end);
    this.stroke(arc.raised, pal.glow, width * 2.8);
    this.stroke(arc.raised, selected ? pal.mid : grad, width, arc.screen);
    if (selected) this.stroke(arc.raised, pal.head, width * 0.45);

    // Comet: progress 0..1 over TRAVEL seconds, ease in-out.
    const raw = this.reduced ? 0.55 : clamp(age / TRAVEL, 0, 1);
    const t = smoothstep(raw);
    if (raw < 1 || selected) {
      const tail = Math.max(0, t - 0.17);
      const i0 = Math.floor(tail * ARC_SEGMENTS);
      const i1 = Math.floor(t * ARC_SEGMENTS);
      if (i1 > i0) {
        const s0 = project(arc.raised[i0], this.view, this.basis);
        const s1 = project(arc.raised[i1], this.view, this.basis);
        const tg = ctx.createLinearGradient(s0.x, s0.y, s1.x, s1.y);
        tg.addColorStop(0, 'rgba(255,255,255,0)');
        tg.addColorStop(0.68, pal.trail);
        tg.addColorStop(1, pal.head);
        this.stroke(arc.raised.slice(i0, i1 + 1), tg, width + 1.2);
      }
      const head = project(arcPointAt(arc.a, arc.b, t, 0.12 + 0.2 * arc.weight), this.view, this.basis);
      const headVisible = head.z > -0.02 || Math.hypot(head.x - this.view.x, head.y - this.view.y) > this.view.radius;
      if (headVisible) {
        ctx.shadowColor = pal.marker;
        ctx.shadowBlur = 10;
        ctx.fillStyle = pal.head;
        ctx.beginPath();
        ctx.arc(head.x, head.y, (this.mobile ? 2.6 : 3.6) * (selected ? 1.3 : 1), 0, 2 * Math.PI);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (selected && !this.mobile && arc.label) this.drawHeadLabel(head.x, head.y, arc.label, arc.category);
      }
    }

    mark(arc.a, arc.from);
    mark(arc.b, arc.to!);
    ctx.globalAlpha = 1;
  }

  private drawHeadLabel(x: number, y: number, text: string, category: Category) {
    const ctx = this.ctx;
    ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
    const w = Math.max(58, ctx.measureText(text).width + 14);
    const lx = x - w / 2;
    const ly = y - 31;
    ctx.fillStyle = PALETTE[category].start;
    ctx.fillRect(lx, ly, w, 18);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, ly + 9.5);
    ctx.beginPath();
    ctx.moveTo(x - 3, ly + 18);
    ctx.lineTo(x, ly + 22);
    ctx.lineTo(x + 3, ly + 18);
    ctx.fill();
  }

  private drawMarker(m: Marker, labels: { x: number; y: number; w: number; h: number }[]) {
    const ctx = this.ctx;
    const v = this.view;
    const r = project(m.p, v, this.basis);
    if (r.z < 0.08) return;
    const pal = PALETTE[m.category];
    const C = this.mobile ? 3.6 : 4.8;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(r.x, r.y);
    ctx.rotate(Math.atan2(r.y - v.y, r.x - v.x));
    ctx.scale(Math.max(0.32, r.z), 1);
    ctx.fillStyle = 'rgba(170,130,255,.13)';
    ctx.beginPath();
    ctx.arc(0, 0, C * 1.8, 0, 2 * Math.PI);
    ctx.fill();
    const pulse = this.reduced || this.paused ? 0.4 : (this.time * 0.58) % 1;
    const rings: [number, string, number][] = [
      [C, '#f1eaff', 1.5],
      [C * 1.65, pal.marker, 1.15],
      [C * (2 + pulse * 0.9), pal.marker, 1.05],
    ];
    rings.forEach(([rad, color, lw], i) => {
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, 2 * Math.PI);
      ctx.strokeStyle = color;
      ctx.globalAlpha = i === 2 ? 0.72 * (1 - pulse) : 1;
      ctx.lineWidth = lw;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = m.loc.kind === 'known' ? '#ffffff' : '#c9b3ff';
    ctx.beginPath();
    ctx.arc(0, 0, C * 0.48, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();

    if (this.mobile) return;
    // Code badge, placed outward from the globe centre.
    const outward = r.x >= v.x ? 1 : -1;
    const bw = 34;
    const bh = 17;
    const bx = outward > 0 ? r.x + C + 6 : r.x - C - 6 - bw;
    const by = r.y - bh - 4;
    const box = { x: bx, y: by, w: bw, h: bh };
    if (labels.some((l) => box.x < l.x + l.w && box.x + box.w > l.x && box.y < l.y + l.h && box.y + box.h > l.y)) return;
    if (bx < 0 || bx + bw > v.width) return;
    labels.push(box);
    ctx.fillStyle = 'rgba(14,8,28,.93)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = m.loc.kind === 'known' ? '#f2c14e' : '#9b7cf0';
    ctx.lineWidth = 1;
    if (m.loc.kind === 'hub') ctx.setLineDash([3, 2]);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = '#c4b0ff';
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.loc.code, bx + bw / 2, by + bh / 2 + 0.5);
  }

  private hitTest(x: number, y: number): string | null {
    let best: string | null = null;
    let bestD = 9;
    for (const arc of this.arcs) {
      if (!arc.b) {
        const d = project(arc.a, this.view, this.basis);
        if (d.z < 0.02) continue;
        const dist = Math.hypot(d.x - x, d.y - y);
        if (dist < bestD + 4) {
          bestD = dist;
          best = arc.id;
        }
        continue;
      }
      for (const s of arc.screen) {
        if (!s.visible) continue;
        const dist = Math.hypot(s.x - x, s.y - y);
        if (dist < bestD) {
          bestD = dist;
          best = arc.id;
        }
      }
    }
    return best;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const d of this.disposers) d();
    this.surfaceCanvas.remove();
    this.overlay.remove();
  }
}
