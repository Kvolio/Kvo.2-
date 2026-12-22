// ===========================================================================
//  THE TURRET AND THE GUN
//
//  The turret wall is one 80 mm plate bent into a horseshoe: open at the front,
//  1.72 m across the cheeks, running back at an angle to a 1.15 m radius. The
//  roof is flat behind the breech and falls away toward the mantlet. The mantlet
//  is not a roller; it is a wide, flat-faced casting that covers the whole front
//  of the turret and carries the gun, the sight and the coaxial machine gun.
//
//  All in vehicle coordinates, gun forward. Pivots are subtracted at the end.
// ===========================================================================

import { L } from '../../data/tiger1h.js';
import {
  Mesher, MAT, DEG, V, xf, onto, arc2, circle2, roundRect, rect2, spline, filletPath, smooth,
} from './kit.js';
import { handle, mg34 } from './hull.js';

export const RING = [0, 0, L.turretCentreZ];
export const TRUNNION = [0, L.trunnionY, L.trunnionZ];

const R = L.turretRadius, CZ = L.turretCentreZ, ZF = L.turretFrontZ, XF = 0.86;
const WALL = 0.080;
const Y0 = L.turretBaseY, YR = L.turretRoofY, YF = L.turretRoofFrontY, ZB = L.turretRoofBreakZ;

/** Outside height of the wall at z. */
export const roofY = (z) => (z <= ZB ? YR : YR + (YF - YR) * (z - ZB) / (ZF - ZB));

/**
 * The plan of the turret, from the left cheek round the back to the right one.
 * Straight from the cheek until it meets the circle at a tangent, then the
 * circle. The left side bulges a few centimetres around the commander's cupola:
 * turrets of this build state are not symmetrical, and that is the tell.
 */
function planPoints(inset, nStraight, nArc) {
  const px = XF, pz = ZF - CZ, d = Math.hypot(px, pz);
  const tan = Math.atan2(px, pz) + Math.acos(R / d);          // angle of tangency from +z
  const bulge = (a) => {                                       // a: 0..2pi from +z toward +x
    const t = (a - 122 * DEG) / (46 * DEG);
    return Math.abs(t) < 1 ? 0.042 * Math.pow(Math.cos(t * Math.PI / 2), 2) : 0;
  };
  const out = [];
  const tx = Math.sin(tan) * R, tz = Math.cos(tan) * R;
  for (let i = 0; i < nStraight; i++) {
    const t = i / nStraight;
    out.push([px + (tx - px) * t, CZ + pz + (tz - pz) * t]);
  }
  for (let i = 0; i <= nArc; i++) {
    const a = tan + (2 * Math.PI - 2 * tan) * i / nArc;
    const r = R + bulge(a);
    out.push([Math.sin(a) * r, CZ + Math.cos(a) * r]);
  }
  for (let i = 1; i <= nStraight; i++) {
    const t = i / nStraight;
    out.push([-(tx + (px - tx) * t), CZ + tz + (pz - tz) * t]);
  }
  if (!inset) return out;
  // Offset inward along the local normal.
  return out.map((p, i) => {
    const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    return [p[0] + (dz / l) * inset, p[1] - (dx / l) * inset];
  });
}

/** A point on the outside of the wall and its outward normal, by plan angle from +z toward +x. */
export function onWall(angle, y, proud = 0) {
  const pts = onWall.pts || (onWall.pts = planPoints(0, 40, 160));
  let best = 0, bd = 1e9;
  for (let i = 0; i < pts.length; i++) {
    const a = Math.atan2(pts[i][0], pts[i][1] - CZ);
    let d = Math.abs(a - angle); d = Math.min(d, Math.PI * 2 - d);
    if (d < bd) { bd = d; best = i; }
  }
  const a = pts[Math.max(0, best - 1)], b = pts[Math.min(pts.length - 1, best + 1)];
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  const n = [-dz / l, 0, dx / l];
  const p = pts[best];
  // The plan runs left-cheek -> rear -> right-cheek, so outward is to its left.
  const out = n[0] * p[0] + n[2] * (p[1] - CZ) > 0 ? n : [-n[0], 0, -n[2]];
  return { p: [p[0] + out[0] * proud, y, p[1] + out[2] * proud], n: out };
}

