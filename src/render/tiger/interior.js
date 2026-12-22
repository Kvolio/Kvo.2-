// ===========================================================================
//  FIGHTING COMPARTMENT — geometry
//
//  Built with the same mesher as the outside, to the same standard, because the
//  player spends the game in it. Vehicle coordinates throughout: +X is the
//  crew's left, +Y up, +Z forward.
//
//  References: docs/reference/interior. The plan view of the opened model gives
//  the breech, the guard, the balance cylinder on the right wall and the rounds
//  lying fore and aft in the sponsons; the cutaway gives the spent-case box, the
//  gearbox and the depth of the platform.
//
//  Painted ivory above the sponson floor, red oxide primer below it.
// ===========================================================================

import { Mesher, MAT, V, DEG, xf, onto, spline, filletPath, arc2, roundRect } from './kit.js';
import { L, STATIONS, AMMO_RACKS, BOW_MG } from '../../data/tiger1h.js';

const CZ = L.turretCentreZ;
const RI = L.turretRadius - 0.082;                 // inside of the wall
const ZF = L.turretFrontZ - 0.09;                  // inside of the front
const ROOF_IN = L.turretRoofY - 0.034;      // just under the armour's own inner face
const FLOOR = L.turretFloorY;
const HULL_IN = L.hullRoofY - 0.028;
const FIRE = -1.02;                                // firewall
const FRONT = 2.14;                                // inside of the driver's plate
const TUB = L.hullHalfWL - 0.065;                  // inside of the tub wall
const PAN = L.hullHalfWU - 0.085;                  // inside of the pannier wall
const SPON = (L.sponsonFloorY + L.sponsonFloorFrontY) / 2 + 0.025;

export const GUN_PIVOT = [0, L.trunnionY, L.trunnionZ];
export const INTERIOR_ORDER = ['iTurret', 'iCupola', 'iGun', 'iBreech', 'iHull', 'iSeat', 'iRound', 'iElev', 'iTrav', 'iSteer'];

const col = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mk = (h, rough, metal, cast = 0.2, wear = 1) => ({ color: col(h), rough, metal, paint: 0, cast, wear });
const PRIMER = mk(0x6e3527, 0.85, 0, 0.4);
const GREY = mk(0x3d423f, 0.58, 0.16, 0.4);        // breech, gearbox, optics: dark grey-green
const BLACK = mk(0x1b1b1a, 0.62, 0.12, 0.2);
const BRASS = mk(0x9a7636, 0.34, 0.85, 0);
const LEATHER = mk(0x3a2618, 0.72, 0, 0.5);
const GREEN = mk(0x3e4a33, 0.7, 0.1, 0.3);
const RED = mk(0x8a1f18, 0.55, 0.1, 0.1);
const WHITE = mk(0xcfcabb, 0.6, 0, 0);
const SHELL = mk(0x26272b, 0.5, 0.3, 0);

const rect2 = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const circ = (x, y, r, n) => arc2(x, y, r, 0, Math.PI * 2 * (n - 1) / n, n - 1);
/** A sheet seen from one side only: +z of `n` faces the crew. */
const sheet = (m, p, n, up, w, h, o = {}) => m.at(onto(p, n, up), () => m.plate(rect2(-w / 2, -h / 2, w / 2, h / 2), 0.008, { back: false, sides: false, ch: 0, band: 0, ...o }));
/** A quad wound to face `n`. */
const quadTo = (m, a, b, c, d, na, nb, nc, nd) => {
  if (V.dot(V.cross(V.sub(b, a), V.sub(c, a)), na) >= 0) m.quad(a, b, c, d, na, nb, nc, nd);
  else m.quad(d, c, b, a, nd, nc, nb, na);
};

/** Inside of the turret wall in plan, left cheek round the back to the right. */
const PLAN = (() => {
  const xc = 0.785, t = Math.atan2(xc, ZF - CZ) + Math.acos(RI / Math.hypot(xc, ZF - CZ)), out = [];
  const xt = Math.sin(t) * RI, zt = CZ + Math.cos(t) * RI;
  for (let i = 0; i < 7; i++) out.push([xc + (xt - xc) * i / 7, ZF + (zt - ZF) * i / 7]);
  for (let i = 0; i <= 44; i++) { const a = t + (2 * Math.PI - 2 * t) * i / 44; out.push([Math.sin(a) * RI, CZ + Math.cos(a) * RI]); }
  for (let i = 6; i >= 0; i--) out.push([-(xc + (xt - xc) * i / 7), ZF + (zt - ZF) * i / 7]);
  return out;
})();
const roofAt = (z) => (z <= L.turretRoofBreakZ ? 0 : (L.turretRoofFrontY - L.turretRoofY)
  * (z - L.turretRoofBreakZ) / (L.turretFrontZ - L.turretRoofBreakZ)) + ROOF_IN;

/** A point on the inner wall at plan angle `a` from +z toward +x, and the way in. */
function wall(a, y) {
  let best = 0, bd = 9;
  PLAN.forEach(([x, z], i) => { const d = Math.abs(Math.atan2(Math.sin(Math.atan2(x, z - CZ) - a), Math.cos(Math.atan2(x, z - CZ) - a))); if (d < bd) { bd = d; best = i; } });
  const p = PLAN[best], q = PLAN[Math.max(0, best - 1)], r = PLAN[Math.min(PLAN.length - 1, best + 1)];
  let n = V.norm([r[1] - q[1], 0, q[0] - r[0]]);
  if (n[0] * p[0] + n[2] * (p[1] - CZ) > 0) n = V.mul(n, -1);
  return { p: [p[0], y, p[1]], n };
}
const onWall = (m, deg, y, fn) => { const w = wall(deg * DEG, y); m.at(onto(w.p, w.n), fn); };

// ---------------------------------------------------------------------------
//  Small parts
// ---------------------------------------------------------------------------
/** A handwheel in the local XY plane, hub on the axis, with a turning knob. */
function handwheel(m, R, spokes = 3, knob = true, rim = GREY) {
  m.use(rim, () => m.tube(arc2(0, 0, R, 0, Math.PI * 2 * 31 / 32, 31).map(([x, y]) => [x, y, 0]), 0.0105, 9, { closed: true }));
  m.use(GREY, () => {
    m.lathe([[0, -0.030], [0.022, -0.030], [0.026, -0.012], [0.026, 0.010], [0.018, 0.018], [0, 0.018]], m.segs(18), { ch: 0.002 });
    for (let i = 0; i < spokes; i++) m.at({ rz: i / spokes * Math.PI * 2 + 0.5 }, () => m.at({ p: [R / 2 + 0.008, 0, -0.003] }, () => m.box(R - 0.022, 0.018, 0.008, { ch: 0.002 })));
  });
  if (knob) m.use(BLACK, () => m.at({ p: [R * 0.96, 0.02, 0.008] }, () => m.lathe([[0.007, 0], [0.007, 0.012], [0.015, 0.020], [0.017, 0.055], [0.012, 0.070], [0, 0.073]], m.segs(14), { ch: 0.001 })));
}

function dial(m, r, marks = 9) {
  m.use(BLACK, () => m.lathe([[r + 0.007, 0], [r + 0.007, 0.012], [r, 0.014], [r, 0.007], [0, 0.007]], m.segs(24), { ch: 0.001 }));
  m.use(WHITE, () => {
    for (let i = 0; i < marks; i++) m.at({ rz: -0.7 + i / (marks - 1) * (Math.PI + 1.4), p: [0, 0, 0.0075] }, () => m.at({ p: [r * 0.80, 0, 0] }, () => m.box(r * 0.20, 0.0022, 0.0012, { ch: 0 })));
    m.at({ rz: 2.2, p: [0, 0, 0.009] }, () => m.at({ p: [r * 0.32, 0, 0] }, () => m.box(r * 0.72, 0.003, 0.001, { ch: 0 })));
  });
}

/** A crewman's seat: sprung pan and back in worn leather. */
function seat(m, p, back = true, lean = 6) {
  m.at({ p }, () => {
    m.use(LEATHER, () => m.at({ rx: -90 * DEG }, () => m.plate(roundRect(0, 0, 0.37, 0.35, 0.07, 6), 0.062, { ch: 0.020, lift: (x, y) => -0.014 * Math.max(0, 1 - (x * x + y * y) / 0.022) })));
    m.use(MAT.steel, () => m.at({ p: [0, -0.012, 0] }, () => m.box(0.30, 0.018, 0.28, { ch: 0.004 })));
    if (!back) return;
    m.use(LEATHER, () => m.at({ p: [0, 0.275, -0.195], rx: -lean * DEG }, () => m.plate(roundRect(0, 0, 0.36, 0.30, 0.07, 6), 0.050, { ch: 0.018 })));
    m.use(GREY, () => { for (const s of [-1, 1]) m.tube(filletPath([[s * 0.13, -0.01, -0.10], [s * 0.13, -0.01, -0.215], [s * 0.13, 0.34, -0.225]], 0.05), 0.012, 8); });
  });
}

const canister = (m, p) => m.at(xf({ p, u: [1, 0, 0], v: [0, 0, -1] }), () => {
  // The fluted gas-mask tin.
  m.use(GREEN, () => {
    const pr = [[0, 0], [0.058, 0]]; for (let i = 0; i < 9; i++) pr.push([0.058, 0.012 + i * 0.020], [0.0545, 0.020 + i * 0.020]);
    m.lathe([...pr, [0.058, 0.20], [0.061, 0.205], [0.061, 0.245], [0.056, 0.250], [0, 0.252]], m.segs(24), { ch: 0.001 });
  });
  m.use(MAT.canvas, () => m.pipe(0.0635, 0.058, 0.09, 0.115, 20, { ch: 0 }));
});

const bag = (m, p, w = 0.15, h = 0.17, d = 0.085) => m.at({ p }, () => {
  m.use(MAT.canvas, () => {
    m.box(w, h, d, { ch: 0.022 });
    m.at({ p: [0, h * 0.22, d / 2 - 0.004] }, () => m.box(w * 0.98, h * 0.52, 0.012, { ch: 0.005 }));
  });
  m.use(LEATHER, () => m.at({ p: [0, -0.01, d / 2 + 0.003] }, () => m.box(0.018, h * 0.72, 0.005, { ch: 0.001 })));
  m.use(MAT.steel, () => m.at({ p: [0, -h * 0.14, d / 2 + 0.006] }, () => m.box(0.026, 0.018, 0.004, { ch: 0.001 })));
});

