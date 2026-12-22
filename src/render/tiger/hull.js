// ===========================================================================
//  THE HULL
//
//  Built the way Henschel built it: a tub of flat plate between the tracks, a
//  superstructure box standing on top of it and overhanging the tracks, and
//  sheet-metal mudguards bolted on to bridge the difference in width.
//
//  Vehicle coordinates: +X is the crew's LEFT, +Y up, +Z forward.
// ===========================================================================

import { L } from '../../data/tiger1h.js';
import { Mesher, MAT, DEG, V, xf, onto, arc2, circle2, roundRect, rect2, spline, filletPath, hash3, resample } from './kit.js';

const TAN9 = Math.tan(9 * DEG);
const W = L.hullHalfWU;          // 1.56 outside of the side plate
const T = L.hullHalfWL;          // 0.96 outside of the tub
const ROOF = L.hullRoofY;
const REAR = L.rearPlateZ;

/** z of the rear plate's outer face at height y. It is undercut. */
const rearZ = (y) => REAR + (ROOF - y) * TAN9;
/** z of the driver's plate's outer face at height y. It leans back. */
const frontZ = (y) => L.frontPlateZ - (y - L.frontPlateY) * TAN9;
/** Lower edge of the superstructure side: it deepens toward the rear. */
const skirtY = (z) => L.sponsonFloorY + (L.sponsonFloorFrontY - L.sponsonFloorY)
  * (z - rearZ(1.14)) / (L.frontPlateZ - rearZ(1.14));
/** Top surface of the glacis and of the front mudguards that continue it. */
const glacisY = (z) => L.noseY + (L.frontPlateY - L.noseY)
  * (L.noseZ - z) / (L.noseZ - L.frontPlateZ);
const GL = Math.atan2(L.frontPlateY - L.noseY, L.noseZ - L.frontPlateZ);

export { frontZ, rearZ, skirtY, glacisY };

// Frames whose local +Z is outward and whose local X/Y are readable directions.
const SIDE = (x) => xf({ p: [x, 0, 0], u: [0, 0, -1], v: [0, 1, 0] });   // u=-z, v=y, w=+x
const ROOFF = (y) => xf({ p: [0, y, 0], u: [1, 0, 0], v: [0, 0, -1] });  // u=x, v=-z, w=+y

// ---------------------------------------------------------------------------
//  Armour
// ---------------------------------------------------------------------------
function armour(m) {
  // ---- Superstructure sides, 80 mm -----------------------------------------
  const zf = frontZ(ROOF), sideOut = [
    [-frontZ(L.sponsonFloorFrontY), L.sponsonFloorFrontY],
    [-rearZ(L.sponsonFloorY), L.sponsonFloorY],
    [-rearZ(ROOF), ROOF],
    [-zf, ROOF],
  ];
  m.both(() => m.at(SIDE(W - 0.08), () => m.plate(sideOut, 0.08, { ch: 0.005 })));

  // ---- Driver's plate, 100 mm at 9 degrees ----------------------------------
  // Sits between the side plates with its face a shade behind their edges, so
  // the interlock shows at the corner as it does in the photographs.
  const fpH = (ROOF - L.frontPlateY) / Math.cos(9 * DEG);
  m.at({ p: [0, L.frontPlateY, L.frontPlateZ - 0.012], rx: -9 * DEG }, () => {
    m.at({ p: [0, 0, -0.10] }, () => m.plate(rect2(-(W - 0.081), -0.03, W - 0.081, fpH), 0.10, {
      holes: [], ch: 0.005,
    }));
  });

  // ---- Glacis, 60 mm, almost flat --------------------------------------------
  const gLen = Math.hypot(L.noseZ - L.frontPlateZ, L.frontPlateY - L.noseY);
  m.at({ p: [0, L.noseY, L.noseZ], u: [1, 0, 0], v: [0, Math.sin(GL), -Math.cos(GL)] }, () => {
    m.at({ p: [0, 0, -0.06] }, () => m.plate(rect2(-T, 0, T, gLen + 0.02), 0.06, { ch: 0.005 }));
  });

  // ---- Nose, 100 mm at 24 degrees, and the 60 mm plate folding under it -------
  const nA = [L.noseY - 0.055, L.noseZ - 0.012];
  const nB = [0.80, nA[1] - (nA[0] - 0.80) * Math.tan(24 * DEG)];
  const nH = Math.hypot(nA[0] - nB[0], nA[1] - nB[1]);
  m.at({ p: [0, nB[0], nB[1]], rx: 24 * DEG }, () => {
    m.at({ p: [0, 0, -0.10] }, () => m.plate(rect2(-(T - 0.06), 0, T - 0.06, nH), 0.10));
  });
  const uB = [L.hullFloorY, 2.20];
  const uL = Math.hypot(nB[0] - uB[0], nB[1] - uB[1]);
  const uA = Math.atan2(nB[1] - uB[1], nB[0] - uB[0]);
  m.at({ p: [0, uB[0], uB[1]], rx: uA }, () => {
    m.at({ p: [0, 0, -0.06] }, () => m.plate(rect2(-(T - 0.06), 0, T - 0.06, uL + 0.005), 0.06));
  });

  // ---- Tub sides, 60 mm. They run on past the nose as the towing lugs. ---------
  const tub = [
    [-L.noseZ - 0.005, 1.215],
    [-L.noseZ - 0.012, 0.80],
    ...arc2(-L.noseZ + 0.108, 0.76, 0.12, Math.PI, Math.PI * 1.42, 5),
    [-2.56, 0.545],
    [-2.18, 0.435],
    [2.52, 0.435],
    [2.74, 0.62],
    ...arc2(2.76, 0.80, 0.115, -Math.PI * 0.42, Math.PI * 0.32, 5),
    [-rearZ(1.16) - 0.02, 1.16],
    [-2.30, 1.38],
  ];
  const lug = [circle2(-3.045, 0.885, 0.042, 14), circle2(2.775, 0.80, 0.042, 14)];
  m.both(() => m.at(SIDE(T - 0.06), () => m.plate(tub, 0.06, { holes: lug })));

  // ---- Rear plate, 80 mm, undercut 9 degrees -----------------------------------
  // One plate, full width at the top and notched to the tub below the sponsons.
  const c9 = Math.cos(9 * DEG);
  const yB = 0.445;                                                // down past the belly plate: no daylight
  const ry = (y) => (y - yB) / c9;
  const rearOut = [
    [-(T - 0.06), 0], [T - 0.06, 0], [T - 0.06, ry(1.14)], [W - 0.081, ry(1.14)],
    [W - 0.081, ry(ROOF)], [-(W - 0.081), ry(ROOF)], [-(W - 0.081), ry(1.14)], [-(T - 0.06), ry(1.14)],
  ];
  m.at({ p: [0, yB, rearZ(yB)], u: [-1, 0, 0], v: [0, c9, -Math.sin(9 * DEG)] }, () => {
    m.at({ p: [0, 0, -0.08] }, () => m.plate(rearOut, 0.08, { ch: 0.005 }));
  });

  // ---- Floor, sponson floors, roof -----------------------------------------------
  m.use(MAT.paintDark, () => {
    m.slab(-(T - 0.06), L.hullFloorY, 2.24, T - 0.06, L.hullFloorY + 0.025, -2.56, { ch: 0 });
    m.both(() => {
      const z0 = L.frontPlateZ - 0.06, z1 = rearZ(1.14) + 0.07, n = 6;
      for (let i = 0; i < n; i++) {
        const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n;
        const ya = skirtY(a) + 0.02, yb = skirtY(b) + 0.02;
        m.flat([W - 0.07, ya, a], [T - 0.01, ya, a], [T - 0.01, yb, b], [W - 0.07, yb, b]);
      }
    });
  });

  // Roof, let in flush with the side plates. Two hatch openings forward.
  const roofHoles = m.detail < 2 ? [circle2(0.875, -1.69, 0.268, 28), circle2(-0.875, -1.69, 0.268, 28), circle2(0, -L.turretCentreZ, 0.90, 64)] : [];
  const zR = -1.02;
  m.at(ROOFF(ROOF - 0.025), () => m.plate(
    rect2(-(W - 0.081), -(frontZ(ROOF) - 0.10), W - 0.081, -zR), 0.024, { holes: roofHoles, back: false, ch: 0.003 }));

  // ---- Welds, on the joints and nowhere else ----------------------------------------
  const wf = (y) => frontZ(y) - 0.012;
  m.both(() => {
    const c = W - 0.080;
    m.weld([[c, L.frontPlateY + 0.02, wf(L.frontPlateY) + 0.001], [c, ROOF - 0.01, wf(ROOF) + 0.001]], [0.7, 0, 1], 0.019);
    m.weld([[c, ROOF, frontZ(ROOF) - 0.02], [c, ROOF, zR]], [0, 1, 0], 0.010);
    m.weld([[c, ROOF, zR], [c, ROOF, REAR + 0.02]], [0, 1, 0], 0.010);
    m.weld([[c, L.sponsonFloorY + 0.02, rearZ(L.sponsonFloorY) - 0.001], [c, ROOF - 0.01, rearZ(ROOF) - 0.001]], [0.7, 0, -1], 0.018);
    m.weld([[T - 0.06, 1.17, L.noseZ - 0.02], [T - 0.06, 0.82, nB[1] + 0.01], [T - 0.06, 0.50, 2.27]], [-0.8, 0.1, 1], 0.012);
  });
  m.weld([[-(W - 0.09), ROOF, frontZ(ROOF) - 0.112], [W - 0.09, ROOF, frontZ(ROOF) - 0.112]], [0, 1, 0], 0.010);
  m.weld([[-T, L.frontPlateY + 0.004, wf(L.frontPlateY) + 0.004], [T, L.frontPlateY + 0.004, wf(L.frontPlateY) + 0.004]], [0, 1, 1], 0.019);
  m.weld([[-(T - 0.07), nA[0] + 0.006, nA[1] + 0.004], [T - 0.07, nA[0] + 0.006, nA[1] + 0.004]], [0, -0.3, 1], 0.012);
  m.weld([[-(T - 0.07), nB[0], nB[1]], [T - 0.07, nB[0], nB[1]]], [0, -0.7, 1], 0.012);
}