// ---------------------------------------------------------------------------
//  Shell
// ---------------------------------------------------------------------------
function shell(m) {
  const nS = m.detail === 0 ? 7 : m.detail === 1 ? 3 : 2;
  const nA = m.detail === 0 ? 60 : m.detail === 1 ? 26 : 12;
  const O = planPoints(0, nS, nA), I = planPoints(WALL, nS, nA);
  const n = O.length, ch = m.detail === 2 ? 0 : 0.007;
  const N2 = O.map((_, i) => {
    const a = O[Math.max(0, i - 1)], b = O[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [-dz / l, dx / l];                                   // outward in (x,z)
  }).map(([x, z], i) => {
    const s = x * O[i][0] + z * (O[i][1] - CZ) >= 0 ? 1 : -1;
    return [x * s, 0, z * s];
  });
  const up = [0, 1, 0], dn = [0, -1, 0];
  // The front edge of each side plate comes to a blunt point at trunnion height,
  // outboard of the mantlet's ends, and slopes back above and below it.
  const yN = L.trunnionY, tz = V.norm([O[0][0] - O[1][0], 0, O[0][1] - O[1][1]]);
  const chev = (y) => (y > yN ? 0.105 * (1 - Math.min(1, (y - yN) / (roofY(O[0][1]) - ch - yN))) : 0.030 + 0.075 * Math.max(0, (y - Y0) / (yN - Y0)));
  const nose = (p, i, y) => (i === 0 || i === n - 1 ? [p[0] + tz[0] * chev(y) * (i ? -1 : 1), y, p[2] + tz[2] * chev(y)] : p);
  const fN = (yN - Y0 - ch) / (roofY(O[0][1]) - 2 * ch - Y0);
  const fs = m.detail === 0 ? [0, fN * 0.34, fN * 0.67, fN, fN + (1 - fN) * 0.33, fN + (1 - fN) * 0.67, 1] : [0, fN, 1], nY = fs.length - 1;

  const P = (p, y) => [p[0], y, p[1]];
  const shrink = (i, d) => [O[i][0] - N2[i][0] * d, O[i][1] - N2[i][2] * d];
  // Quads below run down-the-wall first so that they face outward.
  const face = (p, q, r, t, np, nq, nr, nt, e = [0, 0, 0, 0]) => m.quad(t, r, q, p, nt, nr, nq, np, e[3], e[2], e[1], e[0]);
  for (let i = 0; i < n - 1; i++) {
    const j = i + 1, a = O[i], b = O[j], na = N2[i], nb = N2[j];
    const ta = roofY(a[1]) - ch, tb = roofY(b[1]) - ch, y0 = Y0 + ch;
    for (let k = 0; k < nY; k++) {
      const f0 = fs[k], f1 = fs[k + 1], ya = (f) => y0 + (ta - y0) * f, yb = (f) => y0 + (tb - y0) * f;
      const e0 = k === 0 ? 0.5 : 0, e1 = k === nY - 1 ? 0.6 : 0;
      face(nose(P(a, ya(f0)), i, ya(f0)), nose(P(a, ya(f1)), i, ya(f1)), nose(P(b, yb(f1)), j, yb(f1)), nose(P(b, yb(f0)), j, yb(f0)),
        na, na, nb, nb, [e0, e1, e1, e0]);
    }
    const a1 = shrink(i, ch), b1 = shrink(j, ch);
    if (ch) {
      face(P(a, ta), P(a1, ta + ch), P(b1, tb + ch), P(b, tb), na, up, up, nb, [1, 1, 1, 1]);
      face(nose(P(a1, Y0), i, y0), nose(P(a, y0), i, y0), nose(P(b, y0), j, y0), nose(P(b1, Y0), j, y0), dn, na, nb, dn, [0.8, 0.8, 0.8, 0.8]);
    }
    // Top of the wall, in to where the roof plate is let in, and the underside.
    const ai = I[i], bi = I[j];
    face(P(a1, ta + ch), P(ai, ta + ch), P(bi, tb + ch), P(b1, tb + ch), up, up, up, up, [0.8, 0.1, 0.1, 0.8]);
    m.use(MAT.paintDark, () => face(P(ai, Y0), P(a1, Y0), P(b1, Y0), P(bi, Y0), dn, dn, dn, dn));
  }
  // The cut ends of the side plates: two faces meeting at the point, a bevel down
  // the outer corner, and the inner side of the point behind them.
  for (const [i, s] of [[0, 1], [n - 1, -1]]) {
    const a = O[i], c = I[i], ty = roofY(a[1]) - ch, out = N2[i], b = 0.006;
    const at = (p, y, back = 0) => [p[0] + tz[0] * s * (chev(y) - back), y, p[1] + tz[2] * (chev(y) - back)];
    const mix = (k) => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k];
    const ys = [Y0 + ch, yN, ty], q = (...v) => { const f = V.cross(V.sub(v[1], v[0]), V.sub(v[2], v[0])); return f; };
    const put = (A, B, C, D, nn, e) => { if (V.dot(q(A, B, C), nn) >= 0) m.quad(A, B, C, D, nn, nn, nn, nn, ...e); else m.quad(D, C, B, A, nn, nn, nn, nn, e[3], e[2], e[1], e[0]); };
    for (let k = 0; k < 2; k++) {
      const y0 = ys[k], y1 = ys[k + 1], w = b / WALL, sl = (chev(y1) - chev(y0)) / (y1 - y0);
      const f = V.norm([tz[0] * s, -sl, tz[2]]);
      const cols = [w, 0.35, 0.7, 1];
      for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) {
        const h0 = y0 + (y1 - y0) * v / 3, h1 = y0 + (y1 - y0) * (v + 1) / 3, e = u ? 0 : 0.5;
        put(at(mix(cols[u]), h0), at(mix(cols[u + 1]), h0), at(mix(cols[u + 1]), h1), at(mix(cols[u]), h1), f, [e, 0, 0, e]);
      }
      const bn = V.norm(V.add(f, out));
      put(at(a, y0, 0), at(mix(w), y0), at(mix(w), y1), at(a, y1, 0), bn, [1, 1, 1, 1]);
      const inn = V.mul(out, -1);
      put(at(c, y0), [c[0], y0, c[1]], [c[0], y1, c[1]], at(c, y1), inn, [0, 0, 0, 0]);
    }
    const bot = [at(a, Y0 + ch), at(c, Y0 + ch), [c[0], Y0 + ch, c[1]], [a[0], Y0 + ch, a[1]]];
    put(...bot, dn, [0, 0, 0, 0]);
  }

  // ---- Roof, two plates ------------------------------------------------------------
  const drop = 0.004;
  const inner = planPoints(WALL - 0.002, m.detail === 0 ? 16 : 6, nA);
  const cross = (z) => {                                        // half-width of the inner plan at z
    let w = 0;
    for (let i = 0; i < inner.length - 1; i++) {
      const [x0, z0] = inner[i], [x1, z1] = inner[i + 1];
      if (x0 < 0) break;
      if ((z0 - z) * (z1 - z) <= 0 && z0 !== z1) w = Math.max(w, x0 + (x1 - x0) * (z - z0) / (z1 - z0));
    }
    return w;
  };
  const wB = cross(ZB);
  const rear = [[wB, ZB], ...inner.filter((p) => p[1] < ZB - 0.004), [-cross(ZB), ZB]].map(([x, z]) => [x, -z]);
  const holes = m.detail < 2 ? [
    circle2(L.cupolaX, -L.cupolaZ, 0.255, 32),
    roundRect(LOADER.x, -LOADER.z, 0.520, 0.385, 0.075, 5),
  ] : [];
  m.at(xf({ p: [0, YR - drop - 0.025, 0], u: [1, 0, 0], v: [0, 0, -1] }), () => m.plate(rear, 0.025, { holes, ch: 0.002, maxEdge: m.detail ? 0 : 0.055 }));
  const sl = Math.atan2(YR - YF, ZF - ZB), Ls = Math.hypot(YR - YF, ZF - ZB);
  const wF = cross(ZF - 0.03);
  m.at(xf({ p: [0, YR - drop, ZB], u: [1, 0, 0], v: [0, Math.sin(sl), -Math.cos(sl)] }), () => {
    m.at({ p: [0, 0, -0.025] }, () => m.plate([[-wB, 0], [-wF, -Ls + 0.005], [wF, -Ls + 0.005], [wB, 0]], 0.025, { ch: 0.002 }));
  });
  // Front cross-member, above and below the gun, joining the cheeks.
  m.slab(-XF + 0.03, YF - 0.115, ZF - 0.095, XF - 0.03, YF - 0.027, ZF - 0.004);
  m.slab(-XF + 0.03, Y0, ZF - 0.095, XF - 0.03, Y0 + 0.055, ZF - 0.004);
  for (const x of [-1, 1]) m.slab(x * 0.690, Y0 + 0.05, ZF - 0.090, x * (XF - 0.045), YF - 0.11, ZF - 0.006);
  // Behind the mantlet: dark, so the working gap round it reads as a gap.
  m.use(MAT.void, () => m.at({ p: [0, (Y0 + YF) / 2, ZF - 0.14] }, () => m.plate(rect2(-0.80, -0.28, 0.80, 0.26), 0.01, { back: false, ch: 0, band: 0 })));

  // ---- Welds ------------------------------------------------------------------------
  const wi = planPoints(WALL - 0.001, 16, 90);
  m.weld(wi.map(([x, z]) => [x, roofY(z) - 0.001, z]), [0, 1, 0], 0.015);
  m.weld([[-wB + 0.01, YR - 0.004, ZB], [wB - 0.01, YR - 0.003, ZB]], [0, 1, 0.1], 0.015);

  // Skirt over the turret race.
  const rr = m.segs(72, 16);
  m.use(MAT.paintDark, () => m.at(onto([0, 0, CZ], [0, 1, 0], [0, 0, 1]), () => {
    m.lathe([[1.06, Y0 + 0.01], [1.06, L.hullRoofY + 0.002], [1.02, L.hullRoofY + 0.002]].reverse(), rr, { ch: 0 });
  }));
}