/** The receiver end of an MG 34, muzzle toward local +z, bore on the axis. */
function mg34(m, stock) {
  m.use(BLACK, () => {
    m.lathe([[0.017, 0.12], [0.026, 0.12], [0.026, 0.52], [0.018, 0.53]], m.segs(18), { ch: 0.001 });
    m.at({ p: [0, -0.004, -0.02] }, () => m.box(0.052, 0.068, 0.29, { ch: 0.006 }));
    m.at({ p: [0, 0.042, 0.00] }, () => m.box(0.058, 0.022, 0.20, { ch: 0.005 }));       // feed cover
    m.at({ p: [0.036, 0.006, 0.03] }, () => m.box(0.040, 0.030, 0.10, { ch: 0.004 }));
    m.at({ p: [-0.045, -0.006, -0.05] }, () => m.box(0.036, 0.012, 0.016, { ch: 0.002 }));  // cocking handle
    m.at({ p: [0, -0.085, -0.115], rx: 14 * DEG }, () => m.box(0.028, 0.115, 0.042, { ch: 0.008 }));
    m.tube(filletPath([[0, -0.045, -0.02], [0, -0.095, -0.02], [0, -0.095, -0.09]], 0.02), 0.004, 6);
  });
  if (stock) m.use(MAT.wood, () => m.at({ p: [0, -0.02, -0.27] }, () => m.box(0.036, 0.085, 0.21, { ch: 0.014 })));
}

/** Laminated glass in its holder, seen from inside. */
function visionBlock(m, w = 0.20) {
  m.use(GREY, () => m.plate(roundRect(0, 0, w + 0.075, 0.135, 0.014, 3), 0.050, { holes: [roundRect(0, 0, w, 0.062, 0.006, 2)], back: false, ch: 0.005 }));
  m.use(MAT.glass, () => m.at({ p: [0, 0, 0.022] }, () => m.box(w + 0.004, 0.066, 0.010, { ch: 0 })));
  m.use(LEATHER, () => m.at({ p: [0, 0.066, 0.056] }, () => m.box(w + 0.05, 0.040, 0.030, { ch: 0.012 })));
  for (const s of [-1, 1]) m.use(MAT.steel, () => m.at({ p: [s * (w / 2 + 0.022), -0.030, 0.050] }, () => m.bolt(0.012, 0.014)));
}

/** Chequer plate: raised lozenges, alternately canted. */
function tread(m, inside, x0, x1, z0, z1, y, step = 0.062) {
  if (m.detail > 0) return;
  let j = 0;
  for (let z = z0 + step / 2; z < z1; z += step, j++) for (let x = x0 + step / 2, i = 0; x < x1; x += step, i++) {
    if (!inside(x, z)) continue;
    m.at({ p: [x, y + 0.0012, z], ry: ((i + j) % 2 ? 45 : -45) * DEG }, () => {
      const a = 0.020, b = 0.0055, h = 0.0026;                              // four sides and a top would be a waste
      const T = [0, h, 0], P = [[-a, 0, 0], [0, 0, b], [a, 0, 0], [0, 0, -b]];
      for (let k = 0; k < 4; k++) m.flat(P[k], P[(k + 1) % 4], T);
    });
  }
}

