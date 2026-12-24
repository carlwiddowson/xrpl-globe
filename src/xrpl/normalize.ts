import type { RawTx, TxUnit } from './types';

const RIPPLE_EPOCH_MS = 946684800_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export interface NormalizedMessage {
  ledgerIndex: number;
  units: TxUnit[];
}

/**
 * Turn a transactions-stream message into classifiable units.
 * Handles API v1 (transaction) and API v2 (tx_json), skips unvalidated
 * transactions and failed results, and unpacks Batch transactions into
 * their inner transactions.
 */
export function normalizeStreamMessage(msg: unknown, now: number = Date.now()): NormalizedMessage | null {
  if (!isObj(msg) || msg.type !== 'transaction') return null;
  if (msg.validated === false) return null;

  const tx = (isObj(msg.tx_json) ? msg.tx_json : isObj(msg.transaction) ? msg.transaction : undefined) as
    | RawTx
    | undefined;
  if (!tx || typeof tx.TransactionType !== 'string' || typeof tx.Account !== 'string') return null;

  const meta = isObj(msg.meta) ? msg.meta : undefined;
  const result = typeof meta?.TransactionResult === 'string' ? meta.TransactionResult : undefined;
  if (result && result !== 'tesSUCCESS') return null;

  const hash =
    (typeof msg.hash === 'string' && msg.hash) ||
    (typeof tx.hash === 'string' && (tx.hash as string)) ||
    '';
  const ledgerIndex = Number(msg.ledger_index ?? tx.ledger_index ?? 0) || 0;
  const closeTime = typeof msg.ledger_close_time === 'number' ? msg.ledger_close_time : undefined;
  const date = typeof tx.date === 'number' ? tx.date : closeTime;
  const time = date !== undefined ? date * 1000 + RIPPLE_EPOCH_MS : now;

  if (tx.TransactionType === 'Batch' && Array.isArray(tx.RawTransactions)) {
    const inners: RawTx[] = [];
    for (const r of tx.RawTransactions as unknown[]) {
      const inner = isObj(r) && isObj(r.RawTransaction) ? r.RawTransaction : isObj(r) ? r : undefined;
      if (inner && typeof inner.TransactionType === 'string' && typeof inner.Account === 'string') {
        inners.push(inner as RawTx);
      }
    }
    if (inners.length) {
      return {
        ledgerIndex,
        units: inners.map((inner, i) => ({
          id: hash + ':' + i,
          hash,
          ledgerIndex,
          time,
          tx: inner,
          meta,
          result,
          batchIndex: i,
          batchSize: inners.length,
        })),
      };
    }
  }

  return { ledgerIndex, units: [{ id: hash, hash, ledgerIndex, time, tx, meta, result }] };
}