export const LOADER = { x: -0.645, z: -0.116, w: 0.630, d: 0.490 };

// ---------------------------------------------------------------------------
//  Wall fittings
// ---------------------------------------------------------------------------
function wallFittings(m) {
  const y = (z) => z;
  void y;
  for (const s of [1, -1]) {
    const A = (deg) => s * deg * DEG;
    // ---- Trunnion plug, in the cheek ----------------------------------------------------
    const tr = onWall(A(36.8), 2.172);
    m.at(onto(tr.p, tr.n), () => {
      m.use(MAT.paintCast, () => m.lathe([[0.092, -0.004], [0.090, 0.016], [0.082, 0.022], [0.066, 0.024], [0.062, 0.058], [0.054, 0.070], [0.038, 0.074], [0.036, 0.066], [0, 0.066]], m.segs(40), { ch: 0.003 }));
      if (m.detail < 2) for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.785;
        m.use(MAT.void, () => m.at({ p: [Math.cos(a) * 0.021, Math.sin(a) * 0.021, 0.0664] }, () => m.cyl(0.0065, 0, 0.0004, 12, { ch: 0 })));
      }
    });

    // ---- Vision port: a drum with a slit, one each side ------------------------------------
    const vp = onWall(A(61.5), 2.262);
    m.at(onto(vp.p, vp.n), () => {
      m.use(MAT.paintCast, () => m.lathe([[0.112, -0.004], [0.108, 0.026], [0.098, 0.034], [0, 0.036]], m.segs(32), { ch: 0.004 }));
      if (m.detail < 2) {
        m.use(MAT.void, () => m.at({ p: [0, 0, 0.0352] }, () => m.plate(roundRect(0, 0, 0.120, 0.016, 0.006, 3), 0.0012, { back: false, ch: 0, band: 0 })));
        m.use(MAT.paintCast, () => m.at({ p: [0, 0.018, 0.038] }, () => m.box(0.138, 0.009, 0.012)));
      }
    });

    if (m.detail < 2) smokeDischargers(m, s);
  }

  // ---- Pistol port, left rear: a heavy plug on its own flange -----------------------------
  const pp = onWall(134 * DEG, 2.19);
  m.at(onto(pp.p, pp.n), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.178, -0.012], [0.176, 0.020], [0.164, 0.032], [0.118, 0.034], [0.112, 0.074], [0.098, 0.086], [0.040, 0.088], [0.034, 0.080], [0, 0.080]], m.segs(36), { ch: 0.004 }));
    m.boltCircle(0.140, 6, 0.014, 0.010, 'hex', 0.3, 0.032);
  });

  // ---- Escape hatch, right rear: the biggest hole in the turret wall ------------------------
  const eh = onWall(-137.5 * DEG, 2.260);
  m.at(onto(V.add(eh.p, V.mul(eh.n, -0.018)), eh.n), () => {
    m.use(MAT.paintCast, () => {
      m.lathe([[0.292, -0.030], [0.290, 0.012], [0.274, 0.022], [0.262, 0.022], [0.262, 0.012]], m.segs(44), { ch: 0.004 });
      m.lathe([[0.256, 0.0], [0.254, 0.030], [0.236, 0.044], [0, 0.048]], m.segs(44), { ch: 0.006 });
    });
    if (m.detail === 2) return;
    // Hinge along the bottom, with its two heavy arms.
    m.at({ p: [-0.15, -0.292, 0.040], ry: 90 * DEG }, () => m.cyl(0.024, 0, 0.30, 16, { ch: 0.004 }));
    for (const x of [-0.10, 0.10]) {
      m.at({ p: [x, -0.225, 0.052] }, () => m.box(0.060, 0.170, 0.026, { ch: 0.006 }));
      m.at({ p: [x, -0.165, 0.065] }, () => m.bolt(0.014, 0.010));
    }
    m.lathe([[0.034, 0.044], [0.032, 0.058], [0.014, 0.064], [0, 0.064]], m.segs(18));
  });
  if (m.detail < 2) handle(m, V.add(eh.p, V.add(V.mul(eh.n, 0.026), [0, 0.13, 0])), eh.n, V.norm(V.cross([0, 1, 0], eh.n)), 0.13, 0.038);
}

/** Nebelkerzenwurfgerät 39: three 90 mm cups fanned on a bracket. */
function smokeDischargers(m, s) {
  // Crowding the vision slit, the bracket plate leading and the three tubes
  // stepping aft as they climb: side and plan elevations, photographs 211 and 231.
  const w = onWall(s * 55 * DEG, 2.385);
  const out = w.n, fwd = V.norm(V.cross(s > 0 ? out : V.mul(out, -1), [0, 1, 0]));
  const F = fwd[2] > 0 ? fwd : V.mul(fwd, -1);
  // Bracket plate and its arm.
  m.at(onto(V.add(w.p, V.mul(F, 0.045)), out), () => {
    m.plate(roundRect(0, -0.02, 0.100, 0.250, 0.012, 2), 0.010, { back: false });
    for (const [x, y] of [[-0.034, 0.085], [0.034, 0.085], [-0.034, -0.125], [0.034, -0.125]]) m.at({ p: [x, y, 0.010] }, () => m.bolt(0.010, 0.008));
  });
  m.at(onto(w.p, out), () => {
    m.at({ p: [0, -0.015, 0.040] }, () => m.box(0.090, 0.022, 0.072));
    m.at({ p: [0, -0.015, 0.076] }, () => m.box(0.115, 0.205, 0.012, { ch: 0.003 }));
  });
  const base = V.add(w.p, V.mul(out, 0.122));
  [[50, 0.066, -0.046], [30, -0.012, 0], [11, -0.090, 0.040]].forEach(([el, dy, df], i) => {
    const e = el * DEG;
    const flat = V.norm(V.add(V.mul(out, 0.95), V.mul(F, 0.36)));
    const d = V.norm(V.add(V.mul(flat, Math.cos(e)), [0, Math.sin(e), 0]));
    const p = V.add(V.add(base, V.mul(F, df)), [0, dy, 0]);
    m.at(onto(p, d, F), () => {
      m.use(MAT.paint, () => {
        m.lathe([[0, -0.018], [0.036, -0.018], [0.0475, 0.004], [0.0475, 0.142], [0.0505, 0.146], [0.0505, 0.160], [0.0455, 0.160], [0.0455, 0.02], [0, 0.02]], m.segs(40), { ch: 0.0015 });
      });
      // The candle still sitting in it.
      if (i !== 1) m.use(MAT.iron, () => m.lathe([[0.043, 0.02], [0.043, 0.128], [0.030, 0.138], [0, 0.138]], m.segs(32), { ch: 0.003 }));
      m.at({ p: [0, 0, 0.055] }, () => m.pipe(0.0535, 0.047, -0.012, 0.012, 40, { ch: 0.0015 }));
    });
    m.use(MAT.rubber, () => m.tube(spline([V.add(p, V.mul(d, -0.016)), V.add(p, V.add(V.mul(d, -0.055), [0, -0.012, 0])), V.add(w.p, V.add(V.mul(out, 0.018), [0, dy * 0.5 - 0.09, 0]))], 8), 0.0055, 5));
  });
}

