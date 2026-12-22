// ===========================================================================
//  PANZERKAMPFWAGEN VI TIGER Ausf. H (Sd.Kfz. 181)
//  Henschel, Kassel — May/June 1943 production, Fgst.Nr. band 250200-250380
//  Representative vehicle: "313", 3./schwere Panzer-Abteilung 503, Belgorod, July 1943
//
//  Every value here traces to docs/HISTORICAL-RESEARCH.md. Read that first.
//
//  COORDINATE SYSTEM (vehicle local, metres):
//     +X = the crew's LEFT,  +Y = up,  +Z = forward (direction of travel)
//     Right-handed, like the renderer. Nothing is mirrored anywhere.
//     Origin = centre of the hull, at ground level.
//
//  ARMOUR IS GEOMETRY, NOT A NUMBER.
//  Each plate is an oriented rectangle with a real position, a real normal and a
//  real thickness. Obliquity is computed from the incoming shell's direction
//  against the plate normal at the moment of impact. There is no "armour rating"
//  anywhere in this file and no code may add one.
// ===========================================================================

import { DEG } from '../core/MathUtil.js';

// --- Layout constants that the renderer and the armour array must agree on ----
//
//  Re-measured from the 1:50 drawing in docs/reference/diagrams. Its front
//  elevation gives 52.8 px/m, and three independent published figures fall out
//  of that scale to within a centimetre, which is how we know the reading is
//  good: fire height 2.195 m, track gauge 2.822 m, overall width 3.705 m.
//
//  The earlier values had two errors that shaped the entire vehicle:
//
//    * 3.547 m was used as the width of the SUPERSTRUCTURE. It is the width over
//      the TRACKS (gauge 2.822 + one 0.725 track). The superstructure is only
//      3.12 m wide: it has to fit inside 3.15 m for the railway. The tracks stand
//      0.21 m proud of the hull on each side, and bolt-on mudguards bridge the
//      gap out to 3.705 m.
//    * The driver's plate was put at the nose. It stands 0.86 m BEHIND the nose,
//      at the back of a long, nearly flat glacis. That step is the Tiger.
//
//  Origin: ground level, midway between the nose and the exhaust shrouds, which
//  is what the published 6.316 m hull length spans. +Z forward.
export const L = {
  hullLength: 6.316,
  hullHalfL: 3.158,

  // Superstructure (pannier) box, outside faces.
  hullWidthUpper: 3.12,
  hullHalfWU: 1.56,
  frontPlateZ: 2.30,        // foot of the driver's plate
  frontPlateY: 1.40,        // ...where it meets the glacis
  rearPlateZ: -2.77,        // top of the rear plate; it is undercut by 9 degrees
  sponsonFloorY: 1.14,      // lower edge of the side plate at the rear
  sponsonFloorFrontY: 1.38, // ...and at the front: the side plate deepens aft

  // Lower hull tub between the tracks, outside faces.
  hullWidthLower: 1.92,
  hullHalfWL: 0.96,
  hullFloorY: 0.47,
  groundClearance: 0.47,
  noseZ: 3.13, noseY: 1.24, // the knuckle where glacis meets nose plate

  hullRoofY: 1.80,

  // Tracks and running gear.
  widthOverall: 3.705,      // over the bolt-on side mudguards
  widthOverTracks: 3.547,   // over the 725 mm combat track
  trackX: 1.411,            // half of the 2.822 m gauge
  trackWidth: 0.725,
  trackPitch: 0.130,
  trackLinks: 96,
  trackContact: 3.61,       // first road wheel axle to last
  roadWheelDia: 0.80,
  firstWheelZ: 1.935,       // eight stations at 0.516 m from here aft
  sprocketDia: 0.84,
  sprocketY: 0.70, sprocketZ: 2.600,
  idlerDia: 0.70,          // off the 1:50 side elevation, which shows the larger pattern
  idlerY: 0.55, idlerZ: -2.300, // set by the tensioner: makes 96 links of 130 mm fit

  // Turret. The ring sits at mid-length, not 0.35 m forward of it.
  turretRingY: 1.80,
  turretRingDia: 1.83,
  turretRadius: 1.15,       // outside of the 80 mm wall
  turretBaseY: 1.865,
  turretRoofY: 2.62,
  turretRoofFrontY: 2.48,   // the roof falls away toward the mantlet...
  turretRoofBreakZ: 0.30,   // ...forward of here
  turretCentreZ: 0.02,
  turretFrontZ: 1.17,       // front edge of the side plates, vehicle coordinates
  cupolaX: 0.55, cupolaZ: -0.395, cupolaRadius: 0.434,
  cupolaDrumY: 2.90,
  cupolaTopY: 3.00,
  turretFloorY: 1.02,       // the platform, 1.57 m below the inside of the roof
  cupolaSlitY: 2.714,       // centre of the five vision slits

  // Gun. The trunnions are in the turret's front cheeks.
  trunnionY: 2.195,         // fire height
  trunnionZ: 1.17,          // vehicle coordinates, gun forward
  barrelLength: 4.930,      // the tube, most of whose rear third is indoors
  muzzleReach: 4.122,       // trunnion to muzzle face, brake included
  muzzleZ: 5.292,           // gives 8.45 m overall with gun forward
};