// ---------------------------------------------------------------------------
//  Turret: shell, platform and everything bolted to them
// ---------------------------------------------------------------------------
function buildTurretInside(detail) {
  const m = new Mesher({ detail });
  // ---- Wall -----------------------------------------------------------------------
  const nY = detail === 0 ? 6 : 2, y0 = L.turretBaseY - 0.05;
  const N = PLAN.map((p, i) => { const a = PLAN[Math.max(0, i - 1)], b = PLAN[Math.min(PLAN.length - 1, i + 1)]; let n = V.norm([b[1] - a[1], 0, a[0] - b[0]]); if (n[0] * p[0] + n[2] * (p[1] - CZ) > 0) n = V.mul(n, -1); return n; });
  for (let i = 0; i < PLAN.length - 1; i++) for (let j = 0; j < nY; j++) {
    const P = (k, t) => { const [x, z] = PLAN[k], yt = roofAt(z) + 0.004; return [x, y0 + (yt - y0) * t, z]; };
    quadTo(m, P(i, j / nY), P(i + 1, j / nY), P(i + 1, (j + 1) / nY), P(i, (j + 1) / nY), N[i], N[i + 1], N[i + 1], N[i]);
  }
  m.weld(PLAN.filter(([, z]) => z < L.turretRoofBreakZ).map(([x, z]) => [x * 0.997, ROOF_IN - 0.002, z]), (p) => V.norm([-p[0], -1, CZ - p[2]]), 0.014);
  // ---- Roof, with holes for the cupola and the loader's hatch ---------------------------
  const ld = { x: -0.42, z: -0.02 };
  {
    const o = PLAN.filter(([, z]) => z < L.turretRoofBreakZ), zb = L.turretRoofBreakZ;
    const edge = [[o[0][0], zb], ...o, [o[o.length - 1][0], zb]];
    // Looking up: local x is the crew's left, local y runs aft.
    m.at(xf({ p: [0, ROOF_IN + 0.008, 0], u: [1, 0, 0], v: [0, 0, 1] }), () => m.plate(edge.map(([x, z]) => [x, z]), 0.008, {
      back: false, sides: false, ch: 0, band: 0, holes: detail < 2 ? [circ(L.cupolaX, L.cupolaZ, 0.332, 40)] : [] }));
    const dz = ZF - zb, dy = roofAt(zb) - roofAt(ZF), W = 1.03;
    m.at(onto([0, (roofAt(zb) + roofAt(ZF)) / 2, zb + dz / 2], [0, -dz, -dy], [0, 0, 1]), () => m.plate([[-W, -Math.hypot(dz, dy) / 2], [W, -Math.hypot(dz, dy) / 2], [0.80, Math.hypot(dz, dy) / 2], [-0.80, Math.hypot(dz, dy) / 2]], 0.003, { back: false, sides: false, ch: 0, band: 0 }));
  }
  // ---- Front plate round the gun ---------------------------------------------------------
  m.at(onto([0, 2.15, ZF], [0, 0, -1]), () => m.plate(rect2(-0.80, -0.36, 0.80, 0.355), 0.012, { back: false, ch: 0, holes: [roundRect(0, 0.045, 0.62, 0.46, 0.06, 4), roundRect(-0.451, 0.108, 0.13, 0.10, 0.02, 3), circ(0.453, 0.108, 0.04, 14)] }));
  m.use(MAT.void, () => sheet(m, [0, 2.19, ZF + 0.05], [0, 0, -1], [0, 1, 0], 1.4, 0.52));
  // ---- Ring: race, cover strip and the rack the traverse pinion runs on --------------------
  const rr = L.turretRingDia / 2;
  m.at(onto([0, 0, CZ], [0, 1, 0]), () => {
    m.lathe([[rr - 0.052, 1.752], [rr - 0.052, 1.800], [rr - 0.030, 1.812], [rr + 0.06, 1.816], [RI + 0.02, 1.822]].reverse(), m.segs(96, 24), { ch: 0.004 });
    m.lathe([[rr - 0.052, 1.752], [rr - 0.02, 1.746]], m.segs(96, 24), { ch: 0 });
    m.boltCircle(rr - 0.002, 36, 0.0115, 0.010, 'hex', 0.05, 1.814);
    if (detail === 0) m.use(MAT.steel, () => { for (let i = 0; i < 150; i++) m.at({ rz: i / 150 * Math.PI * 2 }, () => m.at({ p: [rr - 0.056, 0, 1.776] }, () => m.box(0.014, 0.018, 0.038, { ch: 0 }))); });
  });
  // ---- Platform ---------------------------------------------------------------------------
  const RP = 0.80;
  m.at(onto([0, FLOOR - 0.022, CZ], [0, 1, 0]), () => {
    m.use(GREY, () => m.plate(circ(0, 0, RP, 56), 0.022, { ch: 0.003 }));
    m.use(MAT.steel, () => m.pipe(RP + 0.012, RP - 0.004, -0.014, 0.042, 72, { ch: 0.002 }));
  });
  m.use(MAT.steel, () => tread(m, (x, z) => { const r = Math.hypot(x, z - CZ); return r < RP - 0.04 && r > 0.20; }, -RP, RP, CZ - RP, CZ + RP, FLOOR));
  for (const a of [58, 180, 302]) {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG);
    m.use(GREY, () => m.tube(filletPath([[s * 0.76, FLOOR, CZ + c * 0.76], [s * 0.77, 1.60, CZ + c * 0.77], [s * 0.855, 1.755, CZ + c * 0.855]], 0.08), 0.021, 12));
    m.at(onto([s * 0.76, FLOOR, CZ + c * 0.76], [0, 1, 0]), () => { m.use(GREY, () => m.cyl(0.050, 0, 0.012, 20)); m.boltCircle(0.036, 4, 0.007, 0.007, 'hex', 0.4, 0.012); });
  }
  // Hydraulic traverse drive on the centre of the floor, and its housing.
  m.at(onto([0.06, FLOOR, CZ + 0.10], [0, 1, 0]), () => {
    m.use(GREY, () => m.lathe([[0.185, 0], [0.185, 0.020], [0.150, 0.030], [0.150, 0.150], [0.135, 0.175], [0.080, 0.185], [0.080, 0.240], [0.060, 0.255], [0, 0.255]], m.segs(36), { ch: 0.004 }));
    m.use(MAT.steel, () => m.boltCircle(0.168, 10, 0.009, 0.009, 'hex', 0.2, 0.020));
    m.use(GREY, () => m.at({ p: [0.10, -0.13, 0.085], rx: 90 * DEG }, () => m.cyl(0.055, -0.02, 0.20, 24)));
  });
  m.use(BLACK, () => m.tube(spline([[0.10, 1.25, 0.12], [0.24, 1.33, 0.20], [0.42, 1.45, 0.42], [0.55, 1.68, 0.66]], 22), 0.014, 8));

  // ---- Gunner ---------------------------------------------------------------------------------
  const gs = STATIONS.gunner.seat;
  seat(m, gs);
  m.use(GREY, () => m.tube(filletPath([[gs[0], gs[1] - 0.02, gs[2]], [gs[0], gs[1] - 0.17, gs[2]], [0.72, 1.24, 0.10], [0.72, FLOOR, 0.10]], 0.08), 0.024, 12));
  // Traverse gearbox against the ring, with the shaft his left hand turns.
  m.use(GREY, () => {
    m.at({ p: [0.655, 1.80, 0.70] }, () => m.box(0.17, 0.24, 0.17, { ch: 0.018 }));
    m.at({ p: [0.655, 1.92, 0.61], rx: Math.PI }, () => m.lathe([[0.062, -0.02], [0.062, 0.030], [0.045, 0.042], [0.022, 0.045], [0.022, 0.085], [0, 0.085]], m.segs(24), { ch: 0.003 }));
    m.at({ p: [0.655, 1.665, 0.70], rx: 90 * DEG }, () => m.lathe([[0.05, -0.02], [0.05, 0.06], [0.026, 0.07], [0.026, 0.42], [0, 0.42]], m.segs(20), { ch: 0.003 }));
    // Elevation box.
    m.at({ p: [0.335, 1.90, 0.76] }, () => m.box(0.10, 0.17, 0.17, { ch: 0.014 }));
    m.at({ p: [0.335, 1.93, 0.68], rx: Math.PI }, () => m.lathe([[0.036, 0], [0.034, 0.02], [0.016, 0.026], [0.016, 0.050], [0, 0.050]], m.segs(18), { ch: 0.002 }));
  });
  m.use(MAT.steel, () => { for (const [x, y] of [[0.59, 1.90], [0.72, 1.90], [0.59, 1.70], [0.72, 1.70]]) m.at({ p: [x, y, 0.614], rx: Math.PI }, () => m.bolt(0.009, 0.008)); });
  // Rocker pedal for the powered traverse.
  m.at({ p: [0.49, FLOOR + 0.075, 0.60], rx: 14 * DEG }, () => {
    m.use(GREY, () => m.box(0.15, 0.014, 0.30, { ch: 0.004 }));
    m.use(MAT.rubber, () => { for (let i = 0; i < 6; i++) m.at({ p: [0, 0.010, -0.115 + i * 0.046] }, () => m.box(0.13, 0.008, 0.016, { ch: 0.002 })); });
  });
  m.use(GREY, () => m.at({ p: [0.49, FLOOR + 0.03, 0.60] }, () => m.box(0.03, 0.07, 0.06)));
  // Azimuth indicator on the wall, the twelve-hour clock.
  onWall(m, 48, 2.27, () => { m.use(GREY, () => m.box(0.05, 0.05, 0.10)); m.at({ p: [0, 0, 0.05] }, () => dial(m, 0.052, 12)); });

  // ---- Left wall: vision slit, pistol port, commander's things -------------------------------------
  onWall(m, 66, 2.335, () => visionBlock(m));
  onWall(m, 93, 2.24, () => {
    m.use(MAT.steel, () => { m.lathe([[0.11, 0], [0.11, 0.022], [0.075, 0.030], [0.070, 0.055], [0.020, 0.060], [0, 0.060]], m.segs(30), { ch: 0.003 }); m.boltCircle(0.092, 6, 0.010, 0.010, 'hex', 0, 0.024); });
    m.use(GREY, () => m.at({ p: [0, 0, 0.078], rz: 0.6 }, () => m.box(0.19, 0.022, 0.018, { ch: 0.004 })));
  });
  // The commander's own traverse wheel hangs below his cupola.
  m.at({ p: [0.865, 1.96, -0.13], ry: -90 * DEG }, () => { m.use(GREY, () => m.at({ p: [0, 0, -0.055] }, () => m.box(0.11, 0.15, 0.09, { ch: 0.012 }))); m.at({ p: [0, 0.01, 0.035] }, () => handwheel(m, 0.085)); });
  // Intercom box and headset.
  onWall(m, 112, 2.42, () => {
    m.use(BLACK, () => { m.at({ p: [0, 0, 0.032] }, () => m.box(0.13, 0.11, 0.064, { ch: 0.006 })); });
    m.use(WHITE, () => m.at({ p: [-0.03, 0.02, 0.064] }, () => m.cyl(0.013, 0, 0.012, 14)));
    m.use(BRASS, () => { for (const x of [-0.03, 0.01, 0.05]) m.at({ p: [x, -0.030, 0.064] }, () => m.cyl(0.008, 0, 0.010, 12)); });
  });
  m.use(BLACK, () => {
    const q = wall(119 * DEG, 2.28), c = V.add(q.p, V.mul(q.n, 0.07));
    const t = V.norm(V.cross([0, 1, 0], q.n)), at = (a, y) => V.add(c, V.add(V.mul(t, a), [0, y, 0]));
    m.tube(spline([at(-0.07, -0.03), at(-0.075, 0.05), at(0, 0.10), at(0.075, 0.05), at(0.07, -0.03)], 18), 0.0055, 7);
    for (const s of [-1, 1]) m.at(onto(at(s * 0.072, -0.045), V.mul(t, -s)), () => { m.lathe([[0.034, -0.01], [0.037, 0.008], [0.030, 0.022], [0.012, 0.020], [0, 0.016]], m.segs(20), { ch: 0.002 }); });
    m.tube(spline([at(-0.07, -0.07), at(-0.02, -0.16), at(0.06, -0.12), at(0.10, 0.02), at(0.05, 0.12)], 24), 0.0045, 6);
  });
  // Binocular case and map board behind his shoulder.
  onWall(m, 142, 2.20, () => {
    m.use(LEATHER, () => { m.at({ p: [0, 0, 0.055] }, () => m.box(0.19, 0.17, 0.095, { ch: 0.016 })); m.at({ p: [0, 0.058, 0.057] }, () => m.box(0.196, 0.060, 0.102, { ch: 0.012 })); });
    m.use(BRASS, () => m.at({ p: [0, 0.018, 0.108] }, () => m.box(0.020, 0.026, 0.005, { ch: 0.001 })));
  });

  // ---- Commander's seat post (the pan itself moves) -----------------------------------------------
  const cs = STATIONS.commander.seat;
  m.use(GREY, () => {
    m.at(onto([cs[0] + 0.08, FLOOR, cs[2] - 0.06], [0, 1, 0]), () => m.lathe([[0.075, 0], [0.075, 0.012], [0.040, 0.022], [0.036, 0.62], [0.030, 0.63], [0.027, 0.95], [0, 0.95]], m.segs(24), { ch: 0.003 }));
    m.at({ p: [cs[0] - 0.02, 1.42, cs[2] + 0.20], rx: 10 * DEG }, () => m.box(0.26, 0.014, 0.13, { ch: 0.004 }));     // foot rest
    m.tube(filletPath([[cs[0] + 0.08, 1.40, cs[2] - 0.06], [cs[0] - 0.02, 1.40, cs[2] + 0.06], [cs[0] - 0.02, 1.41, cs[2] + 0.20]], 0.05), 0.014, 9);
  });

  // ---- Loader's side ---------------------------------------------------------------------------------
  const ls = STATIONS.loader.seat;
  // His seat, folded up on its hinge against the wall.
  onWall(m, -112, 1.96, () => m.at({ p: [0, -0.02, 0.05], rx: 92 * DEG }, () => seat(m, [0, 0, 0], false)));
  void ls;
  onWall(m, -66, 2.335, () => visionBlock(m));
  // The balance cylinder: long, dark, low along the right front.
  {
    const a = [-0.60, 2.02, 1.06], b = [-0.80, 1.94, 0.12], d = V.norm(V.sub(b, a)), l = V.len(V.sub(b, a));
    m.at(onto(a, d), () => m.use(GREY, () => {
      m.lathe([[0, -0.01], [0.046, -0.01], [0.046, 0.03], [0.036, 0.04], [0.036, l * 0.45], [0.053, l * 0.46], [0.053, l - 0.03], [0.044, l - 0.02], [0.044, l], [0, l]], m.segs(28), { ch: 0.003 });
    }));
    for (const t of [0.15, 0.62, 0.92]) { const p = V.add(a, V.mul(d, l * t)); m.at(onto(p, d), () => m.use(MAT.steel, () => m.pipe(0.060, 0.034, -0.014, 0.014, 26, { ch: 0.002 }))); }
  }
  // Belt bags on their rail.
  for (const a of [-80, -89, -98]) onWall(m, a, 2.12, () => bag(m, [0, 0, 0.052]));
  for (const a of [-84.5, -93.5]) onWall(m, a, 2.215, () => m.use(MAT.steel, () => m.at({ p: [0, 0, 0.006] }, () => m.box(0.165, 0.016, 0.010, { ch: 0.002 }))));
  // Spare glass blocks in their box, and signal cartridges.
  onWall(m, -90, 2.43, () => {
    m.at({ p: [0, 0, 0.05] }, () => m.box(0.30, 0.13, 0.095, { ch: 0.006 }));
    m.use(MAT.steel, () => { for (const x of [-0.09, 0.09]) m.at({ p: [x, 0.02, 0.099] }, () => m.box(0.022, 0.040, 0.006, { ch: 0.001 })); });
  });
  // Escape hatch: the plug, its two hinges and the locking bar.
  onWall(m, -137.5, 2.260, () => {
    m.plate(circ(0, 0, 0.262, 44), 0.010, { back: false, ch: 0.004 });
    m.at({ p: [0, 0, 0.010] }, () => m.plate(circ(0, 0, 0.226, 44), 0.026, { back: false, ch: 0.007 }));
    m.use(MAT.steel, () => {
      m.at({ p: [0, 0, 0.046], rz: 12 * DEG }, () => m.box(0.46, 0.036, 0.020, { ch: 0.005 }));
      m.at({ p: [0, 0, 0.050] }, () => m.lathe([[0.045, -0.02], [0.045, 0.015], [0.020, 0.022], [0.020, 0.045], [0, 0.045]], m.segs(20), { ch: 0.002 }));
      m.at({ p: [0.08, 0.10, 0.036] }, () => m.tube(filletPath([[-0.07, 0, 0], [-0.07, 0, 0.045], [0.07, 0, 0.045], [0.07, 0, 0]], 0.018), 0.008, 8));
      for (const y of [-0.13, 0.13]) m.at({ p: [-0.235, y, 0.030] }, () => m.box(0.080, 0.045, 0.050, { ch: 0.008 }));
    });
    m.boltCircle(0.244, 14, 0.009, 0.008, 'hex', 0.1, 0.010);
  });
  for (const [a, y] of [[-153, 1.96], [-161, 1.96], [160, 1.96]]) { const w = wall(a * DEG, y); canister(m, V.add(w.p, V.mul(w.n, 0.075))); m.at(onto(V.add(w.p, [0, 0.12, 0]), w.n), () => m.use(MAT.steel, () => m.tube(arc2(0, 0.0, 0.068, -0.3, Math.PI + 0.3, 12).map(([x, z]) => [x, 0, 0.07 + z * 0.98]), 0.004, 5))); }
  // Canteen on its strap.
  onWall(m, 171, 2.20, () => { m.use(MAT.canvas, () => m.at({ p: [0, 0, 0.055], rx: -90 * DEG }, () => m.lathe([[0, -0.10], [0.055, -0.09], [0.066, -0.03], [0.062, 0.04], [0.030, 0.075], [0.022, 0.085]], m.segs(20), { ch: 0, scaleY: 0.72 }))); m.use(BLACK, () => m.at({ p: [0, 0.085, 0.055], rx: -90 * DEG }, () => m.cyl(0.024, 0, 0.026, 14))); });
  // MP 40 in its clips across the back.
  onWall(m, -178, 2.43, () => m.at({ p: [0, 0, 0.035], ry: 90 * DEG }, () => {
    m.use(BLACK, () => {
      m.lathe([[0.009, 0.10], [0.012, 0.10], [0.012, 0.30], [0.009, 0.30]], 12, { ch: 0 });
      m.lathe([[0, -0.14], [0.018, -0.14], [0.018, 0.10], [0.012, 0.11]], 14, { ch: 0.001 });
      m.at({ p: [0, -0.10, 0.045] }, () => m.box(0.020, 0.17, 0.034, { ch: 0.003 }));
      m.at({ p: [0, -0.055, -0.10], rx: 12 * DEG }, () => m.box(0.026, 0.10, 0.040, { ch: 0.007 }));
      m.tube(filletPath([[0, -0.01, -0.14], [0, -0.03, -0.34], [0, -0.10, -0.34]], 0.02), 0.006, 6);
    });
  }));

  // ---- Roof ------------------------------------------------------------------------------------------
  const DOWN = (x, z, y = roofAt(z)) => onto([x, y, z], [0, -1, 0], [0, 0, 1]);
  m.at(DOWN(ld.x, ld.z), () => {                                    // the loader's lid from below
    m.plate(roundRect(0, 0, 0.60, 0.46, 0.09, 6), 0.022, { back: false, ch: 0.004, holes: [roundRect(0, 0, 0.51, 0.375, 0.07, 5)] });
    m.at({ p: [0, 0, 0.002] }, () => m.plate(roundRect(0, 0, 0.51, 0.375, 0.07, 5), 0.006, { back: false, ch: 0 }));
    m.use(MAT.steel, () => {
      for (const x of [-0.13, 0.13]) m.at({ p: [x, 0.05, 0.014] }, () => m.box(0.028, 0.30, 0.016, { ch: 0.003 }));
      m.at({ p: [0, -0.10, 0.008] }, () => m.tube(filletPath([[-0.075, 0, 0], [-0.075, 0, 0.055], [0.075, 0, 0.055], [0.075, 0, 0]], 0.02), 0.009, 8));
      m.at({ p: [0, 0.03, 0.010] }, () => handwheel(m, 0.055, 2, false));
    });
  });
  m.at(DOWN(-0.545, -0.73), () => {                                  // extractor fan
    m.lathe([[0.165, 0], [0.165, 0.016], [0.140, 0.022], [0.140, 0.075], [0.128, 0.080]], m.segs(36), { ch: 0.003 });
    m.use(MAT.void, () => m.at({ p: [0, 0, 0.012] }, () => m.lathe([[0.130, 0], [0, 0]], m.segs(24), { ch: 0 })));
    m.use(GREY, () => { m.lathe([[0.040, 0.02], [0.040, 0.070], [0.028, 0.082], [0, 0.082]], m.segs(18), { ch: 0.002 }); for (let i = 0; i < 6; i++) m.at({ rz: i * 60 * DEG }, () => m.at({ p: [0.082, 0, 0.040], rx: 32 * DEG }, () => m.box(0.090, 0.052, 0.004, { ch: 0 }))); for (let i = 0; i < 3; i++) m.at({ rz: i * 120 * DEG + 0.4 }, () => m.at({ p: [0.075, 0, 0.078] }, () => m.box(0.125, 0.012, 0.008, { ch: 0.001 }))); });
    m.use(MAT.steel, () => m.boltCircle(0.152, 6, 0.008, 0.008, 'hex', 0.2, 0.018));
  });
  m.at(DOWN(-0.56, 0.60), () => {                                     // loader's periscope
    m.use(GREY, () => { m.box(0.21, 0.12, 0.05, { ch: 0.005 }); m.at({ p: [0, 0.005, 0.085] }, () => m.box(0.165, 0.075, 0.13, { ch: 0.006 })); });
    m.use(MAT.glass, () => m.at({ p: [0, -0.034, 0.110] }, () => m.box(0.140, 0.006, 0.050, { ch: 0 })));
    m.use(LEATHER, () => m.at({ p: [0, -0.042, 0.066] }, () => m.box(0.160, 0.024, 0.026, { ch: 0.009 })));
  });
  // Conduit from the slip ring round the roof to the lamp.
  m.use(BLACK, () => m.tube(spline([[0.90, 2.45, -0.36], [0.86, ROOF_IN - 0.012, -0.55], [0.55, ROOF_IN - 0.012, -0.82], [0.15, ROOF_IN - 0.012, -0.80], [-0.05, ROOF_IN - 0.012, -0.58]], 40), 0.007, 7));
  m.at(DOWN(-0.05, -0.55), () => { m.use(BLACK, () => m.lathe([[0.056, 0], [0.056, 0.022], [0.048, 0.028]], m.segs(24), { ch: 0.002 })); m.use(WHITE, () => m.lathe([[0.048, 0.026], [0.046, 0.044], [0.028, 0.056], [0, 0.059]], m.segs(24), { ch: 0 })); m.use(MAT.steel, () => { for (let i = 0; i < 4; i++) { const a = i * 45 * DEG; m.tube(arc2(0, 0.024, 0.050, 0, Math.PI, 10).map(([x, y]) => [Math.cos(a) * x, Math.sin(a) * x, y]), 0.0022, 5); } }); });
  return m;
}