// ---------------------------------------------------------------------------
//  Roof fittings
// ---------------------------------------------------------------------------
function roofFittings(m) {
  const y = YR - 0.004;
  const UP = [0, 1, 0];
  // ---- Ventilator --------------------------------------------------------------------
  m.at(onto([-0.545, y, -0.73], UP), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.172, 0], [0.170, 0.016], [0.148, 0.022], [0.148, 0.052], [0.158, 0.056], [0.154, 0.072], [0.10, 0.090], [0, 0.096]], m.segs(36), { ch: 0.004 }));
    m.boltCircle(0.160, 6, 0.010, 0.008, 'hex', 0.1, 0.016);
  });
  if (m.detail === 2) return;

  // ---- Loader's hatch coaming -----------------------------------------------------------
  m.at(onto([LOADER.x, y, LOADER.z], UP, [0, 0, -1]), () => {       // local x = -x_world..., y = -z
    m.use(MAT.paintCast, () => m.plate(roundRect(0, 0, LOADER.w + 0.055, LOADER.d + 0.055, 0.115, 6), 0.026, {
      holes: [roundRect(0, 0, 0.520, 0.385, 0.075, 5)], back: false, ch: 0.006 }));
    m.use(MAT.void, () => m.at({ p: [0, 0, -0.12] }, () => m.plate(roundRect(0, 0, 0.52, 0.385, 0.07, 3), 0.004, { back: false, ch: 0, band: 0 })));
  });

  // ---- Loader's fixed periscope guard, forward of his hatch --------------------------------
  const zp = 0.62, yp = roofY(zp) - 0.004;
  m.at({ p: [-0.56, yp, zp], rx: 9 * DEG }, () => {
    m.use(MAT.paintCast, () => {
      m.at(onto([0, 0, 0], UP), () => m.plate(roundRect(0, 0, 0.27, 0.20, 0.03, 3), 0.012, { back: false }));
      // Hood: open to the front.
      m.at({ p: [0, 0.052, 0.0] }, () => {
        m.at({ p: [0, 0.034, -0.004] }, () => m.box(0.200, 0.016, 0.132, { ch: 0.006 }));
        for (const x of [-0.092, 0.092]) m.at({ p: [x, -0.008, -0.004] }, () => m.box(0.016, 0.086, 0.132, { ch: 0.005 }));
        m.at({ p: [0, -0.008, -0.062] }, () => m.box(0.180, 0.086, 0.016, { ch: 0.004 }));
      });
    });
    m.use(MAT.glass, () => m.at({ p: [0, 0.044, 0.028] }, () => m.box(0.160, 0.058, 0.014)));
  });

  // The low block at the tail of the roof that the plan elevation shows.
  m.use(MAT.paintCast, () => m.at({ p: [0.02, YR + 0.008, -0.985] }, () => m.box(0.10, 0.030, 0.10, { ch: 0.006 })));

  // Slotted plugs that close the crane-bolt holes.
  for (const [x, z] of [[0.36, 0.44], [-0.24, 0.44], [0.10, -0.62], [-0.18, -0.20], [-0.30, -0.98]]) {
    m.at(onto([x, roofY(z) - 0.004, z], [0, 1, z > ZB ? 0.16 : 0]), () => m.bolt(0.017, 0.004, 'slot'));
  }
}

// ---------------------------------------------------------------------------
//  Stowage bin. Both of the 503's Tigers in the reference pack carry one.
// ---------------------------------------------------------------------------
function bin(m) {
  const y0 = 1.985, y1 = 2.585, half = 0.675, gap = 0.035, depth = 0.40;
  const nA = m.detail === 0 ? 20 : m.detail === 1 ? 10 : 5;
  const ri = R + gap, a0 = Math.asin(half / ri);
  const ro = R + gap + depth, a1 = Math.asin((half - 0.02) / ro);
  const P = (r, a) => [Math.sin(a) * r, -(Math.cos(a) * r)];             // x, z rel ring (rearward)
  const inner = [], outer = [];
  for (let i = 0; i <= nA; i++) { const t = -1 + 2 * i / nA; inner.push(P(ri, a0 * t)); outer.push(P(ro, a1 * t)); }
  const plan = [...outer, ...inner.slice().reverse()].map(([x, z]) => [x, -(z + CZ)]);
  m.at(xf({ p: [0, y0, 0], u: [1, 0, 0], v: [0, 0, -1] }), () => {
    m.plate(plan, y1 - y0 - 0.055, { ch: 0.010, maxEdge: 0.14 });
    // The lid, a lipped tray over the top, split in two.
    if (m.detail === 2) return;
    const lid = [...outer.map(([x, z]) => [x * 1.012, z - 0.010]), ...inner.slice().reverse().map(([x, z]) => [x * 1.012, z + 0.006])].map(([x, z]) => [x, -(z + CZ)]);
    m.at({ p: [0, 0, y1 - y0 - 0.075] }, () => m.plate(lid, 0.075, { ch: 0.012, maxEdge: 0.14, lift: (x, yy) => 0.010 * smooth(0, 0.25, 0.68 - Math.abs(x)) - 0.03 * smooth(1.25, 1.62, yy) }));
  });
  if (m.detail === 2) return;
  const back = (t, y, pr = 0) => { const a = a1 * t, r = ro + pr; return { p: [Math.sin(a) * r, y, CZ - Math.cos(a) * r], n: [Math.sin(a), 0, -Math.cos(a)] }; };
  // Pressed stiffening swages in the back, hasps and padlocks, the lid seam.
  for (const y of [2.12, 2.36]) {
    const pts = []; for (let i = 0; i <= 26; i++) pts.push(back(-0.9 + 1.8 * i / 26, y, 0.001).p);
    m.tube(pts, 0.009, 6);
  }
  for (const t of [-0.46, 0.46]) {
    const b = back(t, 2.505, 0.004);
    m.at(onto(b.p, b.n), () => {
      m.at({ p: [0, 0, 0.004] }, () => m.box(0.048, 0.120, 0.006));
      m.at({ p: [0, -0.030, 0.012] }, () => m.box(0.016, 0.026, 0.018));
      m.use(MAT.steel, () => {
        m.at({ p: [0, -0.066, 0.016] }, () => m.box(0.040, 0.036, 0.016, { ch: 0.005 }));
        m.tube(Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * Math.PI) * 0.012, -0.048 + Math.sin(i / 8 * Math.PI) * 0.016, 0.016]), 0.0035, 6);
      });
    });
  }
  m.at({ p: [0, y1 + 0.006, CZ - (ri + ro) / 2 + 0.02] }, () => m.box(0.018, 0.012, depth - 0.02));
  // Brackets back to the turret wall.
  for (const s of [-1, 1]) {
    const w = onWall(Math.PI - s * 27 * DEG, 2.06);
    m.at(onto(w.p, w.n), () => m.at({ p: [0, 0, 0.018] }, () => m.box(0.085, 0.060, 0.045)));
  }
}