// ---------------------------------------------------------------------------
//  Driver's visor and the bow machine gun
// ---------------------------------------------------------------------------
function frontFittings(m) {
  const at = (x, y, fn) => m.at({ p: [x, y, frontZ(y) - 0.012], rx: -9 * DEG }, fn);

  // ---- Fahrersehklappe 80: two heavy guide blocks with a shutter between them --
  at(0.565, 1.555, () => {
    if (m.detail === 2) { m.at({ p: [0, 0, 0.04] }, () => m.box(0.64, 0.30, 0.10)); return; }
    // A block standing on the plate, its section drawn up the page and swept across.
    const sweep = (w, sec, ch = 0.006) => m.at(xf({ p: [w / 2, 0, 0], u: [0, 0, 1], v: [0, 1, 0] }), () => m.at({ p: [0, 0, 0] }, () => m.plate(sec, w, { ch, band: 0.010 })));
    m.use(MAT.paint, () => {
      for (const s of [-1, 1]) {
        // The guides: thick wedges, rounded over at the top, falling to the outside.
        m.at(xf({ p: [s * 0.2475, 0, 0], u: [s, 0, 0], v: [0, 1, 0] }), () => {
          const o = [[-0.068, -0.140], [0.068, -0.140], [0.068, 0.118], [0.060, 0.132], [0.046, 0.140], [-0.056, 0.140], [-0.068, 0.128]];
          if (s > 0) m.plate(o, 0.092, { back: false, ch: 0.010, lift: (x) => -0.034 * Math.max(0, (x + 0.01) / 0.078) });
          else m.at(xf({ p: [0, 0, 0], u: [-1, 0, 0], v: [0, 1, 0] }), () => m.plate(o.map(([x, y]) => [-x, y]), 0.092, { back: false, ch: 0.010, lift: (x) => -0.034 * Math.max(0, (-x + 0.01) / 0.078) }));
        });
      }
      // Upper shutter: a heavy barrel, raised. Lower member: a fixed block...
      const bar = [[0.0, 0.026], [0.078, 0.026]];
      for (let i = 0; i <= 10; i++) { const a = -70 * DEG + i * 16 * DEG; bar.push([0.062 + Math.cos(a) * 0.050, 0.079 + Math.sin(a) * 0.050]); }
      bar.push([0.0, 0.129]);
      sweep(0.352, bar, 0.004);
      sweep(0.352, [[0, -0.072], [0.084, -0.072], [0.088, -0.024], [0.078, -0.012], [0, -0.010]], 0.005);
      // ...with a sill flaring out and down on to the glacis.
      const A = [[-0.200, -0.070, 0], [0.200, -0.070, 0], [0.200, -0.070, 0.090], [-0.200, -0.070, 0.090]];
      const B = [[-0.268, -0.152, 0], [0.268, -0.152, 0], [0.268, -0.152, 0.138], [-0.268, -0.152, 0.138]];
      const C = B.map(([x, y, z]) => [x, y - 0.052, z]);            // runs down into the glacis
      const wallQ = (p, q, r, s) => { const f = V.norm(V.cross(V.sub(q, p), V.sub(r, p))); m.quad(p, q, r, s, f, f, f, f, 0.6, 0.6, 0.6, 0.6); };
      wallQ(B[3], B[2], A[2], A[3]); wallQ(B[0], B[3], A[3], A[0]); wallQ(B[2], B[1], A[1], A[2]);
      wallQ(C[3], C[2], B[2], B[3]); wallQ(C[0], C[3], B[3], B[0]); wallQ(C[2], C[1], B[1], B[2]);
      // Rain gutter over the top.
      m.at({ p: [0, 0.158, 0.0] }, () => m.plate(rect2(-0.235, -0.005, 0.235, 0.005), 0.050, { back: false, ch: 0.002 }));
    });
    // The slit is dark because there is a man in there and no light.
    m.use(MAT.void, () => m.at({ p: [0, 0.008, 0.010] }, () => m.plate(rect2(-0.180, -0.026, 0.180, 0.026), 0.010, { back: false, ch: 0 })));
    m.use(MAT.glass, () => m.at({ p: [0, 0.008, 0.026] }, () => m.box(0.24, 0.034, 0.012)));
    // The two plugged episcope ports above the visor.
    for (const s of [-0.035, 0.035]) {
      m.at({ p: [s, 0.200, 0] }, () => { m.use(MAT.paintCast, () => m.cyl(0.020, 0, 0.007, 14)); });
    }
  });

  // ---- Kugelblende 100: the bow MG 34 -------------------------------------------
  at(-0.51, 1.575, () => {
    if (m.detail === 2) { m.lathe([[0, 0], [0.18, 0], [0.16, 0.08], [0.08, 0.14], [0, 0.15]], 10, { ch: 0 }); return; }
    m.use(MAT.paintCast, () => {
      // The hood: .36 m across, a dome cut back flat round a wide squared mouth.
      m.lathe([[0.182, 0], [0.180, 0.016], [0.170, 0.026], [0.160, 0.028]], m.segs(48), { ch: 0.004 });
      const R = 0.164, prof = [];
      for (let i = 0; i <= 10; i++) { const a = (6 + i * 4.4) * DEG; prof.push([Math.cos(a) * R, 0.012 + Math.sin(a) * R * 0.98]); }
      m.lathe(prof, m.segs(48), { ch: 0 });
      const rf = prof[prof.length - 1][0], zf = prof[prof.length - 1][1];
      // Walls all the way in, so the mouth is a tunnel in thick metal.
      m.at({ p: [0, 0, 0.016] }, () => m.plate(circle2(0, 0, rf + 0.003, 48), zf - 0.016, {
        holes: [roundRect(0, 0.002, 0.176, 0.118, 0.034, 6)], back: false, ch: 0.008,
      }));
      // The ball fills it, a finger's width back from the lip.
      const bp = []; for (let i = 0; i <= 9; i++) { const a = i * 9 * DEG; bp.push([Math.cos(a) * 0.112, 0.004 + Math.sin(a) * 0.092]); }
      m.lathe([...bp, [0.022, 0.0955]], m.segs(36), { ch: 0 });
    });
    m.use(MAT.void, () => m.at({ p: [0, 0.002, 0.006] }, () => m.plate(circle2(0, 0, 0.150, 28), 0.004, { back: false, ch: 0, band: 0 })));
    m.use(MAT.gunSteel, () => m.at({ p: [0, 0.006, 0.07], rx: 1.5 * DEG }, () => mg34(m)));
    // KZF 2 sight hole.
    m.use(MAT.void, () => m.at({ p: [0.056, 0.022, 0.0795], ry: 0.42 }, () => m.cyl(0.0085, 0, 0.006, 12)));
  });
}

/** The forward end of an MG 34: perforated jacket, muzzle booster. */
export function mg34(m) {
  m.lathe([[0.0, 0], [0.0215, 0], [0.0215, 0.235], [0.018, 0.245], [0.018, 0.275], [0.024, 0.290], [0.024, 0.318], [0.012, 0.330], [0.0075, 0.330]], m.segs(14, 8), { ch: 0.0015 });
  if (m.detail === 0) {
    for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + (r % 2) * 0.52;
      m.at(onto([Math.cos(a) * 0.0218, Math.sin(a) * 0.0218, 0.055 + r * 0.038], [Math.cos(a), Math.sin(a), 0], [0, 0, 1]),
        () => m.use(MAT.void, () => m.plate(roundRect(0, 0, 0.008, 0.017, 0.0035, 2), 0.0006, { back: false, sides: false, ch: 0, band: 0 })));
    }
  }
  m.use(MAT.void, () => m.at({ p: [0, 0, 0.3305] }, () => m.cyl(0.0072, 0, 0.0004, 10, { ch: 0 })));
}

// ---------------------------------------------------------------------------
//  Mudguards
// ---------------------------------------------------------------------------
const MG_OUT = L.widthOverall / 2;             // 1.8525
const MG_ZF = 2.292;
const MG_ZR = -2.655;
/** Height of the side mudguards' hinge line on the hull. Falls toward the rear. */
const hingeY = (z) => 1.227 + (1.452 - 1.227) * (z - MG_ZR) / (MG_ZF - MG_ZR);

