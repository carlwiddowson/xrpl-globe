import { describe, expect, it } from 'vitest';
import { HUBS } from './hubs';
import { KNOWN_ENTITIES, hashString, locate } from './locate';

describe('locate', () => {
  it('has about 30 hubs', () => {
    expect(HUBS.length).toBe(30);
    expect(new Set(HUBS.map((h) => h.code)).size).toBe(30);
  });

  it('maps known entities to their real city', () => {
    const ripple = locate('rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De');
    expect(ripple.kind).toBe('known');
    expect(ripple.city).toBe('San Francisco');
    const tbill = locate('rTBLjLp1sWxCrMPjKruhaDrEB61wy4X36');
    expect(tbill).toMatchObject({ kind: 'known', city: 'Singapore' });
    expect(KNOWN_ENTITIES.length).toBeGreaterThanOrEqual(4);
  });

  it('is deterministic for unknown addresses', () => {
    const a = locate('rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe');
    const b = locate('rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe');
    expect(a).toEqual(b);
    expect(a.kind).toBe('hub');
    expect(HUBS.some((h) => h.code === a.code)).toBe(true);
  });

  it('spreads unknown addresses across many hubs', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 2000; i++) codes.add(locate('rTest' + i + 'xxxxxxxxxxxxxxxxxxxx').code);
    expect(codes.size).toBeGreaterThan(20);
  });

  it('hashes stably', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});