export function buildTurret(detail) {
  const m = new Mesher({ detail });
  shell(m);
  wallFittings(m);
  roofFittings(m);
  return m;
}
export function buildBin(detail) { const m = new Mesher({ detail }); bin(m); return m; }

// ---------------------------------------------------------------------------
//  The early drum cupola: five slits, no periscopes, a lid that flips up
// ---------------------------------------------------------------------------
export function buildCupola(detail) {
  const m = new Mesher({ detail });
  const h = L.cupolaDrumY - YR;                                         // 0.28 m
  m.at(onto([L.cupolaX, YR - 0.004, L.cupolaZ], [0, 1, 0], [0, 0, 1]), () => {
    // Local: z up the drum, y forward, x to the crew's RIGHT.
    const S = m.segs(64, 14);
    if (detail === 2) { m.cyl(0.42, 0, h, S, { ch: 0 }); return; }
    m.use(MAT.paintCast, () => {
      const ys = 0.098, sh = 0.013;                                     // slit centre and half height
      const r0 = L.cupolaRadius, r1 = 0.421, r2 = 0.402, ri = 0.330;
      m.lathe([[r0, 0], [r0 - 0.004, 0.016], [r1 + 0.002, 0.026], [r1, ys - sh]], S, { ch: 0.004 });
      m.lathe([[r1, ys + sh], [r1, 0.158], [r1 - 0.012, 0.168], [r2 - 0.004, 0.172], [r2, 0.180], [r2, h - 0.026], [r2 + 0.007, h - 0.022], [r2 + 0.007, h - 0.004], [r2 - 0.004, h], [0.262, h], [0.262, h - 0.03]], S, { ch: 0.003 });
      // Between the slits the drum is solid; at the slits it is a hole 80 mm deep.
      const half = 11 * DEG;
      const centres = Array.from({ length: 5 }, (_, i) => 90 * DEG + i * 72 * DEG);
      for (let i = 0; i < 5; i++) {
        const a0 = centres[i] + half, a1 = centres[i] + 72 * DEG - half;
        m.lathe([[r1, ys - sh], [r1, ys + sh]], m.segs(12, 4), { a0, a1, ch: 0 });
        // A backing a millimetre inside, so no daylight finds the joints between arcs.
        m.lathe([[r1 - 0.0014, ys - sh - 0.005], [r1 - 0.0014, ys + sh + 0.005]], m.segs(24, 4), { a0, a1, ch: 0 });
        // Slit cheeks, sill and lintel, splayed inward.
        const c0 = centres[i] - half, c1 = centres[i] + half, n = m.segs(6, 3);
        for (let k = 0; k < n; k++) {
          const t0 = c0 + (c1 - c0) * k / n, t1 = c0 + (c1 - c0) * (k + 1) / n;
          const p = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
          m.flat(p(r1, t0, ys - sh), p(r1, t1, ys - sh), p(ri, t1, ys - sh - 0.004), p(ri, t0, ys - sh - 0.004));
          m.flat(p(r1, t1, ys + sh), p(r1, t0, ys + sh), p(ri, t0, ys + sh + 0.004), p(ri, t1, ys + sh + 0.004));
        }
        for (const [c, s] of [[c0, 1], [c1, -1]]) {
          const e = (r, z) => [Math.cos(c) * r, Math.sin(c) * r, z];
          const w = [e(r1, ys - sh), e(ri, ys - sh - 0.004), e(ri, ys + sh + 0.004), e(r1, ys + sh)];
          m.flat(...(s > 0 ? w : w.reverse()));
        }
      }
    });
    m.boltCircle(r2x(), 10, 0.011, 0.008, 'slot', 0.31, h);
    // Hinge block for the lid, front right, and the lid's rubber seat.
    m.use(MAT.rubber, () => m.pipe(0.278, 0.264, h - 0.002, h + 0.006, 48, { ch: 0.002 }));
    m.at({ rz: 45 * DEG }, () => {                                      // +x local is front-right
      for (const y of [-0.062, 0.062]) m.at({ p: [0.325, y, h + 0.024] }, () => m.box(0.105, 0.036, 0.050, { ch: 0.006 }));
      m.at({ p: [0.330, 0.088, h + 0.034], rx: 90 * DEG }, () => m.cyl(0.015, 0, 0.176, 14));
      // Spring housing that holds the lid open.
      m.at({ p: [0.335, 0, h + 0.022] }, () => m.use(MAT.paintCast, () => m.lathe([[0.052, -0.02], [0.050, 0.014], [0.03, 0.022], [0, 0.022]], m.segs(20))));
    });
  });
  return m;
}
const r2x = () => 0.340;

/** Glass and darkness inside the cupola's slits. */
export function buildCupolaGlass() {
  const m = new Mesher({ detail: 1 });
  m.at(onto([L.cupolaX, YR - 0.004, L.cupolaZ], [0, 1, 0], [0, 0, 1]), () => {
    for (let i = 0; i < 5; i++) {
      const a = 90 * DEG + i * 72 * DEG;
      m.use(MAT.void, () => m.lathe([[0.372, 0.078], [0.372, 0.118]], 6, { a0: a - 0.30, a1: a + 0.30, ch: 0 }));
      m.use(MAT.soot, () => m.lathe([[0.380, 0.094], [0.380, 0.102]], 6, { a0: a - 0.19, a1: a + 0.19, ch: 0 }));
    }
  });
  return m;
}

/** The lid, authored closed. Pivot is its hinge pin at the front right. */
export function buildCupolaLid(detail) {
  const m = new Mesher({ detail });
  const yL = L.cupolaDrumY - 0.002;
  const hinge = [L.cupolaX - Math.SQRT1_2 * 0.330, yL + 0.032, L.cupolaZ + Math.SQRT1_2 * 0.330];
  m.at(onto([L.cupolaX, yL, L.cupolaZ], [0, 1, 0], [0, 0, 1]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0, 0.002], [0.262, 0.002], [0.285, 0.008], [0.287, 0.022], [0.272, 0.034], [0.19, 0.040], [0, 0.043]], m.segs(48, 14), { ch: 0.004 }));
    if (detail === 2) return;
    // Lock wheel boss, lugs, and the arm that runs to the hinge.
    m.lathe([[0.050, 0.040], [0.047, 0.056], [0.022, 0.062], [0, 0.062]], m.segs(22));
    m.boltCircle(0.215, 3, 0.012, 0.010, 'hex', 0.4, 0.037);
    m.at({ rz: 45 * DEG }, () => {
      m.at({ p: [0.215, 0, 0.044] }, () => m.box(0.250, 0.078, 0.026, { ch: 0.006 }));
      m.at({ p: [0.330, 0, 0.034], rx: 90 * DEG }, () => m.at({ p: [0, 0, -0.040] }, () => m.pipe(0.027, 0.016, 0, 0.080, 18)));
      m.at({ p: [0.12, 0, 0.057] }, () => m.bolt(0.014, 0.010));
    });
  });
  if (detail < 2) handle(m, [L.cupolaX + 0.12, yL + 0.037, L.cupolaZ - 0.12], [0, 1, 0], [0.7, 0, 0.7], 0.14, 0.036);
  return { m, pivot: hinge, yaw: 135 * DEG };
}

