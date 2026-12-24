import { normalizeStreamMessage } from './normalize';
import type { TxUnit } from './types';

export const ENDPOINTS = ['wss://xrplcluster.com', 'wss://s1.ripple.com', 'wss://s2.ripple.com'];

export type ConnStatus = 'connecting' | 'live' | 'reconnecting' | 'demo' | 'paused';

export interface StreamHandlers {
  onUnits: (units: TxUnit[], ledgerIndex: number) => void;
  onStatus: (status: ConnStatus, endpoint: string) => void;
}

/** Browser WebSocket client for the public XRPL transactions stream with endpoint failover. */
export class XrplStream {
  private ws: WebSocket | null = null;
  private endpointIndex = 0;
  private attempts = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setInterval> | undefined;
  private lastMessage = 0;
  private stopped = true;
  private handlers: StreamHandlers;

  constructor(handlers: StreamHandlers) {
    this.handlers = handlers;
  }

  get endpoint(): string {
    return ENDPOINTS[this.endpointIndex % ENDPOINTS.length];
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    this.connect();
    this.watchdog = setInterval(() => {
      // Ledgers close every ~4 s; silence for 30 s means a dead connection.
      if (this.ws && this.lastMessage && Date.now() - this.lastMessage > 30_000) this.ws.close();
    }, 10_000);
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.watchdog);
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }

  private connect() {
    if (this.stopped) return;
    const url = this.endpoint;
    this.handlers.onStatus(this.attempts === 0 ? 'connecting' : 'reconnecting', url);
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    this.lastMessage = Date.now();
    ws.onopen = () => {
      ws.send(JSON.stringify({ id: 'xrpl-globe', command: 'subscribe', streams: ['transactions'] }));
    };
    ws.onmessage = (ev) => {
      this.lastMessage = Date.now();
      let msg: unknown;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : '');
      } catch {
        return;
      }
      const m = msg as { type?: string; status?: string };
      if (m.type === 'response') {
        if (m.status === 'success') {
          this.attempts = 0;
          this.handlers.onStatus('live', url);
        }
        return;
      }
      const norm = normalizeStreamMessage(msg);
      if (norm) this.handlers.onUnits(norm.units, norm.ledgerIndex);
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    };
  }

  private scheduleReconnect() {
    if (this.stopped) return;
    this.attempts++;
    if (this.attempts % 2 === 0) this.endpointIndex++;
    const delay = Math.min(15_000, 800 * 2 ** Math.min(this.attempts, 5));
    this.handlers.onStatus('reconnecting', this.endpoint);
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }
}