function mudguards(m) {
  const t = 0.004;
  m.both((_, side) => {
    // ---- Side guards: four bolt-on sections of pressed sheet ----------------------
    // Off the hull at the hinge, out and down to 1.8525 m, then a short lip.
    const N = 4, gap = 0.006;
    for (let s = 0; s < N; s++) {
      const z0 = MG_ZF + (MG_ZR - MG_ZF) * s / N - (s ? gap : 0);
      const z1 = MG_ZF + (MG_ZR - MG_ZF) * (s + 1) / N + (s < N - 1 ? gap : 0);
      // Hand-bent sheet that has met a few trees: every section sags a little
      // differently, and nothing about it is quite straight.
      const k = (side > 0 ? 0 : 7) + s * 3.7;
      // Straight sheet, with a knock here and there: no two sections the same.
      const hits = [[0.18 + hash3(k, 1, 0) * 0.64, 0.05 + hash3(k, 2, 0) * 0.07, (hash3(k, 3, 0) - 0.30) * 0.050], [hash3(k, 4, 0), 0.03 + hash3(k, 5, 0) * 0.04, (hash3(k, 6, 0) - 0.5) * 0.034]];
      const dent = (z, o) => hits.reduce((q, [c, w, d]) => { const u = ((z - z0) / (z1 - z0) - c) / w; return q - d * o * Math.exp(-u * u); }, 0) + (k % 7 < 0.6 ? -0.014 * o * Math.max(0, 1 - Math.abs(z - z0) / 0.16) ** 2 : 0);
      const prof = (z) => {
        const h = hingeY(z), sag = 0.003 * Math.sin(k * 1.7), dp = 0.168 + 0.054 * (z - MG_ZR) / (MG_ZF - MG_ZR);
        return [
          [W + 0.003, h + 0.034], [W + 0.006, h + 0.004], [W + 0.020, h - 0.012],
          [MG_OUT - 0.014, h - dp + 0.040 + sag + dent(z, 1.0)],
          [MG_OUT - 0.002, h - dp + 0.026 + sag + dent(z, 1.0)],
          [MG_OUT - 0.002 - Math.abs(dent(z, 1.2)), h - dp + sag + dent(z, 1.2)],
        ];
      };
      sheet(m, prof, z0, z1, m.detail === 0 ? 28 : 2, t);
      if (m.detail < 2) {
        // Bolts through the flange into the hull side.
        const nb = 3;
        for (let i = 0; i < nb; i++) {
          const z = z0 + (z1 - z0) * (i + 0.5) / nb;
          m.at(onto([W + 0.007, hingeY(z) + 0.019, z], [1, 0, 0]), () => {
            m.cyl(0.019, 0, 0.003, 12, { ch: 0.001 });
            m.bolt(0.013, 0.013);
          });
        }
      }
    }

    // ---- Front guards: they carry the glacis on out over the tracks ----------------
    const x0 = T - 0.005, x1 = W + 0.005, x2 = 1.775;
    const zb = L.frontPlateZ - 0.005, zm = 2.60, ze = 3.085;
    const y = (z) => glacisY(z) - (z > zm ? (z - zm) * 0.010 : 0);
    const crease = (x) => [
      [x, y(zb) + 0.004, zb], [x, y(zm) + 0.004, zm], [x, y(ze) + 0.002, ze],
      [x, y(ze) - 0.004, ze + 0.006], [x, y(ze) - 0.014, ze + 0.007],
    ];
    strip(m, [x0, x1], crease, t);                       // the fixed inner part
    strip(m, [x1 + 0.006, x2], crease, t);               // the folding outer part
    if (m.detail < 2) {
      // Hinge between the two, a stiffening rib, and the inner flange.
      for (const z of [2.42, 2.66, 2.90]) {
        m.at({ p: [x1 + 0.003, y(z) + 0.011, z], rx: Math.atan2(glacisY(2.3) - glacisY(3.0), 0.7) }, () => {
          m.at({ p: [0, 0, -0.05] }, () => m.cyl(0.0065, 0, 0.10, 8, { ch: 0.001 }));
          for (const s of [-1, 1]) m.at({ p: [s * 0.024, -0.004, 0] }, () => m.box(0.040, 0.004, 0.085, { ch: 0.001 }));
        });
      }
      m.at({ p: [(x0 + x1) / 2, y(zm) + 0.006, zm], rx: 0.18 }, () => m.box(x1 - x0 - 0.02, 0.006, 0.030, { ch: 0.002 }));
      // The return under the outer lip.
      const lip = [[x2, y(zb) + 0.002, zb], [x2, y(zm) + 0.002, zm], [x2, y(ze), ze]];
      for (let i = 0; i < 2; i++) {
        const a = lip[i], b = lip[i + 1];
        m.flat(b, a, [a[0], a[1] - 0.022, a[2]], [b[0], b[1] - 0.022, b[2]]);
        m.flat(a, b, [b[0] - 0.002, b[1] - 0.022, b[2]], [a[0] - 0.002, a[1] - 0.022, a[2]]);
      }
    }

    // The gusset that closes the corner between front and side guards.
    {
      const zc = MG_ZF - 0.004, h = hingeY(MG_ZF), P = [[1.600, y(zb) + 0.004, zc], [x2, y(zb) + 0.004, zc], [MG_OUT - 0.004, h - 0.196, zc], [MG_OUT - 0.018, h - 0.182, zc]];
      m.flat(P[3], P[2], P[1], P[0]); m.flat(P[1], P[2], P[3], P[0]);
    }

    // ---- Rear guards: a box over the back of the track, with a hinged flap ----------
    const rz = rearZ(1.20);
    const rear = (x) => [
      [x, 1.215, rz - 0.002], [x, 1.205, rz - 0.17], [x, 1.170, rz - 0.245], [x, 0.955, rz - 0.285], [x, 0.760, rz - 0.300],
    ];
    strip(m, [T + 0.055, 1.765], rear, t, true);
    if (m.detail < 2) {
      const xo = 1.763;
      m.at(SIDE(xo), () => m.plate([[-rz, 1.212], [-rz + 0.17, 1.203], [-rz + 0.243, 1.168], [-rz + 0.262, 1.08], [-rz + 0.04, 1.06], [-rz, 1.10]], 0.004, { ch: 0, band: 0 }));
      m.at(SIDE(T + 0.057), () => m.plate([[-rz, 1.212], [-rz + 0.17, 1.203], [-rz + 0.243, 1.168], [-rz + 0.283, 0.955], [-rz + 0.285, 0.80], [-rz + 0.05, 0.98], [-rz, 1.02]], 0.004, { ch: 0, band: 0 }));
      // Brackets back to the hull, and the bolts of the hinge line.
      for (const x of [T + 0.03, 1.40, 1.74]) m.at({ p: [x, 1.190, rz - 0.06] }, () => m.box(0.030, 0.030, 0.120, { ch: 0.003 }));
      // The flap's hinge.
      m.at({ p: [T + 0.075, 0.985, rz - 0.284], ry: 90 * DEG }, () => m.cyl(0.009, 0, 1.765 - T - 0.09, 8));
    }
  });
}

/**
 * Sheet metal whose cross-section varies along Z. `prof(z)` gives [x,y] points
 * running from the hull outward; both faces are built, since both are seen.
 */
function sheet(m, prof, z0, z1, n, t) {
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * i / n;
    rows.push(prof(z).map(([x, y]) => [x, y, z]));
  }
  twoSided(m, rows, t);
}

/** Sheet metal spanning x0..x1 with the same section at each side. */
function strip(m, xs, section, t, rev = false) {
  const n = m.detail === 0 ? 5 : 1, rows = [];
  for (let i = 0; i <= n; i++) rows.push(section(xs[0] + (xs[1] - xs[0]) * i / n));
  if (rev) rows.reverse();
  twoSided(m, rows, t);
}

function twoSided(m, rows, t) {
  const nr = rows.length, nc = rows[0].length;
  // Per-segment normals across the section: a pressed fold is a crease.
  const N = (i, j) => {
    const a = rows[i][j], b = rows[Math.min(nr - 1, i + 1)][j], c = rows[i][j + 1];
    const a2 = rows[Math.max(0, i - 1)][j];
    return V.norm(V.cross(V.sub(c, a), V.sub(b, a2)));
  };
  for (let i = 0; i < nr - 1; i++) {
    for (let j = 0; j < nc - 1; j++) {
      const n = N(i, j);
      const q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
      const e = [j === 0 ? 0.2 : 0.45, j === nc - 2 ? 1 : 0.45, j === nc - 2 ? 1 : 0.45, j === 0 ? 0.2 : 0.45];
      const ends = (k) => (k === 0 || k === nr - 1 ? 0.7 : 0);
      e[0] = Math.max(e[0] * 0.6, ends(i)); e[1] = Math.max(e[1] * 0.6, ends(i));
      e[2] = Math.max(e[2] * 0.6, ends(i + 1)); e[3] = Math.max(e[3] * 0.6, ends(i + 1));
      m.quad(...q, n, n, n, n, ...e);
      const o = V.mul(n, -t), b = q.map((p) => V.add(p, o)), nn = V.mul(n, -1);
      m.quad(b[1], b[0], b[3], b[2], nn, nn, nn, nn, e[1], e[0], e[3], e[2]);
    }
  }
  // Close the free edges so the sheet has a visible thickness.
  const edge = (a, b, na) => {
    const o = V.mul(na, -t), a2 = V.add(a, o), b2 = V.add(b, o);
    m.flat(a, b, b2, a2); m.flat(b, a, a2, b2);
  };
  for (let i = 0; i < nr - 1; i++) edge(rows[i][nc - 1], rows[i + 1][nc - 1], N(i, nc - 2));
  for (let j = 0; j < nc - 1; j++) {
    edge(rows[0][j], rows[0][j + 1], N(0, j)); edge(rows[nr - 1][j], rows[nr - 1][j + 1], N(nr - 2, j));
  }
}

// ---------------------------------------------------------------------------
//  Engine deck
// ---------------------------------------------------------------------------

