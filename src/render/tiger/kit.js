// ===========================================================================
//  GEOMETRY KIT
//
//  Everything on the Tiger is built from the handful of operations in here, and
//  they exist because three.js primitives cannot make an armoured vehicle:
//
//    plate()   a flame-cut plate: any outline, with holes, real thickness, and
//              a bevel on every edge
//    box()     a bevelled block
//    lathe()   a turned part, with its sharp corners broken automatically
//    tube()    a pipe or cable along a path
//    weld()    a bead laid along a joint
//    bolt()    a hex head, a rivet or a slotted screw
//
//  Two ideas carry most of the look.
//
//  WEIGHTED NORMALS. A bevel strip does not get its own flat normal; each side
//  of it takes the normal of the face it meets. Faces stay dead flat, and the
//  edge between them rolls the light round like a real broken arris.
//
//  SURFACE DATA PER VERTEX. A `Mesher` accumulates one merged mesh in which each
//  vertex carries what it is made of and how it has been used:
//
//    color   base albedo (for painted steel, a tint on the paint)
//    surf    roughness, metalness, paint, cast
//    aux     edge wear, ambient occlusion, camouflage, grime
//
//  so a whole hull — paint, bare steel, rubber, timber — is a single draw call
//  with a single material, and the shader can put chipped paint on the edges
//  because it knows where the edges are.
// ===========================================================================

import * as THREE from 'three';

const { ShapeUtils, Vector2, Matrix4, Vector3 } = THREE;

export const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
//  Small vector helpers on plain arrays
// ---------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, add, mul, dot, cross, len, norm };

/** Deterministic 0..1 noise from three numbers. */
export function hash3(x, y, z) {
  let h = Math.imul(Math.round(x * 1000) | 0, 374761393)
    ^ Math.imul(Math.round(y * 1000) | 0, 668265263)
    ^ Math.imul(Math.round(z * 1000) | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function lattice(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Smooth 3D value noise, 0..1. */
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(
    L(L(lattice(xi, yi, zi), lattice(xi + 1, yi, zi), u),
      L(lattice(xi, yi + 1, zi), lattice(xi + 1, yi + 1, zi), u), v),
    L(L(lattice(xi, yi, zi + 1), lattice(xi + 1, yi, zi + 1), u),
      L(lattice(xi, yi + 1, zi + 1), lattice(xi + 1, yi + 1, zi + 1), u), v), w);
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------
//  2D outlines
// ---------------------------------------------------------------------------

/** Signed area; positive is counter-clockwise. */
function area2(p) {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const q = p[(i + 1) % n];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
}

/** Push every vertex of a closed loop to its left by `d`, along the mitre. */
function offsetLoop(p, d) {
  const n = p.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n];
    let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1];
    const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
    e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
    const n1x = -e1y, n1y = e1x, n2x = -e2y, n2y = e2x;
    const k = Math.max(0.25, 1 + n1x * n2x + n1y * n2y);
    out[i] = [b[0] + ((n1x + n2x) / k) * d, b[1] + ((n1y + n2y) / k) * d];
  }
  return out;
}

/** Least distance between any two loops of a plate: how thin its web gets. */
function webWidth(loops) {
  let best = Infinity;
  for (let a = 0; a < loops.length; a++) for (let b = 0; b < loops.length; b++) {
    if (a === b) continue;
    for (const p of loops[a]) for (let i = 0, n = loops[b].length; i < n; i++) {
      const q = loops[b][i], r = loops[b][(i + 1) % n];
      const dx = r[0] - q[0], dy = r[1] - q[1], l = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / l));
      const e = Math.hypot(p[0] - q[0] - dx * t, p[1] - q[1] - dy * t);
      if (e < best) best = e;
    }
  }
  return best;
}

/**
 * The widest offset, up to `d`, that turns none of the loops' edges round and
 * does not let two loops cross. Crossed loops triangulate as a filled hole.
 */
function safeOffset(loops, d, web = Infinity) {
  d = Math.min(d, web * 0.42);
  for (let k = 0; k < 6 && d > 0; k++) {
    const ok = loops.every((l) => {
      const o = offsetLoop(l, d), n = l.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if ((l[j][0] - l[i][0]) * (o[j][0] - o[i][0]) + (l[j][1] - l[i][1]) * (o[j][1] - o[i][1]) <= 0) return false;
      }
      return area2(o) * area2(l) > 0 && Math.abs(area2(o)) > 1e-7;
    });
    if (ok) return d;
    d *= 0.55;
  }
  return 0;
}

/** Break long edges of a loop so ambient occlusion has vertices to live on. */
function subdivideLoop(p, maxLen) {
  if (!maxLen) return p;
  const out = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    out.push(a);
    const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxLen);
    for (let j = 1; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
  }
  return out;
}