// ---------------------------------------------------------------------------
//  Cupola from inside. Hidden when the commander has his face in a slit.
// ---------------------------------------------------------------------------
function buildCupolaInside(detail) {
  const m = new Mesher({ detail });
  m.at(onto([L.cupolaX, 0, L.cupolaZ], [0, 1, 0], [0, 0, 1]), () => {   // local x is the crew's right, y forward
    const R = 0.332, ys = L.cupolaSlitY, sh = 0.013, half = 11 * DEG, S = m.segs(64, 20);
    m.lathe([[R, ys - sh], [R, L.turretRoofY - 0.05], [R + 0.05, L.turretRoofY - 0.05]], S, { ch: 0.004 });
    m.lathe([[0.262, L.cupolaDrumY - 0.004], [R - 0.012, L.cupolaDrumY - 0.010], [R, L.cupolaDrumY - 0.024], [R, ys + sh]], S, { ch: 0.003 });
    for (let i = 0; i < 5; i++) {
      const c = 90 * DEG + i * 72 * DEG;
      m.lathe([[R, ys + sh], [R, ys - sh]], m.segs(12, 4), { a0: c + half, a1: c + 72 * DEG - half, ch: 0 });
      m.at({ rz: c }, () => m.at(xf({ p: [R - 0.012, 0, ys], u: [0, -1, 0], v: [0, 0, 1] }), () => {     // out of the wall is toward the crew
        m.at({ p: [0, 0, -0.004] }, () => {
          m.use(GREY, () => m.plate(roundRect(0, 0, 0.205, 0.112, 0.012, 3), 0.034, { holes: [roundRect(0, 0, 0.128, 0.030, 0.004, 2)], back: false, ch: 0.004 }));
          m.use(LEATHER, () => m.at({ p: [0, 0.050, 0.040] }, () => m.box(0.185, 0.032, 0.032, { ch: 0.012 })));
          for (const s of [-1, 1]) m.use(MAT.steel, () => m.at({ p: [s * 0.086, -0.022, 0.034] }, () => { m.cyl(0.011, 0, 0.010, 14); m.at({ p: [0, 0, 0.014] }, () => m.box(0.030, 0.007, 0.008, { ch: 0.002 })); }));
        });
      }));
    }
    // The bearing ring he reads to put the gunner on.
    const y = L.turretRoofY - 0.036;
    m.use(WHITE, () => m.lathe([[R - 0.040, y + 0.010], [R - 0.040, y], [R + 0.002, y]], S, { ch: 0.001 }));
    m.use(WHITE, () => m.lathe([[R, y + 0.010], [R - 0.040, y + 0.010]], S, { ch: 0 }));
    if (detail === 0) m.use(BLACK, () => { for (let i = 0; i < 60; i++) { const big = i % 5 === 0; m.at({ rz: i * 6 * DEG }, () => { m.at({ p: [R - 0.014, 0, y + 0.0108] }, () => m.box(big ? 0.022 : 0.012, big ? 0.004 : 0.002, 0.001, { ch: 0 })); m.at({ p: [R - 0.0405, 0, y + 0.004] }, () => m.box(0.001, big ? 0.004 : 0.002, big ? 0.008 : 0.004, { ch: 0 })); }); } });
  });
  return m;
}

// ---------------------------------------------------------------------------
//  The gun: what elevates, and what recoils
// ---------------------------------------------------------------------------
const BZ0 = -0.08, BZ1 = 0.42;                    // breech ring, rear and front faces