/** One armoured grating: a deep frame, a dark well, and cast bars across it. */
function grating(m, x, z0, z1, w, rows, pitch, bar) {
  const d = z0 - z1, zc = (z0 + z1) / 2, y = ROOF;
  const fr = 0.036;
  m.at(xf({ p: [x, y - 0.075, zc], u: [1, 0, 0], v: [0, 0, -1] }), () => {
    if (m.detail === 2) { m.at({ p: [0, 0, 0.06] }, () => m.use(MAT.iron, () => m.box(w, d, 0.03))); return; }
    // Well: near-black floor and walls.
    m.use(MAT.void, () => m.at({ p: [0, 0, -0.01] }, () => m.plate(rect2(-w / 2 + 0.01, -d / 2 + 0.01, w / 2 - 0.01, d / 2 - 0.01), 0.005, { back: false, ch: 0, band: 0 })));
    m.use(MAT.paintCast, () => {
      m.plate(rect2(-w / 2, -d / 2, w / 2, d / 2), 0.092, {
        holes: [rect2(-w / 2 + fr, -d / 2 + fr, w / 2 - fr, d / 2 - fr)], back: false, ch: 0.004,
      });
      const iw = w - 2 * fr, id = d - 2 * fr, cell = iw / rows;
      // Longitudinal ribs dividing the grating into bays.
      for (let r = 1; r < rows; r++) {
        m.at({ p: [-iw / 2 + r * cell, 0, 0.056] }, () => m.box(0.022, id, 0.056, { ch: 0.003 }));
      }
      // The bars. Canted, so they stop a shot from above and still breathe.
      const n = Math.max(3, Math.round(id / pitch));
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
        const v = -id / 2 + (i + 0.5) * id / n;
        m.at({ p: [-iw / 2 + (r + 0.5) * cell, v, 0.054], rx: 0.42 }, () => m.box(cell - 0.022, bar, 0.040, { ch: 0.002 }));
      }
    });
  });
}

function engineDeck(m) {
  const y = ROOF;
  const zA = -1.02, zB = REAR + 0.085;
  // ---- Deck plates --------------------------------------------------------------
  m.at(ROOFF(y - 0.026), () => {
    // Outer strips each side, frames for the gratings.
    for (const s of [-1, 1]) {
      const a = s > 0 ? 0.530 : -(W - 0.081), b = s > 0 ? W - 0.081 : -0.530;
      const hole = (zz0, zz1) => rect2(s > 0 ? 0.540 : -1.470, -zz0, s > 0 ? 1.470 : -0.540, -zz1);
      m.plate(rect2(a, -zA, b, -zB), 0.025, { back: false, ch: 0.003, holes: m.detail < 2 ? [hole(-1.10, -1.87), hole(-2.265, -2.67)] : [] });
    }
    // Centre section: the engine hatch, and the fixed strips fore and aft of it.
    m.plate(rect2(-0.526, -zA, 0.526, 1.205), 0.025, { back: false, ch: 0.003 });
    m.plate(rect2(-0.526, 2.285, 0.526, -zB), 0.025, { back: false, ch: 0.003 });
  });
  m.at(ROOFF(y - 0.020), () => m.plate(roundRect(0, 1.745, 1.044, 1.070, 0.03, 3), 0.032, { back: false, ch: 0.006 }));

  m.both(() => {
    grating(m, 1.005, -1.10, -1.87, 0.944, 4, 0.048, 0.016);
    if (m.detail < 2) m.at(onto([1.035, y + 0.012, -1.28], [0, 1, 0]), () => { m.use(MAT.paintCast, () => m.cyl(0.098, 0, 0.012, 26)); m.at({ p: [0, 0, 0.012] }, () => cap(m, 0.072, 0.020)); });
    grating(m, 1.005, -2.265, -2.67, 0.944, 4, 0.036, 0.012);
    if (m.detail < 2) {
      // Hinges of the radiator covers, their locking bolts and the filler caps.
      for (const x of [0.72, 1.0, 1.28]) {
        hinge(m, [x, y, -2.235]);
      }
      m.at(onto([1.0, y - 0.002, -2.000], [0, 1, 0], [0, 0, 1]), () => {
        m.use(MAT.paintCast, () => m.plate(roundRect(0, 0, 0.215, 0.29, 0.02, 3), 0.016, { back: false }));
        m.at({ p: [0, 0, 0.016] }, () => cap(m, 0.078, 0.022));
        m.boltCircle(0.118, 4, 0.012, 0.009, 'hex', Math.PI / 4, 0.016);
      });
      m.at(onto([0.62, y + 0.004, -2.02], [0, 1, 0]), () => liftEye(m));
      for (const x of [1.40]) for (const z of [-1.93, -2.15]) m.at(onto([x, y, z], [0, 1, 0]), () => m.bolt(0.016, 0.011));
    }
  });
  if (m.detail === 2) { m.at(onto([0, y, -1.88], [0, 1, 0]), () => m.cyl(0.25, 0, 0.09, 12)); return; }

  // ---- The ventilator mushroom on the engine hatch ----------------------------------
  m.at(onto([0, y + 0.010, -1.95], [0, 1, 0]), () => {
    m.use(MAT.paintCast, () => {
      m.lathe([[0.205, 0], [0.205, 0.030], [0.250, 0.036], [0.252, 0.056], [0.235, 0.078], [0.170, 0.096], [0.06, 0.104], [0, 0.105]], m.segs(40), { ch: 0.004 });
      m.at({ p: [0, 0, 0.103] }, () => m.lathe([[0.045, 0], [0.045, 0.008], [0.03, 0.014], [0, 0.014]], m.segs(16)));
    });
    m.boltCircle(0.226, 8, 0.012, 0.009, 'hex', 0.2, 0.022);
  });
  // Engine-hatch hinges, handles, and its locking bolts.
  for (const x of [-0.34, 0.34]) hinge(m, [x, y + 0.010, -1.215], 0.13);
  for (const x of [-0.40, 0.40]) {
    handle(m, [x, y + 0.012, -1.50], [0, 1, 0], [0, 0, 1], 0.16);
    m.at(onto([x, y + 0.012, -2.20], [0, 1, 0]), () => { m.cyl(0.028, 0, 0.008, 16); m.bolt(0.017, 0.018); });
  }
  // Fuel and coolant fillers on the rear strip.
  m.at(onto([-0.180, y, -2.60], [0, 1, 0]), () => cap(m, 0.085, 0.030));
  m.at(onto([0.195, y, -2.505], [0, 1, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.165, 0], [0.162, 0.018], [0.128, 0.024], [0.122, 0.034], [0.05, 0.040], [0, 0.040]], m.segs(28)));
    m.boltCircle(0.145, 6, 0.010, 0.008, 'hex', 0, 0.018);
  });
  m.at(onto([-0.03, y, -2.46], [0, 1, 0]), () => cap(m, 0.040, 0.016));
}

function cap(m, r, h) {
  m.use(MAT.paintCast, () => {
    m.lathe([[r, 0], [r, h * 0.7], [r * 0.86, h], [r * 0.70, h], [r * 0.66, h * 0.62], [0, h * 0.62]], m.segs(28), { ch: 0.0015 });
    // The cross the key turns on stands in a dished centre.
    if (m.detail < 2) for (const a of [0.4, 0.4 + Math.PI / 2]) m.at({ rz: a, p: [0, 0, h * 0.76] }, () => m.box(r * 1.30, r * 0.20, h * 0.34, { ch: 0.0015 }));
  });
}

/** A strap hinge lying on the roof, its pin running across the hull. */
function hinge(m, p, w = 0.11) {
  m.at({ p }, () => {
    m.at({ p: [-w / 2, 0.012, 0], ry: 90 * DEG }, () => m.cyl(0.013, 0, w, 10, { ch: 0.002 }));
    m.at({ p: [0, 0.006, 0.052] }, () => m.box(w * 0.42, 0.012, 0.10));
    m.at({ p: [0, 0.006, -0.052] }, () => m.box(w * 0.42, 0.012, 0.10));
    for (const z of [0.078, -0.078]) m.at(onto([0, 0.012, z], [0, 1, 0]), () => m.bolt(0.010, 0.007));
  });
}

/** A bent-rod grab handle. */
export function handle(m, p, n, along, w = 0.14, h = 0.040, r = 0.0075) {
  if (m.detail === 2) return;
  m.at(xf({ p, u: along, v: V.cross(V.norm(n), along) }), () => {
    m.tube(filletPath([[-w / 2, 0, -0.002], [-w / 2, 0, h], [w / 2, 0, h], [w / 2, 0, -0.002]], h * 0.6), r, 8, { caps: false });
  });
}

function liftEye(m) {
  m.use(MAT.paintCast, () => m.lathe([[0.052, 0], [0.050, 0.012], [0.03, 0.018], [0, 0.018]], m.segs(18)));
  m.tube(Array.from({ length: 11 }, (_, i) => {
    const a = i / 10 * Math.PI;
    return [Math.cos(a) * 0.026, 0, 0.012 + Math.sin(a) * 0.036];
  }), 0.008, 8, { caps: false });
}

// ---------------------------------------------------------------------------
//  Hull roof, forward: hatch rims, tools, S-mine dischargers, aerial base
// ---------------------------------------------------------------------------
export const HATCH = { x: 0.875, z: 1.69, r: 0.268 };

