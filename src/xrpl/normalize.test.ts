import { describe, expect, it } from 'vitest';
import { normalizeStreamMessage } from './normalize';

const payment = {
  TransactionType: 'Payment',
  Account: 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh',
  Destination: 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe',
  Amount: '1000000',
  hash: 'AAAA',
};

describe('normalizeStreamMessage', () => {
  it('reads API v1 messages (transaction)', () => {
    const n = normalizeStreamMessage({ type: 'transaction', validated: true, ledger_index: 10, transaction: payment, meta: { TransactionResult: 'tesSUCCESS' } });
    expect(n?.units).toHaveLength(1);
    expect(n?.units[0].tx.TransactionType).toBe('Payment');
    expect(n?.units[0].hash).toBe('AAAA');
    expect(n?.ledgerIndex).toBe(10);
  });

  it('reads API v2 messages (tx_json) and top-level hash', () => {
    const { hash: _h, ...tx } = payment;
    const n = normalizeStreamMessage({ type: 'transaction', validated: true, ledger_index: 11, hash: 'BBBB', tx_json: tx, meta: { TransactionResult: 'tesSUCCESS' } });
    expect(n?.units[0].hash).toBe('BBBB');
    expect(n?.units[0].tx.Account).toBe(payment.Account);
  });

  it('skips unvalidated, failed and non-transaction messages', () => {
    expect(normalizeStreamMessage({ type: 'transaction', validated: false, transaction: payment })).toBeNull();
    expect(normalizeStreamMessage({ type: 'transaction', validated: true, transaction: payment, meta: { TransactionResult: 'tecPATH_DRY' } })).toBeNull();
    expect(normalizeStreamMessage({ type: 'ledgerClosed', ledger_index: 1 })).toBeNull();
    expect(normalizeStreamMessage(null)).toBeNull();
  });

  it('unpacks Batch transactions into inner transactions', () => {
    const batch = {
      TransactionType: 'Batch',
      Account: 'rBatchAccountXXXXXXXXXXXXXXXXXXXXX',
      RawTransactions: [
        { RawTransaction: { TransactionType: 'Payment', Account: 'rA', Destination: 'rB', Amount: '5' } },
        { RawTransaction: { TransactionType: 'OfferCreate', Account: 'rC', TakerGets: '10', TakerPays: { currency: 'USD', issuer: 'rI', value: '1' } } },
        { RawTransaction: { TransactionType: 'TrustSet', Account: 'rD' } },
      ],
    };
    const n = normalizeStreamMessage({ type: 'transaction', validated: true, ledger_index: 12, hash: 'CCCC', tx_json: batch });
    expect(n?.units.map((u) => u.tx.TransactionType)).toEqual(['Payment', 'OfferCreate', 'TrustSet']);
    expect(n?.units.map((u) => u.id)).toEqual(['CCCC:0', 'CCCC:1', 'CCCC:2']);
    expect(n?.units.every((u) => u.hash === 'CCCC' && u.batchSize === 3)).toBe(true);
  });

  it('converts ledger close time from the Ripple epoch', () => {
    const n = normalizeStreamMessage({ type: 'transaction', validated: true, ledger_close_time: 0, transaction: payment });
    expect(n?.units[0].time).toBe(946684800_000);
  });
});