function buildGunInside(detail) {
  const m = new Mesher({ detail }), y = L.trunnionY;
  // Cradle sleeve and its front flange.
  m.at({ p: [0, y, 0] }, () => {
    m.lathe([[0.150, 0.50], [0.172, 0.50], [0.172, 0.56], [0.158, 0.57], [0.158, 0.93], [0.200, 0.95], [0.200, 1.10]], m.segs(44), { ch: 0.005 });
    m.use(MAT.steel, () => m.at({ rx: Math.PI }, () => m.boltCircle(0.182, 12, 0.010, 0.010, 'hex', 0.1, -0.945)));
    // Brake to the right of the tube, recuperator to the left, painted like the cradle.
    for (const s of [-1, 1]) m.at({ p: [s * 0.212, 0.075, 0] }, () => {
      m.lathe([[0, 0.40], [0.030, 0.40], [0.030, 0.44], [0.057, 0.45], [0.057, 0.54], [0.052, 0.55], [0.052, 1.10]], m.segs(28), { ch: 0.004 });
      m.use(MAT.steel, () => m.at({ rx: Math.PI, p: [0, 0, 0.40] }, () => m.bolt(0.020, 0.016)));
      for (const z of [0.62, 0.86]) m.at({ p: [-s * 0.030, 0, z] }, () => m.box(0.11, 0.075, 0.050, { ch: 0.008 }));
    });
    // Trunnion cheeks.
    for (const s of [-1, 1]) m.at({ p: [s * 0.290, -0.02, 1.02] }, () => m.box(0.060, 0.30, 0.16, { ch: 0.012 }));
  });
  // Elevating arc under the cradle.
  m.at(xf({ p: [0.262, y, L.trunnionZ], u: [0, 0, -1], v: [0, -1, 0] }), () => m.use(MAT.steel, () => {
    const a = 12 * DEG, b = 58 * DEG, R = 0.50;
    m.plate([...arc2(0, 0, R, a, b, 14), ...arc2(0, 0, R - 0.055, b, a, 14)], 0.030, { ch: 0.003 });
    if (detail === 0) for (let i = 0; i < 26; i++) m.at({ rz: a + (b - a) * (i + 0.5) / 26 }, () => m.at({ p: [R + 0.004, 0, 0.015] }, () => m.box(0.012, 0.0085, 0.028, { ch: 0.001 })));
  }));
  // ---- Recoil guard -------------------------------------------------------------------------------
  const X = 0.252, yT = y + 0.135, yB = y - 0.185, z1 = 0.50, z0 = -0.72;
  m.tube(filletPath([[X, yT, z1], [X, yT, z0], [-X, yT, z0], [-X, yT, z1]], 0.07, 6), 0.0145, 10);
  m.tube(filletPath([[X, yB, z1], [X, yB, z0], [-X, yB, z0], [-X, yB, z1]], 0.07, 6), 0.0145, 10);
  for (const s of [-1, 1]) {
    for (const z of [0.44, -0.18, -0.62]) m.tube([[s * X, yB, z], [s * X, yT, z]], 0.012, 8);
    m.at({ p: [s * X, (yT + yB) / 2, 0.13], ry: s * 90 * DEG }, () => m.at({ p: [0, 0, -0.002] }, () => m.plate(roundRect(0, 0, 0.60, yT - yB - 0.02, 0.03, 4), 0.004, { ch: 0.001, holes: [roundRect(s * 0.19, 0.0, 0.12, 0.16, 0.03, 4)] })));
  }
  m.at({ p: [0, (yT + yB) / 2, z0 - 0.006] }, () => { m.box(0.42, 0.20, 0.010, { ch: 0.003 }); m.use(LEATHER, () => m.at({ p: [0, 0.02, 0.018] }, () => m.box(0.36, 0.13, 0.030, { ch: 0.012 }))); });
  // Loader's safety switch on the guard, and its lamp.
  m.at({ p: [-X - 0.035, yT - 0.03, -0.05] }, () => { m.use(BLACK, () => m.box(0.050, 0.085, 0.11, { ch: 0.006 })); m.use(RED, () => m.at({ p: [-0.026, 0.01, 0.025], ry: -90 * DEG }, () => m.cyl(0.011, 0, 0.012, 14))); m.use(MAT.steel, () => m.at({ p: [-0.030, -0.012, -0.022], rz: 0.5 }, () => m.box(0.012, 0.045, 0.012, { ch: 0.003 }))); });
  // ---- Spent-case box: a canvas bag in a steel frame ---------------------------------------------------
  const by0 = 1.60, by1 = yB - 0.02, bz0 = -0.74, bz1 = -0.20, bx = 0.215;
  m.use(MAT.canvas, () => {
    const nu = 22, bul = (t) => 0.026 * Math.sin(Math.PI * t);
    const loop = roundRect(0, (bz0 + bz1) / 2, bx * 2, bz1 - bz0, 0.05, 4);
    const nv = m.detail === 0 ? 7 : 3; void nu;
    for (let i = 0; i < loop.length; i++) for (let j = 0; j < nv; j++) {
      const q = loop[(i + 1) % loop.length], p = loop[i], c = [0, (bz0 + bz1) / 2];
      const P = (a, t) => { const l = Math.hypot(a[0] - c[0], a[1] - c[1]), k = 1 + (bul(1 - t) + 0.008 * Math.sin(a[0] * 40 + t * 9 + a[1] * 31)) / l * (0.6 + 0.4 * (1 - t)); return [a[0] * k, by0 + (by1 - by0) * t, c[1] + (a[1] - c[1]) * k]; };
      const n = (a) => V.norm([a[0], 0, a[1] - c[1]]);
      quadTo(m, P(p, j / nv), P(q, j / nv), P(q, (j + 1) / nv), P(p, (j + 1) / nv), n(p), n(q), n(q), n(p));
    }
    m.at(xf({ p: [0, by0 + 0.001, 0], u: [1, 0, 0], v: [0, 0, 1] }), () => m.plate(loop, 0.004, { back: false, ch: 0, band: 0 }));
  });
  m.use(MAT.steel, () => m.tube(roundRect(0, (bz0 + bz1) / 2, bx * 2 + 0.01, bz1 - bz0 + 0.01, 0.05, 4).map(([x, z]) => [x, by1, z]), 0.008, 8, { closed: true }));

  // ---- TZF 9b: a long binocular body from the mantlet back to his eyes ------------------------------------
  const sx = STATIONS.gunner.eye[0], sy = STATIONS.gunner.eye[1];
  m.at({ p: [sx, sy, 0] }, () => {
    m.use(GREY, () => {
      for (const s of [-1, 1]) m.at({ p: [s * 0.030, 0, 0] }, () => m.lathe([[0.026, 0.80], [0.026, 1.14]], m.segs(20), { ch: 0 }));
      m.at({ p: [0, 0, 0.755] }, () => m.box(0.165, 0.105, 0.17, { ch: 0.012 }));
      m.at({ p: [0, 0.018, 0.640] }, () => m.box(0.125, 0.078, 0.10, { ch: 0.012 }));
      for (const s of [-1, 1]) m.at({ p: [s * 0.032, 0.010, 0.60], rx: Math.PI }, () => m.lathe([[0.027, -0.02], [0.027, 0.045], [0.022, 0.050], [0.022, 0.068]], m.segs(20), { ch: 0.002 }));
      m.at({ p: [0, 0.092, 0.75] }, () => m.box(0.030, 0.08, 0.05));             // its hanger from the roof
    });
    m.use(MAT.rubber, () => { for (const s of [-1, 1]) m.at({ p: [s * 0.032, 0.010, 0.535], rx: Math.PI }, () => m.lathe([[0.023, 0], [0.030, 0.006], [0.031, 0.026], [0.024, 0.032], [0.016, 0.020]], m.segs(20), { ch: 0 })); });
    m.use(LEATHER, () => m.at({ p: [0, 0.074, 0.545] }, () => m.box(0.155, 0.040, 0.036, { ch: 0.015 })));
    m.use(BRASS, () => { m.at({ p: [-0.0825, 0, 0.77], ry: -90 * DEG }, () => { m.cyl(0.036, 0, 0.018, 24); m.at({ p: [0, 0, 0.018] }, () => m.cyl(0.013, 0, 0.012, 14)); }); });
    m.use(BLACK, () => m.at({ p: [0.090, 0.020, 0.70] }, () => m.box(0.026, 0.034, 0.055, { ch: 0.004 })));
    m.use(BLACK, () => m.tube(spline([[0.10, 0.03, 0.70], [0.15, 0.09, 0.72], [0.18, 0.15, 0.74]], 10), 0.004, 5));
  });
  // ---- Coaxial MG 34 on the other side -------------------------------------------------------------------
  m.at({ p: [-sx, sy, 0.62] }, () => mg34(m, false));
  m.use(MAT.steel, () => m.at({ p: [-sx, sy - 0.065, 0.62] }, () => { m.box(0.060, 0.022, 0.30, { ch: 0.003 }); m.at({ p: [0.09, 0.02, 0.10] }, () => m.box(0.13, 0.016, 0.030, { ch: 0.003 })); }));
  bag(m, [-sx - 0.105, sy - 0.10, 0.65], 0.12, 0.17, 0.13);
  m.use(BRASS, () => { for (let i = 0; i < 9; i++) { const t = i / 8; m.at({ p: [-sx - 0.030 - t * 0.062, sy + 0.026 - t * t * 0.048, 0.625] }, () => m.at({ p: [0, 0, -0.030] }, () => m.lathe([[0, 0], [0.0060, 0], [0.0060, 0.042], [0.0040, 0.048], [0.0038, 0.056], [0, 0.074]], 8, { ch: 0 }))); } });
  return m;
}