/**
 * Build an oriented armour plate.
 * @param {string} id
 * @param {string} label       human name used by the damage log
 * @param {number} thickness   mm
 * @param {[number,number,number]} centre
 * @param {[number,number,number]} normal   outward-facing, will be normalised
 * @param {number} halfU  half-extent along the plate's first tangent (m)
 * @param {number} halfV  half-extent along the plate's second tangent (m)
 * @param {object} [opt]
 */
function plate(id, label, thickness, centre, normal, halfU, halfV, opt = {}) {
  const n = normal.slice();
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  n[0] /= len; n[1] /= len; n[2] /= len;
  // Build an orthonormal tangent basis for the plate face.
  const up = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const u = [
    up[1] * n[2] - up[2] * n[1],
    up[2] * n[0] - up[0] * n[2],
    up[0] * n[1] - up[1] * n[0],
  ];
  const ul = Math.hypot(u[0], u[1], u[2]) || 1;
  u[0] /= ul; u[1] /= ul; u[2] /= ul;
  const v = [
    n[1] * u[2] - n[2] * u[1],
    n[2] * u[0] - n[0] * u[2],
    n[0] * u[1] - n[1] * u[0],
  ];
  return {
    id, label, thickness,
    centre, normal: n, u, v, halfU, halfV,
    // angleFromVertical is informational only — the sim uses `normal`.
    angleFromVertical: Math.acos(Math.min(1, Math.abs(n[1] === 1 ? 1 : Math.hypot(n[0], n[2])))) / DEG,
    material: opt.material || 'RHA',
    // Quality coefficient: German mid-war RHA was good but slightly brittle in
    // thick sections. 1.0 = reference plate the penetration tables were shot against.
    quality: opt.quality ?? 1.0,
    curved: opt.curved || false,
    // Which internal volume lies behind this plate — drives post-penetration effects.
    behind: opt.behind || 'hull',
    onTurret: opt.onTurret || false,
    weakPoint: opt.weakPoint || null,
    ...opt,
  };
}

/** Centre of the bow machine gun's ball mount. */
export const BOW_MG = { x: -0.51, y: 1.575 };

// ---------------------------------------------------------------------------
//  ARMOUR ARRAY
// ---------------------------------------------------------------------------
const s = (deg) => Math.sin(deg * DEG);
const c = (deg) => Math.cos(deg * DEG);

export const ARMOUR = [];
const add = (...a) => ARMOUR.push(plate(...a));
/** The same plate on both sides. `_l` is the crew's left, which is +X. */
const both = (id, label, t, [x, y, z], [nx, ny, nz], hu, hv, opt = {}) => {
  for (const [sfx, name, m] of [['_l', 'left', 1], ['_r', 'right', -1]]) {
    const o = typeof opt === 'function' ? opt(m) : opt;
    add(id + sfx, `${name} ${label}`, t, [x * m, y, z], [nx * m, ny, nz], hu, hv, o);
  }
};
const TAN9 = Math.tan(9 * DEG);
const rearFaceZ = (y) => L.rearPlateZ + (L.hullRoofY - y) * TAN9;   // undercut
const frontFaceZ = (y) => L.frontPlateZ - (y - L.frontPlateY) * TAN9;
const sideFootY = (z) => L.sponsonFloorY + (L.sponsonFloorFrontY - L.sponsonFloorY)
  * (z - rearFaceZ(L.sponsonFloorY)) / (L.frontPlateZ - rearFaceZ(L.sponsonFloorY));

// Bulkheads: where one compartment stops and the next begins.
const Z_FWD = 1.15, Z_FIREWALL = -1.02;
const W = L.hullHalfWU, T = L.hullHalfWL;
const hullEnd = (m) => ({ behind: m > 0 ? 'driver_compartment' : 'radio_compartment' });

// ---- HULL FRONT -------------------------------------------------------------
add('hull_front_upper', 'driver’s front plate', 100,
  [0, 1.60, frontFaceZ(1.60)], [0, s(9), c(9)], W, 0.2025, { behind: 'driver_compartment' });
// Glacis: thin, but nearly flat to the shell.
{
  const dy = L.frontPlateY - L.noseY, dz = L.noseZ - L.frontPlateZ;
  add('hull_glacis', 'glacis', 60,
    [0, L.noseY + dy / 2, L.frontPlateZ + dz / 2], [0, dz, dy], T, Math.hypot(dy, dz) / 2,
    { behind: 'driver_compartment' });
}
add('hull_nose', 'hull nose', 100,
  [0, 0.9925, 3.032], [0, -s(24), c(24)], T, 0.211, { behind: 'driver_compartment' });
add('hull_nose_lower', 'lower nose plate', 60,
  [0, 0.635, 2.573], [0, -0.7466, 0.33], T, 0.408, { behind: 'driver_compartment' });
add('driver_visor', 'driver’s visor', 100,
  [0.565, 1.555, frontFaceZ(1.555) + 0.06], [0, s(9), c(9)], 0.21, 0.07,
  { behind: 'driver_compartment', weakPoint: 'driver_visor', quality: 0.85 });
add('hull_mg_mount', 'hull MG ball mount', 100,
  [BOW_MG.x, BOW_MG.y, frontFaceZ(BOW_MG.y) + 0.10], [0, s(9), c(9)], 0.17, 0.17,
  { behind: 'radio_compartment', weakPoint: 'hull_mg', quality: 0.80, curved: true });

