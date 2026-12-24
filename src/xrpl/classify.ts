import registryJson from '../data/rwa-registry.json';
import { addressToAccountId } from './base58';
import { amountValue, assetOf, decodeCurrency, formatAmount } from './assets';
import type { AssetRef, Category, ClassifiedTx, RawTx, TxUnit } from './types';

export interface RwaEntry {
  name: string;
  kind?: string;
  issuer?: string;
  currency?: string;
  mptIssuanceId?: string;
  source?: string;
}

export interface RwaRegistry {
  entries: RwaEntry[];
  /** Extra accounts (e.g. issuer operational wallets) whose transactions count as RWA. */
  accounts?: string[];
}

export interface RwaMatcher {
  entries: RwaEntry[];
  matchAsset(asset: AssetRef | undefined): RwaEntry | undefined;
  matchAccount(account: string | undefined): RwaEntry | undefined;
}

const normCurrency = (c: string | undefined) => (c ? decodeCurrency(c).toUpperCase() : undefined);

export function createRwaMatcher(registry: RwaRegistry = registryJson as RwaRegistry): RwaMatcher {
  const byIssuerCurrency = new Map<string, RwaEntry>();
  const byIssuer = new Map<string, RwaEntry>();
  const byIssuerAccountId = new Map<string, RwaEntry>();
  const byMpt = new Map<string, RwaEntry>();
  const accounts = new Map<string, RwaEntry>();

  for (const e of registry.entries) {
    if (e.mptIssuanceId) byMpt.set(e.mptIssuanceId.toUpperCase(), e);
    if (!e.issuer) continue;
    if (e.currency) byIssuerCurrency.set(e.issuer + '|' + normCurrency(e.currency), e);
    else byIssuer.set(e.issuer, e);
    const id = addressToAccountId(e.issuer);
    if (id && !e.currency) byIssuerAccountId.set(id, e);
    if (id && e.mptIssuanceId === undefined && e.currency === undefined) byIssuerAccountId.set(id, e);
  }
  for (const a of registry.accounts ?? []) accounts.set(a, { name: a });

  return {
    entries: registry.entries,
    matchAsset(asset) {
      if (!asset) return undefined;
      if (asset.kind === 'MPT' && asset.mptId) {
        const direct = byMpt.get(asset.mptId);
        if (direct) return direct;
        if (asset.issuer && byIssuerAccountId.has(asset.issuer)) return byIssuerAccountId.get(asset.issuer);
        // MPT issued by an issuer that is registered without a currency (whole-issuer entry).
        for (const e of registry.entries) {
          if (!e.currency && e.issuer && addressToAccountId(e.issuer) === asset.issuer) return e;
        }
        return undefined;
      }
      if (asset.kind === 'IOU' && asset.issuer) {
        return (
          byIssuerCurrency.get(asset.issuer + '|' + asset.currency.toUpperCase()) ?? byIssuer.get(asset.issuer)
        );
      }
      return undefined;
    },
    matchAccount(account) {
      if (!account) return undefined;
      return accounts.get(account) ?? byIssuer.get(account) ?? findIssuer(registry.entries, account);
    },
  };
}

function findIssuer(entries: RwaEntry[], account: string): RwaEntry | undefined {
  return entries.find((e) => e.issuer === account);
}

const ESCROW = new Set(['EscrowCreate', 'EscrowFinish', 'EscrowCancel']);
const DEX = new Set([
  'OfferCreate',
  'OfferCancel',
  'AMMCreate',
  'AMMDeposit',
  'AMMWithdraw',
  'AMMVote',
  'AMMBid',
  'AMMDelete',
  'AMMClawback',
]);
const TOKEN_TYPES = new Set([
  'TrustSet',
  'Clawback',
  'MPTokenIssuanceCreate',
  'MPTokenIssuanceDestroy',
  'MPTokenIssuanceSet',
  'MPTokenAuthorize',
]);
const DIRECT = new Set([
  'CheckCreate',
  'CheckCash',
  'CheckCancel',
  'PaymentChannelCreate',
  'PaymentChannelFund',
  'PaymentChannelClaim',
]);

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Collect every asset referenced by a transaction (amounts, trust limits, AMM assets...). */
export function referencedAssets(tx: RawTx): AssetRef[] {
  const out: AssetRef[] = [];
  const push = (v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      // Trustline limits nest the amount under e.g. LimitAmount.
      if (o.LimitAmount) push(o.LimitAmount);
      const a = assetOf(v);
      if (a) out.push(a);
    } else if (typeof v === 'string') {
      const a = assetOf(v);
      if (a) out.push(a);
    }
  };
  for (const key of ['Amount', 'DeliverMax', 'SendMax', 'TakerPays', 'TakerGets', 'Asset', 'Asset2', 'LimitAmount']) {
    push(tx[key]);
  }
  if (typeof tx.MPTokenIssuanceID === 'string') {
    out.push(assetOf({ mpt_issuance_id: tx.MPTokenIssuanceID, value: '0' })!);
  }
  return out;
}