function buildBreech(detail) {
  const m = new Mesher({ detail });
  m.at({ p: [0, L.trunnionY, 0] }, () => {
    m.use(MAT.steel, () => m.lathe([[0.146, BZ1 - 0.02], [0.146, 0.80]], m.segs(44), { ch: 0 }));
    m.use(GREY, () => {
      m.lathe([[0.178, BZ1 - 0.01], [0.178, BZ1 + 0.055], [0.146, BZ1 + 0.075]], m.segs(44), { ch: 0.005 });
      // The ring: a squared block with the wedge's mortice cut up through its rear half.
      const W = 0.205, H = 0.225, w = 0.122;
      const sq = [[-W, -H + 0.05], [-W + 0.05, -H], [W - 0.05, -H], [W, -H + 0.05], [W, H - 0.045], [W - 0.045, H], [-W + 0.045, H], [-W, H - 0.045]];
      m.at({ p: [0, 0, 0.16] }, () => m.plate(sq, BZ1 - 0.16, { ch: 0.010 }));
      for (const s of [-1, 1]) m.at(xf({ p: [0, 0, 0.162], u: [s, 0, 0], v: [0, 1, 0] }), () => m.plate(
        s > 0 ? [[w, -H], [W - 0.05, -H], [W, -H + 0.05], [W, H - 0.045], [W - 0.045, H], [w, H]] : [[w, -H], [W - 0.05, -H], [W, -H + 0.05], [W, H - 0.045], [W - 0.045, H], [w, H]],
        s > 0 ? 0.001 : 0.242, { ch: s > 0 ? 0 : 0.010 }));
      m.at(xf({ p: [0, 0, 0.162], u: [1, 0, 0], v: [0, -1, 0] }), () => m.plate([[w, -H + 0.0], [W - 0.05, -H], [W, -H + 0.05], [W, H - 0.05], [W - 0.05, H], [w, H]], 0.242, { ch: 0.010 }));
    });
    // The wedge, bright from use, with the scoop the case slides in over.
    m.use(MAT.steel, () => {
      m.at({ p: [0, -0.020, 0.052] }, () => m.box(0.240, 0.395, 0.20, { ch: 0.010 }));
      m.at({ p: [0, -0.020, -0.050], rx: Math.PI }, () => m.lathe([[0.060, 0], [0.056, 0.006], [0.026, 0.006], [0.022, 0.002], [0, 0.002]], m.segs(30), { ch: 0.001 }));
    });
    m.use(GREY, () => m.surface((u, v) => { const a = Math.PI * (0.15 + 0.70 * v); return [Math.cos(a) * 0.118, 0.292 - Math.sin(a) * 0.118, -0.05 + 0.20 * u]; }, 4, 14, { invert: false }));
    // Operating shaft, crank and the spring barrel on the loader's side.
    m.use(MAT.steel, () => {
      m.at({ p: [-0.205, -0.115, 0.055], ry: -90 * DEG }, () => { m.lathe([[0.042, 0], [0.042, 0.022], [0.026, 0.028], [0.026, 0.060], [0, 0.060]], m.segs(22), { ch: 0.002 }); m.at({ p: [0, 0, 0.040], rz: 25 * DEG }, () => m.at({ p: [0.085, 0, 0] }, () => m.box(0.20, 0.030, 0.020, { ch: 0.006 }))); });
      m.at({ p: [-0.262, -0.035, -0.022], ry: -90 * DEG }, () => m.lathe([[0.010, -0.01], [0.010, 0.01], [0.017, 0.016], [0.018, 0.075], [0, 0.082]], m.segs(14), { ch: 0.002 }));
    });
    m.use(GREY, () => m.at({ p: [0.215, -0.08, 0.10] }, () => m.lathe([[0, -0.05], [0.036, -0.05], [0.036, 0.24], [0.022, 0.25], [0, 0.25]], m.segs(22), { ch: 0.003 })));
    m.use(MAT.steel, () => { for (const x of [-0.150, 0.150]) for (const yy of [-0.13, 0.14]) m.at({ p: [x, yy, BZ0], rx: Math.PI }, () => m.bolt(0.012, 0.008, 'slot')); });
    // Level pad on top.
    m.use(MAT.steel, () => m.at({ p: [0, 0.228, 0.30] }, () => m.box(0.10, 0.010, 0.10, { ch: 0.002 })));
  });
  return m;
}

/** One 8.8 cm round, nose along +z, centred on its length. */
function buildRound(detail) {
  const m = new Mesher({ detail: Math.max(1, detail) });
  m.coarse = true;
  m.at({ p: [0, 0, -0.455] }, () => {
    m.use(BRASS, () => m.lathe([[0, 0.004], [0.030, 0.004], [0.032, 0], [0.0525, 0], [0.0525, 0.008], [0.0485, 0.012], [0.0500, 0.020], [0.0475, 0.440], [0.0440, 0.490], [0.0435, 0.570]], 16, { ch: 0 }));
    m.use(SHELL, () => m.lathe([[0.0440, 0.570], [0.0440, 0.665], [0.0425, 0.70], [0.0360, 0.79], [0.0230, 0.87], [0.0090, 0.912], [0, 0.916]], 16, { ch: 0 }));
    m.use(WHITE, () => m.lathe([[0.0444, 0.640], [0.0444, 0.655]], 16, { ch: 0 }));
    m.use(BRASS, () => m.lathe([[0.0452, 0.578], [0.0452, 0.592]], 16, { ch: 0 }));
  });
  return m;
}