// ---- HULL SIDES ---------------------------------------------------------------
// Each flank is cut at the bulkheads, so a hit abreast of the engine finds the
// engine. The superstructure's lower edge drops toward the rear.
const flank = (id, label, z0, z1, opt) => {
  const zc = (z0 + z1) / 2, foot = sideFootY(zc);
  both(id, label, 80, [W, (foot + L.hullRoofY) / 2, zc], [1, 0, 0],
    (z1 - z0) / 2, (L.hullRoofY - foot) / 2, opt);
};
flank('hull_side_front', 'superstructure side, forward', Z_FWD, 2.26, hullEnd);
flank('hull_side_upper', 'superstructure side', Z_FIREWALL, Z_FWD, { behind: 'fighting_compartment' });
flank('hull_side_engine', 'superstructure side, engine bay', -2.72, Z_FIREWALL, { behind: 'engine_compartment' });

// The tub: 60 mm vertical, screened by the running gear.
const tub = (id, label, z0, z1, opt) => both(id, label, 60,
  [T, (L.hullFloorY + sideFootY((z0 + z1) / 2)) / 2, (z0 + z1) / 2], [1, 0, 0],
  (z1 - z0) / 2, (sideFootY((z0 + z1) / 2) - L.hullFloorY) / 2 + 0.02, (m) => ({ ...(typeof opt === 'function' ? opt(m) : opt), screenedByRunningGear: true }));
tub('hull_side_lower_front', 'lower hull, forward', Z_FWD, 2.80, hullEnd);
tub('hull_side_lower', 'lower hull', Z_FIREWALL, Z_FWD, { behind: 'hull_floor_space' });
tub('hull_side_lower_engine', 'lower hull, engine bay', -2.62, Z_FIREWALL, { behind: 'engine_compartment' });

// ---- HULL REAR: one 80 mm plate, undercut, narrowed below the sponsons ----------
add('hull_rear', 'hull rear plate', 80,
  [0, 1.47, rearFaceZ(1.47)], [0, -s(9), -c(9)], W, 0.334, { behind: 'engine_compartment' });
add('hull_rear_lower', 'lower rear plate', 80,
  [0, 0.845, rearFaceZ(0.845)], [0, -s(9), -c(9)], T, 0.299, { behind: 'engine_compartment' });

// ---- HULL HORIZONTAL ------------------------------------------------------------
const level = (id, label, y, up, hx, z0, z1, opt) => add(id, label, 25,
  [0, y, (z0 + z1) / 2], [0, up, 0], hx, (z1 - z0) / 2, opt);
level('hull_roof_front', 'hull roof, forward', L.hullRoofY, 1, W, Z_FWD, 2.24, { behind: 'driver_compartment' });
level('hull_roof_engine', 'engine deck', L.hullRoofY, 1, W, L.rearPlateZ, Z_FIREWALL, { behind: 'engine_compartment' });
both('hull_roof_side', 'sponson roof', 25, [1.18, L.hullRoofY, (Z_FWD + Z_FIREWALL) / 2], [0, 1, 0],
  0.38, (Z_FWD - Z_FIREWALL) / 2, { behind: 'fighting_compartment' });
both('sponson_floor', 'sponson floor', 25, [(W + T) / 2, 1.26, -0.20], [0, -1, 0],
  (W - T) / 2, 2.46, { behind: 'fighting_compartment', screenedByRunningGear: true });
level('hull_floor_front', 'hull floor, forward', L.hullFloorY, -1, T, Z_FWD, 2.20, { behind: 'driver_compartment', mineProne: true });
level('hull_floor_mid', 'hull floor', L.hullFloorY, -1, T, Z_FIREWALL, Z_FWD, { behind: 'hull_floor_space', mineProne: true });
level('hull_floor_rear', 'hull floor, rear', L.hullFloorY, -1, T, -2.56, Z_FIREWALL, { behind: 'engine_compartment', mineProne: true });