/** Assets referenced by a unit, including the delivered amount from metadata. */
export function unitAssets(unit: TxUnit): AssetRef[] {
  const out = referencedAssets(unit.tx);
  const delivered = unit.meta?.delivered_amount ?? unit.meta?.DeliveredAmount;
  if (delivered !== undefined && delivered !== 'unavailable') {
    const a = assetOf(delivered);
    if (a) out.push(a);
  }
  return out;
}

function isIssued(a: AssetRef | undefined): boolean {
  return !!a && a.kind !== 'XRP';
}

function paymentAmount(unit: TxUnit): unknown {
  const delivered = unit.meta?.delivered_amount ?? unit.meta?.DeliveredAmount;
  if (delivered !== undefined && delivered !== 'unavailable') return delivered;
  return unit.tx.Amount ?? unit.tx.DeliverMax;
}

/** Primary amount of a unit, used for display and arc height. */
export function primaryAmount(unit: TxUnit): unknown {
  const tx = unit.tx;
  switch (tx.TransactionType) {
    case 'Payment':
      return paymentAmount(unit);
    case 'OfferCreate':
      return tx.TakerGets;
    case 'EscrowCreate':
    case 'PaymentChannelCreate':
    case 'PaymentChannelFund':
    case 'CheckCreate':
      return tx.Amount;
    case 'CheckCash':
      return tx.Amount ?? tx.DeliverMin;
    case 'AMMDeposit':
    case 'AMMWithdraw':
      return tx.Amount ?? tx.Amount2;
    case 'TrustSet':
      return tx.LimitAmount;
    default:
      return tx.Amount;
  }
}

export function endpoints(tx: RawTx): { from: string; to?: string } {
  const from = tx.Account;
  let to: string | undefined;
  switch (tx.TransactionType) {
    case 'EscrowFinish':
    case 'EscrowCancel':
      to = str(tx.Owner);
      break;
    case 'NFTokenAcceptOffer':
      to = undefined;
      break;
    default:
      to = str(tx.Destination);
  }
  if (to === from) to = undefined;
  return { from, to };
}

/** Classify one normalized transaction unit. First match wins; RWA has priority. */
export function classify(unit: TxUnit, matcher: RwaMatcher): ClassifiedTx {
  const tx = unit.tx;
  const type = tx.TransactionType;
  const assets = unitAssets(unit);
  const amount = primaryAmount(unit);
  const { from, to } = endpoints(tx);

  let rwa: RwaEntry | undefined;
  for (const a of assets) {
    rwa = matcher.matchAsset(a);
    if (rwa) break;
  }
  if (!rwa) {
    rwa =
      matcher.matchAccount(tx.Account) ??
      matcher.matchAccount(str(tx.Destination)) ??
      matcher.matchAccount(str(tx.Owner)) ??
      matcher.matchAccount(str(tx.Issuer));
  }
  if (!rwa && typeof tx.MPTokenIssuanceID === 'string') {
    rwa = matcher.matchAsset(assetOf({ mpt_issuance_id: tx.MPTokenIssuanceID, value: '0' }));
  }

  let category: Category;
  if (rwa && type !== 'Batch') category = 'rwa';
  else if (ESCROW.has(type)) category = 'escrow';
  else if (DEX.has(type)) category = 'dex';
  else if (type.startsWith('NFToken')) category = 'nft';
  else if (TOKEN_TYPES.has(type)) category = 'token';
  else if (type === 'Payment') category = assets.some(isIssued) ? 'token' : 'direct';
  else if (DIRECT.has(type)) category = 'direct';
  else category = 'other';

  const asset = assetOf(amount);
  const value = amountValue(amount);
  const magnitude = asset?.kind === 'XRP' || !asset ? value : value; // log-scaled later by renderer
  return {
    unit,
    category,
    amountText: amount !== undefined ? formatAmount(amount) : '',
    magnitude,
    asset,
    from,
    to,
    rwaName: rwa?.name,
  };
}