function roofFittings(m) {
  const y = ROOF;
  // ---- Ventilator cover on the centre line, under the gun ------------------------------
  m.at(onto([0.01, y, 1.97], [0, 1, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.155, 0], [0.154, 0.022], [0.146, 0.034], [0.118, 0.052], [0.070, 0.062], [0, 0.065]], m.segs(48, 12), { ch: 0.003 }));
    if (m.detail < 2) for (let i = 0; i < 6; i++) m.at({ rz: i * 60 * DEG + 0.2 }, () => m.at({ p: [0.166, 0, 0] }, () => { m.box(0.030, 0.034, 0.016, { ch: 0.003 }); m.at({ p: [0.002, 0, 0.008] }, () => m.bolt(0.009, 0.007)); }));
  });
  m.both((_, side) => {
    // The hatch coaming, and the dark of the compartment under an open lid.
    m.at(onto([HATCH.x, y - 0.03, HATCH.z], [0, 1, 0], [0, 0, 1]), () => {
      m.pipe(0.300, 0.262, 0.028, 0.040, 64, { ch: 0.003 });
      if (m.detail < 2) m.use(MAT.void, () => m.lathe([[0.262, 0.03], [0.262, -0.10], [0, -0.10]].reverse(), m.segs(24), { ch: 0 }));
    });
    if (m.detail === 2) return;
    // Hinge pedestal, on the side toward the hull centre line.
    m.at({ p: [HATCH.x - 0.325, y, HATCH.z - 0.12] }, () => {
      m.at({ p: [0, 0.018, 0] }, () => m.box(0.06, 0.036, 0.11));
      m.at({ p: [0, 0.036, -0.075] }, () => m.cyl(0.016, 0, 0.15, 12));
    });
    // S-mine dischargers (Minenabwurfvorrichtung).
    // The left-hand one stands behind the cleaning rods, not among them.
    smine(m, [1.405, y, 1.95]); smine(m, [1.405, y, side > 0 ? -0.905 : 0.18]);
  });
  if (m.detail === 2) return;
  smine(m, [-0.42, y, -2.60]);

  // ---- Aerial base, right rear --------------------------------------------------------
  m.at(onto([-1.405, y, -0.93], [0, 1, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.058, 0], [0.056, 0.012], [0.036, 0.018], [0.030, 0.052], [0.022, 0.060], [0, 0.060]], m.segs(20)));
    m.boltCircle(0.047, 4, 0.008, 0.007, 'hex', 0.78, 0.012);
    m.use(MAT.rubber, () => m.lathe([[0.024, 0.055], [0.027, 0.075], [0.019, 0.090], [0.022, 0.105], [0.014, 0.125], [0, 0.127]], m.segs(14), { ch: 0 }));
  });

  // ---- Cleaning rods, clipped along the left edge ---------------------------------------
  const rodZ0 = 1.28, rodZ1 = -0.72;
  for (let i = 0; i < 5; i++) {
    const x = 1.345 + (i % 3) * 0.034 + (i > 2 ? 0.017 : 0), yy = y + 0.020 + (i > 2 ? 0.029 : 0);
    m.use(MAT.wood, () => m.at({ p: [x, yy, rodZ1 + (i * 0.031) % 0.08] }, () => m.cyl(0.0155, 0, rodZ0 - rodZ1, 18)));
    m.use(MAT.steel, () => {
      m.at({ p: [x, yy, rodZ0 + (i * 0.031) % 0.08] }, () => m.cyl(0.0170, 0, 0.055, 18));
      m.at({ p: [x, yy, rodZ1 + (i * 0.031) % 0.08 - 0.05] }, () => m.cyl(0.0170, 0, 0.055, 18));
    });
  }
  for (const z of [1.10, 0.28, -0.55]) {
    m.at({ p: [1.379, y + 0.010, z] }, () => {
      m.tube(filletPath([[-0.068, -0.01, 0], [-0.068, 0.062, 0], [0.068, 0.062, 0], [0.068, -0.01, 0]], 0.02), 0.006, 6);
      m.at({ p: [0.090, -0.004, 0] }, () => m.box(0.036, 0.010, 0.030));
    });
  }

  // ---- Tow cables, one along each side of the roof ---------------------------------------
  const cable = (pts, r) => rope(m, pts, r);
  const eye = (p, d, up = [0, 1, 0]) => m.use(MAT.steel, () => {
    m.at(xf({ p, u: d, v: up }), () => {
      const loop = Array.from({ length: 18 }, (_, i) => {
        const a = i / 18 * Math.PI * 2;
        return [0.085 + Math.cos(a) * 0.066 * (Math.cos(a) < 0 ? 1.15 : 1), Math.sin(a) * 0.042, 0];
      });
      m.tube(loop, 0.017, 9, { closed: true });
      m.at({ p: [-0.075, 0, 0], ry: 90 * DEG }, () => m.lathe([[0.017, 0], [0.026, 0.01], [0.026, 0.075], [0.019, 0.10]], m.segs(12), { ch: 0.002 }));
    });
  });
  const cy = y + 0.021;
  cable([[1.066, cy, -0.659], [1.115, cy, -0.602], [1.215, cy, -0.34], [1.250, cy + 0.004, 0.35], [1.230, cy, 1.02], [1.22, cy, 1.26]], 0.016);
  eye([1.22, cy + 0.002, 1.30], [0, 0, 1], [1, 0, 0]);
  eye([1.03, cy + 0.002, -0.70], [-0.65, 0, -0.75], [0.75, 0, -0.65]);
  cable([[-1.43, cy, 1.31], [-1.435, cy, 0.60], [-1.425, cy + 0.004, 0.0], [-1.33, cy, -0.42], [-1.20, cy, -0.60], [-1.00, cy, -0.688]], 0.016);
  eye([-1.43, cy + 0.002, 1.36], [0, 0, 1], [1, 0, 0]);
  eye([-0.95, cy + 0.002, -0.705], [0.95, 0, -0.3], [0.3, 0, 0.95]);
  for (const [x, z, r] of [[1.22, 1.40, 0], [0.965, -0.775, 0.72], [-1.43, 1.46, 0], [-0.852, -0.736, -1.27]]) m.at({ p: [x, y, z], ry: r }, () => {
    m.box(0.120, 0.012, 0.040, { ch: 0.002 });                       // the post each eye drops over, and its keeper
    m.at(onto([0, 0, 0], [0, 1, 0]), () => { m.cyl(0.019, 0, 0.056, 18); m.at({ p: [0, 0, 0.056] }, () => m.bolt(0.022, 0.010)); });
  });
  for (const [x, z] of [[1.248, 0.62], [1.243, -0.12], [-1.435, 0.92], [-1.428, 0.10]]) {
    m.at({ p: [x, y + 0.018, z] }, () => m.tube(filletPath([[-0.032, -0.02, 0], [-0.032, 0.025, 0], [0.032, 0.025, 0], [0.032, -0.02, 0]], 0.02), 0.005, 6));
  }

  // ---- Two Bosch headlights, as on the 503's tanks in the reference pack -------------------
  for (const s of [1, -1]) {
    m.at({ p: [s * 1.33, y, 2.085] }, () => {
      m.at({ p: [0, 0.004, 0] }, () => m.box(0.085, 0.008, 0.085));
      m.at(onto([0, 0.004, 0], [0, 1, 0]), () => m.cyl(0.013, 0, 0.075, 10));
      {
        m.at({ p: [0, 0.130, -0.030] }, () => {
          m.use(MAT.paintDark, () => m.lathe([[0, -0.055], [0.035, -0.048], [0.062, -0.020], [0.074, 0.030], [0.080, 0.032], [0.080, 0.046], [0.072, 0.052], [0.060, 0.049], [0.036, 0.058], [0, 0.062]], m.segs(40), { ch: 0.002 }));
          // The Tarnscheinwerfer's hooded slit.
          m.use(MAT.paintDark, () => m.at({ p: [0, 0.012, 0.050] }, () => m.box(0.115, 0.026, 0.056)));
          m.use(MAT.glass, () => m.at({ p: [0, -0.006, 0.066] }, () => m.box(0.090, 0.010, 0.012)));
        });
        m.use(MAT.rubber, () => m.tube(spline([[0.01, 0.10, -0.075], [0.03, 0.04, -0.12], [0.0, 0.012, -0.16], [-0.12, 0.010, -0.18]], 14), 0.006, 6));
      }
    });
  }
}