/** Points on an arc, inclusive of both ends. Angles in radians. */
export function arc2(cx, cy, r, a0, a1, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

export const circle2 = (cx, cy, r, n) => arc2(cx, cy, r, 0, Math.PI * 2 * (1 - 1 / n), n - 1);

/** A rectangle with rounded corners, counter-clockwise. */
export function roundRect(cx, cy, w, h, r, n = 4) {
  const x = w / 2 - r, y = h / 2 - r, q = Math.PI / 2;
  return [
    ...arc2(cx + x, cy + y, r, 0, q, n),
    ...arc2(cx - x, cy + y, r, q, 2 * q, n),
    ...arc2(cx - x, cy - y, r, 2 * q, 3 * q, n),
    ...arc2(cx + x, cy - y, r, 3 * q, 4 * q, n),
  ];
}

export const rect2 = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---------------------------------------------------------------------------
//  Materials. Colours are linear albedo.
// ---------------------------------------------------------------------------
const hex = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mat = (color, rough, metal, paint = 0, cast = 0, wear = 1) => (
  { color, rough, metal, paint, cast, wear });

export const MAT = {
  paint: mat([1, 1, 1], 0.72, 0.0, 1, 0),
  paintCast: mat([0.97, 0.97, 0.97], 0.76, 0.0, 1, 1),
  weld: mat([0.86, 0.85, 0.82], 0.70, 0.0, 1, 1, 0.5),
  paintDark: mat([0.62, 0.60, 0.56], 0.80, 0.0, 1, 0.3),
  steel: mat(hex(0x5e5a55), 0.46, 0.75, 0, 0.3),
  trackSteel: mat(hex(0x4c423a), 0.62, 0.55, 0, 1),
  trackBright: mat(hex(0x8d857b), 0.34, 0.85, 0, 0.3),
  iron: mat(hex(0x34302d), 0.68, 0.45, 0, 0.8),
  gunSteel: mat(hex(0x2b2a2a), 0.40, 0.70, 0, 0),
  rubber: mat(hex(0x2c2a28), 0.93, 0.0, 0, 0.5),
  wood: mat(hex(0x8a6239), 0.80, 0.0, 0, 0.2),
  cable: mat(hex(0x46413b), 0.55, 0.60, 0, 0.6),
  soot: mat(hex(0x17130f), 0.95, 0.0, 0, 0.4),
  void: mat(hex(0x050505), 1.0, 0.0, 0, 0, 0),
  rust: mat(hex(0x5a3522), 0.90, 0.1, 0, 1),
  canvas: mat(hex(0x6d6549), 0.95, 0.0, 0, 0.4),
  glass: mat(hex(0x0c1512), 0.08, 0.0, 0, 0),
};

// ---------------------------------------------------------------------------
//  The mesher
// ---------------------------------------------------------------------------
export class Mesher {
  /**
   * @param {object} [o]
   * @param {number} [o.detail]  0 full, 1 reduced, 2 silhouette only
   * @param {number} [o.maxEdge] longest edge left on a large plate, metres
   */
  constructor({ detail = 0, maxEdge = 0.16 } = {}) {
    this.detail = detail;
    this.maxEdge = detail === 0 ? maxEdge : 0;
    this.coarse = false;               // skip the extra rings that keep wear off open faces
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.srf = []; this.edg = [];
    this.m = new Matrix4();
    this.stack = [];
    this.flip = false;
    this.mat = MAT.paint;
    this.uvo = [0, 0];
    this.smoothAngle = Math.cos(40 * DEG);
  }

  /** Run `fn` with a transform applied on top of the current one. */
  at(o, fn) {
    this.stack.push([this.m, this.flip]);
    const t = o.isMatrix4 ? o : xf(o);
    this.m = new Matrix4().multiplyMatrices(this.m, t);
    this.flip = this.m.determinant() < 0;
    fn(this);
    [this.m, this.flip] = this.stack.pop();
    return this;
  }

  /** Run `fn` twice: as authored, and mirrored left to right. */
  both(fn) {
    fn(this, 1);
    return this.at(new Matrix4().makeScale(-1, 1, 1), () => fn(this, -1));
  }

  use(m, fn) {
    const old = this.mat;
    this.mat = m;
    if (!fn) return this;
    fn(this);
    this.mat = old;
    return this;
  }

  segs(full, min = 6) {
    return this.detail === 0 ? full
      : this.detail === 1 ? Math.max(min, Math.round(full * 0.5))
        : Math.max(min, Math.round(full * 0.3));
  }

  // -- emission ------------------------------------------------------------

  tri(a, b, c, na, nb, nc, ea = 0, eb = 0, ec = 0) {
    const e = this.m.elements;
    const P = (p) => [
      e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12],
      e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13],
      e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]];
    const N = (n) => norm([
      e[0] * n[0] + e[4] * n[1] + e[8] * n[2],
      e[1] * n[0] + e[5] * n[1] + e[9] * n[2],
      e[2] * n[0] + e[6] * n[1] + e[10] * n[2]]);
    let A = P(a), B = P(b), C = P(c), NA = N(na), NB = N(nb), NC = N(nc);
    if (this.flip) { [B, C] = [C, B]; [NB, NC] = [NC, NB]; [eb, ec] = [ec, eb]; }
    const fn = cross(sub(B, A), sub(C, A));
    if (dot(fn, fn) < 1e-16) return;                     // degenerate sliver
    // Box-projected texture coordinates, in metres, from the true face normal.
    // v always runs up the vehicle on anything upright, so streaks run down it.
    const ax = Math.abs(fn[0]), ay = Math.abs(fn[1]), az = Math.abs(fn[2]);
    const [ou, ov] = this.uvo;
    const UV = ay > ax && ay > az ? (p) => [p[0] + ou, p[2] + ov + (fn[1] > 0 ? 0 : 5.3)]
      : ax > az ? (p) => [p[2] + ou + (fn[0] > 0 ? 2.7 : 9.1), p[1] + ov]
        : (p) => [p[0] + ou + (fn[2] > 0 ? 4.3 : 7.7), p[1] + ov];
    const { color, rough, metal, paint, cast, wear } = this.mat;
    for (const [p, n, ed] of [[A, NA, ea], [B, NB, eb], [C, NC, ec]]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(n[0], n[1], n[2]);
      const q = UV(p);
      this.uv.push(q[0], q[1]);
      this.col.push(color[0], color[1], color[2]);
      this.srf.push(rough, metal, paint, cast);
      this.edg.push(ed * wear);
    }
  }

  quad(a, b, c, d, na, nb, nc, nd, ea = 0, eb = 0, ec = 0, ed = 0) {
    this.tri(a, b, c, na, nb, nc, ea, eb, ec);
    this.tri(a, c, d, na, nc, nd, ea, ec, ed);
  }

  /** A single flat triangle or quad with a computed normal. */
  flat(...p) {
    const n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
    if (p.length === 3) this.tri(...p, n, n, n);
    else this.quad(...p, n, n, n, n);
    return this;
  }

  /** Split a triangle until no edge exceeds the limit. Conforming by construction. */
  _refine(a, b, c, n, ea, eb, ec, lim) {
    const ab = len(sub(a, b)), bc = len(sub(b, c)), ca = len(sub(c, a));
    const m = Math.max(ab, bc, ca);
    if (m <= lim) { this.tri(a, b, c, n, n, n, ea, eb, ec); return; }
    const mid = (p, q) => mul(add(p, q), 0.5);
    if (m === ab) {
      const x = mid(a, b), e = (ea + eb) / 2 * 0.5;
      this._refine(a, x, c, n, ea, e, ec, lim); this._refine(x, b, c, n, e, eb, ec, lim);
    } else if (m === bc) {
      const x = mid(b, c), e = (eb + ec) / 2 * 0.5;
      this._refine(a, b, x, n, ea, eb, e, lim); this._refine(a, x, c, n, ea, e, ec, lim);
    } else {
      const x = mid(c, a), e = (ec + ea) / 2 * 0.5;
      this._refine(a, b, x, n, ea, eb, e, lim); this._refine(x, b, c, n, e, eb, ec, lim);
    }
  }

  // -- plates --------------------------------------------------------------

  /**
   * A flame-cut plate. The outline lies in the local XY plane and the plate is
   * extruded along +Z from 0 to `t`; +Z is its outer face.
   *
   * @param {number[][]} outline
   * @param {number} t                thickness
   * @param {object} [o]
   * @param {number[][][]} [o.holes]
   * @param {number} [o.ch]           bevel width
   * @param {boolean} [o.back]        build the inner face
   * @param {boolean} [o.sides]
   * @param {(x:number,y:number)=>number} [o.lift]  displace the outer face, for
   *                                  shallow castings and dished sheet
   * @param {boolean} [o.liftAll]     ...and the inner face with it
   */
  plate(outline, t, o = {}) {
    const { holes = [], back = true, sides = true, lift = null, liftAll = false } = o;
    let ch = this.detail === 2 || (this.detail === 1 && this.coarse) ? 0 : (o.ch ?? Math.min(0.006, t * 0.25));
    const band = this.detail === 0 ? (o.band ?? 0.018) : 0;
    const maxE = o.maxEdge ?? this.maxEdge;

    let loops = [outline, ...holes].map((l, i) => {
      const ccw = area2(l) > 0;
      let q = (i === 0) === ccw ? l : l.slice().reverse();
      if (maxE) q = subdivideLoop(q, maxE);
      return q;
    });
    if (this.detail === 2) loops = loops.slice(0, 1);

    const web = loops.length > 1 ? webWidth(loops) : Infinity;
    ch = safeOffset(loops, ch, web);
    const bw = band > 0 ? Math.max(0, safeOffset(loops, ch + band, web) - ch) : 0;

    const Z = (p, z) => [p[0], p[1], z + (lift && (liftAll || z > t * 0.5) ? lift(p[0], p[1]) : 0)];

    // Side normals, smoothed only where the outline is a curve.
    const sideN = loops.map((l) => {
      const n = l.length, fn = [];
      for (let i = 0; i < n; i++) {
        const a = l[i], b = l[(i + 1) % n];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        fn.push([(b[1] - a[1]) / d, -(b[0] - a[0]) / d, 0]);
      }
      return l.map((_, i) => {
        const p = fn[(i + n - 1) % n], q = fn[i];
        const s = dot(p, q) > this.smoothAngle;
        const av = norm(add(p, q));
        return { in: s ? av : p, out: s ? av : q };     // for the edge before / after
      });
    });

    const face = (z, dir) => {
      const nz = [0, 0, dir];
      const L1 = loops.map((l) => offsetLoop(l, ch));
      const useBand = bw > 0.002 && loops.every((l) => Math.abs(area2(l)) > 0.004);
      const L2 = useBand ? loops.map((l) => offsetLoop(l, ch + bw)) : L1;
      const contour = L2[0].map((p) => new Vector2(p[0], p[1]));
      const hs = L2.slice(1).map((l) => l.map((p) => new Vector2(p[0], p[1])));
      const all = L2.flat();
      const tris = ShapeUtils.triangulateShape(contour, hs);
      for (const [i, j, k] of tris) {
        const a = Z(all[i], z), b = Z(all[j], z), c = Z(all[k], z);
        const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
        const tr = (ccw === dir > 0) ? [a, b, c] : [a, c, b];
        const e0 = useBand ? 0 : 0.25;
        if (maxE) this._refine(...tr, nz, e0, e0, e0, maxE * 1.7);
        else this.tri(...tr, nz, nz, nz, e0, e0, e0);
      }
      loops.forEach((l, li) => {
        const n = l.length;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          if (useBand) {
            const a = Z(L1[li][i], z), b = Z(L1[li][j], z), c = Z(L2[li][j], z), d = Z(L2[li][i], z);
            if (dir > 0) this.quad(a, b, c, d, nz, nz, nz, nz, 0.9, 0.9, 0, 0);
            else this.quad(b, a, d, c, nz, nz, nz, nz, 0.9, 0.9, 0, 0);
          }
          if (ch > 0) {
            const zs = z - dir * ch;
            const a = Z(l[i], zs), b = Z(l[j], zs), c = Z(L1[li][j], z), d = Z(L1[li][i], z);
            const na = sideN[li][i].out, nb = sideN[li][j].in;
            if (dir > 0) this.quad(a, b, c, d, na, nb, nz, nz, 1, 1, 1, 1);
            else this.quad(b, a, d, c, nb, na, nz, nz, 1, 1, 1, 1);
          }
        }
      });
    };
    face(t, 1);
    if (back) face(0, -1);
    if (sides) {
      const z0 = back ? ch : 0, z1 = t - ch;
      const rows = this._wall(z0, z1, back ? 0.7 : 0.25, 0.7);
      loops.forEach((l, li) => {
        const n = l.length;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          const na = sideN[li][i].out, nb = sideN[li][j].in;
          for (const [za, zb, ea, eb] of rows) {
            this.quad(Z(l[i], za), Z(l[j], za), Z(l[j], zb), Z(l[i], zb), na, nb, nb, na, ea, ea, eb, eb);
          }
        }
      });
    }
    return this;
  }

  /**
   * Rows for a wall between two worn edges: [from, to, edgeFrom, edgeTo]. A tall
   * wall needs unworn vertices inside it, or the wear at its two rims
   * interpolates right across and the whole face comes out chipped.
   */
  _wall(z0, z1, e0, e1) {
    const h = z1 - z0;
    if (this.detail > 0 || this.coarse || h < 0.055) return [[z0, z1, e0, e1]];
    const b = Math.min(0.013, h * 0.25), zs = [z0, z0 + b];
    const n = this.maxEdge ? Math.max(1, Math.round((h - 2 * b) / (this.maxEdge * 1.2))) : 1;
    for (let i = 1; i <= n; i++) zs.push(z0 + b + (h - 2 * b) * i / n);
    zs.push(z1);
    return zs.slice(1).map((z, i) => [zs[i], z, i === 0 ? e0 : 0, i === zs.length - 2 ? e1 : 0]);
  }

  // -- blocks --------------------------------------------------------------

  /** A bevelled block centred on the local origin. */
  box(w, h, d, o = {}) {
    const x = w / 2, y = h / 2, z = d / 2;
    const lo = Math.min(w, h, d);
    const c = this.detail === 2 || (this.detail === 1 && this.coarse) ? 0 : Math.min(o.ch ?? 0.004, lo * 0.3);
    const E = 0.55;
    const axes = [[0, x, y, z], [1, y, z, x], [2, z, x, y]];
    for (const [ax, hn, hu, hv] of axes) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (const s of [1, -1]) {
        const n = [0, 0, 0]; n[ax] = s;
        const mk = (a, b) => { const p = [0, 0, 0]; p[ax] = s * hn; p[u] = a; p[v] = b; return p; };
        const iu = hu - c, iv = hv - c;
        const cuts = (h) => {
          const r = this._wall(-h, h, 1, 1);
          return [r[0][0], ...r.map((q) => q[1])];
        };
        const cu = cuts(iu), cv = cuts(iv), ku = cu.length - 1, kv = cv.length - 1;
        for (let i = 0; i < ku; i++) {
          for (let j = 0; j < kv; j++) {
            const u0 = cu[i], u1 = cu[i + 1], v0 = cv[j], v1 = cv[j + 1];
            const eg = (a, b) => (Math.abs(a) > iu - 1e-6 || Math.abs(b) > iv - 1e-6 ? E : 0);
            const q = [mk(u0, v0), mk(u1, v0), mk(u1, v1), mk(u0, v1)];
            const e = [eg(u0, v0), eg(u1, v0), eg(u1, v1), eg(u0, v1)];
            if (s > 0) this.quad(...q, n, n, n, n, ...e);
            else this.quad(q[1], q[0], q[3], q[2], n, n, n, n, e[1], e[0], e[3], e[2]);
          }
        }
        if (c > 0) {
          // The bevel strip shared with the next axis round.
          for (const t of [1, -1]) {
            const n2 = [0, 0, 0]; n2[u] = t;
            const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0], D = [0, 0, 0];
            const w0 = hv - c;
            A[ax] = s * hn; A[u] = t * (hu - c); A[v] = -w0;
            B[ax] = s * hn; B[u] = t * (hu - c); B[v] = w0;
            C[ax] = s * (hn - c); C[u] = t * hu; C[v] = w0;
            D[ax] = s * (hn - c); D[u] = t * hu; D[v] = -w0;
            if (s * t > 0) this.quad(D, C, B, A, n2, n2, n, n, 1, 1, 1, 1);
            else this.quad(A, B, C, D, n, n, n2, n2, 1, 1, 1, 1);
          }
        }
      }
    }
    if (c > 0) {
      for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
        const a = [sx * x, sy * (y - c), sz * (z - c)];
        const b = [sx * (x - c), sy * y, sz * (z - c)];
        const d2 = [sx * (x - c), sy * (y - c), sz * z];
        const na = [sx, 0, 0], nb = [0, sy, 0], nd = [0, 0, sz];
        if (sx * sy * sz > 0) this.tri(a, b, d2, na, nb, nd, 1, 1, 1);
        else this.tri(a, d2, b, na, nd, nb, 1, 1, 1);
      }
    }
    return this;
  }

  /** A block given by its extents rather than its centre. */
  slab(x0, y0, z0, x1, y1, z1, o) {
    return this.at({ p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] },
      () => this.box(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o));
  }

  // -- turned parts --------------------------------------------------------

  /**
   * Revolve a profile about the local Z axis.
   *
   * The profile is a list of [radius, z] walked so that the OUTSIDE is on the
   * right: across the back face outward, along the rim forward, back in across
   * the front face. Corners sharper than about 30 degrees are broken with a
   * small bevel and shaded as an edge; gentler ones are smoothed.
   *
   * @param {number[][]} profile
   * @param {number} seg
   * @param {object} [o] { a0, a1, ch }
   */
  lathe(profile, seg, o = {}) {
    const { a0 = 0, a1 = Math.PI * 2, scaleY = 1 } = o;
    const ch = this.detail === 2 || (this.detail === 1 && this.coarse) ? 0 : (o.ch ?? 0.004);
    // Break the corners.
    const pts = [];                                   // {r,z,nIn,nOut,e}
    const N = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    const n = profile.length;
    for (let i = 0; i < n; i++) {
      const p = profile[i];
      const nI = i > 0 ? N(profile[i - 1], p) : null;
      const nO = i < n - 1 ? N(p, profile[i + 1]) : null;
      if (!nI || !nO) { const q = nI || nO; pts.push({ r: p[0], z: p[1], a: q, b: q, e: 0 }); continue; }
      const c = nI[0] * nO[0] + nI[1] * nO[1];
      if (c > 0.86) {
        const m = [nI[0] + nO[0], nI[1] + nO[1]], l = Math.hypot(...m) || 1;
        const v = [m[0] / l, m[1] / l];
        pts.push({ r: p[0], z: p[1], a: v, b: v, e: 0 });
      } else {
        const la = Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]);
        const lb = Math.hypot(p[0] - profile[i + 1][0], p[1] - profile[i + 1][1]);
        const k = Math.min(ch, la * 0.4, lb * 0.4);
        if (k < 1e-5) { pts.push({ r: p[0], z: p[1], a: nI, b: nO, e: 1 }); continue; }
        const q0 = [p[0] - (p[0] - profile[i - 1][0]) / la * k, p[1] - (p[1] - profile[i - 1][1]) / la * k];
        const q1 = [p[0] + (profile[i + 1][0] - p[0]) / lb * k, p[1] + (profile[i + 1][1] - p[1]) / lb * k];
        pts.push({ r: q0[0], z: q0[1], a: nI, b: nI, e: 1 });
        pts.push({ r: q1[0], z: q1[1], a: nO, b: nO, e: 1 });
      }
    }
    // Unworn rings inside long runs, for the same reason as `_wall`.
    if (this.detail === 0 && !this.coarse) for (let i = pts.length - 2; i >= 0; i--) {
      const p = pts[i], q = pts[i + 1], l = Math.hypot(q.r - p.r, q.z - p.z);
      if (l < 0.055 || (!p.e && !q.e && l < this.maxEdge * 1.6)) continue;
      const cut = [], b = 0.013 / l;
      if (p.e) cut.push(b);
      const from = p.e ? b : 0, to = q.e ? 1 - b : 1;
      const k = this.maxEdge ? Math.round((to - from) * l / (this.maxEdge * 1.2)) : 1;
      for (let j = 1; j < k; j++) cut.push(from + (to - from) * j / k);
      if (q.e) cut.push(1 - b);
      pts.splice(i + 1, 0, ...cut.map((t) => {
        const v = [p.b[0] + (q.a[0] - p.b[0]) * t, p.b[1] + (q.a[1] - p.b[1]) * t], m = Math.hypot(...v) || 1;
        const nn = [v[0] / m, v[1] / m];
        return { r: p.r + (q.r - p.r) * t, z: p.z + (q.z - p.z) * t, a: nn, b: nn, e: 0 };
      }));
    }
    for (let s = 0; s < seg; s++) {
      const t0 = a0 + (a1 - a0) * s / seg, t1 = a0 + (a1 - a0) * (s + 1) / seg;
      const c0 = Math.cos(t0), s0 = Math.sin(t0) * scaleY, c1 = Math.cos(t1), s1 = Math.sin(t1) * scaleY;
      for (let i = 0; i < pts.length - 1; i++) {
        const p = pts[i], q = pts[i + 1];
        const A = [p.r * c0, p.r * s0, p.z], B = [p.r * c1, p.r * s1, p.z];
        const C = [q.r * c1, q.r * s1, q.z], D = [q.r * c0, q.r * s0, q.z];
        const nA = [p.b[0] * c0, p.b[0] * s0, p.b[1]], nB = [p.b[0] * c1, p.b[0] * s1, p.b[1]];
        const nC = [q.a[0] * c1, q.a[0] * s1, q.a[1]], nD = [q.a[0] * c0, q.a[0] * s0, q.a[1]];
        const ep = p.e, eq = q.e;
        if (p.r > 1e-6) this.tri(A, B, C, nA, nB, nC, ep, ep, eq);
        if (q.r > 1e-6) this.tri(A, C, D, nA, nC, nD, ep, eq, eq);
        if (p.r <= 1e-6 && q.r > 1e-6) { /* handled by the second triangle */ }
      }
    }
    return this;
  }

  /** A plain bevelled disc or cylinder from z0 to z1 on the local Z axis. */
  cyl(r, z0, z1, seg = 24, o = {}) {
    const r1 = o.r1 ?? r;
    return this.lathe([[0, z0], [r, z0], [r1, z1], [0, z1]], this.segs(seg), o);
  }

  /** A tube wall: outer radius, inner radius. */
  pipe(ro, ri, z0, z1, seg = 24, o = {}) {
    return this.lathe([[ri, z1], [ri, z0], [ro, z0], [ro, z1], [ri, z1]], this.segs(seg), o);
  }

  // -- swept parts ---------------------------------------------------------

  /** A round bar along a path, by parallel transport so it never twists. */
  tube(path, r, seg = 8, o = {}) {
    path = path.filter((p, i) => i === 0 || len(sub(p, path[i - 1])) > 1e-5);
    const n = path.length, closed = !!o.closed;
    const S = this.segs(seg, 4);
    const R = typeof r === 'function' ? r : () => r;
    const T = path.map((p, i) => {
      const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)];
      const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      return norm(sub(b, a));
    });
    let u = Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    u = norm(sub(u, mul(T[0], dot(u, T[0]))));
    const F = [];
    for (let i = 0; i < n; i++) {
      u = norm(sub(u, mul(T[i], dot(u, T[i]))));
      F.push([u, cross(T[i], u)]);
    }
    const ring = (i) => {
      const rr = R(i / Math.max(1, n - 1), i), out = [];
      for (let s = 0; s < S; s++) {
        const a = s / S * Math.PI * 2;
        const d = add(mul(F[i][0], Math.cos(a)), mul(F[i][1], Math.sin(a)));
        out.push([add(path[i], mul(d, rr)), d]);
      }
      return out;
    };
    const rings = path.map((_, i) => ring(i));
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const A = rings[i], B = rings[(i + 1) % n];
      for (let s = 0; s < S; s++) {
        const k = (s + 1) % S;
        this.quad(A[s][0], A[k][0], B[k][0], B[s][0], A[s][1], A[k][1], B[k][1], B[s][1]);
      }
    }
    if (!closed && o.caps !== false) {
      for (const [i, d] of [[0, -1], [n - 1, 1]]) {
        const nn = mul(T[i], d), c = path[i], A = rings[i];
        for (let s = 0; s < S; s++) {
          const k = (s + 1) % S;
          if (d > 0) this.tri(c, A[s][0], A[k][0], nn, nn, nn, 0.4, 0.8, 0.8);
          else this.tri(c, A[k][0], A[s][0], nn, nn, nn, 0.4, 0.8, 0.8);
        }
      }
    }
    return this;
  }

  /**
   * A weld bead: a low, uneven half-round laid along a joint.
   * `up` is the direction the bead stands proud in — for a corner, the bisector.
   */
  weld(path, up, w = 0.011) {
    if (this.detail > 0) return this;
    const step = 0.024;
    const pts = resample(path, step);
    const n = pts.length;
    if (n < 2) return this;
    const U0 = typeof up === 'function' ? up : () => up;
    this.use(MAT.weld, () => {
      const rows = pts.map((p, i) => {
        const T = norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]));
        let U = U0(p); U = norm(sub(U, mul(T, dot(U, T))));
        const S = cross(T, U);
        const j = hash3(p[0], p[1], p[2]);
        const ww = w * (0.85 + j * 0.35), hh = w * (0.42 + (i % 2) * 0.10 + j * 0.16);
        const row = [];
        for (let k = 0; k <= 4; k++) {
          const a = Math.PI * k / 4;
          const c = Math.cos(a), s = Math.sin(a);
          row.push([
            add(p, add(mul(S, c * ww), mul(U, s * hh - 0.002))),
            norm(add(mul(S, c * 0.75), mul(U, s + 0.12)))]);
        }
        return row;
      });
      for (let i = 0; i < n - 1; i++) {
        for (let k = 0; k < 4; k++) {
          const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k + 1], d = rows[i + 1][k];
          this.quad(b[0], a[0], d[0], c[0], b[1], a[1], d[1], c[1], 0.3, 0.3, 0.3, 0.3);
        }
      }
    });
    return this;
  }

  // -- fasteners -----------------------------------------------------------

  /** A fastener standing on the local XY plane, pointing up +Z. */
  bolt(r = 0.012, h = 0.010, kind = 'hex') {
    if (this.detail === 2) return this;
    if (this.detail === 1 && r < 0.016) return this;
    if (kind === 'dome') {
      return this.lathe([[r, 0], [r * 0.86, h * 0.55], [r * 0.5, h * 0.92], [0, h]], this.segs(8, 5), { ch: 0 });
    }
    if (kind === 'slot') {
      this.lathe([[r * 1.0, 0], [r * 0.9, h], [0, h]], this.segs(12, 6), { ch: 0.001 });
      return this;
    }
    const p = [];
    for (let i = 0; i < 6; i++) p.push([Math.cos(i * Math.PI / 3 + 0.3) * r, Math.sin(i * Math.PI / 3 + 0.3) * r]);
    return this.plate(p, h, { back: false, ch: Math.min(0.0025, h * 0.3), band: 0, maxEdge: 0 });
  }

  /** Bolts on a circle in the local XY plane. */
  boltCircle(R, n, r, h, kind = 'hex', phase = 0, z = 0) {
    for (let i = 0; i < n; i++) {
      const a = phase + i / n * Math.PI * 2;
      this.at({ p: [Math.cos(a) * R, Math.sin(a) * R, z], rz: a }, () => this.bolt(r, h, kind));
    }
    return this;
  }

  // -- parametric surfaces -------------------------------------------------

  /** A smooth surface from f(u,v) -> [x,y,z]; normals by finite difference. */
  surface(f, nu, nv, o = {}) {
    const P = [], h = 1e-3;
    for (let i = 0; i <= nu; i++) {
      const row = [];
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv;
        const p = f(u, v);
        const du = sub(f(Math.min(1, u + h), v), f(Math.max(0, u - h), v));
        const dv = sub(f(u, Math.min(1, v + h)), f(u, Math.max(0, v - h)));
        let nn = cross(du, dv);
        nn = len(nn) > 1e-12 ? norm(nn) : [0, 1, 0];
        row.push([p, o.invert ? mul(nn, -1) : nn]);
      }
      P.push(row);
    }
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1];
        if (o.invert) this.quad(a[0], d[0], c[0], b[0], a[1], d[1], c[1], b[1]);
        else this.quad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1]);
      }
    }
    return this;
  }

  // -- finishing -----------------------------------------------------------

  get triangles() { return this.pos.length / 9; }

  /**
   * Merge everything into one indexed BufferGeometry.
   *
   * @param {object} o
   * @param {number[]} [o.pivot]  subtracted from positions, so a turret can be
   *                              authored in vehicle space and still rotate
   *                              about its own ring
   * @param {(p:number[],n:number[])=>number} [o.grime]
   * @param {(p:number[])=>number} [o.camo]
   */
  build({ pivot = [0, 0, 0], grime = null, camo = null, name = '' } = {}) {
    const n = this.pos.length / 3;
    const map = new Map();
    const index = new Uint32Array(n);
    const keep = [];
    const q = (x, k) => Math.round(x * k);
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 2, c = i * 4;
      const key = `${q(this.pos[a], 2e4)},${q(this.pos[a + 1], 2e4)},${q(this.pos[a + 2], 2e4)},`
        + `${q(this.nor[a], 40)},${q(this.nor[a + 1], 40)},${q(this.nor[a + 2], 40)},`
        + `${q(this.uv[b] - this.pos[a] - this.pos[a + 2], 100)},${q(this.col[a], 90)},${q(this.srf[c], 30)},${q(this.srf[c + 2], 2)},${q(this.edg[i], 5)}`;
      let k = map.get(key);
      if (k === undefined) { k = keep.length; keep.push(i); map.set(key, k); }
      index[i] = k;
    }
    const m = keep.length;
    const P = new Float32Array(m * 3), N = new Int8Array(m * 4), U = new Float32Array(m * 2);
    const C = new Uint8Array(m * 4), S = new Uint8Array(m * 4), X = new Uint8Array(m * 4);
    const W = new Float32Array(m * 3);
    const b8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
    for (let k = 0; k < m; k++) {
      const i = keep[k], a = i * 3, s = i * 4;
      const p = [this.pos[a], this.pos[a + 1], this.pos[a + 2]];
      const nn = [this.nor[a], this.nor[a + 1], this.nor[a + 2]];
      W[k * 3] = p[0]; W[k * 3 + 1] = p[1]; W[k * 3 + 2] = p[2];
      P[k * 3] = p[0] - pivot[0]; P[k * 3 + 1] = p[1] - pivot[1]; P[k * 3 + 2] = p[2] - pivot[2];
      N[k * 4] = Math.round(nn[0] * 127); N[k * 4 + 1] = Math.round(nn[1] * 127); N[k * 4 + 2] = Math.round(nn[2] * 127);
      U[k * 2] = this.uv[i * 2]; U[k * 2 + 1] = this.uv[i * 2 + 1];
      // Square-root encoded: eight linear bits crush every dark material.
      C[k * 4] = b8(Math.sqrt(this.col[a])); C[k * 4 + 1] = b8(Math.sqrt(this.col[a + 1]));
      C[k * 4 + 2] = b8(Math.sqrt(this.col[a + 2])); C[k * 4 + 3] = 255;
      for (let j = 0; j < 4; j++) S[k * 4 + j] = b8(this.srf[s + j]);
      X[k * 4] = b8(this.edg[i]);
      X[k * 4 + 1] = 255;
      X[k * 4 + 2] = camo ? b8(camo(p)) : 0;
      X[k * 4 + 3] = grime ? b8(grime(p, nn)) : 0;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('aColor', new THREE.BufferAttribute(C, 4, true));
    g.setAttribute('aSurf', new THREE.BufferAttribute(S, 4, true));
    g.setAttribute('aAux', new THREE.BufferAttribute(X, 4, true));
    g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1));
    g.name = name;
    g.userData.world = W;                    // vehicle-space positions, for the AO bake
    g.computeBoundingBox(); g.computeBoundingSphere();
    this.pos = this.nor = this.uv = this.col = this.srf = this.edg = null;
    return g;
  }
}