// ---- TURRET -----------------------------------------------------------------------
//  The wall is one 80 mm strip bent into a horseshoe: straight from the cheek to
//  where it meets the circle at a tangent, then round the back. Here it is two
//  straight panels and nine facets, so the obliquity of a hit changes as it moves
//  round the curve, which is what the shape was for.
const TUR = { onTurret: true, behind: 'turret', ringZ: L.turretCentreZ };
const CHEEK_X = 0.86;
{
  const R = L.turretRadius, cz = L.turretCentreZ, dz = L.turretFrontZ - cz;
  const tan = Math.atan2(CHEEK_X, dz) + Math.acos(R / Math.hypot(CHEEK_X, dz));
  const tx = Math.sin(tan) * R, tz = Math.cos(tan) * R;
  // Down to the hull roof: a shell in the turret race strikes the ring, not air.
  const y0 = L.hullRoofY, yF = (L.turretRoofY + L.turretRoofFrontY) / 2;
  both('turret_side', 'turret side', 80,
    [(CHEEK_X + tx) / 2, (y0 + yF) / 2, cz + (dz + tz) / 2], [Math.sin(tan), 0, Math.cos(tan)],
    Math.hypot(tx - CHEEK_X, tz - dz) / 2, (yF - y0) / 2, TUR);
  const N = 9, step = (2 * Math.PI - 2 * tan) / N, r = R * (1 + Math.cos(step / 2)) / 2;
  const NAMES = ['turret rear', 'turret rear quarter', 'turret rear quarter', 'turret side, aft', 'turret side, amidships'];
  for (let k = -4; k <= 4; k++) {
    const a = Math.PI - k * step, i = Math.abs(k), side = k > 0 ? 'l' : 'r';
    add(k ? `turret_wall_${side}${i}` : 'turret_rear',
      k ? `${k > 0 ? 'left' : 'right'} ${NAMES[i]}` : NAMES[0], 80,
      [Math.sin(a) * r, (y0 + L.turretRoofY) / 2, cz + Math.cos(a) * r], [Math.sin(a), 0, Math.cos(a)],
      r * Math.tan(step / 2), (L.turretRoofY - y0) / 2, TUR);
  }
  // Fittings let into the curve, standing a little proud of it.
  const onWall = (deg, y) => {
    const a = deg * DEG, rr = R + 0.03;
    return [[Math.sin(a) * rr, y, cz + Math.cos(a) * rr], [Math.sin(a), 0, Math.cos(a)]];
  };
  add('turret_escape_hatch', 'turret escape hatch', 80, ...onWall(-129, 2.205), 0.24, 0.24,
    { ...TUR, weakPoint: 'escape_hatch', quality: 0.88 });
  add('turret_pistol_port', 'pistol port', 80, ...onWall(134, 2.19), 0.11, 0.11,
    { ...TUR, weakPoint: 'pistol_port', quality: 0.80 });
}
add('turret_front', 'turret front plate', 100,
  [0, (L.hullRoofY + L.turretRoofFrontY) / 2, L.turretFrontZ], [0, 0, 1],
  CHEEK_X, (L.turretRoofFrontY - L.hullRoofY) / 2, TUR);

// Mantlet: one casting of uneven thickness. A hit near the gun meets more steel.
const MANT = { ...TUR, curved: true };
add('mantlet_centre', 'gun mantlet, centre', 120, [0, L.trunnionY, 1.50], [0, 0, 1], 0.30, 0.28, MANT);
both('mantlet_trunnion', 'mantlet trunnion boss', 190, [0.42, L.trunnionY, 1.45], [0, 0, 1], 0.13, 0.28, MANT);
both('mantlet_outer', 'mantlet edge', 100, [0.665, L.trunnionY, 1.38], [0.25, 0, 0.97], 0.125, 0.28, MANT);

// Roof: flat aft, falling away toward the mantlet.
{
  const dz = L.turretFrontZ - L.turretRoofBreakZ, dy = L.turretRoofY - L.turretRoofFrontY;
  add('turret_roof', 'turret roof', 25, [0, L.turretRoofY, -0.15], [0, 1, 0], 1.05, 0.45, TUR);
  add('turret_roof_rear', 'turret roof, rear', 25, [0, L.turretRoofY, -0.82], [0, 1, 0], 0.78, 0.22, TUR);
  add('turret_roof_front', 'turret roof, forward', 25,
    [0, (L.turretRoofY + L.turretRoofFrontY) / 2, (L.turretFrontZ + L.turretRoofBreakZ) / 2],
    [0, dz, dy], 0.95, Math.hypot(dz, dy) / 2, TUR);
}

// ---- CUPOLA (early drum: the commander's own armour) --------------------------------
//  Eight facets, with the five vision slits at the bearings they are cut at.
{
  const CUP = { ...TUR, behind: 'cupola', exposesCommander: true };
  const at = (deg, y, r) => [L.cupolaX + s(deg) * r, y, L.cupolaZ + c(deg) * r];
  const names = { 0: ['f', 'front'], 90: ['l', 'left'], 180: ['b', 'rear'], 270: ['r', 'right'],
    45: ['fl', 'front left'], 135: ['bl', 'rear left'], 225: ['br', 'rear right'], 315: ['fr', 'front right'] };
  for (let deg = 0; deg < 360; deg += 45) {
    const [k, name] = names[deg];
    add(`cupola_wall_${k}`, `cupola, ${name}`, 80, at(deg, (L.turretRoofY + L.cupolaDrumY) / 2, 0.41),
      [s(deg), 0, c(deg)], 0.41 * Math.tan(22.5 * DEG), (L.cupolaDrumY - L.turretRoofY) / 2, CUP);
  }
  // Laminated glass behind an open slot. Not real protection.
  for (let i = 0; i < 5; i++) {
    add(i ? `cupola_slit_${i}` : 'cupola_slit', 'cupola vision slit', 40, at(i * 72, L.cupolaSlitY, 0.445),
      [s(i * 72), 0, c(i * 72)], 0.10, 0.016, { ...CUP, weakPoint: 'vision_block', quality: 0.55 });
  }
  add('cupola_hatch', 'cupola hatch', 25, [L.cupolaX, L.cupolaDrumY + 0.03, L.cupolaZ], [0, 1, 0], 0.27, 0.27, CUP);
}

