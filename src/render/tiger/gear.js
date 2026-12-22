// ===========================================================================
//  RUNNING GEAR
//
//  Eight torsion-bar stations a side, 0.516 m apart, three rubber-tyred wheels
//  on each. Wheels 0.80 m across on a 0.516 m pitch cannot all sit in line, so
//  the stations alternate: odd ones carry a wheel right at the outer edge of the
//  track and a pair near the middle; even ones carry a pair just inboard of that
//  and a single at the inner edge. Seen from the side that is four whole wheels
//  with the next four showing between them, a hand's breadth further in, which is
//  exactly what the photographs show and what a single row of rings can never be.
//
//  The track is 96 links of Kgs 63/725/130. It has no return rollers to run on:
//  the top run lies on the wheels.
// ===========================================================================

import { L } from '../../data/tiger1h.js';
import { Mesher, MAT, DEG, V, xf, onto, arc2, circle2, rect2 } from './kit.js';

export const STATIONS_Z = Array.from({ length: 8 }, (_, i) => L.firstWheelZ - i * (L.trackContact / 7));
export const TRACK_T = 0.026;                 // links' pin line above their running face... below
export const WHEEL_Y = L.roadWheelDia / 2 + 0.046;

/** Lateral wheel positions: [x, facing]. Facing +1 shows its hollow side outward. */
const ODD = [[1.716, 1], [1.449, 1], [1.373, -1]];
const EVEN = [[1.630, -1], [1.555, 1], [1.246, 1]];

export function wheelLayout() {
  const out = [];
  STATIONS_Z.forEach((z, i) => {
    for (const [x, f] of (i % 2 === 0 ? ODD : EVEN)) out.push({ x, y: WHEEL_Y, z, f, station: i });
  });
  return out;
}

// All wheels are authored on the local Z axis with +Z outboard, at the origin.

/** One 800 x 75 rubber-tyred road wheel: a deep pressed dish. */
export function buildRoadWheel(detail) {
  const m = new Mesher({ detail });
  m.coarse = detail > 0;
  const S = m.segs(64, 14);
  const R = L.roadWheelDia / 2, w = 0.0375;
  m.use(MAT.rubber, () => m.lathe([
    [0.352, -w + 0.004], [0.362, -w], [0.388, -w + 0.001], [R, -w + 0.012], [R, w - 0.012], [0.388, w - 0.001], [0.362, w], [0.352, w - 0.004],
  ], S, { ch: 0.002 }));
  if (detail === 2) {
    m.lathe([[0, -0.03], [0.352, -0.03]], S, { ch: 0 }); m.lathe([[0.352, 0.03], [0, -0.01]], S, { ch: 0 });
    return m;
  }
  // The outer face: rim flange, bead, then the cone falling away to the hub.
  m.lathe([
    [0.353, 0.031], [0.350, 0.036], [0.334, 0.036], [0.329, 0.030], [0.324, 0.016], [0.316, 0.009],
    [0.232, -0.016], [0.142, -0.034], [0.134, -0.030], [0.128, -0.026], [0.076, -0.026],
  ], S, { ch: 0.003 });
  // The back of the pressing.
  m.lathe([
    [0.076, -0.040], [0.130, -0.040], [0.146, -0.046], [0.236, -0.028], [0.312, -0.004], [0.322, -0.010], [0.330, -0.026], [0.336, -0.034], [0.350, -0.034], [0.353, -0.029],
  ], S, { ch: 0.003 });
  // Hub: bolted flange, barrel, and the recessed end cap.
  m.lathe([[0.120, -0.026], [0.118, -0.014], [0.086, -0.012], [0.080, 0.012], [0.074, 0.020], [0.058, 0.020], [0.054, 0.012], [0.054, -0.010]], m.segs(36, 10), { ch: 0.003 });
  m.use(MAT.iron, () => m.lathe([[0.054, -0.010], [0.034, -0.010], [0.030, -0.002], [0.012, 0.0], [0, 0.0]], m.segs(24, 8), { ch: 0.002 }));
  m.boltCircle(0.103, 6, 0.0125, 0.012, 'hex', 0.26, -0.0132);
  if (detail === 0) m.use(MAT.iron, () => { m.boltCircle(0.044, 6, 0.006, 0.005, 'hex', 0, -0.0098); });
  // Back of the hub.
  // On half the outermost wheels this is the side the world sees: the same
  // ringed hub, standing proud instead of sunk.
  m.lathe([[0, -0.052], [0.030, -0.052], [0.034, -0.060], [0.052, -0.060], [0.057, -0.070], [0.074, -0.070], [0.080, -0.060], [0.086, -0.050], [0.118, -0.049], [0.121, -0.038]], m.segs(36, 8), { ch: 0.002 });
  if (detail < 2) m.at({ ry: Math.PI }, () => { m.boltCircle(0.103, 6, 0.0125, 0.012, 'hex', 0.26, 0.049); if (detail === 0) m.use(MAT.iron, () => m.boltCircle(0.043, 6, 0.006, 0.005, 'hex', 0, 0.0595)); });
  return m;
}