// ---------------------------------------------------------------------------
//  Transforms and paths
// ---------------------------------------------------------------------------

/**
 * Build a matrix from a compact description.
 *   p        position
 *   rx ry rz rotations in radians, applied Z then X then Y
 *   u, v     explicit in-plane axes (w = u x v is the outward face)
 *   s        uniform scale
 */
export function xf({ p = [0, 0, 0], rx = 0, ry = 0, rz = 0, u = null, v = null, s = 1 }) {
  const m = new Matrix4();
  if (u && v) {
    const U = new Vector3(...u).normalize(), VV = new Vector3(...v);
    VV.addScaledVector(U, -VV.dot(U)).normalize();
    m.makeBasis(U, VV, new Vector3().crossVectors(U, VV));
  } else {
    m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  }
  if (s !== 1) m.scale(new Vector3(s, s, s));
  m.setPosition(p[0], p[1], p[2]);
  return m;
}

/** Place something on a surface: `n` is the way out, `up` which way is up on it. */
export function onto(p, n, up = [0, 1, 0]) {
  const N = norm(n);
  let U = Math.abs(dot(N, norm(up))) > 0.98 ? [0, 0, 1] : up;
  U = norm(sub(U, mul(N, dot(U, N))));
  return xf({ p, u: cross(U, N), v: U });
}