/** The loader's hatch: a rounded rectangle on two hinges along its front edge. */
export function buildLoaderLid(detail) {
  const m = new Mesher({ detail });
  const y = YR + 0.022;
  const pivot = [LOADER.x, y + 0.026, LOADER.z + LOADER.d / 2 + 0.030];
  m.at(onto([LOADER.x, y, LOADER.z], [0, 1, 0], [0, 0, -1]), () => {
    m.use(MAT.paintCast, () => {
      m.plate(roundRect(0, 0, LOADER.w, LOADER.d, 0.100, 7), 0.024, { ch: 0.007 });
      if (detail < 2) m.at({ p: [0, 0, 0.024] }, () => m.plate(roundRect(0, 0, LOADER.w - 0.12, LOADER.d - 0.12, 0.065, 6), 0.007, { back: false, ch: 0.005 }));
    });
    if (detail === 2) return;
    for (const x of [-0.098, 0.098]) {                                 // local -y is forward
      m.at({ p: [x, -0.150, 0.036] }, () => m.box(0.056, 0.235, 0.022, { ch: 0.005 }));
      m.at({ p: [x, -(LOADER.d / 2 + 0.030), 0.026], ry: 90 * DEG }, () => m.at({ p: [0, 0, -0.040] }, () => m.cyl(0.024, 0, 0.080, 18, { ch: 0.004 })));
      for (const yy of [-0.075, -0.150]) m.at({ p: [x, yy, 0.047] }, () => m.bolt(0.011, 0.008));
    }
    m.at({ p: [0, 0.110, 0.031] }, () => m.lathe([[0.032, 0], [0.030, 0.012], [0.015, 0.016], [0, 0.016]], m.segs(18)));
  });
  if (detail < 2) handle(m, [LOADER.x + 0.10, y + 0.030, LOADER.z - 0.06], [0, 1, 0], [1, 0, 0], 0.14, 0.036);
  return { m, pivot };
}

// ---------------------------------------------------------------------------
//  Mantlet
// ---------------------------------------------------------------------------
export function buildMantlet(detail) {
  const m = new Mesher({ detail });
  const cy = L.trunnionY, HX = 0.782;
  const zF = 1.387;                                                     // flat face
  m.use(MAT.paintCast, () => {
    // The plan elevation settles it: a plain bar right across the turret, flat in
    // front to its square ends, and standing on the middle of that a round boss
    // with chamfered shoulders. Top and bottom roll back to clear roof and lip.
    const half = [[1.190, 0.168], [1.250, 0.193], [1.342, 0.260], [1.358, 0.2665], [1.374, 0.2655], [1.384, 0.258], [zF, 0.246]];
    const face = detail === 0 ? [0.18, 0.12, 0.06, 0] : detail === 1 ? [0] : [];
    const sec = [...half.map(([z, y]) => [z, -y]), ...face.map((y) => [zF, -y]), ...face.slice(0, -1).reverse().map((y) => [zF, y]), ...half.slice().reverse()];
    slabAcross(m, sec, cy, HX, detail === 0 ? 30 : detail === 1 ? 8 : 2);

    // The boss. Bands are skinned one at a time so the shoulders stay crisp, with
    // a small rolled edge between them.
    const S = m.segs(112, 20);
    const ring = (r, z, lim) => Array.from({ length: S }, (_, i) => {
      const t = i / S * Math.PI * 2, s = Math.sin(t), rr = Math.min(r, lim / Math.max(1e-4, Math.abs(s)));
      return [Math.cos(t) * rr, cy + s * rr, z];
    });
    loftZ(m, [ring(0.414, zF - 0.012, 0.257), ring(0.404, zF + 0.004, 0.2545), ring(0.398, zF + 0.012, 0.2535)]);
    loftZ(m, [ring(0.398, zF + 0.012, 0.2535), ring(0.370, zF + 0.050, 0.247), ring(0.341, zF + 0.090, 0.239)]);
    loftZ(m, [ring(0.341, zF + 0.090, 0.239), ring(0.336, zF + 0.0955, 0.2365), ring(0.328, zF + 0.099, 0.2335)]);
    loftZ(m, [ring(0.328, zF + 0.099, 0.2335), ring(0.280, zF + 0.106, 0.2325), ring(0.2325, zF + 0.114, 0.2315)]);
    // The framed strip at each end: a bar down either side of it.
    if (detail < 2) for (const s of [-1, 1]) for (const [x, w] of [[0.612, 0.016], [0.768, 0.014]]) {
      m.at({ p: [s * x, cy, zF + 0.004] }, () => m.box(w, 0.470, 0.016, { ch: 0.005 }));
    }
    // Bolted ring, then two steps down to the sleeve. Never wider than the casting.
    m.at({ p: [0, cy, 0] }, () => {
      m.lathe([[0.2365, 1.500], [0.2365, 1.528], [0.232, 1.534], [0.203, 1.535], [0.201, 1.584], [0.196, 1.590], [0.189, 1.591], [0.187, 1.646], [0.182, 1.652], [0.176, 1.653]], m.segs(72, 16), { ch: 0.003 });
      if (detail < 2) m.boltCircle(0.219, 8, 0.0135, 0.012, 'hex', 0.39, 1.5335);
    });
  });
  if (detail < 2) {
    // ---- The two objectives of the binocular TZF 9b, left of the gun ----------------------
    for (const x of [0.452, 0.520]) {
      m.at({ p: [x, cy + 0.063, zF] }, () => {
        m.use(MAT.paintCast, () => m.lathe([[0.034, -0.002], [0.032, 0.014], [0.0215, 0.016], [0.0165, 0.002]], m.segs(28), { ch: 0.0015 }));
        m.use(MAT.void, () => m.at({ p: [0, 0, 0.0008] }, () => m.cyl(0.0175, 0, 0.0004, 20, { ch: 0 })));
        m.use(MAT.glass, () => m.at({ p: [0, 0, 0.0014] }, () => m.cyl(0.0150, 0, 0.0004, 16, { ch: 0 })));
      });
    }
    m.use(MAT.paintCast, () => m.at({ p: [0.486, cy + 0.104, zF + 0.010], rx: -10 * DEG }, () => m.box(0.168, 0.008, 0.024)));
    // ---- Coaxial MG 34, right of the gun ------------------------------------------------------
    m.at({ p: [-0.478, cy + 0.063, zF] }, () => {
      m.use(MAT.paintCast, () => m.lathe([[0.058, 0], [0.055, 0.007], [0.036, 0.009], [0.030, -0.004]], m.segs(28), { ch: 0.002 }));
      m.use(MAT.void, () => m.at({ p: [0, 0, 0.0015] }, () => m.cyl(0.0315, 0, 0.0006, 22, { ch: 0 })));
      m.use(MAT.gunSteel, () => m.at({ p: [0, 0, -0.285] }, () => mg34(m)));
    });
    // Lifting-eye sockets on top of the casting, and foundry risers dressed back flush.
    for (const x of [-0.50, 0.50]) m.at(onto([x, cy + 0.253, 1.325], [0, 1, 0.15]), () => m.bolt(0.020, 0.006, 'slot'));
  }
  return m;
}