/** Drive sprocket: two toothed rings on an open ten-spoked wheel. */
export function buildSprocket(detail) {
  const m = new Mesher({ detail });
  const S = m.segs(60, 16);
  const X = 0.268;                                  // ring centre lines either side of the track's
  const teeth = 20;
  const Rp = teeth * L.trackPitch / (2 * Math.PI);   // pitch radius, on the pins
  // ---- Tooth rings ---------------------------------------------------------------------
  const tooth = [];
  const root = Rp - 0.034, tip = Rp + 0.030;
  for (let i = 0; i < teeth; i++) {
    const c = i / teeth * Math.PI * 2, u = Math.PI * 2 / teeth;
    if (detail === 2) { tooth.push([Math.cos(c) * Rp, Math.sin(c) * Rp]); continue; }
    for (const [da, r] of [[-0.50, root], [-0.34, root + 0.003], [-0.245, root + 0.018], [-0.165, Rp + 0.010], [-0.085, tip], [0.085, tip], [0.165, Rp + 0.010], [0.245, root + 0.018], [0.34, root + 0.003]]) {
      tooth.push([Math.cos(c + da * u) * r, Math.sin(c + da * u) * r]);
    }
  }
  for (const s of [1, -1]) {
    m.at({ p: [0, 0, s * X - 0.016] }, () => {
      m.use(MAT.trackSteel, () => m.plate(tooth, 0.032, { holes: [circle2(0, 0, 0.318, 40)], ch: 0.004, band: 0, maxEdge: 0 }));
      if (detail < 2) m.use(MAT.steel, () => {
        m.boltCircle(0.344, 20, 0.0125, 0.010, 'hex', 0.157, 0.032);
        if (detail === 0) m.at({ rx: Math.PI }, () => m.boltCircle(0.344, 20, 0.0125, 0.010, 'hex', 0.157, 0));
      });
    });
  }
  if (detail === 2) { m.cyl(0.32, -X, X, S, { ch: 0 }); return m; }
  // ---- Outer wheel: a dished casting with ten windows ---------------------------------------
  const spokes = 10, win = [];
  for (let i = 0; i < spokes; i++) {
    const c = (i + 0.5) / spokes * Math.PI * 2, r0 = 0.166, r1 = 0.300;
    const h0 = 0.030 / r0, h1 = 0.0165 / r1 * 1.15, half = Math.PI / spokes;
    const w = [];
    w.push(...arc2(0, 0, r1, c - half + h1, c + half - h1, 5));
    w.push([Math.cos(c + half - h0) * (r0 + 0.012), Math.sin(c + half - h0) * (r0 + 0.012)]);
    w.push(...arc2(0, 0, r0, c + half - h0 * 1.25, c - half + h0 * 1.25, 3));
    w.push([Math.cos(c - half + h0) * (r0 + 0.012), Math.sin(c - half + h0) * (r0 + 0.012)]);
    win.push(w);
  }
  const dish = (x, y) => { const r = Math.hypot(x, y); return -0.030 * Math.max(0, Math.min(1, (0.322 - r) / 0.16)) ** 1.2; };
  for (const s of [1, -1]) {
    m.at({ p: [0, 0, s * (X - 0.004)], ry: s > 0 ? 0 : Math.PI }, () => {
      m.use(MAT.paintCast, () => m.plate(circle2(0, 0, 0.332, 60), 0.022, { holes: win, ch: 0.004, band: 0.008, lift: dish, liftAll: true }));
      if (s > 0) {
        // Raised ribs down each spoke.
        for (let i = 0; i < spokes; i++) {
          const a = i / spokes * Math.PI * 2;
          m.at({ rz: a, p: [0, 0, 0] }, () => m.use(MAT.paintCast, () => m.at({ p: [0.232, 0, 0.012], ry: -0.18 }, () => m.box(0.140, 0.011, 0.034, { ch: 0.003 }))));
        }
      }
    });
  }
  // ---- Hub: stepped, bolted, domed ------------------------------------------------------------
  m.use(MAT.paintCast, () => {
    m.at({ p: [0, 0, X - 0.030] }, () => {
      m.lathe([[0.178, -0.01], [0.176, 0.020], [0.150, 0.030], [0.138, 0.034], [0.132, 0.058], [0.112, 0.070], [0.066, 0.074], [0.060, 0.092], [0.036, 0.100], [0, 0.102]], m.segs(48, 14), { ch: 0.004 });
      m.boltCircle(0.119, 6, 0.0185, 0.017, 'hex', 0.1, 0.0635);
      if (detail === 0) m.boltCircle(0.162, 10, 0.011, 0.009, 'hex', 0.31, 0.0265);
      m.boltCircle(0.047, 4, 0.007, 0.006, 'hex', 0.5, 0.0955);
    });
  });
  // Drum joining the rings, set well back in the shade.
  m.use(MAT.paintDark, () => {
    m.pipe(0.312, 0.296, -X + 0.01, X - 0.01, 48);
    m.lathe([[0.19, X - 0.05], [0.15, X - 0.12], [0.15, -X + 0.12], [0.19, -X + 0.05]].reverse(), m.segs(28), { ch: 0 });
    m.lathe([[0.296, 0.012], [0, 0.012]], m.segs(28), { ch: 0 }); m.lathe([[0, -0.012], [0.296, -0.012]], m.segs(28), { ch: 0 });
  });
  return m;
}