/** Resample a polyline to an even step. */
export function resample(path, step) {
  const L = [0];
  for (let i = 1; i < path.length; i++) L.push(L[i - 1] + len(sub(path[i], path[i - 1])));
  const total = L[L.length - 1], n = Math.max(1, Math.round(total / step)), out = [];
  let k = 0;
  for (let i = 0; i <= n; i++) {
    const s = total * i / n;
    while (k < path.length - 2 && L[k + 1] < s) k++;
    const t = (s - L[k]) / ((L[k + 1] - L[k]) || 1);
    out.push(add(path[k], mul(sub(path[k + 1], path[k]), t)));
  }
  return out;
}

/** A smooth curve through control points. */
export function spline(points, n = 24, closed = false) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal');
  return c.getPoints(n).slice(0, closed ? n : n + 1).map((p) => [p.x, p.y, p.z]);
}

/** A polyline with its corners rounded to radius r. */
export function filletPath(points, r, n = 5) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const d1 = sub(a, b), d2 = sub(c, b);
    const k = Math.min(r, len(d1) * 0.48, len(d2) * 0.48);
    const p = add(b, mul(norm(d1), k)), q = add(b, mul(norm(d2), k));
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      out.push(add(add(mul(p, (1 - t) * (1 - t)), mul(b, 2 * t * (1 - t))), mul(q, t * t)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export { clamp01, smooth };
