import { describe, expect, it } from 'vitest';
import { decodeCurrency } from './assets';
import { addressToAccountId } from './base58';
import { classify, createRwaMatcher } from './classify';
import type { RawTx, TxUnit } from './types';

const matcher = createRwaMatcher();
const RLUSD = 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De';
const TBILL = 'rTBLjLp1sWxCrMPjKruhaDrEB61wy4X36';
const unit = (tx: RawTx, meta?: Record<string, unknown>): TxUnit => ({ id: 'x', hash: 'x', ledgerIndex: 1, time: 0, tx, meta });
const cat = (tx: RawTx, meta?: Record<string, unknown>) => classify(unit(tx, meta), matcher).category;

describe('currency and address helpers', () => {
  it('decodes standard and hex currency codes', () => {
    expect(decodeCurrency('USD')).toBe('USD');
    expect(decodeCurrency('524C555344000000000000000000000000000000')).toBe('RLUSD');
    expect(decodeCurrency('5442494C4C000000000000000000000000000000')).toBe('TBILL');
  });

  it('decodes classic addresses to 20-byte account IDs', () => {
    expect(addressToAccountId(RLUSD)).toMatch(/^[0-9A-F]{40}$/);
    expect(addressToAccountId('rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh')).toBe('B5F762798A53D543A014CAF8B297CFF8F2F937E8');
    expect(addressToAccountId('not-an-address')).toBeUndefined();
  });
});

describe('classifier', () => {
  it('classifies native XRP payments as Direct', () => {
    expect(cat({ TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: '2500000' })).toBe('direct');
  });

  it('classifies issued-currency payments as Token', () => {
    expect(cat({ TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: { currency: 'USD', issuer: 'rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B', value: '3' } })).toBe('token');
    expect(cat({ TransactionType: 'TrustSet', Account: 'rA', LimitAmount: { currency: 'USD', issuer: 'rvYAfWj5gh67oV6fW32ZzP3Aw4Eubs59B', value: '3' } })).toBe('token');
  });

  it('uses delivered_amount for cross-currency payments', () => {
    const c = classify(
      unit(
        { TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: '100', SendMax: { currency: 'USD', issuer: 'rI', value: '1' } },
        { delivered_amount: { currency: '524C555344000000000000000000000000000000', issuer: RLUSD, value: '0.5' } },
      ),
      matcher,
    );
    expect(c.category).toBe('rwa');
    expect(c.amountText).toBe('0.5 RLUSD');
  });

  it('gives RWA priority over Escrow, DEX and Token', () => {
    const rlusd = (value: string) => ({ currency: '524C555344000000000000000000000000000000', issuer: RLUSD, value });
    expect(cat({ TransactionType: 'Payment', Account: 'rA', Destination: RLUSD, Amount: rlusd('10') })).toBe('rwa');
    expect(cat({ TransactionType: 'OfferCreate', Account: 'rA', TakerGets: rlusd('10'), TakerPays: '1000' })).toBe('rwa');
    expect(cat({ TransactionType: 'EscrowCreate', Account: 'rA', Destination: 'rB', Amount: { currency: 'TBILL', issuer: TBILL, value: '2' } })).toBe('rwa');
    expect(cat({ TransactionType: 'TrustSet', Account: 'rA', LimitAmount: { currency: 'OUSG', issuer: 'roUSG6gvxKGBcgGVXhPKHEgy4YyDfiSi3', value: '1' } })).toBe('rwa');
    expect(classify(unit({ TransactionType: 'Payment', Account: RLUSD, Destination: 'rB', Amount: '5' }), matcher).rwaName).toContain('RLUSD');
  });

  it('requires the currency to match when the registry entry names one', () => {
    expect(cat({ TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: { currency: 'USD', issuer: RLUSD, value: '1' } })).toBe('token');
  });

  it('matches MPTs issued by a registered issuer via the issuance ID', () => {
    const custom = createRwaMatcher({ entries: [{ name: 'Example MPT issuer', issuer: RLUSD }] });
    const id = '0000012A' + addressToAccountId(RLUSD);
    const c = classify(unit({ TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: { mpt_issuance_id: id, value: '7' } }), custom);
    expect(c.category).toBe('rwa');
    const other = classify(unit({ TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: { mpt_issuance_id: id, value: '7' } }), matcher);
    expect(other.category).toBe('token');
    expect(cat({ TransactionType: 'MPTokenAuthorize', Account: 'rA' })).toBe('token');
  });

  it('classifies escrow, DEX/AMM, NFT, direct and other types', () => {
    expect(cat({ TransactionType: 'EscrowCreate', Account: 'rA', Destination: 'rB', Amount: '100' })).toBe('escrow');
    expect(cat({ TransactionType: 'EscrowFinish', Account: 'rC', Owner: 'rA', OfferSequence: 1 })).toBe('escrow');
    expect(cat({ TransactionType: 'EscrowCancel', Account: 'rC', Owner: 'rA', OfferSequence: 1 })).toBe('escrow');
    expect(cat({ TransactionType: 'OfferCreate', Account: 'rA', TakerGets: '1', TakerPays: '2' })).toBe('dex');
    expect(cat({ TransactionType: 'AMMDeposit', Account: 'rA' })).toBe('dex');
    expect(cat({ TransactionType: 'NFTokenMint', Account: 'rA' })).toBe('nft');
    expect(cat({ TransactionType: 'CheckCash', Account: 'rA', Amount: '1' })).toBe('direct');
    expect(cat({ TransactionType: 'PaymentChannelCreate', Account: 'rA', Destination: 'rB', Amount: '1' })).toBe('direct');
    expect(cat({ TransactionType: 'AccountSet', Account: 'rA' })).toBe('other');
    expect(cat({ TransactionType: 'TicketCreate', Account: 'rA' })).toBe('other');
  });

  it('finds endpoints, including escrow finish owner', () => {
    const c = classify(unit({ TransactionType: 'EscrowFinish', Account: 'rC', Owner: 'rA', OfferSequence: 1 }), matcher);
    expect(c.from).toBe('rC');
    expect(c.to).toBe('rA');
    const p = classify(unit({ TransactionType: 'OfferCreate', Account: 'rA', TakerGets: '1', TakerPays: '2' }), matcher);
    expect(p.to).toBeUndefined();
  });
});