/** The idler: twin steel rims on eight webs. */
export function buildIdler(detail) {
  const m = new Mesher({ detail });
  const S = m.segs(72, 16), R = L.idlerDia / 2;
  if (detail === 2) { m.cyl(R, -0.12, 0.12, S, { ch: 0 }); return m; }
  for (const s of [1, -1]) {
    m.at({ p: [0, 0, s * 0.118], ry: s > 0 ? 0 : Math.PI }, () => {
      m.use(MAT.steel, () => m.lathe([[R - 0.006, -0.034], [R, -0.028], [R, 0.028], [R - 0.006, 0.034]], S, { ch: 0.002 }));
      m.use(MAT.paintCast, () => {
        m.lathe([[R - 0.006, 0.034], [R - 0.036, 0.032], [R - 0.042, 0.020], [R - 0.046, -0.004]], S, { ch: 0.003 });
        m.lathe([[R - 0.046, -0.02], [R - 0.036, -0.034], [R - 0.006, -0.034]], S, { ch: 0.003 });
        const holes = [];
        for (let i = 0; i < 8; i++) {
          const c = (i + 0.5) / 8 * Math.PI * 2, half = Math.PI / 8;
          holes.push([...arc2(0, 0, R - 0.074, c - half + 0.09, c + half - 0.09, 6), ...arc2(0, 0, 0.140, c + half - 0.20, c - half + 0.20, 3)]);
        }
        m.at({ p: [0, 0, -0.014] }, () => m.plate(circle2(0, 0, R - 0.040, 72), 0.014, { holes, ch: 0.003, band: 0.006 }));
        for (let i = 0; i < 8; i++) m.at({ rz: i / 8 * Math.PI * 2 }, () => m.at({ p: [(0.10 + R - 0.044) / 2, 0, 0.010] }, () => m.box(R - 0.144, 0.010, 0.034, { ch: 0.003 })));
        if (s > 0) {
          m.lathe([[0.118, 0.0], [0.114, 0.030], [0.098, 0.044], [0.092, 0.070], [0.070, 0.090], [0.030, 0.100], [0, 0.101]], m.segs(36), { ch: 0.004 });
          m.boltCircle(0.106, 8, 0.0105, 0.009, 'hex', 0.2, 0.036);
        }
      });
    });
  }
  m.use(MAT.paintDark, () => m.cyl(0.092, -0.12, 0.12, 24));
  return m;
}

