export type Vec3 = [number, number, number];
export const DEG = Math.PI / 180;

/** Same convention as the reference: x = cos(lat) sin(lon), y = sin(lat), z = cos(lat) cos(lon). */
export function toVec(lat: number, lon: number): Vec3 {
  const a = lat * DEG;
  const b = lon * DEG;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function angleBetween(a: Vec3, b: Vec3): number {
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
}

export interface Basis {
  right: Vec3;
  up: Vec3;
  fwd: Vec3;
}

export function basisFrom(yawDeg: number, pitchDeg: number): Basis {
  const l = yawDeg * DEG;
  const s = pitchDeg * DEG;
  const r = Math.sin(l);
  const d = Math.cos(l);
  const b = Math.sin(s);
  const x = Math.cos(s);
  return { right: [d, 0, -r], up: [-b * r, x, -b * d], fwd: [x * r, b, x * d] };
}

/** Column-major mat3 for WebGL: [right, up, fwd]. */
export function basisMatrix(b: Basis): Float32Array {
  return new Float32Array([...b.right, ...b.up, ...b.fwd]);
}

export interface View {
  width: number;
  height: number;
  radius: number;
  x: number;
  y: number;
  scale: number;
}

export interface Projected {
  x: number;
  y: number;
  z: number;
}

export function project(e: Vec3, view: View, b: Basis): Projected {
  return {
    x: view.x + dot(e, b.right) * view.radius,
    y: view.y - dot(e, b.up) * view.radius,
    z: dot(e, b.fwd),
  };
}

export const ARC_LIFT = 0.235;
export const ARC_SEGMENTS = 96;

/** Great-circle points lifted above the sphere (max lift at midpoint). */
export function arcPoints(a: Vec3, c: Vec3, lift = ARC_LIFT, n = ARC_SEGMENTS): { raised: Vec3[]; ground: Vec3[]; angle: number } {
  const angle = angleBetween(a, c);
  const raised: Vec3[] = [];
  const ground: Vec3[] = [];
  const sinA = Math.sin(angle) || 1e-6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let p: Vec3;
    if (angle < 1e-4) {
      p = a;
    } else {
      const s1 = Math.sin((1 - t) * angle) / sinA;
      const s2 = Math.sin(t * angle) / sinA;
      p = [s1 * a[0] + s2 * c[0], s1 * a[1] + s2 * c[1], s1 * a[2] + s2 * c[2]];
    }
    ground.push([p[0], p[1], p[2]]);
    const s = 1 + lift * Math.sin(Math.PI * t) * Math.min(1, angle / 0.35);
    raised.push([p[0] * s, p[1] * s, p[2] * s]);
  }
  return { raised, ground, angle };
}

export function arcPointAt(a: Vec3, c: Vec3, t: number, lift = ARC_LIFT): Vec3 {
  const angle = angleBetween(a, c);
  if (angle < 1e-4) return a;
  const sinA = Math.sin(angle);
  const s1 = Math.sin((1 - t) * angle) / sinA;
  const s2 = Math.sin(t * angle) / sinA;
  const s = 1 + lift * Math.sin(Math.PI * t) * Math.min(1, angle / 0.35);
  return [(s1 * a[0] + s2 * c[0]) * s, (s1 * a[1] + s2 * c[1]) * s, (s1 * a[2] + s2 * c[2]) * s];
}

export const smoothstep = (e: number) => e * e * (3 - 2 * e);
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