/** Wire rope: six strands laid round one another. */
function rope(m, pts, r) {
  if (m.detail > 0) { m.use(MAT.cable, () => m.tube(spline(pts, 24), r, 9)); return; }
  const path = resample(spline(pts, 60), 0.013), n = path.length, lay = 0.115;
  let up = [0, 1, 0], s = 0;
  const fr = path.map((p, i) => {
    const T = V.norm(V.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    up = V.norm(V.sub(up, V.mul(T, V.dot(up, T))));
    if (i) s += V.len(V.sub(p, path[i - 1]));
    return [p, up, V.cross(T, up), s / lay * Math.PI * 2];
  });
  m.use(MAT.cable, () => { for (let k = 0; k < 6; k++) m.tube(fr.map(([p, u, w, a]) => { const q = a + k * Math.PI / 3; return V.add(p, V.add(V.mul(u, Math.cos(q) * r * 0.60), V.mul(w, Math.sin(q) * r * 0.60))); }), r * 0.42, 6, { caps: false }); });
}

function smine(m, p) {
  m.at(onto(p, [0, 1, 0]), () => {
    m.use(MAT.paintCast, () => m.lathe([[0.066, 0], [0.066, 0.010], [0.050, 0.014], [0.048, 0.105], [0.040, 0.112]], m.segs(20)));
    m.use(MAT.void, () => m.lathe([[0, 0.02], [0.040, 0.02], [0.040, 0.112]].map(([r, z]) => [r, z]).reverse(), m.segs(16), { ch: 0 }));
    m.boltCircle(0.058, 4, 0.007, 0.006, 'hex', 0.78, 0.010);
  });
}

// ---------------------------------------------------------------------------
//  Glacis: shovel, sledgehammer, hatch over the final drive bolts
// ---------------------------------------------------------------------------
const smooth01 = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** The flat bar that holds the run of spare links to the nose. */
function spareTrackBar(m) {
  const a = 24 * DEG, y = 0.925, z = 3.118 - (1.185 - y) * Math.tan(a) + 0.022;
  m.at({ p: [0, y, z], rx: a }, () => {
    m.at({ p: [0, 0, 0.066] }, () => m.box(1.700, 0.036, 0.010, { ch: 0.002 }));
    for (const s of [-1, 1]) {
      m.at({ p: [s * 0.840, 0, 0.020] }, () => m.box(0.036, 0.050, 0.100, { ch: 0.004 }));
      m.at({ p: [s * 0.840, 0, 0.071] }, () => m.bolt(0.016, 0.014));
    }
  });
}

function glacisFittings(m) {
  if (m.detail < 2) spareTrackBar(m);
  if (m.detail === 2) return;
  const on = (x, z, fn, yaw = 0) => m.at({ p: [x, glacisY(z), z], u: [Math.cos(yaw), -Math.sin(GL) * Math.sin(yaw) * -1, Math.sin(yaw)], v: [0, Math.cos(GL), Math.sin(GL)] }, fn);
  void on;
  const g = xf({ p: [0, glacisY(2.7), 2.7], u: [1, 0, 0], v: [0, Math.sin(GL), -Math.cos(GL)] });
  m.at(g, () => {                                  // local x across, y uphill, z out
    // Shovel, lying across the left half.
    m.at({ p: [0.40, -0.09, 0.028], rz: 3 * DEG }, () => {
      m.use(MAT.wood, () => m.at({ p: [-0.60, 0, 0], ry: 90 * DEG }, () => m.cyl(0.016, 0, 0.78, 10)));
      m.use(MAT.iron, () => {
        m.at({ p: [0, 0, 0.004] }, () => {
          // Pressed from sheet: dished, a rib up the middle, shoulders rolled for the boot.
          const half = (u) => 0.112 * Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, u - 0.42) / 0.58, 2.2)))) * (0.86 + 0.14 * smooth01(u / 0.10));
          const pt = (u, v) => { const w = half(u) * (v * 2 - 1), q = w / 0.112; return [0.185 + u * 0.290, w, 0.004 - 0.018 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.05)), 0.7) * (1 - q * q) + 0.008 * Math.exp(-q * q * 60) * (1 - u) + 0.010 * Math.exp(-u * 26) * Math.abs(q)]; };
          for (const [dz, inv] of [[0.003, false], [0, true]]) m.surface((u, v) => { const p = pt(u, inv ? 1 - v : v); return [p[0], p[1], p[2] + dz]; }, 26, 22);
        });
        // Socket and its two straps, riveted down on to the blade.
        m.at({ p: [0.02, 0, 0.004], ry: 90 * DEG }, () => m.lathe([[0.019, 0], [0.023, 0.006], [0.024, 0.17], [0.016, 0.24], [0, 0.262]], 12, { ch: 0.001 }));
        for (const y of [-0.018, 0.018]) m.at({ p: [0.225, y, 0.004] }, () => m.bolt(0.007, 0.004, 'slot'));
      });
    });
    // Sledgehammer, on the right.
    m.at({ p: [-0.36, 0.06, 0.030], rz: -2 * DEG }, () => {
      m.use(MAT.wood, () => m.at({ p: [-0.38, 0, 0], ry: 90 * DEG }, () => m.cyl(0.017, 0, 0.80, 10)));
      m.use(MAT.iron, () => m.at(xf({ p: [0.40, -0.080, 0.004], u: [1, 0, 0], v: [0, 0, -1] }), () => m.plate([[-0.031, -0.019], [-0.019, -0.031], [0.019, -0.031], [0.031, -0.019], [0.031, 0.019], [0.019, 0.031], [-0.019, 0.031], [-0.031, 0.019]], 0.160, { ch: 0.006 })));
    });
    for (const [x, y] of [[-0.12, -0.1172], [0.32, -0.0942], [-0.64, 0.0698], [-0.12, 0.0516]]) toolClip(m, x, y);
    // Lifting eyes, and the plugged drain.
    for (const x of [-0.80, 0.80]) m.at({ p: [x, 0.30, 0] }, () => liftEye(m));
  });
  // Armoured bolt heads along the foot of the glacis: they hold it to the tub.
  m.both(() => {
    for (const z of [2.42, 2.66, 2.90]) {
      m.at(xf({ p: [0.895, glacisY(z), z], u: [1, 0, 0], v: [0, Math.sin(GL), -Math.cos(GL)] }), () => m.bolt(0.024, 0.008, 'slot'));
    }
  });
}

/** The wing-nut clamp that holds a tool to a plate. */
export function toolClip(m, x, y, h = 0.029) {
  m.at({ p: [x, y, 0] }, () => {
    m.at({ p: [0, 0, 0.004] }, () => m.box(0.044, 0.090, 0.008));
    m.at({ p: [0, 0, 0.012] }, () => m.box(0.030, 0.030, 0.020));
    // A strap right round the handle, drawn up on a wing nut.
    m.at({ p: [-0.013, 0, h], ry: 90 * DEG }, () => m.pipe(0.0215, 0.0165, 0, 0.026, 18, { ch: 0.001 }));
    m.at({ p: [0, 0.034, h - 0.002] }, () => m.box(0.026, 0.026, 0.007, { ch: 0.001 }));
    m.use(MAT.steel, () => m.at({ p: [0, 0.036, h + 0.002] }, () => { m.cyl(0.0065, -0.024, 0.014, 10); for (const s of [-1, 1]) m.at({ p: [s * 0.010, 0, 0.012], ry: s * -0.5 }, () => m.box(0.016, 0.004, 0.012, { ch: 0.001 })); }));
  });
}

// ---------------------------------------------------------------------------
//  Hull sides: the track-changing cable in its clips
// ---------------------------------------------------------------------------
function sideFittings(m) {
  if (m.detail > 0) return;
  // A 14 mm cable, laced through a run of welded clips on the left side only.
  const x = W + 0.013;
  const pts = [
    [x, 1.706, -0.72], [x, 1.684, -1.10],
    [x, 1.712, -1.55], [x, 1.690, -2.00], [x, 1.640, -2.30], [x, 1.575, -2.38], [x, 1.525, -2.28],
    [x, 1.540, -2.00], [x, 1.575, -1.55], [x, 1.560, -1.10], [x, 1.590, -0.72],
  ];
  m.use(MAT.cable, () => m.tube(spline(pts, 110), 0.007, 7));
  for (const p of [pts[0], pts[pts.length - 1]]) m.use(MAT.steel, () => {
    m.tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return [p[0], p[1] + Math.sin(a) * 0.020, p[2] + 0.036 + Math.cos(a) * 0.030]; }), 0.0065, 7, { closed: true });
    m.at({ p: [p[0], p[1], p[2] - 0.030] }, () => m.cyl(0.0125, 0, 0.044, 10));
  });
  for (const [y, z] of [[1.705, -0.80], [1.698, -1.32], [1.702, -1.80], [1.566, -1.82], [1.565, -1.28], [1.585, -0.80], [1.575, -2.375]]) {
    m.at({ p: [W, y, z] }, () => {
      m.at({ p: [0.010, 0.022, 0] }, () => m.box(0.020, 0.010, 0.028, { ch: 0.002 }));
      m.at({ p: [0.022, 0.004, 0] }, () => m.box(0.006, 0.044, 0.028, { ch: 0.002 }));
    });
  }
}