/** What does not turn: arms, bump stops, final-drive casing, idler crank. Left side. */
export function buildSuspension(m) {
  if (m.detail === 2) return;
  const T = L.hullHalfWL;
  STATIONS_Z.forEach((z, i) => {
    // Torsion-bar housing on the tub, the trailing arm, and the wheel axle.
    const piv = [T, 0.585, z + 0.285];
    m.at(onto(piv, [1, 0, 0]), () => {
      m.use(MAT.paintCast, () => m.lathe([[0.112, -0.002], [0.108, 0.030], [0.084, 0.040], [0.076, 0.066], [0, 0.068]], m.segs(26)));
      m.boltCircle(0.096, 6, 0.010, 0.008, 'hex', 0.3, 0.032);
    });
    const a = [T + 0.075, piv[1], piv[2]], b = [T + 0.075, WHEEL_Y, z];
    m.use(MAT.paintCast, () => {
      const d = V.norm(V.sub(b, a)), l = V.len(V.sub(b, a));
      m.at(xf({ p: a, u: d, v: V.cross([1, 0, 0], d) }), () => {
        m.at({ p: [0, 0, -0.026] }, () => m.plate([...arc2(0, 0, 0.078, Math.PI * 0.55, Math.PI * 1.45, 6), ...arc2(l, 0, 0.066, -Math.PI * 0.45, Math.PI * 0.45, 6)], 0.052, { ch: 0.009, band: 0 }));
      });
    });
    m.use(MAT.iron, () => m.at(onto([T + 0.07, WHEEL_Y, z], [1, 0, 0]), () => m.cyl(0.050, 0, (i % 2 === 0 ? 1.70 : 1.60) - T - 0.07, 20)));
    if (i === 0 || i === 1 || i === 6 || i === 7) {
      m.at({ p: [T + 0.045, 0.845, z + 0.02] }, () => { m.box(0.09, 0.055, 0.13); m.use(MAT.rubber, () => m.at({ p: [0.02, -0.044, 0] }, () => m.box(0.07, 0.035, 0.09, { ch: 0.012 }))); });
    }
  });
  // Final drive: the big bolted casing the sprocket hangs on.
  m.at(onto([T, L.sprocketY, L.sprocketZ], [1, 0, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.350, -0.002], [0.346, 0.028], [0.318, 0.040], [0.300, 0.110], [0.250, 0.140], [0.16, 0.148], [0.15, 0.24], [0, 0.24]], m.segs(48)));
    m.boltCircle(0.332, 16, 0.014, 0.011, 'hex', 0.1, 0.033);
  });
  // Idler crank.
  m.at(onto([T, L.idlerY, L.idlerZ], [1, 0, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.140, -0.002], [0.136, 0.040], [0.100, 0.052], [0.088, 0.30], [0, 0.30]], m.segs(28)));
    m.boltCircle(0.120, 8, 0.011, 0.009, 'hex', 0.1, 0.042);
  });
}

// ---------------------------------------------------------------------------
//  Track
// ---------------------------------------------------------------------------

/**
 * One link, authored at the origin: +X across the track (outboard), +Y out of
 * the GROUND face, +Z along the run. The pin line is at y = 0.
 */
