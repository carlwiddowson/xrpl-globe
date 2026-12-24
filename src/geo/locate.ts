import knownJson from '../data/known-entities.json';
import { HUBS } from './hubs';

export interface KnownEntity {
  address: string;
  name: string;
  city: string;
  code: string;
  lat: number;
  lon: number;
}

export interface Location {
  lat: number;
  lon: number;
  city: string;
  code: string;
  kind: 'known' | 'hub';
  /** Entity name for known entities. */
  name?: string;
}

export const KNOWN_ENTITIES: KnownEntity[] = (knownJson as { entities: KnownEntity[] }).entities;
const knownByAddress = new Map(KNOWN_ENTITIES.map((e) => [e.address, e]));

/** FNV-1a 32-bit hash. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const TOTAL_WEIGHT = HUBS.reduce((a, h) => a + h.weight, 0);

/** Deterministically map an address to a location. */
export function locate(address: string): Location {
  const known = knownByAddress.get(address);
  if (known) {
    return { lat: known.lat, lon: known.lon, city: known.city, code: known.code, kind: 'known', name: known.name };
  }
  const h = hashString(address);
  let pick = h % TOTAL_WEIGHT;
  let hub = HUBS[0];
  for (const candidate of HUBS) {
    if (pick < candidate.weight) {
      hub = candidate;
      break;
    }
    pick -= candidate.weight;
  }
  // Small deterministic jitter so markers for different addresses do not stack exactly.
  const h2 = hashString(address + '#jitter');
  const jLat = ((h2 & 0xffff) / 0xffff - 0.5) * 3;
  const jLon = (((h2 >>> 16) & 0xffff) / 0xffff - 0.5) * 3;
  return { lat: hub.lat + jLat, lon: hub.lon + jLon, city: hub.city, code: hub.code, kind: 'hub' };
}

export function locationLabel(loc: Location): string {
  return loc.kind === 'known' ? 'Known entity' : 'Approximate hub';
}