// ---------------------------------------------------------------------------
//  INTERNAL VOLUMES — what a shell finds after it comes through
// ---------------------------------------------------------------------------
export const COMPARTMENTS = {
  driver_compartment:   { label: 'driver’s compartment',     min: [0, 0.47, Z_FWD],        max: [1.48, 1.80, 3.05] },
  radio_compartment:    { label: 'radio operator’s station', min: [-1.48, 0.47, Z_FWD],    max: [0, 1.80, 3.05] },
  fighting_compartment: { label: 'fighting compartment',     min: [-1.48, 0.47, Z_FIREWALL], max: [1.48, 1.80, Z_FWD] },
  hull_floor_space:     { label: 'hull floor',               min: [-0.90, 0.47, Z_FIREWALL], max: [0.90, 1.00, Z_FWD] },
  engine_compartment:   { label: 'engine compartment',       min: [-1.48, 0.47, -2.69],    max: [1.48, 1.80, Z_FIREWALL] },
  turret:               { label: 'turret',                   min: [-1.07, 1.80, -1.05],    max: [1.07, 2.60, 1.17] },
  cupola:               { label: 'cupola',                   min: [0.22, 2.60, -0.73],     max: [0.88, 2.93, -0.06] },
};

// ---------------------------------------------------------------------------
//  COMPONENTS — individually modelled, individually damageable.
//  `hp` is NOT a health bar for the tank. It is the local energy a component can
//  absorb before it stops working. The tank itself has no hit points at all.
// ---------------------------------------------------------------------------
export const COMPONENTS = {
  engine: {
    label: 'Maybach HL 230 P45', compartment: 'engine_compartment',
    pos: [0, 1.1, -1.8], size: [1, 0.95, 1.3], hp: 260,
    critical: 'mobility', fireRisk: 0.55, fuelAdjacent: true,
    fieldRepairable: false, repairNote: 'A wrecked HL 230 is a depot job. The crew cannot fix it in a field.',
  },
  transmission: {
    label: 'Olvar OG 40 12 16 B gearbox', compartment: 'driver_compartment',
    pos: [0, 0.9, 2], size: [0.8, 0.65, 1.3], hp: 210,
    critical: 'mobility', fireRisk: 0.15,
    fieldRepairable: false, repairNote: 'The gearbox sits between the driver and the radio operator. Nothing to be done in the field.',
  },
  final_drive_l: {
    label: 'left final drive', compartment: 'driver_compartment',
    pos: [1.1, 0.7, 2.6], size: [0.4, 0.55, 0.5], hp: 150,
    critical: 'mobility_half', fireRisk: 0.05, fieldRepairable: false,
  },
  final_drive_r: {
    label: 'right final drive', compartment: 'driver_compartment',
    pos: [-1.1, 0.7, 2.6], size: [0.4, 0.55, 0.5], hp: 150,
    critical: 'mobility_half', fireRisk: 0.05, fieldRepairable: false,
  },
  track_l: {
    label: 'left track', compartment: null, external: true,
    pos: [1.411, 0.55, 0.1], size: [0.725, 1.1, 5.6], hp: 90,
    critical: 'mobility_half', fireRisk: 0,
    fieldRepairable: true, repairMinutes: 11, repairCrew: ['driver', 'loader', 'radio'],
    partsNeeded: { trackLinks: 3 },
    repairNote: 'Break the track, drag the damaged links out, fit new ones, reconnect with a track pin.',
  },
  track_r: {
    label: 'right track', compartment: null, external: true,
    pos: [-1.411, 0.55, 0.1], size: [0.725, 1.1, 5.6], hp: 90,
    critical: 'mobility_half', fireRisk: 0,
    fieldRepairable: true, repairMinutes: 11, repairCrew: ['driver', 'loader', 'radio'],
    partsNeeded: { trackLinks: 3 },
  },
  roadwheels_l: {
    label: 'left running gear', compartment: null, external: true,
    pos: [1.3, 0.51, 0.13], size: [0.6, 0.82, 4.41], hp: 120,
    critical: 'mobility_degrade', fieldRepairable: true, repairMinutes: 24,
    partsNeeded: { roadWheels: 1 }, repairCrew: ['driver'],
    repairNote: 'Interleaved wheels. To reach an inner wheel you must pull the outer ones first — this is why Tiger crews hated mud.',
  },
  roadwheels_r: {
    label: 'right running gear', compartment: null, external: true,
    pos: [-1.3, 0.51, 0.13], size: [0.6, 0.82, 4.41], hp: 120,
    critical: 'mobility_degrade', fieldRepairable: true, repairMinutes: 24,
    partsNeeded: { roadWheels: 1 }, repairCrew: ['driver'],
  },
  main_gun: {
    label: '8,8 cm KwK 36 L/56', compartment: 'turret',
    pos: [0, 2.195, 1.55], size: [0.28, 0.28, 1.6], hp: 200,
    critical: 'firepower', fieldRepairable: false,
    repairNote: 'A struck barrel is finished. Firing it would burst the tube.',
  },
  breech: {
    label: 'breech and recoil gear', compartment: 'turret',
    pos: [0, 2.15, 0.42], size: [0.4, 0.45, 0.7], hp: 130,
    critical: 'firepower', fireRisk: 0.05, fieldRepairable: true, repairMinutes: 18,
    repairCrew: ['gunner', 'loader'], partsNeeded: { tools: 1 },
    repairNote: 'A jammed semi-automatic breech can sometimes be freed by hand. A cracked one cannot.',
  },
  turret_traverse: {
    label: 'turret traverse drive', compartment: 'turret',
    pos: [0.5, 1.9, 0.8], size: [0.35, 0.25, 0.3], hp: 100,
    critical: 'traverse', fieldRepairable: true, repairMinutes: 15,
    repairCrew: ['gunner', 'driver'], partsNeeded: { tools: 1 },
    repairNote: 'If the hydraulic drive is dead the gunner can still crank by hand — 720 turns for a full circle.',
  },
  gun_elevation: {
    label: 'elevation gear', compartment: 'turret',
    pos: [0.27, 2.02, 0.8], size: [0.2, 0.3, 0.3], hp: 90,
    critical: 'elevation', fieldRepairable: true, repairMinutes: 12,
    repairCrew: ['gunner'], partsNeeded: { tools: 1 },
  },
  gunner_sight: {
    label: 'TZF 9b sight', compartment: 'turret',
    pos: [0.45, 2.23, 1], size: [0.18, 0.16, 0.7], hp: 40,
    critical: 'optics', fieldRepairable: true, repairMinutes: 9,
    repairCrew: ['gunner'], partsNeeded: { optics: 1 },
    repairNote: 'The sight is a replaceable unit. If a spare optic is in stores it can be swapped in the field.',
  },
  cupola_optics: {
    label: 'cupola vision blocks', compartment: 'cupola',
    pos: [0.55, 2.714, -0.395], size: [0.76, 0.12, 0.76], hp: 25,
    critical: 'commander_optics', fieldRepairable: true, repairMinutes: 7,
    repairCrew: ['loader', 'radio'], partsNeeded: { optics: 1 },
  },
  radio: {
    label: 'Fu 5 transceiver', compartment: 'radio_compartment',
    pos: [-0.25, 1.48, 1.75], size: [0.5, 0.28, 0.35], hp: 35,
    critical: 'comms', fieldRepairable: true, repairMinutes: 13,
    repairCrew: ['radio'], partsNeeded: { tools: 1 },
  },
  hull_mg: {
    label: 'hull MG 34', compartment: 'radio_compartment',
    pos: [BOW_MG.x, BOW_MG.y, 2.05], size: [0.2, 0.2, 0.6], hp: 45,
    critical: 'none', fieldRepairable: true, repairMinutes: 6, repairCrew: ['radio'],
  },
  coax_mg: {
    label: 'coaxial MG 34', compartment: 'turret',
    pos: [-0.453, 2.258, 1.15], size: [0.15, 0.16, 0.7], hp: 45,
    critical: 'none', fieldRepairable: true, repairMinutes: 8, repairCrew: ['loader'],
  },
  fuel_l: {
    label: 'left upper fuel tank', compartment: 'engine_compartment',
    pos: [1.22, 1.48, -1.28], size: [0.48, 0.5, 0.46], hp: 60,
    critical: 'fuel', fireRisk: 0.80, capacityL: 135, fieldRepairable: false,
  },
  fuel_r: {
    label: 'right upper fuel tank', compartment: 'engine_compartment',
    pos: [-1.22, 1.48, -1.28], size: [0.48, 0.5, 0.46], hp: 60,
    critical: 'fuel', fireRisk: 0.80, capacityL: 135, fieldRepairable: false,
  },
  fuel_rear_l: {
    label: 'left lower fuel tank', compartment: 'engine_compartment',
    pos: [0.73, 0.78, -1.85], size: [0.32, 0.5, 1.1], hp: 55,
    critical: 'fuel', fireRisk: 0.80, capacityL: 135, fieldRepairable: false,
  },
  fuel_rear_r: {
    label: 'right lower fuel tank', compartment: 'engine_compartment',
    pos: [-0.73, 0.78, -1.85], size: [0.32, 0.5, 1.1], hp: 55,
    critical: 'fuel', fireRisk: 0.80, capacityL: 135, fieldRepairable: false,
  },
  fire_system: {
    label: 'Feuerlöschanlage', compartment: 'engine_compartment',
    pos: [-0.72, 1.4, -1.18], size: [0.2, 0.35, 0.2], hp: 20,
    critical: 'fire_suppression', fieldRepairable: false,
  },
  electrics: {
    label: 'electrical system', compartment: 'driver_compartment',
    pos: [1.2, 1.56, 1.55], size: [0.3, 0.28, 0.35], hp: 30,
    critical: 'electrics', fieldRepairable: true, repairMinutes: 10,
    repairCrew: ['radio', 'driver'], partsNeeded: { tools: 1 },
    repairNote: 'Without electrics there is no powered traverse, no electric firing and no radio.',
  },
  tow_gear: {
    label: 'towing shackles and cables', compartment: null, external: true,
    pos: [0, 0.9, -2.8], size: [1.6, 0.2, 0.2], hp: 35,
    critical: 'recovery', fieldRepairable: true, repairMinutes: 8,
    repairCrew: ['loader', 'radio'], partsNeeded: { towCables: 1 },
  },
};