/** Where the mantlet's thick centre begins to fall back, and where it stops. */
const WING0 = 0.618, WING1 = 0.632;

/** Extrude a (z, dy) section across X, with eased ends. */
function slabAcross(m, sec, cy, hx, n) {
  const N = sec.length;
  const fn = sec.map((a, i) => { const b = sec[(i + 1) % N]; const dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); return [0, -dz / l, dy / l]; });
  const nv = sec.map((_, i) => {
    const p = fn[(i + N - 1) % N], q = fn[i], c = V.dot(p, q);
    return c > 0.72 ? [V.norm(V.add(p, q)), V.norm(V.add(p, q))] : [p, q];
  });
  const e = m.detail === 2 ? 0 : 0.016;
  // Uniform spans, with closer ones where the casting rolls back to its ends.
  const fine = m.detail === 0 ? 4 : m.detail === 1 ? 3 : 0, extra = [];
  for (let i = 0; i <= fine && fine; i++) { const x = WING0 + (WING1 - WING0) * i / fine; extra.push(x, -x); }
  const xs = [...Array.from({ length: n + 1 }, (_, i) => -(hx - e) + 2 * (hx - e) * i / n).filter((x) => !fine || Math.abs(x) < WING0 - 0.01 || Math.abs(x) > WING1 + 0.01), ...extra].sort((a, b) => a - b);
  const zb = sec[0][0], zf = Math.max(...sec.map((q) => q[0])), dep = 0.010 / (zf - zb);
  const uw = (x) => Math.max(0, Math.min(1, (Math.abs(x) - WING0) / (WING1 - WING0)));
  const set = (x) => { const u = uw(x); return 1 - dep * u * u * (3 - 2 * u); };
  const dset = (x) => { const u = uw(x); return -dep * 6 * u * (1 - u) / (WING1 - WING0) * Math.sign(x); };
  const P = (x, i, k = 0) => {
    const z = zb + (sec[i][0] - zb) * set(x), c = [zb + 0.10, 0];
    return [x, cy + sec[i][1] + (c[1] - sec[i][1]) * k, z + (c[0] - z) * k];
  };
  const lean = (v, x, i) => V.norm([-v[2] * (sec[i][0] - zb) * dset(x), v[1] * set(x), v[2]]);
  for (let a = 0; a < xs.length - 1; a++) for (let i = 0; i < N; i++) {
    const j = (i + 1) % N, A = xs[a], B = xs[a + 1];
    m.quad(P(A, i), P(B, i), P(B, j), P(A, j), lean(nv[i][1], A, i), lean(nv[i][1], B, i), lean(nv[j][0], B, j), lean(nv[j][0], A, j));
  }
  for (const s of [-1, 1]) {
    const x0 = s * (hx - e), x1 = s * hx, nx = [s, 0, 0], k = 0.05;
    const mid = [x1, cy + 0.0, zb + 0.10];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const q = [P(x0, i), P(x1, i, k), P(x1, j, k), P(x0, j)];
      const nn = [nv[i][1], nx, nx, nv[j][0]];
      if (s > 0) { m.quad(...q, ...nn, 1, 1, 1, 1); m.tri(q[1], mid, q[2], nx, nx, nx, 0.7, 0, 0.7); }
      else { m.quad(q[3], q[2], q[1], q[0], nn[3], nn[2], nn[1], nn[0], 1, 1, 1, 1); m.tri(q[2], mid, q[1], nx, nx, nx, 0.7, 0, 0.7); }
    }
  }
}

/** Skin a stack of rings along +Z, smooth throughout. */
function loftZ(m, rings) {
  const n = rings[0].length, k = rings.length;
  const N = rings.map((r, i) => r.map((p, j) => {
    const du = V.sub(r[(j + 1) % n], r[(j + n - 1) % n]);
    const dv = V.sub(rings[Math.min(k - 1, i + 1)][j], rings[Math.max(0, i - 1)][j]);
    return V.norm(V.cross(du, dv));
  }));
  for (let i = 0; i < k - 1; i++) for (let j = 0; j < n; j++) {
    const q = (j + 1) % n;
    m.quad(rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j], N[i][j], N[i][q], N[i + 1][q], N[i + 1][j], 0.2, 0.2, 0.2, 0.2);
  }
}

// ---------------------------------------------------------------------------
//  8.8 cm KwK 36 L/56 — the part that recoils
// ---------------------------------------------------------------------------
export function buildBarrel(detail) {
  const m = new Mesher({ detail });
  const cy = L.trunnionY, zM = L.muzzleZ;
  m.at({ p: [0, cy, 0] }, () => {
    const S = m.segs(96, 14);
    m.use(MAT.paint, () => {
      // Fixed sleeve, then the recoiling jacket stepping down twice to the tube.
      m.lathe([
        [0.180, 1.45], [0.180, 1.640], [0.1755, 1.650], [0.1755, 1.690], [0.1700, 1.700],
        [0.1640, 2.315], [0.1560, 2.335], [0.1300, 2.337],
        [0.1280, 2.345], [0.1250, 3.095], [0.1190, 3.115], [0.0960, 3.135],
        [0.0900, 3.150], [0.0885, 3.20], [0.0700, 4.520], [0.0720, 4.535],
      ], S, { ch: 0.004 });
    });
    if (detail < 2) {
      // Collar joints and the witness marks of the clamping ring.
      m.at({ p: [0, 0, 1.655] }, () => m.pipe(0.187, 0.17, 0, 0.032, 48));
      m.boltCircle(0.1815, 0, 0.01, 0.01);
    }
    muzzleBrake(m, zM);
  });
  return m;
}

