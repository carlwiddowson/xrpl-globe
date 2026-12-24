import { locate, type Location } from './geo/locate';
import { classify, createRwaMatcher } from './xrpl/classify';
import type { Category, ClassifiedTx, TxUnit } from './xrpl/types';

export interface FeedItem extends ClassifiedTx {
  fromLoc: Location;
  toLoc?: Location;
  knownOnly: boolean;
}

const matcher = createRwaMatcher();
export const rwaEntries = matcher.entries;

export function toFeedItem(unit: TxUnit): FeedItem {
  const c = classify(unit, matcher);
  const fromLoc = locate(c.from);
  const toLoc = c.to ? locate(c.to) : undefined;
  // "Known" if either account is a known entity, or the transferred asset is issued by one
  // (e.g. an RLUSD payment between two ordinary wallets).
  const assetIssuerKnown = !!c.asset?.issuer && c.asset.kind === 'IOU' && locate(c.asset.issuer).kind === 'known';
  return {
    ...c,
    fromLoc,
    toLoc,
    knownOnly: fromLoc.kind === 'known' || toLoc?.kind === 'known' || assetIssuerKnown,
  };
}

export function shortAddress(a: string | undefined): string {
  if (!a) return '—';
  return a.length > 14 ? a.slice(0, 7) + '…' + a.slice(-5) : a;
}

export function shortHash(h: string): string {
  return h ? h.slice(0, 8) + '…' + h.slice(-6) : '—';
}

export const explorerTx = (hash: string) => 'https://livenet.xrpl.org/transactions/' + hash;
export const explorerAccount = (a: string) => 'https://livenet.xrpl.org/accounts/' + a;

export type Counts = Record<Category | 'all', number>;
export const emptyCounts = (): Counts => ({ all: 0, rwa: 0, token: 0, escrow: 0, direct: 0, dex: 0, nft: 0, other: 0 });
