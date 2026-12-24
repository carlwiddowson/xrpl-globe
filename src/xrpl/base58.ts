const ALPHABET = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';

/** Decode an XRPL classic address (r...) to its 20-byte AccountID as uppercase hex. */
export function addressToAccountId(address: string): string | undefined {
  if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(address)) return undefined;
  let n = 0n;
  for (const ch of address) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return undefined;
    n = n * 58n + BigInt(v);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  hex = hex.padStart(50, '0'); // 1 version + 20 account + 4 checksum (leading zero bytes are dropped above)
  if (hex.length !== 50) return undefined;
  return hex.slice(2, 42).toUpperCase();
}