/** The double-baffle brake: two chambers with real openings through the sides. */
function muzzleBrake(m, zM) {
  const S = m.segs(64, 12);
  const z = (d) => zM - d;                                             // distance back from the face
  if (m.detail === 2) {
    m.lathe([[0.080, z(0.60)], [0.080, z(0.48)], [0.09, z(0.42)], [0.155, z(0.27)], [0.122, z(0.20)], [0.122, z(0.02)], [0.06, z(0)], [0, z(0)]], S, { ch: 0 });
    return;
  }
  // Measured off the side and plan elevations, distances back from the face:
  // front drum r .123 to .21, a sharp ring r .157 at .27, then a cone down to
  // the collars at .425-.60. Behind the ring the cheeks are cut back flatter.
  const PR = [[0.050, 0.122], [0.205, 0.122], [0.226, 0.140], [0.250, 0.156], [0.292, 0.156], [0.318, 0.146], [0.372, 0.114], [0.430, 0.090]];
  const rO = (d) => {
    let i = 0; while (i < PR.length - 2 && d > PR[i + 1][0]) i++;
    const t = smooth(0, 1, (d - PR[i][0]) / (PR[i + 1][0] - PR[i][0]));
    return PR[i][1] + (PR[i + 1][1] - PR[i][1]) * t;
  };
  const cheek = (d) => 0.170 - 0.048 * smooth(0.262, 0.350, d);
  /** One chamber: top and bottom shells, with a clear window through both cheeks. */
  const drum = (za, zb, half) => {
    // Same facets as the rings either side, or hairlines open between them.
    const nT = m.detail === 0 ? 44 : 8, nA = S / 2;
    const rows = [];
    for (let i = 0; i <= nT; i++) {
      // Rows crowd toward the ends, where the window's corners turn.
      const t = (1 - Math.cos(Math.PI * i / nT)) / 2, d = za + (zb - za) * t, r = rO(d), ri = Math.max(0.060, r - 0.030);
      // It ends flat, against the baffle, not in a point.
      const u = (2 * t - 1) * 0.985, h = half(t) * Math.pow(1 - Math.pow(Math.abs(u), 4), 1 / 3);
      rows.push({ d, r, ri, w: Math.asin(Math.min(0.94, h / r)), wi: Math.asin(Math.min(0.94, h / ri)), g: (rO(d + 0.003) - rO(d - 0.003)) / 0.006 });
    }
    const out = (p, a) => [Math.sign(Math.cos(a)) * Math.min(Math.abs(Math.cos(a) * p.r), cheek(p.d)), Math.sin(a) * p.r, z(p.d)];
    const inn = (p, a) => [Math.cos(a) * p.ri, Math.sin(a) * p.ri, z(p.d)];
    for (const c of [Math.PI / 2, -Math.PI / 2]) for (let i = 0; i < nT; i++) {
      const p = rows[i], q = rows[i + 1];
      const A = (w, k) => c + (Math.PI / 2 - w) * (2 * k / nA - 1);
      for (let k = 0; k < nA; k++) {
        const n = (row, kk) => { const x = A(row.w, kk); return V.norm([Math.cos(x), Math.sin(x), row.g]); };
        const e = (kk) => (kk === 0 || kk === nA ? 0.55 : 0);
        m.quad(out(p, A(p.w, k)), out(p, A(p.w, k + 1)), out(q, A(q.w, k + 1)), out(q, A(q.w, k)),
          n(p, k), n(p, k + 1), n(q, k + 1), n(q, k), e(k), e(k + 1), e(k + 1), e(k));
        const o = (row, kk) => { const x = A(row.wi, kk); return [-Math.cos(x), -Math.sin(x), 0]; };
        m.use(MAT.soot, () => m.quad(inn(p, A(p.wi, k + 1)), inn(p, A(p.wi, k)), inn(q, A(q.wi, k)), inn(q, A(q.wi, k + 1)), o(p, k + 1), o(p, k), o(q, k), o(q, k + 1)));
      }
      for (const kk of [0, nA]) {
        // The thickness of the casting, round the edge of the window. It faces
        // the middle of the window, whichever edge this is.
        const v = [inn(p, A(p.wi, kk)), out(p, A(p.w, kk)), out(q, A(q.w, kk)), inn(q, A(q.wi, kk))];
        const mid = [v[0][0], 0, z((za + zb) / 2)], cen = V.mul(V.add(V.add(v[0], v[1]), V.add(v[2], v[3])), 0.25);
        let f = V.cross(V.sub(v[1], v[0]), V.sub(v[3], v[0]));
        if (Math.hypot(...f) < 1e-9) f = V.cross(V.sub(v[2], v[1]), V.sub(v[3], v[2]));
        f = V.norm(f);
        if (V.dot(f, V.sub(mid, cen)) >= 0) m.quad(v[0], v[1], v[2], v[3], f, f, f, f, 0.1, 0.7, 0.7, 0.1);
        else { f = V.mul(f, -1); m.quad(v[3], v[2], v[1], v[0], f, f, f, f, 0.1, 0.7, 0.7, 0.1); }
      }
    }
  };
  m.use(MAT.paint, () => m.lathe([[0.0722, z(0.775)], [0.0722, z(0.596)]], S, { ch: 0 }));
  m.use(MAT.paintCast, () => {
    // Two locking collars, then the neck.
    m.lathe([[0.070, z(0.604)], [0.083, z(0.600)], [0.083, z(0.558)], [0.077, z(0.553)], [0.077, z(0.540)], [0.083, z(0.535)], [0.083, z(0.492)], [0.078, z(0.486)], [0.079, z(0.470)], [0.090, z(0.430)]], S, { ch: 0.003 });
    drum(0.430, 0.262, (t) => 0.046 + 0.028 * smooth(0, 0.55, t));     // rear chamber: its window narrows aft
    // The solid ring between the chambers.
    const ring = [];
    ring.push([rO(0.268) - 0.0016, z(0.272)]);
    for (const d of [0.262, 0.250, 0.238, 0.226, 0.2155]) ring.push([rO(d), z(d)]);
    ring.push([rO(0.210) - 0.0016, z(0.206)]);
    m.lathe(ring, S, { ch: 0 });
    drum(0.2155, 0.050, () => 0.071);
    m.lathe([[0.1204, z(0.060)], [0.122, z(0.050)], [0.1225, z(0.020)], [0.117, z(0.006)], [0.108, z(0.0005)], [0.066, z(0)], [0.060, z(0.003)], [0.0555, z(0.012)], [0.0555, z(0.051)]], S, { ch: 0.002 });
  });
  // The faces the gas turns against. Between them there is nothing but air.
  m.use(MAT.soot, () => {
    m.lathe([[rO(0.430), z(0.430)], [0.0465, z(0.430)], [0.0455, z(0.62)], [0, z(0.62)]], m.segs(32), { ch: 0 });
    m.lathe([[0.050, z(0.262)], [rO(0.262), z(0.262)]], S, { ch: 0 });
    m.lathe([[rO(0.2155), z(0.2155)], [0.050, z(0.2155)]], S, { ch: 0 });
    m.lathe([[0.0555, z(0.050)], [rO(0.050), z(0.050)]], S, { ch: 0 });
    m.lathe([[0.050, z(0.2155)], [0.0475, z(0.222)], [0.0475, z(0.256)], [0.050, z(0.262)]].reverse(), m.segs(28), { ch: 0 });
  });
}
void DEG;