export function buildLink(detail) {
  const m = new Mesher({ detail });
  m.maxEdge = 0; m.coarse = true;
  const W = L.trackWidth, P = L.trackPitch, hw = W / 2;
  if (detail === 2) {
    m.use(MAT.trackSteel, () => { m.at({ p: [0, 0.0, 0] }, () => m.box(W, 0.040, P * 0.92)); m.at({ p: [0, 0.028, 0] }, () => m.box(W * 0.96, 0.024, 0.036)); });
    return m;
  }
  const out = [0, 1, 0];
  m.use(MAT.trackSteel, () => {
    // Web: a thin plate with the sprocket slots and four lightening windows.
    const z = 0.043;
    const holes = [];
    for (const x of [-0.268, 0.268]) holes.push(rect2(x - 0.030, -0.026, x + 0.030, 0.026));
    for (const x of [-0.160, 0, 0.160]) holes.push(rect2(x - 0.046, -0.030, x + 0.046, -0.002));
    m.at(xf({ p: [0, -0.012, 0], u: [1, 0, 0], v: [0, 0, -1] }), () => m.plate(rect2(-hw + 0.012, -z, hw - 0.012, z), 0.018, { holes, ch: 0.0025, band: 0 }));

    // The grouser: one bold bar the full width, sharp-shouldered, a little broken.
    m.at(xf({ p: [-hw + 0.004, 0, 0.018], u: [0, 0, -1], v: [0, 1, 0] }), () => {
      m.plate([[-0.018, 0.002], [0.018, 0.002], [0.0135, 0.034], [0.009, 0.040], [-0.009, 0.040], [-0.0135, 0.034]].map(([a, b]) => [a, b]), W - 0.008, { ch: 0.004, band: 0 });
    });
    // Chevron ribs filling the bay behind it.
    if (detail === 0) for (const x of [-0.300, -0.190, -0.080, 0.080, 0.190, 0.300]) {
      const s = Math.sign(x);
      m.at({ p: [x, 0.014, -0.024], ry: s * 0.42 }, () => m.box(0.012, 0.022, 0.058, { ch: 0 }));
    }
    // Hinge knuckles: five on the leading edge, six on the trailing, interleaved.
    const kn = (xs, zz) => { for (const [a, b] of xs) m.at({ p: [a, 0, zz], ry: 90 * DEG }, () => m.cyl(0.0165, 0, b - a, detail === 0 ? 10 : 5, { ch: 0 })); };
    const cell = (W - 0.016) / 11;
    const A = [], B = [];
    for (let i = 0; i < 11; i++) { const x = -hw + 0.008 + i * cell; (i % 2 ? A : B).push([x + 0.0015, x + cell - 0.0015]); }
    kn(A, P / 2); kn(B, -P / 2);
    // Arms from the web out to each knuckle.
    if (detail === 0) for (const [xs, s] of [[A, 1], [B, -1]]) for (const [a, b] of xs) {
      m.at({ p: [(a + b) / 2, -0.003, s * 0.050] }, () => m.box(b - a - 0.004, 0.016, 0.026, { ch: 0 }));
    }
    // Two guide horns on the running face, that keep the wheels between them.
    for (const x of [-0.086, 0.086]) {
      m.at(xf({ p: [x - 0.010, 0, 0.002], u: [0, 0, 1], v: [0, -1, 0] }), () => {
        m.plate([[-0.040, 0.008], [0.036, 0.008], [0.016, 0.082], [0.006, 0.092], [-0.012, 0.090], [-0.020, 0.080]], 0.020, { ch: 0.004, band: 0 });
      });
    }
  });
  // Polished by the wheels: two bright paths on the running face, and the crown
  // of the grouser where it meets the ground.
  m.use(MAT.trackBright, () => {
    for (const [x0, x1] of [[0.112, 0.340], [-0.064, 0.064], [-0.340, -0.112]]) {
      m.at(xf({ p: [(x0 + x1) / 2, -0.0120, 0.008], u: [1, 0, 0], v: [0, 0, 1] }), () => m.plate(rect2(-(x1 - x0) / 2, -0.026, (x1 - x0) / 2, 0.026), 0.0012, { back: false, ch: 0, band: 0 }));
    }
    m.at(xf({ p: [0, 0.0402, 0.018], u: [1, 0, 0], v: [0, 0, -1] }), () => m.plate(rect2(-hw + 0.010, -0.0075, hw - 0.010, 0.0075), 0.0006, { back: false, ch: 0, band: 0 }));
  });
  // Pin heads and their washers, at both edges.
  m.use(MAT.steel, () => {
    for (const s of [-1, 1]) m.at(onto([s * (hw - 0.0075), 0, -P / 2], [s, 0, 0]), () => { m.cyl(0.0115, 0, 0.0075, 10, { ch: 0.002 }); });
  });
  void out;
  return m;
}

/** Height of the pin line above whatever the running face rests on. */
const PIN = 0.013;
const GROUSER = 0.040;

/**
 * The loop, as a closed polyline of {y, z} on the pin line, starting under the
 * first road wheel and running rearward along the ground.
 */