// ---------------------------------------------------------------------------
//  Hull: tub, panniers, racks, the two men in front and the box between them
// ---------------------------------------------------------------------------
function buildHullInside(detail) {
  const m = new Mesher({ detail });
  const len = FRONT - FIRE, zm = (FRONT + FIRE) / 2, yf = 0.62;
  // ---- Shell ------------------------------------------------------------------------------
  m.use(PRIMER, () => {
    sheet(m, [0, yf, zm], [0, 1, 0], [0, 0, 1], TUB * 2, len);
    for (const s of [-1, 1]) sheet(m, [s * TUB, (yf + SPON) / 2, zm], [-s, 0, 0], [0, 1, 0], len, SPON - yf);
  });
  m.use(MAT.steel, () => tread(m, (x) => Math.abs(x) > 0.36, -TUB, TUB, 1.05, FRONT, yf + 0.008, 0.068));
  m.both(() => {
    sheet(m, [(PAN + TUB) / 2, SPON, zm], [0, 1, 0], [0, 0, 1], PAN - TUB, len);
    sheet(m, [PAN, (SPON + HULL_IN) / 2, zm], [-1, 0, 0], [0, 1, 0], len, HULL_IN - SPON);
    m.weld([[PAN - 0.002, SPON + 0.002, FIRE], [PAN - 0.002, SPON + 0.002, FRONT]], [-1, 1, 0], 0.012);
    // Angle iron along the edge of the pannier, riveted.
    m.at({ p: [TUB - 0.004, SPON + 0.004, zm] }, () => m.box(0.010, 0.050, len - 0.02, { ch: 0.002 }));
  });
  // Roof outside the ring, and the plate over the front pair.
  m.at(xf({ p: [0, HULL_IN + 0.008, 0], u: [1, 0, 0], v: [0, 0, 1] }), () => m.plate(rect2(-PAN, FIRE, PAN, FRONT), 0.008, { back: false, sides: false, ch: 0, band: 0, holes: [circ(0, CZ, L.turretRingDia / 2 + 0.01, 72)] }));
  // Driver's plate.
  m.at(onto([0, 1.58, FRONT], [0, 0, -1]), () => m.plate(rect2(-PAN, -0.21, PAN, 0.20), 0.006, { back: false, sides: false, ch: 0, band: 0 }));
  m.use(PRIMER, () => { sheet(m, [0, 1.0, 2.84], [0, 0, -1], [0, 1, 0], TUB * 2, 0.80); sheet(m, [0, 1.372, 2.48], [0, -1, 0], [0, 0, 1], PAN * 2, 0.76); });
  m.use(PRIMER, () => { sheet(m, [0, yf, 2.48], [0, 1, 0], [0, 0, 1], TUB * 2, 0.74); m.both(() => sheet(m, [TUB, 1.0, 2.48], [-1, 0, 0], [0, 1, 0], 0.74, 0.78)); });
  // ---- Firewall -----------------------------------------------------------------------------
  m.at(onto([0, 0, FIRE], [0, 0, 1]), () => {
    m.plate([[-TUB, yf], [TUB, yf], [TUB, SPON], [PAN, SPON], [PAN, HULL_IN], [-PAN, HULL_IN], [-PAN, SPON], [-TUB, SPON]], 0.006, { back: false, sides: false, ch: 0, band: 0 });
    m.at({ p: [0, 1.14, 0.006] }, () => { m.plate(roundRect(0, 0, 0.62, 0.74, 0.05, 5), 0.012, { back: false }); m.use(MAT.steel, () => { for (const x of [-0.27, 0.27]) for (const y of [-0.32, -0.11, 0.11, 0.32]) m.at({ p: [x, y, 0.012] }, () => m.bolt(0.011, 0.010)); }); });
    for (const x of [-0.62, 0.62]) m.at({ p: [x, 1.12, 0.006] }, () => m.box(0.045, 0.92, 0.030, { ch: 0.005 }));
    // Engine-room extinguisher bottle and its pipework.
    m.use(RED, () => m.at({ p: [0.75, 0.84, 0.085], rx: -90 * DEG }, () => m.lathe([[0, 0], [0.062, 0], [0.066, 0.012], [0.066, 0.28], [0.045, 0.325], [0.020, 0.335], [0.020, 0.365], [0, 0.365]], m.segs(26), { ch: 0.003 })));
    m.use(BRASS, () => { m.at({ p: [0.75, 1.21, 0.085], rx: -90 * DEG }, () => m.cyl(0.028, 0, 0.035, 18)); m.tube(filletPath([[0.75, 1.24, 0.085], [0.75, 1.50, 0.050], [0.30, 1.62, 0.030], [-0.60, 1.62, 0.030]], 0.05), 0.007, 8); });
    m.use(GREY, () => { for (const x of [-0.75, -0.66]) m.at({ p: [x, 1.30, 0.02] }, () => { m.cyl(0.022, 0, 0.045, 16); m.at({ p: [0, 0, 0.052] }, () => m.box(0.075, 0.016, 0.012, { ch: 0.004 })); }); });
  });

  // ---- Ammunition racks -------------------------------------------------------------------------
  for (const r of AMMO_RACKS) {
    const [cx, cy, cz] = r.pos, [w, h, d] = r.size, s = Math.sign(cx);
    if (r.ready) {
      m.use(GREY, () => { for (const z of [cz - 0.34, cz + 0.26]) for (const y of [-0.10, 0.09]) m.at({ p: [cx - 0.01, cy + y - 0.054, z] }, () => m.box(0.26, 0.012, 0.050, { ch: 0.003 })); for (const z of [cz - 0.34, cz + 0.26]) m.at({ p: [cx + s * 0.13, cy, z] }, () => m.box(0.012, 0.40, 0.050, { ch: 0.003 })); });
      m.use(LEATHER, () => { for (const z of [cz - 0.34]) for (const y of [-0.10, 0.09]) m.at({ p: [cx - s * 0.12, cy + y, z] }, () => m.box(0.006, 0.11, 0.030, { ch: 0.001 })); });
      continue;
    }
    if (cy < 1) {                                                                 // under the platform, shut
      m.use(PRIMER, () => { m.at({ p: [cx, 0.80, cz] }, () => m.box(w, 0.32, d, { ch: 0.006 })); });
      m.use(MAT.steel, () => { for (const z of [-0.45, 0.45]) m.at({ p: [cx, 0.965, cz + z] }, () => m.box(0.10, 0.012, 0.030, { ch: 0.003 })); });
      continue;
    }
    // Pannier rack: open to the crew, three shelves of four, lengthways.
    const x0 = cx - w / 2, x1 = cx + w / 2, yb = SPON + 0.004, z0 = cz - d / 2 + 0.01, z1 = cz + d / 2 - 0.01;
    for (const z of [z0 + 0.012, z1 - 0.012]) {
      m.at({ p: [cx, (yb + HULL_IN) / 2, z] }, () => m.box(w, HULL_IN - yb - 0.01, 0.008, { ch: 0.002 }));
    }
    for (let k = 0; k < 3; k++) for (const z of [cz - 0.30, cz + 0.20]) {
      const y = rowY(k) - 0.053;
      m.use(GREY, () => m.at({ p: [cx, y - 0.005, z] }, () => m.box(w - 0.01, 0.008, 0.060, { ch: 0.002 })));
      m.use(GREY, () => m.at({ p: [s > 0 ? x0 + 0.006 : x1 - 0.006, (yb + HULL_IN) / 2, z] }, () => k === 0 && m.box(0.010, HULL_IN - yb - 0.012, 0.028, { ch: 0.002 })));
    }
    // The cover, swung down and hanging on its hinges.
    m.at({ p: [s * (TUB - 0.022), SPON - 0.13, cz], rz: s * 4 * DEG }, () => {
      m.box(0.008, 0.25, d - 0.06, { ch: 0.002 });
      m.use(MAT.steel, () => { for (const z of [-0.32, 0.32]) m.at({ p: [-s * 0.006, 0.115, z] }, () => m.box(0.016, 0.045, 0.060, { ch: 0.003 })); m.at({ p: [-s * 0.008, -0.08, 0], ry: -s * 90 * DEG }, () => m.tube(filletPath([[-0.045, 0, 0], [-0.045, 0, 0.030], [0.045, 0, 0.030], [0.045, 0, 0]], 0.012), 0.005, 7)); });
    });
  }

  // ---- Olvar gearbox and the steering unit in front of it ----------------------------------------------
  m.at({ p: [0, 0.93, 0] }, () => m.use(GREY, () => {
    m.lathe([[0.17, 1.02], [0.20, 1.02], [0.20, 1.07], [0.245, 1.08], [0.245, 1.13], [0.225, 1.15], [0.225, 1.52], [0.262, 1.53], [0.262, 1.58], [0.235, 1.60], [0.235, 1.98], [0.285, 2.00], [0.285, 2.06], [0.25, 2.08], [0.25, 2.30]], m.segs(48), { ch: 0.006 });
    for (let i = 0; i < 14; i++) m.at({ rz: i / 14 * Math.PI * 2 }, () => { m.at({ p: [0.232, 0, 1.33] }, () => m.box(0.022, 0.010, 0.36, { ch: 0.002 })); m.at({ p: [0.242, 0, 1.79] }, () => m.box(0.022, 0.010, 0.36, { ch: 0.002 })); });
    m.at({ p: [0, 0.245, 1.80] }, () => m.box(0.24, 0.09, 0.32, { ch: 0.016 }));                  // selector housing
    m.at({ p: [0, 0.235, 1.33] }, () => m.box(0.18, 0.05, 0.22, { ch: 0.012 }));
    m.use(MAT.steel, () => { m.at({ rx: Math.PI, p: [0, 0, 1.53] }, () => m.boltCircle(0.250, 16, 0.009, 0.010)); m.at({ rx: Math.PI, p: [0, 0, 2.00] }, () => m.boltCircle(0.272, 16, 0.009, 0.010)); for (const [x, z] of [[-0.09, 1.68], [0.09, 1.68], [-0.09, 1.92], [0.09, 1.92]]) m.at(onto([x, 0.290, z], [0, 1, 0]), () => m.bolt(0.010, 0.009)); });
  }));
  m.use(GREY, () => m.at({ p: [0, 0.93, 2.44], ry: 90 * DEG }, () => m.lathe([[0.12, -0.42], [0.22, -0.40], [0.27, -0.30], [0.27, 0.30], [0.22, 0.40], [0.12, 0.42]], m.segs(40), { ch: 0.008 })));
  m.both(() => {                                                     // steering brakes: big ribbed drums
    m.at({ p: [0.62, 0.90, 2.50], ry: -90 * DEG }, () => m.use(BLACK, () => {
      m.lathe([[0.21, -0.17], [0.25, -0.16], [0.25, 0.10], [0.232, 0.115], [0.10, 0.13], [0.09, 0.17], [0, 0.17]], m.segs(44), { ch: 0.004 });
      for (let i = 0; i < 10; i++) m.at({ rz: i * 36 * DEG }, () => m.at({ p: [0.165, 0, 0.125] }, () => m.box(0.12, 0.012, 0.014, { ch: 0.002 })));
    }));
  });
  // Propeller shaft housing running back under the platform.
  m.use(GREY, () => m.at({ p: [0, 0.80, FIRE] }, () => m.cyl(0.075, 0, 2.05, 24)));

  // ---- Driver ----------------------------------------------------------------------------------------
  const D = STATIONS.driver.seat, dx = D[0];
  seat(m, [dx, D[1], D[2]], true, 10);
  m.use(GREY, () => m.at({ p: [dx, (D[1] + yf) / 2, D[2]] }, () => m.box(0.24, D[1] - yf - 0.02, 0.24, { ch: 0.010 })));
  m.use(GREY, () => m.tube([[dx, 0.93, 2.32], [dx, D[1] + 0.32, D[2] + 0.44]], 0.027, 14));      // column
  for (const [x, w] of [[dx + 0.16, 0.07], [dx + 0.02, 0.09], [dx - 0.13, 0.07]]) {                // clutch, brake, accelerator
    m.at({ p: [x, 0.755, 2.16], rx: -48 * DEG }, () => { m.use(MAT.steel, () => m.box(w, 0.012, 0.12, { ch: 0.004 })); m.use(MAT.rubber, () => { for (const z of [-0.036, 0, 0.036]) m.at({ p: [0, 0.009, z] }, () => m.box(w * 0.9, 0.007, 0.014, { ch: 0.002 })); }); });
    m.use(MAT.steel, () => m.tube([[x, 0.745, 2.18], [x, 0.66, 2.34]], 0.010, 7));
  }
  for (const s of [-1, 1]) {                                          // emergency brake levers either side of him
    m.use(MAT.steel, () => m.tube(filletPath([[dx + s * 0.235, 0.66, 1.86], [dx + s * 0.235, 1.06, 1.80], [dx + s * 0.225, 1.22, 1.72]], 0.06), 0.013, 9));
    m.use(BLACK, () => m.tube([[dx + s * 0.227, 1.19, 1.735], [dx + s * 0.218, 1.30, 1.678]], 0.018, 10));
  }
  // Gear pre-selector on the box: a quadrant with a lever and eight notches.
  m.at({ p: [0.165, 1.24, 1.68], ry: -90 * DEG }, () => { m.use(GREY, () => m.plate([...arc2(0, 0, 0.10, 0.2, Math.PI - 0.2, 14), [0, -0.05]], 0.020, { ch: 0.003 })); m.use(MAT.steel, () => m.at({ p: [0, 0, 0.026], rz: 0.35 }, () => m.at({ p: [0, 0.085, 0] }, () => m.box(0.014, 0.18, 0.008, { ch: 0.002 })))); m.use(BLACK, () => m.at({ p: [-0.062, 0.166, 0.026] }, () => m.at({ rx: -90 * DEG }, () => m.lathe([[0, -0.02], [0.018, -0.014], [0.023, 0.004], [0.016, 0.022], [0, 0.027]], 16, { ch: 0 })))); });
  // Instrument panel, angled toward him on top of the gearbox.
  m.at({ p: [0.175, 1.405, 2.02], ry: 154 * DEG, rx: 0 }, () => m.at({ rx: -16 * DEG }, () => {
    m.use(BLACK, () => m.at({ p: [0, 0, -0.045] }, () => m.box(0.38, 0.23, 0.090, { ch: 0.008 })));
    for (const [x, y, r] of [[-0.115, 0.035, 0.046], [0, 0.035, 0.046], [0.115, 0.035, 0.046], [-0.125, -0.066, 0.026], [-0.062, -0.066, 0.026]]) m.at({ p: [x, y, 0] }, () => dial(m, r));
    m.use(MAT.steel, () => { for (const x of [0.03, 0.075, 0.12]) m.at({ p: [x, -0.066, 0] }, () => { m.cyl(0.010, 0, 0.008, 12); m.at({ p: [0, 0.004, 0.014], rx: -0.5 }, () => m.box(0.006, 0.006, 0.020, { ch: 0.001 })); }); for (const x of [-0.175, 0.175]) for (const y of [-0.10, 0.10]) m.at({ p: [x, y, 0] }, () => m.bolt(0.006, 0.004, 'slot')); });
  }));
  m.use(BLACK, () => m.tube(spline([[0.14, 1.32, 2.06], [0.10, 1.22, 2.10], [0.05, 1.20, 2.00]], 12), 0.012, 7));
  // Visor: the laminated block, its frame, the lifting wheel, two episcopes above.
  const vx = STATIONS.driver.eye[0];
  m.at(onto([vx, STATIONS.driver.eye[1], FRONT - 0.004], [0, 0, -1]), () => {
    visionBlock(m, 0.245);
    m.use(GREY, () => { m.at({ p: [0.26, -0.02, 0.04] }, () => m.box(0.10, 0.12, 0.08, { ch: 0.010 })); });
    m.at({ p: [0.26, -0.02, 0.110] }, () => handwheel(m, 0.058, 3, true));
    m.use(GREY, () => m.at({ p: [0, 0.140, 0.030] }, () => m.box(0.21, 0.060, 0.070, { ch: 0.008 })));
    m.use(MAT.glass, () => { for (const x of [-0.034, 0.034]) m.at({ p: [x, 0.140, 0.066] }, () => m.cyl(0.017, 0, 0.004, 16)); });
  });
  // Gyro compass to his left.
  m.at({ p: [PAN - 0.26, SPON + 0.075, 1.92] }, () => { m.use(BLACK, () => { m.box(0.17, 0.13, 0.17, { ch: 0.014 }); }); m.at({ p: [0, 0.01, -0.086], rx: Math.PI, rz: Math.PI }, () => dial(m, 0.050, 12)); });

  // ---- Radio operator ----------------------------------------------------------------------------------
  const R = STATIONS.radio.seat;
  seat(m, [R[0], R[1], R[2]], true, 10);
  m.use(GREY, () => m.at({ p: [R[0], (R[1] + yf) / 2, R[2]] }, () => m.box(0.24, R[1] - yf - 0.02, 0.24, { ch: 0.010 })));
  // Fu 5: receiver over transmitter in a sprung frame, facing back toward him.
  m.at({ p: [-0.20, 1.40, 1.90], ry: 196 * DEG }, () => {
    m.use(MAT.steel, () => { for (const y of [-0.115, 0.262]) m.at({ p: [0, y, -0.12] }, () => m.box(0.40, 0.012, 0.24, { ch: 0.002 })); for (const x of [-0.196, 0.196]) m.at({ p: [x, 0.073, -0.12] }, () => m.box(0.010, 0.38, 0.20, { ch: 0.002 })); });
    for (const [y, tx] of [[-0.015, true], [0.165, false]]) m.at({ p: [0, y, 0] }, () => {
      m.use(GREY, () => m.at({ p: [0, 0, -0.10] }, () => m.box(0.365, 0.168, 0.20, { ch: 0.007 })));
      m.use(BLACK, () => m.at({ p: [0, 0, 0.0] }, () => m.box(0.345, 0.148, 0.008, { ch: 0.003 })));
      m.at({ p: [tx ? -0.09 : 0.09, 0.012, 0.004] }, () => { dial(m, 0.040, 11); });
      m.use(BLACK, () => m.at({ p: [tx ? 0.05 : -0.05, 0.015, 0.004] }, () => m.lathe([[0.028, 0], [0.026, 0.020], [0.014, 0.024], [0, 0.024]], m.segs(20), { ch: 0.002 })));
      m.use(WHITE, () => m.at({ p: [tx ? 0.05 : -0.05, 0.030, 0.028] }, () => m.box(0.0035, 0.018, 0.001, { ch: 0 })));
      for (let i = 0; i < 4; i++) m.at({ p: [-0.13 + i * 0.045, -0.050, 0.004] }, () => m.use(i % 2 ? BRASS : BLACK, () => m.cyl(0.010, 0, 0.014, 14)));
      m.use(MAT.steel, () => { for (const s of [-1, 1]) m.tube(filletPath([[s * 0.158, -0.045, 0.002], [s * 0.158, -0.045, 0.032], [s * 0.158, 0.045, 0.032], [s * 0.158, 0.045, 0.002]], 0.010), 0.0045, 7); });
      m.use(WHITE, () => m.at({ p: [0.125, -0.05, 0.0045] }, () => m.box(0.050, 0.016, 0.001, { ch: 0 })));
    });
    m.use(BLACK, () => { m.tube(spline([[0.14, -0.06, 0.01], [0.20, -0.13, 0.06], [0.24, -0.06, 0.02], [0.20, 0.10, -0.02]], 18), 0.006, 6); });
  });
  // Bow gun: the ball from inside, the MG and its sight, head pad and belt bag.
  const bx = BOW_MG.x, by = BOW_MG.y ?? 1.575;
  m.at(onto([bx, by, FRONT], [0, 0, -1]), () => { m.use(GREY, () => m.lathe([[0.185, 0], [0.185, 0.018], [0.150, 0.026], [0.138, 0.050], [0.105, 0.088], [0.050, 0.108], [0, 0.112]], m.segs(40), { ch: 0.004 })); m.use(MAT.steel, () => m.boltCircle(0.168, 8, 0.011, 0.010, 'hex', 0.2, 0.020)); });
  m.at({ p: [bx, by, 1.86] }, () => {
    mg34(m, true);
    m.use(GREY, () => { m.at({ p: [0.085, 0.030, 0.06] }, () => m.lathe([[0.012, -0.10], [0.020, -0.10], [0.020, 0.02], [0.014, 0.03], [0.014, 0.22]], m.segs(18), { ch: 0.002 })); m.at({ p: [0.055, 0.02, 0.10] }, () => m.box(0.07, 0.020, 0.040)); });
    m.use(MAT.rubber, () => m.at({ p: [0.085, 0.030, -0.045], rx: Math.PI }, () => m.lathe([[0.020, 0], [0.027, 0.008], [0.027, 0.022], [0.014, 0.026]], m.segs(16), { ch: 0 })));
    m.use(LEATHER, () => m.at({ p: [0.02, 0.125, -0.10], rx: 18 * DEG }, () => m.box(0.17, 0.035, 0.09, { ch: 0.015 })));
    m.use(MAT.steel, () => m.tube(filletPath([[0.02, 0.135, -0.10], [0.02, 0.165, 0.02], [0.02, 0.15, 0.26]], 0.03), 0.006, 7));
  });
  bag(m, [bx - 0.135, by - 0.135, 1.88], 0.14, 0.19, 0.16);
  // Row of gas-mask tins and belt bags in the front right pannier, as on the opened model.
  for (let i = 0; i < 4; i++) canister(m, [-PAN + 0.09, SPON + 0.004, 1.28 + i * 0.135]);
  for (let i = 0; i < 4; i++) bag(m, [-PAN + 0.29, SPON + 0.09, 1.20 + i * 0.105], 0.17, 0.17, 0.085);
  // Tools and a jerrycan-sized water box on the driver's side.
  m.use(GREEN, () => m.at({ p: [PAN - 0.20, SPON + 0.09, 1.38] }, () => { m.box(0.30, 0.17, 0.42, { ch: 0.010 }); m.at({ p: [0, 0.088, 0] }, () => m.box(0.312, 0.020, 0.432, { ch: 0.004 })); }));
  m.use(MAT.steel, () => { for (const z of [1.27, 1.49]) m.at({ p: [PAN - 0.356, SPON + 0.145, z] }, () => m.box(0.010, 0.050, 0.030, { ch: 0.002 })); });
  // Undersides of the two front hatches, each with its wheel and periscope.
  for (const x of [vx, BOW_MG.x]) m.at(onto([x * 1.30, HULL_IN, 1.76], [0, -1, 0], [0, 0, 1]), () => {
    m.plate(circ(0, 0, 0.29, 44), 0.018, { back: false, ch: 0.004, holes: [circ(0, 0, 0.25, 40)] });
    m.plate(circ(0, 0, 0.25, 40), 0.006, { back: false, ch: 0 });
    m.at({ p: [0, -0.07, 0.030] }, () => handwheel(m, 0.062, 3, false));
    m.at({ p: [0, 0.13, 0.03] }, () => { m.use(GREY, () => m.box(0.17, 0.085, 0.075, { ch: 0.006 })); m.use(MAT.glass, () => m.at({ p: [0, -0.043, 0.012] }, () => m.box(0.13, 0.004, 0.036, { ch: 0 }))); });
  });
  // Hand-held extinguisher clipped to the tub wall beside the loader's legs.
  m.use(RED, () => m.at({ p: [TUB - 0.065, 1.00, 1.22], rx: -90 * DEG }, () => m.lathe([[0, 0], [0.042, 0], [0.046, 0.010], [0.046, 0.25], [0.030, 0.285], [0.014, 0.29], [0.014, 0.315], [0, 0.315]], m.segs(22), { ch: 0.002 })));
  m.use(BRASS, () => m.at({ p: [TUB - 0.065, 1.325, 1.22], rx: 0 }, () => m.box(0.030, 0.026, 0.075, { ch: 0.006 })));
  // Main cable run along the left pannier wall.
  m.both((_, s) => m.use(BLACK, () => { for (let i = 0; i < (s > 0 ? 3 : 1); i++) m.tube([[PAN - 0.010, HULL_IN - 0.035 - i * 0.022, FIRE + 0.02], [PAN - 0.010, HULL_IN - 0.035 - i * 0.022, FRONT - 0.02]], 0.007, 6); }));
  return m;
}