// ---------------------------------------------------------------------------
//  AMMUNITION STOWAGE — 92 rounds, physically located.
//  A shell that stops inside one of these bins is how a Tiger dies.
// ---------------------------------------------------------------------------
export const AMMO_RACKS = [
  { id: 'sponson_l_fwd',  label: 'left sponson bin, forward',  pos: [1.24, 1.56, 0.58], size: [0.42, 0.38, 1], capacity: 16 },
  { id: 'sponson_l_aft',  label: 'left sponson bin, rear',     pos: [1.24, 1.54, -0.48], size: [0.42, 0.42, 1], capacity: 16 },
  { id: 'sponson_r_fwd',  label: 'right sponson bin, forward', pos: [-1.24, 1.56, 0.58], size: [0.42, 0.38, 1], capacity: 16 },
  { id: 'sponson_r_aft',  label: 'right sponson bin, rear',    pos: [-1.24, 1.54, -0.48], size: [0.42, 0.42, 1], capacity: 16 },
  { id: 'floor_l',        label: 'floor stowage, left',        pos: [0.66, 0.66, 0.1], size: [0.44, 0.3, 1.4], capacity: 12 },
  { id: 'floor_r',        label: 'floor stowage, right',       pos: [-0.66, 0.66, 0.1], size: [0.44, 0.3, 1.4], capacity: 12 },
  { id: 'ready_r',        label: 'loader’s ready rack',        pos: [-0.76, 1.14, 0.6], size: [0.28, 0.4, 1], capacity: 4, ready: true },
];
export const AMMO_CAPACITY = AMMO_RACKS.reduce((a, r) => a + r.capacity, 0); // = 92
export const MG_AMMO_CAPACITY = 4800; // 32 belt bags of 150