// ---------------------------------------------------------------------------
//  Rear plate
// ---------------------------------------------------------------------------
function rearPlate(m) {
  const c9 = Math.cos(9 * DEG), s9 = Math.sin(9 * DEG);
  // Local frame on the plate: x to the crew's RIGHT as you face it, y up it, z out.
  const on = (x, y, fn, z = 0) => m.at(xf({ p: [x, y, rearZ(y)], u: [-1, 0, 0], v: [0, c9, -s9] }), () => (z ? m.at({ p: [0, 0, z] }, fn) : fn()));

  // ---- Exhausts: mufflers inside U-shaped sheet-armour shrouds --------------------
  for (const x of [0.365, -0.365]) {
    on(x, 0.85, () => {
      const w = 0.205, d = 0.345, t = 0.008;
      const H = 1.12;
      if (m.detail === 2) { m.at({ p: [0, H / 2, d / 2] }, () => m.box(w * 2, H, d)); return; }
      const nA = m.segs(72, 10);
      const U = (r, o) => [
        [-w - (r - w), o], [-w - (r - w), d - w], ...arc2(0, d - w, r, Math.PI, 0, nA), [w + (r - w), d - w], [w + (r - w), o],
      ];
      // Swept as a wall standing off the plate, plan section up the plate.
      const outer = U(w, 0), inner = U(w - t, 0);
      m.use(MAT.paint, () => {
        m.at(xf({ p: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1] }), () => { // w = u x v = -y
          m.at({ p: [0, 0, -H] }, () => m.plate([...outer, ...inner.slice().reverse()], H, { ch: 0.0025, band: 0.012, maxEdge: 0.14 }));
        });
      });
      // Mounting flanges with bolts.
      for (const s of [-1, 1]) for (const yy of [0.10, 0.40, 0.70, 0.98]) {
        m.at({ p: [s * (w + 0.022), yy, 0.004] }, () => { m.box(0.044, 0.060, 0.008); m.at({ p: [0.004 * s, 0, 0.004] }, () => m.bolt(0.012, 0.010)); });
      }
      // The muffler itself, its cast-armour collar at the foot, and the outlet.
      m.at({ p: [0, -0.012, 0.178], rx: -90 * DEG }, () => {
        m.use(MAT.rust, () => { m.lathe([[0, 0.03], [0.128, 0.03], [0.140, 0.07], [0.140, 0.96], [0.118, 1.02], [0.066, 1.045], [0.066, 1.112]], m.segs(36), { ch: 0.004 }); for (const q of [0.30, 0.66]) m.at({ p: [0, 0, q] }, () => m.pipe(0.146, 0.138, 0, 0.022, 36, { ch: 0.002 })); });
        m.use(MAT.soot, () => { m.lathe([[0.066, 1.112], [0.068, 1.150], [0.058, 1.151], [0.058, 1.03], [0, 1.03]], m.segs(36), { ch: 0.001 }); });
        m.use(MAT.paintCast, () => m.lathe([[0.150, -0.03], [0.165, 0.0], [0.165, 0.10], [0.146, 0.13]], m.segs(26), { ch: 0.006 }));
      });
      // The rain flap, hinged on the rim at the hull side and blown half open; a
      // counterweight on the short arm drops it shut again.
      m.at({ p: [0, -0.012, 0.178], rx: -90 * DEG }, () => m.use(MAT.rust, () => {
        for (const s of [-1, 1]) m.at({ p: [s * 0.024, 0.070, 1.143] }, () => m.box(0.010, 0.026, 0.044, { ch: 0.002 }));
        m.at({ p: [-0.034, 0.076, 1.158], ry: 90 * DEG }, () => m.cyl(0.0075, 0, 0.068, 12, { ch: 0.001 }));
        m.at({ p: [0, 0.076, 1.160], rx: -34 * DEG }, () => {
          m.plate([...arc2(0, -0.078, 0.074, -Math.PI * 1.36, Math.PI * 0.36, 30), [0.018, 0.004], [-0.018, 0.004]], 0.006, { ch: 0.0015, band: 0 });
          m.at({ p: [0, 0.030, 0.003] }, () => m.box(0.022, 0.060, 0.008, { ch: 0.002 }));
          m.at({ p: [-0.022, 0.060, 0.000], ry: 90 * DEG }, () => m.cyl(0.014, 0, 0.044, 14, { ch: 0.002 }));
        });
      }));
    });
  }
  if (m.detail === 2) return;

  // ---- Between them: the inertia-starter cover and the crank port ----------------------
  on(0, 1.545, () => {
    m.use(MAT.paintCast, () => {
      const d = [];
      for (const [cx, cy, r, a0, a1] of [[0.075, 0, 0.050, -0.9, 0.9], [0, 0.155, 0.040, 0.95, 2.2], [-0.075, 0, 0.050, 2.25, 4.05], [0, -0.155, 0.040, 4.1, 5.35]]) {
        d.push(...arc2(cx, cy, r, a0, a1, 6));
      }
      m.plate(d, 0.022, { back: false, ch: 0.005 });
    });
    for (const y of [-0.155, 0.155]) m.at({ p: [0, y, 0.022] }, () => m.bolt(0.016, 0.013));
    m.at({ p: [0, 0, 0.022] }, () => m.lathe([[0.040, 0], [0.038, 0.012], [0.018, 0.016], [0, 0.016]], m.segs(18)));
  });
  on(0, 0.795, () => {
    m.use(MAT.paintCast, () => m.lathe([[0.124, 0], [0.122, 0.022], [0.108, 0.030], [0.05, 0.034], [0.038, 0.048], [0, 0.048]], m.segs(34)));
    m.boltCircle(0.106, 6, 0.012, 0.010, 'hex', 0.3, 0.024);
  });
  // Track-tensioner covers, low on each side.
  for (const x of [0.76, -0.76]) {
    on(x, 0.80, () => {
      m.use(MAT.paintCast, () => m.lathe([[0.088, 0], [0.086, 0.026], [0.072, 0.034], [0, 0.036]], m.segs(24)));
      for (const y of [-0.108, 0.108]) m.at({ p: [0, y, 0] }, () => { m.plate(circle2(0, 0, 0.030, 14), 0.016, { back: false }); m.at({ p: [0, 0, 0.016] }, () => m.bolt(0.014, 0.012)); });
    });
  }

  // ---- The 20-tonne jack, across the tank's right side; 0.95 m of it ---------------------
  on(-1.03, 1.345, () => {
    m.at({ p: [0, 0, 0.085], ry: 90 * DEG }, () => {
      m.use(MAT.iron, () => {
        m.lathe([[0, -0.47], [0.084, -0.47], [0.084, -0.440], [0.060, -0.424], [0.056, 0.13], [0.066, 0.142], [0.066, 0.205], [0.040, 0.222], [0.038, 0.395], [0.058, 0.404], [0.058, 0.440], [0, 0.440]], m.segs(28), { ch: 0.003 });
        m.at({ p: [0, 0, -0.482] }, () => m.box(0.200, 0.200, 0.024, { ch: 0.006 }));
        for (const q of [-0.28, -0.16, -0.04]) m.at({ p: [0, 0, q] }, () => m.pipe(0.062, 0.05, 0, 0.012, 28, { ch: 0.002 }));
      });
    });
    m.use(MAT.iron, () => m.at({ p: [-0.17, 0.062, 0.088] }, () => m.box(0.080, 0.060, 0.060)));
    m.use(MAT.steel, () => m.at({ p: [-0.42, 0.128, 0.060], ry: 90 * DEG }, () => m.cyl(0.013, 0, 0.84, 12)));      // its operating bar
    for (const x of [-0.28, 0.26]) {
      m.at({ p: [x, 0, 0] }, () => {
        m.tube(filletPath([[0, -0.088, 0], [0, -0.080, 0.150], [0, 0.080, 0.150], [0, 0.088, 0]], 0.05), 0.0075, 7);
        m.at({ p: [0, 0, 0.012] }, () => m.box(0.050, 0.205, 0.024));
        m.at({ p: [0, 0.092, 0.150] }, () => { m.box(0.036, 0.026, 0.030, { ch: 0.004 }); m.at({ p: [0, 0, 0.015] }, () => { m.cyl(0.007, 0, 0.022, 12); for (const s of [-1, 1]) m.at({ p: [s * 0.013, 0, 0.018] }, () => m.box(0.020, 0.005, 0.014, { ch: 0.001 })); }); });
      });
    }
  });
  // Its hardwood block, in a strap beside it.
  m.at({ p: [1.30, 1.375, rearZ(1.375) - 0.095], rx: 9 * DEG }, () => {
    m.use(MAT.wood, () => { m.box(0.42, 0.196, 0.15, { ch: 0.009 }); });
    m.use(MAT.steel, () => { for (const x of [-0.13, 0.13]) m.at({ p: [x, 0, 0] }, () => {
      m.at({ p: [0, 0.112, 0] }, () => m.box(0.030, 0.004, 0.162));
      m.at({ p: [0, 0, -0.078] }, () => m.box(0.030, 0.226, 0.004));
      m.at({ p: [0, -0.112, 0] }, () => m.box(0.030, 0.004, 0.162));
    }); });
  });
  // Starting crank, clipped low across the plate.
  on(0, 0.615, () => {
    m.use(MAT.iron, () => m.tube(filletPath([[-0.28, -0.270, 0.040], [0.05, -0.270, 0.040], [0.05, 0, 0.040], [0.80, 0, 0.040]], 0.035), 0.0165, 12));
    m.use(MAT.wood, () => m.at({ p: [-0.27, -0.270, 0.040], ry: 90 * DEG }, () => m.lathe([[0.018, 0], [0.025, 0.02], [0.027, 0.10], [0.024, 0.20], [0.018, 0.215]], m.segs(16), { ch: 0.002 })));
    for (const x of [0.20, 0.62]) { m.at({ p: [x, 0, 0.012] }, () => m.box(0.040, 0.070, 0.024)); m.at({ p: [x - 0.012, 0, 0.040], ry: 90 * DEG }, () => m.pipe(0.0225, 0.0165, 0, 0.024, 16, { ch: 0.001 })); }
  });
  // Convoy light on the left rear mudguard bracket.
  m.at({ p: [1.12, 1.275, rearZ(1.27) - 0.03], ry: Math.PI }, () => {});
  // Rear towing shackles.
  m.both(() => shackle(m, [T - 0.03, 0.80, -2.775], -1));
}

/** A U-shackle through the towing lug. `dir` +1 at the nose, -1 at the tail. */
export function shackle(m, p, dir, swing = 0.5) {
  m.at({ p, rx: dir > 0 ? swing : -swing }, () => {
    m.use(MAT.steel, () => {
      const w = 0.062, d = 0.175;
      const u = [[-w, 0, 0], [-w, -d * 0.6, 0], ...arc2(0, -d * 0.6, w, Math.PI, Math.PI * 2, 8).map(([x, y]) => [x, y, 0]), [w, -d * 0.6, 0], [w, 0, 0]];
      m.tube(u, 0.021, 10);
      for (const s of [-1, 1]) m.at({ p: [s * w, 0.004, 0], ry: 90 * DEG }, () => m.at({ p: [0, 0, -0.02] }, () => m.cyl(0.036, 0, 0.040, 16, { ch: 0.005 })));
      m.at({ p: [-w - 0.045, 0.004, 0], ry: 90 * DEG }, () => {
        m.cyl(0.024, 0, w * 2 + 0.09, 14);
        m.cyl(0.036, -0.012, 0.004, 14);
      });
    });
  });
}