/** Height of the k-th shelf of rounds in a pannier rack. */
export const rowY = (k) => SPON + 0.066 + k * 0.118;

/** Where every round lies: rack id -> positions, in the order they are drawn. */
export function roundLayout() {
  const out = {};
  for (const r of AMMO_RACKS) {
    const [cx, cy, cz] = r.pos, s = Math.sign(cx), at = [];
    if (r.ready) for (let i = 0; i < 4; i++) at.push([cx + (i % 2 ? 1 : -1) * 0.062 + s * 0.01, cy - 0.095 + (i >> 1) * 0.19, cz]);
    else if (cy > 1) for (let i = 0; i < 12; i++) at.push([cx + s * (0.158 - (i % 4) * 0.105), rowY(i >> 2), cz + ((i % 4) % 2 ? 0.006 : -0.006)]);
    if (at.length) out[r.id] = at;
  }
  return out;
}

const single = (detail, fn) => { const m = new Mesher({ detail }); fn(m); return m; };

/** Where the moving pieces sit, and how they are turned. */
export const FITTINGS = {
  iElev: { at: [0.335, 1.93, 0.610], ry: Math.PI },
  iTrav: { at: [0.655, 1.92, 0.505], ry: Math.PI },
  iSteer: { at: [STATIONS.driver.seat[0], STATIONS.driver.seat[1] + 0.335, STATIONS.driver.seat[2] + 0.425], dir: [0, 0.42, -0.80] },
};

/**
 * @param {0|1} detail
 * @returns {Record<string,{geometry:import('three').BufferGeometry, pivot:number[], group:string}>}
 */
export function authorInterior(detail) {
  const parts = {};
  const grime = ([, y], n) => Math.max(0, Math.min(1, 0.05 + Math.max(0, n[1]) * (y < 1.3 ? 0.42 : 0.12) + (y < 0.9 ? 0.14 : 0)));
  const put = (name, m, pivot = [0, 0, 0], group = 'turret') => { parts[name] = { geometry: m.build({ pivot, name, grime, camo: null }), pivot, group }; };
  put('iTurret', buildTurretInside(detail));
  put('iCupola', buildCupolaInside(detail));
  put('iGun', buildGunInside(detail), GUN_PIVOT);
  put('iBreech', buildBreech(detail), GUN_PIVOT);
  put('iHull', buildHullInside(detail), [0, 0, 0], 'hull');
  const S = STATIONS.commander.seat;
  put('iSeat', single(detail, (m) => seat(m, S)), S);
  put('iRound', buildRound(detail), [0, 0, 0], 'free');
  put('iElev', single(detail, (m) => { handwheel(m, 0.105, 3); m.use(RED, () => m.at({ p: [-0.07, 0.078, 0.004] }, () => m.box(0.016, 0.034, 0.016, { ch: 0.004 }))); }), [0, 0, 0], 'free');
  put('iTrav', single(detail, (m) => handwheel(m, 0.100, 3)), [0, 0, 0], 'free');
  put('iSteer', single(detail, (m) => { handwheel(m, 0.185, 4, false, BLACK); m.use(BLACK, () => m.at({ p: [0, 0, 0.016] }, () => m.lathe([[0.032, 0], [0.030, 0.012], [0, 0.016]], 20, { ch: 0.002 }))); }), [0, 0, 0], 'free');
  return parts;
}