// ---------------------------------------------------------------------------
//  CREW STATIONS — eye positions, hatches, and what each man can see.
// ---------------------------------------------------------------------------
export const STATIONS = {
  commander: {
    label: 'Commander', role: 'commander',
    seat: [L.cupolaX, 2.02, L.cupolaZ],
    eyeButtonedUp: [L.cupolaX, L.cupolaSlitY, L.cupolaZ],     // eyes at the cupola vision slits
    eyeHeadOut:    [L.cupolaX, 3.60, L.cupolaZ],     // head above the hatch rim
    eyeExposedRisk: 1.0,
    onTurret: true,
    hatch: 'cupola_hatch',
    exitTimeS: 4.2,
    vision: { fovDeg: 62, magnification: 1, blockedArcs: [[150, 210]] }, // gun blocks nothing; turret rear does
  },
  gunner: {
    label: 'Gunner', role: 'gunner',
    seat: [0.50, 1.48, 0.30],
    eye: [0.451, 2.258, 0.46],
    objective: [0.451, 2.258, 1.50],
    onTurret: true,
    hatch: 'cupola_hatch',                   // gunner has no hatch of his own — he goes out through the cupola or the escape hatch
    exitTimeS: 7.5,
    vision: { fovDeg: 25, magnification: 2.5, device: 'TZF 9b' },
  },
  loader: {
    label: 'Loader', role: 'loader',
    seat: [-0.55, 1.55, 0.00],
    eye: [-0.55, 2.36, 0.05],
    onTurret: true,
    hatch: 'loader_hatch',
    exitTimeS: 3.6,
    vision: { fovDeg: 40, magnification: 1, device: 'roof periscope' },
  },
  driver: {
    label: 'Driver', role: 'driver',
    seat: [0.565, 0.82, 1.52],
    eye: [0.565, 1.555, 1.85],
    onTurret: false,
    hatch: 'driver_hatch',
    exitTimeS: 5.0,
    vision: { fovDeg: 30, magnification: 1, device: 'Fahrersehklappe / KFF 2' },
  },
  radio: {
    label: 'Radio operator', role: 'radio',
    seat: [BOW_MG.x, 0.84, 1.48],
    eye: [BOW_MG.x, 1.58, 1.80],
    onTurret: false,
    hatch: 'radio_hatch',
    exitTimeS: 5.0,
    vision: { fovDeg: 20, magnification: 1.8, device: 'KZF 2' },
  },
};

export const HATCHES = {
  cupola_hatch: { label: 'commander’s cupola hatch', pos: [L.cupolaX, 2.93, L.cupolaZ], onTurret: true, openTimeS: 1.1, type: 'flip' },
  loader_hatch: { label: 'loader’s hatch',           pos: [-0.645, L.turretRoofY, -0.116],  onTurret: true, openTimeS: 1.3, type: 'pivot' },
  driver_hatch: { label: 'driver’s hatch',           pos: [0.875, L.hullRoofY, 1.69], onTurret: false, openTimeS: 1.6, type: 'pivot-slide' },
  radio_hatch:  { label: 'radio operator’s hatch',   pos: [-0.875, L.hullRoofY, 1.69],  onTurret: false, openTimeS: 1.6, type: 'pivot-slide' },
  escape_hatch: { label: 'turret escape hatch',      pos: [-0.92, 2.205, -0.72], onTurret: true, openTimeS: 2.4, type: 'hinged' },
  floor_hatch:  { label: 'hull floor escape hatch',  pos: [-0.60, 0.47, 1.60],  onTurret: false, openTimeS: 3.0, type: 'hinged' },
};

// ---------------------------------------------------------------------------
//  FIRE SUPPRESSION — the actual Feuerlöschanlage, not a modern system.
// ---------------------------------------------------------------------------
export const FIRE_SYSTEM = {
  label: 'Feuerlöschanlage (CB / "Tetra")',
  agent: 'Chlorbrommethan',
  bottleLitres: 3,
  dischargeSeconds: 7,
  discharges: 5,                 // total, then the bottle is dry for the mission
  thermostatTripC: 120,
  protects: ['engine_compartment'],   // NOTHING else is automatically protected
  thermostatLocations: ['fuel pumps', 'carburettors'],
  driverWarningLamp: true,
  // Effectiveness against a fire already established, per discharge.
  suppressionPower: 0.55,
  // The agent is toxic. Every discharge poisons the crew a little.
  crewToxicityPerDischarge: 0.06,
  handExtinguisher: {
    label: 'hand-held extinguisher, fighting compartment',
    uses: 2,
    suppressionPower: 0.40,
    // A crewman must physically reach it and use it — this takes him off his job.
    useSeconds: 9,
    reachableFrom: ['loader', 'radio', 'driver'],
  },
  note: 'Protects the engine compartment only. A fighting-compartment or ammunition fire must be fought by hand, or not at all.',
};