// ---------------------------------------------------------------------------
//  Feifel air cleaners — a separate, removable group
// ---------------------------------------------------------------------------
export function buildFeifel(detail) {
  const m = new Mesher({ detail });
  const c9 = 9 * DEG;
  m.both(() => {
    // Two cyclones to a side, in one housing, on the upper corner of the rear plate.
    const y0 = 1.490 - 0.055, h = 0.49;
    for (const x of [1.395, 1.085]) {
      m.at({ p: [x, y0, rearZ(1.62) - 0.165], rx: -90 * DEG - c9 * 0.6 }, () => {
        m.use(MAT.paint, () => m.lathe([
          [0, 0.055], [0.052, 0.055], [0.060, 0.075], [0.145, 0.150], [0.148, 0.155], [0.148, 0.300], [0.152, 0.302], [0.152, 0.322], [0.148, 0.324],
          [0.148, 0.445], [0.140, 0.470], [0.06, 0.488], [0, 0.490]], m.segs(48, 12), { ch: 0.003 }));
      });
    }
    if (m.detail === 2) return;
    // Bracket and the strap round both.
    m.at({ p: [1.24, 1.67, rearZ(1.67) - 0.045], rx: c9 }, () => m.box(0.50, 0.05, 0.10));
    m.at({ p: [1.24, 1.835, rearZ(1.62) - 0.190] }, () => { m.box(0.05, 0.05, 0.30); });
    // The dust-dump toggle between the cones.
    m.at({ p: [1.24, 1.630, rearZ(1.62) - 0.300] }, () => { m.use(MAT.paintCast, () => m.at({ rx: 0 }, () => m.cyl(0.036, -0.02, 0.02, 16))); });

    // Trunking: off the engine hatch, out along the deck, over the edge, into the drums.
    const y = ROOF;
    // One duct off the hatch, a slanting flange, then two equal hoses side by side
    // to the rear plate; each turns down there on its own elbow, one above the
    // other, and goes into the inner drum level.
    const hy = y + 0.088, dir = V.norm([0.43, 0, -0.80]), out = [-dir[2], 0, dir[0]], R2 = 0.070;
    const J = [0.350, hy, -2.030];                                         // the flange
    m.at(onto([0.224, hy, -1.61], [-0.25, 0, 0.95]), () => m.cyl(0.092, -0.02, 0.012, 40));
    m.use(MAT.rubber, () => {
      const d = V.norm([0.11, 0, -0.40]), pts = Array.from({ length: 25 }, (_, i) => V.add([0.232, hy, -1.640], V.mul(d, i * 0.0115)));
      m.tube(pts, (t, i) => (i % 2 ? 0.092 : 0.082), 40, { caps: false });
    });
    for (const q of [0.0, 0.276]) { const d = V.norm([0.11, 0, -0.40]); m.at(onto(V.add([0.232, hy, -1.640], V.mul(d, q)), d), () => { m.use(MAT.steel, () => m.pipe(0.0955, 0.08, -0.009, 0.009, 40, { ch: 0.001 })); m.at({ p: [0.098, 0, 0] }, () => m.box(0.018, 0.014, 0.020, { ch: 0.002 })); }); }
    m.use(MAT.paint, () => m.tube([[0.300, hy, -1.890], V.add(J, V.mul(dir, 0.01))], (t) => 0.080 + 0.004 * t, 40, { caps: false }));
    // The flange: a flat oval plate, square across the hoses, with its bolts.
    m.at(xf({ p: V.add(J, V.mul(out, 0.022)), u: out, v: [0, 1, 0] }), () => {
      for (const z of [-0.016, 0.003]) m.at({ p: [0, 0.002, z] }, () => m.plate(roundRect(0, 0, 0.336, 0.172, 0.082, 10), 0.013, { ch: 0.003 }));
      for (const sx of [-1, 1]) for (const [px, py] of [[0.152, 0], [0.118, 0.070], [0.118, -0.066], [0.0, 0.076]]) if (px || sx > 0) for (const z of [0.016, -0.016]) m.at(z > 0 ? { p: [sx * px, py, z] } : { p: [sx * px, py, z], rx: Math.PI }, () => m.bolt(0.0085, 0.008));
    });
    const zr = -2.955, yIn = [y - 0.040, y - 0.182];
    [0.0725, -0.0725].forEach((o, i) => {
      // i = 0 is the outboard hose, which feeds the upper elbow.
      const a = V.add(V.add(J, V.mul(out, 0.022 + o)), V.mul(dir, 0.006)), l = (a[2] + 2.60) / -dir[2];
      const b = V.add(a, V.mul(dir, l));
      m.use(MAT.paint, () => m.tube([a, V.add(a, V.mul(dir, l * 0.5)), b], R2, 40, { caps: true }));
      // Joint at the edge of the deck.
      m.at(onto(b, dir), () => { m.pipe(R2 + 0.013, R2 - 0.01, -0.020, -0.004, 40, { ch: 0.002 }); m.pipe(R2 + 0.013, R2 - 0.01, 0.002, 0.018, 40, { ch: 0.002 }); m.boltCircle(R2 + 0.007, 6, 0.006, 0.006, 'hex', 0.2, 0.018); });
      const P = [b, V.add(b, V.mul(dir, i ? 0.20 : 0.14)), [i ? 0.70 : 0.75, yIn[i], zr], [0.965, yIn[i], zr]];
      const bez = (t) => [0, 1, 2].map((k) => (1 - t) ** 3 * P[0][k] + 3 * t * (1 - t) ** 2 * P[1][k] + 3 * t * t * (1 - t) * P[2][k] + t ** 3 * P[3][k]);
      m.use(MAT.paint, () => m.tube(Array.from({ length: 23 }, (_, k) => bez(k / 22)), R2, 40, { caps: true }));
    });
    // Upright flange on the flank of the inner drum, taking both elbows.
    m.at(xf({ p: [0.918, (yIn[0] + yIn[1]) / 2, zr], u: [0, 0, 1], v: [0, 1, 0] }), () => {
      for (const z of [-0.012, 0.004]) m.at({ p: [0, 0, z] }, () => m.plate(roundRect(0, 0, 0.172, 0.300, 0.080, 10), 0.011, { ch: 0.002 }));
      for (const py of [-0.128, 0, 0.128]) for (const px of [-0.074, 0.074]) m.at({ p: [px, py * 0.9, -0.012], rx: Math.PI }, () => m.bolt(0.007, 0.007));
    });
    // Feet on the deck.
    for (const [px, pz] of [[0.47, -2.22], [0.61, -2.46]]) m.at({ p: [px, y + 0.010, pz], ry: Math.atan2(out[0], out[2]) + Math.PI / 2 }, () => m.box(0.290, 0.020, 0.036, { ch: 0.003 }));
  });
  // The junction box on the engine hatch where the two runs meet.
  if (m.detail < 2) {
    m.at({ p: [0, ROOF + 0.076, -1.495] }, () => m.box(0.46, 0.15, 0.17, { ch: 0.022 }));
  }
  return m;
}

// ---------------------------------------------------------------------------
//  Hatch lids (their own meshes, because they open)
// ---------------------------------------------------------------------------

/**
 * A driver's or radio operator's hatch lid, authored about its hinge.
 * Returns the mesher and the pivot in vehicle coordinates. `s` is +1 on the left.
 */
export function buildHullHatch(detail, s) {
  const m = new Mesher({ detail });
  const pivot = [s * (HATCH.x - 0.325), ROOF + 0.036, HATCH.z - 0.12];
  m.at({ p: [s * HATCH.x, ROOF + 0.010, HATCH.z] }, () => {
    m.at(onto([0, 0, 0], [0, 1, 0], [0, 0, 1]), () => {
      m.lathe([[0.0, -0.022], [0.255, -0.022], [0.285, 0.002], [0.285, 0.018], [0.268, 0.030], [0, 0.034]], m.segs(44), { ch: 0.005 });
      if (detail === 2) return;
      // Episcope housing: a hooded casting set at an angle, looking out and forward.
      m.at({ p: [-s * -0.02, 0.055, 0.030], rz: s * 33 * DEG }, () => {
        m.use(MAT.paintCast, () => {
          m.plate(roundRect(0, 0, 0.235, 0.150, 0.03, 3), 0.014, { back: false });
          m.at({ p: [0, -0.012, 0.014] }, () => m.plate([[-0.085, -0.055], [0.085, -0.055], [0.085, 0.050], [-0.085, 0.050]], 0.062, { back: false, ch: 0.012 }));
        });
        m.use(MAT.void, () => m.at({ p: [0, 0.0385, 0.042], rx: -90 * DEG }, () => m.plate(rect2(-0.070, -0.022, 0.070, 0.022), 0.0012, { back: false, ch: 0, band: 0 })));
        m.boltCircle(0.098, 4, 0.009, 0.007, 'hex', 0.62, 0.014);
      });
      m.boltCircle(0.225, 3, 0.013, 0.010, 'hex', 1.2, 0.030);
    });
    if (detail < 2) {
      handle(m, [s * 0.10, 0.030, -0.13], [0, 1, 0], [0.8, 0, 0.6], 0.13, 0.036);
      // The hinge arm.
      m.at({ p: [-s * 0.225, 0.034, -0.12] }, () => m.box(0.24, 0.024, 0.062));
    }
  });
  return { m, pivot };
}

// ---------------------------------------------------------------------------
export function buildHull(detail) {
  const m = new Mesher({ detail });
  armour(m);
  frontFittings(m);
  mudguards(m);
  engineDeck(m);
  roofFittings(m);
  glacisFittings(m);
  sideFittings(m);
  rearPlate(m);
  if (detail < 2) m.both(() => shackle(m, [T - 0.03, 0.885, 3.045], 1, 0.25));
  return m;
}

export function buildAerial() {
  const m = new Mesher({ detail: 1 });
  m.use(MAT.iron, () => m.tube([[-1.405, 1.92, -0.93], [-1.405, 2.60, -0.935], [-1.407, 3.30, -0.95], [-1.410, 3.92, -0.985]], (t) => 0.0065 - t * 0.0038, 6));
  return m;
}
