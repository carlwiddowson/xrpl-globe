export type Category = 'rwa' | 'token' | 'escrow' | 'direct' | 'dex' | 'nft' | 'other';

export const CATEGORIES: Category[] = ['rwa', 'token', 'escrow', 'direct', 'dex', 'nft', 'other'];

export const CATEGORY_LABELS: Record<Category, string> = {
  rwa: 'RWA',
  token: 'Token',
  escrow: 'Escrow',
  direct: 'Direct',
  dex: 'DEX / AMM',
  nft: 'NFT',
  other: 'Other',
};

/** Filter pills shown in the UI. "all" includes Other. */
export type Filter = 'all' | Exclude<Category, 'other'>;
export const FILTERS: Filter[] = ['all', 'rwa', 'token', 'escrow', 'direct', 'dex', 'nft'];

export type Amount =
  | string
  | { currency: string; issuer: string; value: string }
  | { mpt_issuance_id: string; value: string };

/** A raw XRPL transaction object (fields vary by type). */
export interface RawTx {
  TransactionType: string;
  Account: string;
  [key: string]: unknown;
}

/** One classifiable transaction. Batch inners share the outer hash and ledger. */
export interface TxUnit {
  id: string;
  hash: string;
  ledgerIndex: number;
  /** Unix ms (ledger close time, or arrival time). */
  time: number;
  tx: RawTx;
  meta?: Record<string, unknown>;
  result?: string;
  /** Present when this unit came from inside a Batch. */
  batchIndex?: number;
  batchSize?: number;
}

export interface AssetRef {
  kind: 'XRP' | 'IOU' | 'MPT';
  currency: string;
  issuer?: string;
  mptId?: string;
}

export interface ClassifiedTx {
  unit: TxUnit;
  category: Category;
  /** Human readable amount, e.g. "12.5 XRP" or "1,000 RLUSD". */
  amountText: string;
  /** Approximate XRP-equivalent magnitude used for arc height (log scaled). */
  magnitude: number;
  asset?: AssetRef;
  from: string;
  to?: string;
  /** Name of the matched RWA registry entry, if any. */
  rwaName?: string;
}