// ---------------------------------------------------------------------------
//  MASTER SPEC
// ---------------------------------------------------------------------------
export const TIGER_1H = {
  id: 'tiger1h',
  designation: 'Panzerkampfwagen VI Tiger Ausf. H',
  officialLater: 'Panzerkampfwagen Tiger Ausf. E (Sd.Kfz. 181)',
  sdkfz: 'Sd.Kfz. 181',
  production: 'Henschel, Kassel — May/June 1943',
  fgstBand: '250200–250380',
  faction: 'german',
  klass: 'heavy',
  crew: 5,

  dims: {
    lengthWithGun: 8.45, hullLength: 6.316, hullWidth: 3.12,
    width: 3.705, widthOverHull: 3.547,
    height: 3.00, groundClearance: 0.47,
    trackWidth: 0.725, trackContact: 3.61, groundPressure: 1.04,
    turretRing: 1.83, turretHeadroom: 1.57,
  },

  mass: { combat: 57000, empty: 54000 },

  engine: {
    model: 'Maybach HL 230 P45', layout: 'V-12 petrol, 60°',
    displacementL: 23.095,
    powerPS: 700, powerRpm: 3000,
    governedRpm: 2600, governedPS: 650,
    idleRpm: 600, maxRpm: 3000,
    torqueCurve: [[600, 1200], [1200, 1850], [1800, 2100], [2400, 2050], [3000, 1670]], // rpm -> Nm
  },

  transmission: {
    model: 'Maybach Olvar OG 40 12 16 B', type: 'pre-selector, hydraulic shift',
    forwardGears: 8, reverseGears: 4,
    ratios: [11.7, 7.6, 5.2, 3.8, 2.8, 2.1, 1.55, 1.0],
    reverseRatios: [9.0, 5.2, 3.1, 1.9],
    finalDrive: 10.7,
    shiftTimeS: 0.9,
  },

  steering: {
    model: 'Henschel L 801 controlled differential',
    radii: 16, neutralSteer: true,
    // Turning radii in metres per gear, tight and wide.
    tightRadius: [3.44, 4.6, 6.2, 8.5, 11.6, 15.6, 21.0, 34.0],
  },

  suspension: {
    type: 'torsion bar, interleaved', stations: 8,
    wheelsPerSide: 24, ranks: 3,
    travel: 0.26, wheelDia: 0.80, rubberTyred: true,
  },

  mobility: {
    maxSpeedRoad: 45.4 / 3.6, practicalRoad: 38 / 3.6,
    maxSpeedCross: 22 / 3.6, maxReverse: 11 / 3.6,
    fuelCapacityL: 540,
    consumptionRoadL100: 270, consumptionCrossL100: 480,
    rangeRoadKm: 195, rangeCrossKm: 110,
    gradientMax: 35, trenchCross: 2.3, fordDepth: 1.2, verticalStep: 0.79,
  },

  turret: {
    traverseMechanism: 'Boehringer-Sturm L4S hydraulic, engine-driven, plus manual',
    manualTurnsFor360: 720,
    // These are pulled from GUNS.kwk36 at runtime; duplicated here for clarity.
    fullCircleAtIdleS: 60,
  },

  armament: {
    main: 'kwk36',
    coax: 'mg34',
    hull: 'mg34',
    ammoCapacity: AMMO_CAPACITY,
    mgAmmoCapacity: MG_AMMO_CAPACITY,
    // Historically representative Zitadelle load: mostly AP, a healthy HE
    // allocation for guns and infantry, a few smoke. No PzGr 40 — there wasn't any.
    defaultLoadout: { pzgr39: 50, sprgr39: 36, nbgr: 6, pzgr40: 0, gr39hl: 0 },
  },

  optics: {
    gunner: 'TZF 9b binocular, 2.5×, 25°',
    commander: 'early drum cupola, 5 vision slits + 6×30 binoculars',
    driver: 'Fahrersehklappe visor + KFF 2 episcope',
    radio: 'KZF 2, 1.8×',
    loader: 'fixed roof periscope',
  },

  radio: { set: 'Fu 5', power: 10, bandMHz: [27.2, 33.3], rangeVoiceKm: 6, intercom: 'Bordsprechanlage' },

  externalStowage: [
    'two 30 mm tow cables, hull sides',
    'Bosch headlight, glacis',
    '20-t jack and jack block, rear plate',
    'spare track links, turret sides and glacis',
    'track cable, cleaning rods in tube on left fender',
    'shovel, crowbar, axe, wire cutters, fire extinguisher on the engine deck',
    'S-mine dischargers ×5 on the hull roof',
    'turret smoke candle dischargers ×3 per side',
    'Feifel air cleaners, rear plate',
  ],

  ARMOUR, COMPONENTS, AMMO_RACKS, STATIONS, HATCHES, COMPARTMENTS, FIRE_SYSTEM, L,
};

export default TIGER_1H;