export function trackPath() {
  const Rw = L.roadWheelDia / 2 + PIN;
  const Rs = 20 * L.trackPitch / (2 * Math.PI);
  const Ri = L.idlerDia / 2 + PIN;
  const gy = GROUSER;                                       // pins, with the cleats on the ground
  const zf = STATIONS_Z[0], zr = STATIONS_Z[7];
  const S = { z: L.sprocketZ, y: L.sprocketY, r: Rs }, I = { z: L.idlerZ, y: L.idlerY, r: Ri };
  const wF = { z: zf, y: gy + Rw, r: Rw }, wR = { z: zr, y: gy + Rw, r: Rw };

  // External tangent between two circles, on the side `s` of the direction a->b.
  const tangent = (a, b, s) => {
    const dz = b.z - a.z, dy = b.y - a.y, d = Math.hypot(dz, dy);
    const th = Math.atan2(dy, dz), be = Math.acos((a.r - b.r) / d);
    const an = th + s * be;
    return [{ z: a.z + Math.cos(an) * a.r, y: a.y + Math.sin(an) * a.r }, { z: b.z + Math.cos(an) * b.r, y: b.y + Math.sin(an) * b.r }];
  };
  const pts = [];
  const push = (p) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(p.z - l.z, p.y - l.y) > 1e-4) pts.push({ z: p.z, y: p.y }); };
  const line = (a, b, n = 6, sag = 0) => { for (let i = 0; i <= n; i++) { const t = i / n; push({ z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t) }); } };
  const arc = (c, a, b, dir, n = 20) => {
    let t0 = Math.atan2(a.y - c.y, a.z - c.z), t1 = Math.atan2(b.y - c.y, b.z - c.z);
    if (dir > 0) while (t1 < t0) t1 += Math.PI * 2; else while (t1 > t0) t1 -= Math.PI * 2;
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; push({ z: c.z + Math.cos(t) * c.r, y: c.y + Math.sin(t) * c.r }); }
  };

  // Ground run, first wheel to last.
  line({ z: zf, y: gy }, { z: zr, y: gy }, 40);
  // Up to the idler, round the back of it, and forward along the top.
  const a = tangent(wR, I, 1), up = a[0].y < wR.y ? a : tangent(wR, I, -1);
  arc(wR, { z: zr, y: gy }, up[0], up[0].z < zr ? -1 : 1, 8);
  // The top run: off the idler, resting on every wheel it can reach with a
  // little slack between, then a long curve up on to the sprocket.
  const topY = gy + 2 * Rw;
  const rest = STATIONS_Z.slice(1).reverse();                 // stations 8..2, rear to front
  const first = { z: rest[0], y: gy + Rw, r: Rw }, last = { z: rest[rest.length - 1], y: gy + Rw, r: Rw };
  const pick = (c, d) => { const t1 = tangent(c, d, 1), t2 = tangent(c, d, -1); return t1[0].y > t2[0].y ? t1 : t2; };
  const offI = pick(I, first), onS = pick(last, S);
  line(up[0], up[1], 5);
  arc(I, up[1], offI[0], -1, 22);
  line(offI[0], offI[1], 6, 0.004);
  for (let i = 0; i < rest.length - 1; i++) line({ z: rest[i], y: topY }, { z: rest[i + 1], y: topY }, 8, 0.007);
  line({ z: rest[rest.length - 1], y: topY }, onS[0], 2);
  line(onS[0], onS[1], 12, 0.034);
  // Round the front of the sprocket and back down to the first wheel.
  const dn1 = tangent(S, wF, 1), dn2 = tangent(S, wF, -1), dn = dn1[0].y < dn2[0].y ? dn1 : dn2;
  arc(S, onS[1], dn[0], -1, 26);
  line(dn[0], dn[1], 8, 0.004);
  arc(wF, dn[1], { z: zf, y: gy }, -1, 6);

  const seg = []; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], d = Math.hypot(q.z - p.z, q.y - p.y);
    if (d < 1e-6) continue;
    seg.push({ a: p, b: q, d, at: len }); len += d;
  }
  return { segments: seg, length: len };
}

/** Position on the loop at arc length s. */
export function sampleTrack(path, s) {
  const Ln = path.length; s = ((s % Ln) + Ln) % Ln;
  let lo = 0, hi = path.segments.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (path.segments[mid].at <= s) lo = mid; else hi = mid - 1; }
  const g = path.segments[lo], t = (s - g.at) / g.d;
  return { z: g.a.z + (g.b.z - g.a.z) * t, y: g.a.y + (g.b.y - g.a.y) * t };
}
void rect2;
