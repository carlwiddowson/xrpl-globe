import { normalizeStreamMessage } from './normalize';
import type { TxUnit } from './types';

interface DemoMessage {
  close_time_iso?: string;
  [k: string]: unknown;
}

export interface DemoHandlers {
  onUnits: (units: TxUnit[], ledgerIndex: number) => void;
}

/**
 * Replays a recorded mainnet sample (src/data/demo-sample.json, successful
 * validated transactions captured from the public stream) at its original
 * pace, looping forever. Timestamps are shifted to "now" so the feed looks live.
 */
export class DemoReplay {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private messages: DemoMessage[] = [];
  private index = 0;
  private running = false;
  private loopOffsetLedgers = 0;
  private handlers: DemoHandlers;
  speed: number;

  constructor(handlers: DemoHandlers, speed = 1) {
    this.handlers = handlers;
    this.speed = speed;
  }

  async start() {
    if (this.running) return;
    this.running = true;
    if (!this.messages.length) {
      const mod = await import('../data/demo-sample.json');
      this.messages = (mod.default as { messages: DemoMessage[] }).messages;
    }
    if (this.running) this.step();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  /** Range of consecutive messages sharing the close time of index i. */
  private groupOf(i: number): { start: number; size: number } {
    const t = this.timeOf(this.messages[i]);
    let start = i;
    while (start > 0 && this.timeOf(this.messages[start - 1]) === t) start--;
    let end = i;
    while (end + 1 < this.messages.length && this.timeOf(this.messages[end + 1]) === t) end++;
    return { start, size: end - start + 1 };
  }

  private ledgerGap(i: number): number {
    const g = this.groupOf(i);
    const t = this.timeOf(this.messages[i]);
    const after = g.start + g.size;
    if (after < this.messages.length) return Math.max(500, this.timeOf(this.messages[after]) - t);
    return 3500;
  }

  private timeOf(m: DemoMessage): number {
    return m.close_time_iso ? Date.parse(m.close_time_iso) : 0;
  }

  private step() {
    if (!this.running || !this.messages.length) return;
    const m = this.messages[this.index];
    const norm = normalizeStreamMessage(m, Date.now());
    if (norm) {
      const shift = Date.now();
      const units = norm.units.map((u) => ({
        ...u,
        id: u.id + '@' + this.loopOffsetLedgers,
        time: shift,
        ledgerIndex: u.ledgerIndex + this.loopOffsetLedgers,
      }));
      this.handlers.onUnits(units, units[0]?.ledgerIndex ?? 0);
    }
    const next = this.index + 1;
    let delay: number;
    if (next >= this.messages.length) {
      delay = 1000;
      this.index = 0;
      this.loopOffsetLedgers += 100;
    } else {
      delay = Math.max(0, this.timeOf(this.messages[next]) - this.timeOf(m));
      if (delay === 0) {
        // Messages sharing a close time: spread them evenly across the ledger interval.
        const size = this.groupOf(next).size;
        delay = Math.min(4000, this.ledgerGap(next)) / size;
      }
      this.index = next;
    }
    this.timer = setTimeout(() => this.step(), Math.min(delay, 4000) / this.speed);
  }
}
