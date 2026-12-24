import type { Amount, AssetRef } from './types';

/** Decode a 3-char or 40-hex XRPL currency code to a readable symbol. */
export function decodeCurrency(code: string): string {
  if (!code) return '?';
  if (code.length !== 40) return code;
  if (/^0{24}/.test(code)) {
    // Standard currency code stored in bytes 12..14.
    const std = code.slice(24, 30);
    const text = hexToAscii(std);
    if (/^[\x21-\x7e]{3}$/.test(text)) return text;
  }
  const text = hexToAscii(code).replace(/\0+$/, '');
  if (text && /^[\x21-\x7e]+$/.test(text)) return text;
  return code.slice(0, 6) + '…';
}

function hexToAscii(hex: string): string {
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
  return out;
}

export function assetOf(amount: unknown): AssetRef | undefined {
  if (amount == null) return undefined;
  if (typeof amount === 'string') return { kind: 'XRP', currency: 'XRP' };
  if (typeof amount !== 'object') return undefined;
  const a = amount as Record<string, unknown>;
  if (typeof a.mpt_issuance_id === 'string') {
    const id = a.mpt_issuance_id.toUpperCase();
    return { kind: 'MPT', currency: 'MPT', mptId: id, issuer: mptIssuerAccountId(id) };
  }
  if (typeof a.currency === 'string') {
    if (a.currency === 'XRP' && !a.issuer) return { kind: 'XRP', currency: 'XRP' };
    return { kind: 'IOU', currency: decodeCurrency(a.currency), issuer: typeof a.issuer === 'string' ? a.issuer : undefined };
  }
  return undefined;
}

/**
 * An MPTokenIssuanceID is 24 bytes: a 4-byte sequence followed by the 20-byte
 * AccountID of the issuer. Returns the AccountID hex (uppercase), which callers
 * can compare after converting registry issuer addresses to AccountIDs.
 */
export function mptIssuerAccountId(mptId: string): string | undefined {
  if (!/^[0-9A-Fa-f]{48}$/.test(mptId)) return undefined;
  return mptId.slice(8).toUpperCase();
}

export function amountValue(amount: unknown): number {
  if (typeof amount === 'string') return Number(amount) / 1_000_000;
  if (amount && typeof amount === 'object') {
    const v = Number((amount as { value?: string }).value);
    return Number.isFinite(v) ? v : 0;
  }
  return 0;
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  if (abs < 0.000001) return n.toExponential(2);
  if (abs < 0.01) return n.toLocaleString('en-US', { maximumFractionDigits: 6 });
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 2 : 4;
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export function formatAmount(amount: Amount | unknown): string {
  const asset = assetOf(amount);
  if (!asset) return '';
  const v = amountValue(amount);
  if (asset.kind === 'MPT') return `${formatNumber(v)} MPT ${asset.mptId?.slice(0, 8) ?? ''}`.trim();
  return `${formatNumber(v)} ${asset.currency}`;
}
