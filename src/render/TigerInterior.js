// ===========================================================================
//  TIGER I Ausf. H — INTERIOR
//
//  This is where the player spends the game, so it is built to the same
//  standard as the outside. Crew stations are at the coordinates in
//  src/data/tiger1h.js, which means what you see through the cupola matches
//  what the damage model traces a shell through.
//
//  Tiger interiors were painted ivory (Elfenbein) above the sponson line to
//  reflect what little light got in, over red oxide primer lower down.
//
//  Fittings, from the commander's seat clockwise:
//    * the gunner's TZF 9b BINOCULAR sight with its twin eyepieces, elevation
//      handwheel, traverse handwheel and the hydraulic traverse foot rocker
//    * the 8.8 cm breech with its falling wedge, recoil guard and
//      spent-case bag
//    * the loader's folding seat, his ready rack of four rounds, and the
//      turret rear escape hatch behind his shoulder
//    * sponson ammunition bins either side
//    * forward, the driver's steering wheel, pre-selector lever and instrument
//      panel with the fire warning lamp, and the radio operator's Fu 5 with the
//      hull MG 34 beside it
// ===========================================================================

import * as THREE from 'three';
import { L, STATIONS, AMMO_RACKS } from '../data/tiger1h.js';
import { M } from './Materials.js';

const DEG = Math.PI / 180;

function box(w, h, d, mtl, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mtl);
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, seg, mtl, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mtl);
  m.position.set(x, y, z);
  return m;
}

/** A shell: 8.8 cm fixed round, brass case and painted projectile. */
function buildRound(kind = 'ap') {
  const g = new THREE.Group();
  const caseLen = 0.57;
  const c = cyl(0.048, 0.052, caseLen, 10, M.brass(), 0, 0, 0);
  c.rotation.x = Math.PI / 2;
  g.add(c);
  const colour = kind === 'he' ? 0x8a7a30 : kind === 'smoke' ? 0x4a5a6a : 0x2e2e33;
  const projMat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6, metalness: 0.4 });
  const p = cyl(0.030, 0.044, 0.30, 10, projMat, 0, 0, caseLen / 2 + 0.15);
  p.rotation.x = Math.PI / 2;
  g.add(p);
  // The white or coloured tip band German ammunition carried.
  const band = cyl(0.045, 0.045, 0.02, 10,
    new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.8 }), 0, 0, caseLen / 2 + 0.02);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  return g;
}

/** The gunner's station: TZF 9b binocular sight and the controls. */
function buildGunnerStation() {
  const g = new THREE.Group();
  g.name = 'gunner_station';
  const st = STATIONS.gunner;

  // Seat: a small pan with a back rest, adjustable, hung off the turret wall.
  g.add(box(0.36, 0.06, 0.34, M.interiorSteel(), st.seat[0], st.seat[1], st.seat[2]));
  g.add(box(0.36, 0.34, 0.05, M.interiorSteel(), st.seat[0], st.seat[1] + 0.20, st.seat[2] - 0.16));

  // The TZF 9b. Binocular, so TWO eyepieces — this is the mid-1943 sight.
  const sight = new THREE.Group();
  sight.name = 'tzf9b';
  const body = box(0.17, 0.13, 0.52, M.interiorSteel(), 0, 0, 0);
  sight.add(body);
  for (const sx of [-1, 1]) {
    const eye = cyl(0.028, 0.032, 0.075, 10, M.darkSteel(), sx * 0.037, 0, -0.30);
    eye.rotation.x = Math.PI / 2;
    sight.add(eye);
    // The rubber brow pad the gunner presses his face into.
    const pad = cyl(0.034, 0.034, 0.02, 10, M.rubber(), sx * 0.037, 0, -0.345);
    pad.rotation.x = Math.PI / 2;
    sight.add(pad);
  }
  // Range drum and the graticule illumination lamp.
  sight.add(cyl(0.045, 0.045, 0.03, 12, M.brass(), 0.11, 0.01, -0.10));
  sight.add(box(0.04, 0.04, 0.05, M.brass(), -0.10, 0.06, -0.14));
  sight.position.set(0.451, 2.258, 0.86);
  g.add(sight);
  g.userData.sight = sight;

  // Elevation handwheel, right hand. The electric trigger sits on its rim.
  const elevWheel = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 16), M.interiorSteel());
  elevWheel.position.set(0.31, 1.95, 0.62);
  elevWheel.rotation.y = Math.PI / 2;
  g.add(elevWheel);
  g.userData.elevWheel = elevWheel;
  g.add(box(0.035, 0.05, 0.035, M.darkSteel(), 0.31, 2.06, 0.62));   // firing trigger

  // Traverse handwheel, left hand. 720 turns for a full circle.
  const travWheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.013, 6, 16), M.interiorSteel());
  travWheel.position.set(0.66, 1.92, 0.60);
  travWheel.rotation.y = Math.PI / 2;
  g.add(travWheel);
  g.userData.travWheel = travWheel;

  // The hydraulic traverse foot rocker on the floor.
  const pedal = box(0.16, 0.03, 0.24, M.darkSteel(), 0.48, L.turretFloorY + 0.05, 0.62);
  pedal.rotation.x = 8 * DEG;
  g.add(pedal);

  // Azimuth indicator dial above the sight.
  const dial = cyl(0.058, 0.058, 0.02, 16, M.brass(), 0.62, 2.32, 0.80);
  dial.rotation.x = Math.PI / 2;
  g.add(dial);
  g.userData.azimuthDial = dial;

  return g;
}

/** The 8.8 cm KwK 36 breech end, recoil guard and spent-case bag. */
function buildBreech() {
  const g = new THREE.Group();
  g.name = 'breech';

  // Breech ring and the falling wedge.
  g.add(box(0.42, 0.46, 0.44, M.interiorSteel(), 0, 2.17, 0.58));
  const wedge = box(0.34, 0.30, 0.07, M.darkSteel(), 0, 2.15, 0.37);
  g.add(wedge);
  g.userData.wedge = wedge;

  // The barrel running forward out of the breech, through the cradle.
  const tube = cyl(0.10, 0.10, 0.60, 14, M.interiorSteel(), 0, L.trunnionY, 1.05);
  tube.rotation.x = Math.PI / 2;
  g.add(tube);
  // Recoil cylinders above and below.
  for (const dy of [0.17, -0.17]) {
    const rc = cyl(0.050, 0.050, 0.60, 10, M.interiorSteel(), 0, L.trunnionY + dy, 0.92);
    rc.rotation.x = Math.PI / 2;
    g.add(rc);
  }
  // Cradle and trunnion bearings.
  for (const sx of [-1, 1]) {
    g.add(box(0.08, 0.26, 0.34, M.interiorSteel(), sx * 0.24, L.trunnionY, 0.94));
  }

  // The recoil guard — the cage that stops the breech taking the loader's arm
  // off when it runs back 580 mm.
  const guard = new THREE.Group();
  for (const sx of [-1, 1]) {
    // Side plates back from the cradle, and the hoop that joins them.
    guard.add(box(0.012, 0.34, 0.86, M.interior(), sx * 0.27, 2.10, 0.20));
    guard.add(box(0.030, 0.42, 0.030, M.interiorSteel(), sx * 0.27, 2.08, -0.24));
  }
  guard.add(box(0.57, 0.030, 0.030, M.interiorSteel(), 0, 1.87, -0.24));
  g.add(guard);

  // Spent case bag slung under the breech.
  g.add(box(0.40, 0.30, 0.34, M.canvas(), 0, 1.70, 0.02));

  // Elevation quadrant and the gun's own arc.
  g.add(box(0.05, 0.24, 0.24, M.interiorSteel(), 0.22, 2.04, 0.80));

  return g;
}

/** The loader's side: folding seat, ready rack, escape hatch, coax MG. */
function buildLoaderStation() {
  const g = new THREE.Group();
  g.name = 'loader_station';
  const st = STATIONS.loader;

  // Folding seat — a Tiger loader worked standing, and folded it out of the way.
  const seat = box(0.34, 0.05, 0.30, M.interiorSteel(), st.seat[0], st.seat[1], st.seat[2]);
  seat.rotation.x = -70 * DEG;    // folded up against the turret wall
  g.add(seat);

  // The four-round ready rack. This is what he reaches for first, and the reason
  // the fifth round of an engagement takes longer than the first.
  const rack = new THREE.Group();
  rack.name = 'ready_rack';
  const r = AMMO_RACKS.find((x) => x.ready);
  rack.add(box(r.size[0], r.size[1], r.size[2], M.interiorSteel(), r.pos[0], r.pos[1], r.pos[2]));
  const rounds = [];
  for (let i = 0; i < 4; i++) {
    const rd = buildRound(i === 3 ? 'he' : 'ap');
    rd.position.set(r.pos[0] - 0.06 + (i % 2) * 0.12, r.pos[1] - 0.10 + Math.floor(i / 2) * 0.18, r.pos[2]);
    rd.rotation.y = 90 * DEG;
    rack.add(rd);
    rounds.push(rd);
  }
  rack.userData.rounds = rounds;
  g.add(rack);
  g.userData.readyRack = rack;

  // Coaxial MG 34 and its belt bag.
  g.add(cyl(0.035, 0.035, 0.55, 8, M.darkSteel(), -0.453, 2.258, 1.02).rotateX(Math.PI / 2));
  g.add(box(0.16, 0.20, 0.20, M.canvas(), -0.45, 2.06, 0.86));

  // The turret rear escape hatch, over the loader's shoulder.
  const hatch = cyl(0.24, 0.24, 0.05, 16, M.interiorSteel(),
    Math.sin(-129 * DEG) * 1.045, 2.205, L.turretCentreZ + Math.cos(-129 * DEG) * 1.045);
  hatch.rotation.set(Math.PI / 2, 0, 129 * DEG);
  g.add(hatch);
  g.userData.escapeHatch = hatch;

  // The loader's own traverse handwheel.
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 14), M.interiorSteel());
  wheel.position.set(-0.34, 1.96, 0.62);
  wheel.rotation.y = Math.PI / 2;
  g.add(wheel);

  return g;
}

/**
 * The commander's own position: seat, cupola interior, vision blocks.
 *
 * The drum is built as FIVE SEPARATE WALL SEGMENTS with gaps between them, and
 * laminated glass in the gaps. That matters: with a solid drum the commander
 * could not see out at all and the buttoned-up view had to be faked with a
 * screen-space letterbox, which reads as a television floating in a void rather
 * than as being shut inside a steel drum. Built this way, the five slits are
 * real openings, they sit at real bearings, and the fear of buttoning up comes
 * from being enclosed rather than from a mask over the lens.
 */
function buildCommanderStation(lod) {
  const g = new THREE.Group();
  g.name = 'commander_station';
  const st = STATIONS.commander;
  const cx = L.cupolaX, cz = L.cupolaZ;

  // Adjustable seat on a pillar, raised for head-out and dropped to button up.
  const pillar = cyl(0.05, 0.06, 0.42, 10, M.interiorSteel(), cx, st.seat[1] - 0.22, cz);
  g.add(pillar);
  const pan = box(0.34, 0.06, 0.32, M.interiorSteel(), cx, st.seat[1], cz);
  g.add(pan);
  g.userData.seat = pan;
  g.add(box(0.34, 0.30, 0.05, M.interiorSteel(), cx, st.seat[1] + 0.18, cz - 0.15));

  // ---- The drum: five slits, one dead ahead, the rest every 72 degrees ------
  // The same openings the exterior is cut with, so what he sees is what is there.
  const R = 0.335, cupZ = cz, slitY = L.cupolaSlitY, slitH = 0.026;
  const y0 = L.turretRoofY, y1 = L.cupolaDrumY;
  const spacing = 72 * DEG, slitSpan = 22 * DEG;
  const drum = new THREE.Group();
  drum.name = 'cupola_drum';
  const steel = M.interior().clone();
  steel.side = THREE.DoubleSide;
  const arc = (lo, hi, start, length) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(R, R, hi - lo, lod === 0 ? Math.max(6, Math.round(length / (5 * DEG))) : 8, 1, true, start, length), steel);
    w.position.set(cx, (lo + hi) / 2, cupZ);
    drum.add(w);
  };
  arc(y0, slitY - slitH / 2, 0, Math.PI * 2);
  arc(slitY + slitH / 2, y1, 0, Math.PI * 2);
  const blocks = [];
  for (let i = 0; i < 5; i++) {
    const b = i * spacing;
    arc(slitY - slitH / 2, slitY + slitH / 2, b + slitSpan / 2, spacing - slitSpan);
    // The laminated glass, in a padded frame a forehead can be pushed against.
    const w = 2 * R * Math.sin(slitSpan / 2);
    const g1 = box(w, slitH, 0.012, M.glass(), cx + Math.sin(b) * R, slitY, cupZ + Math.cos(b) * R);
    g1.rotation.y = b;
    g1.castShadow = false;
    g.add(g1);
    blocks.push(g1);
    for (const [dy, h, d] of [[0.030, 0.026, 0.040], [-0.028, 0.020, 0.030]]) {
      const pad = box(w + 0.03, h, d, dy > 0 ? M.leather() : M.interiorSteel(),
        cx + Math.sin(b) * (R - d / 2), slitY + dy, cupZ + Math.cos(b) * (R - d / 2));
      pad.rotation.y = b;
      drum.add(pad);
    }
  }
  g.add(drum);
  g.userData.cupolaDrum = drum;
  g.userData.visionBlocks = blocks;

  // The azimuth ring the commander reads to give the gunner a bearing.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.008, 6, 40), M.brass());
  ring.position.set(cx, L.turretRoofY + 0.02, cupZ);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  if (lod === 0) {
    // Graduations on the ring, every ten degrees, so it can actually be read.
    const marks = 36;
    const markGeo = new THREE.BoxGeometry(0.006, 0.004, 0.022);
    const inst = new THREE.InstancedMesh(markGeo, M.darkSteel(), marks);
    const d = new THREE.Object3D();
    for (let i = 0; i < marks; i++) {
      const a = (i / marks) * Math.PI * 2;
      d.position.set(cx + Math.sin(a) * 0.30, L.turretRoofY + 0.029, cupZ + Math.cos(a) * 0.30);
      d.rotation.set(0, a, 0);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
  }

  // Headset and throat microphone on their hook — the Bordsprechanlage.
  g.add(box(0.10, 0.05, 0.03, M.darkSteel(), cx + 0.30, 2.42, cz - 0.10));
  // The commander's 6x30 binoculars in their case.
  g.add(box(0.14, 0.10, 0.07, M.leather(), cx + 0.26, 2.26, cz - 0.24));
  // The grab rail he holds when the tank is moving.
  if (lod === 0) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.010, 5, 10, Math.PI), M.steel());
    rail.position.set(cx - 0.32, L.turretRoofY - 0.06, cupZ);
    rail.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    g.add(rail);
  }

  return g;
}

/** Forward hull: the driver and the radio operator, seen from the turret. */
function buildHullStations() {
  const g = new THREE.Group();
  g.name = 'hull_stations';
  const d = STATIONS.driver, r = STATIONS.radio;

  // --- Driver, front left ---
  g.add(box(0.36, 0.06, 0.34, M.interiorSteel(), d.seat[0], d.seat[1], d.seat[2]));
  g.add(box(0.36, 0.36, 0.05, M.interiorSteel(), d.seat[0], d.seat[1] + 0.21, d.seat[2] - 0.16));

  // The steering wheel — the Tiger steered like a lorry, through the L 801
  // controlled differential, and that is genuinely unusual for a 57-tonne tank.
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.017, 6, 20), M.darkSteel());
  wheel.position.set(d.seat[0], d.seat[1] + 0.34, d.seat[2] + 0.42);
  wheel.rotation.x = 68 * DEG;
  g.add(wheel);
  g.userData.steeringWheel = wheel;
  g.add(cyl(0.03, 0.03, 0.40, 8, M.interiorSteel(), d.seat[0], d.seat[1] + 0.18, d.seat[2] + 0.28)
    .rotateX(-22 * DEG));

  // The Olvar pre-selector lever, right of the seat.
  const lever = cyl(0.016, 0.016, 0.26, 8, M.interiorSteel(), d.seat[0] - 0.24, d.seat[1] + 0.20, d.seat[2] + 0.16);
  lever.rotation.x = -18 * DEG;
  g.add(lever);
  g.add(cyl(0.026, 0.026, 0.04, 8, M.wood(), d.seat[0] - 0.24, d.seat[1] + 0.33, d.seat[2] + 0.12));

  // Instrument panel, with the fire warning lamp that the Feuerlöschanlage lights.
  const panel = box(0.42, 0.22, 0.04, M.darkSteel(), d.seat[0] - 0.34, d.seat[1] + 0.50, d.seat[2] + 0.42);
  panel.rotation.x = -22 * DEG;
  g.add(panel);
  for (let i = 0; i < 4; i++) {
    const dial = cyl(0.035, 0.035, 0.012, 12, M.brass(),
      d.seat[0] - 0.49 + i * 0.10, d.seat[1] + 0.51, d.seat[2] + 0.41);
    dial.rotation.x = 68 * DEG;
    g.add(dial);
  }
  const lamp = cyl(0.018, 0.018, 0.014, 10,
    new THREE.MeshStandardMaterial({ color: 0x501010, emissive: 0x000000, roughness: 0.5 }),
    d.seat[0] - 0.16, d.seat[1] + 0.58, d.seat[2] + 0.42);
  lamp.rotation.x = 68 * DEG;
  lamp.name = 'fire_warning_lamp';
  g.add(lamp);
  g.userData.fireLamp = lamp;

  // Driver's visor with its laminated block, and the KFF 2 episcope beside it.
  g.add(box(0.32, 0.10, 0.03, M.glass(), d.eye[0], d.eye[1], 2.17));
  g.add(box(0.16, 0.09, 0.10, M.interiorSteel(), d.eye[0], d.eye[1] + 0.13, 2.11));

  // --- Radio operator, front right ---
  g.add(box(0.36, 0.06, 0.34, M.interiorSteel(), r.seat[0], r.seat[1], r.seat[2]));
  g.add(box(0.36, 0.36, 0.05, M.interiorSteel(), r.seat[0], r.seat[1] + 0.21, r.seat[2] - 0.16));

  // The Fu 5 set: a 10 W transmitter and its Ukw.E.e receiver, stacked on the
  // shelf over the gearbox, at his left hand.
  const radio = new THREE.Group();
  radio.name = 'fu5';
  radio.add(box(0.44, 0.17, 0.28, M.darkSteel(), 0, 0, 0));
  radio.add(box(0.44, 0.15, 0.28, M.darkSteel(), 0, 0.17, 0));
  for (let i = 0; i < 3; i++) {
    radio.add(cyl(0.022, 0.022, 0.012, 10, M.brass(), -0.14 + i * 0.10, 0.02, 0.145).rotateX(Math.PI / 2));
  }
  radio.add(cyl(0.03, 0.03, 0.012, 12, M.brass(), 0.15, 0.19, 0.145).rotateX(Math.PI / 2));
  radio.position.set(-0.22, 1.40, 1.80);
  g.add(radio);
  g.userData.radio = radio;

  // The hull MG 34 in its ball mount, with the KZF 2 sight above it.
  const mg = new THREE.Group();
  mg.add(cyl(0.032, 0.032, 0.60, 8, M.darkSteel(), 0, 0, 0.20).rotateX(Math.PI / 2));
  mg.add(box(0.10, 0.14, 0.24, M.darkSteel(), 0, -0.04, -0.10));
  mg.add(box(0.05, 0.10, 0.06, M.wood(), 0, -0.10, -0.26));     // shoulder piece
  mg.add(box(0.07, 0.05, 0.10, M.interiorSteel(), -0.07, 0.07, 0.02));  // KZF 2
  mg.position.set(r.eye[0], 1.575, 1.92);
  g.add(mg);
  g.userData.hullMg = mg;
  // Belt bag.
  g.add(box(0.18, 0.22, 0.22, M.canvas(), r.eye[0] - 0.26, 1.36, 1.95));

  // The Olvar gearbox between the two of them, under its cover.
  g.add(box(0.62, 0.62, 0.95, M.interiorSteel(), 0, 0.80, 1.75));
  g.add(box(0.66, 0.04, 0.99, M.interior(), 0, 1.13, 1.75));

  return g;
}

/** Sponson ammunition bins, and the rounds inside them. */
function buildAmmoStowage(lod) {
  const g = new THREE.Group();
  g.name = 'ammo_stowage';
  const perRack = {};
  for (const r of AMMO_RACKS) {
    if (r.ready) continue;   // the ready rack lives with the loader
    const bin = box(r.size[0], r.size[1], r.size[2], M.interiorSteel(), r.pos[0], r.pos[1], r.pos[2]);
    bin.material = M.interiorSteel();
    g.add(bin);
    // Hinged bin lids.
    const lid = box(r.size[0] + 0.02, 0.02, r.size[2], M.interior(),
      r.pos[0], r.pos[1] + r.size[1] / 2, r.pos[2]);
    g.add(lid);

    if (lod === 0) {
      // Visible rounds in the open bins. The number is decorative here; the
      // authoritative count lives in Vehicle.rackStock.
      const rounds = [];
      const n = Math.min(6, r.capacity);
      for (let i = 0; i < n; i++) {
        const rd = buildRound('ap');
        rd.position.set(
          r.pos[0], r.pos[1] - r.size[1] * 0.2 + (i % 2) * 0.14,
          r.pos[2] - r.size[2] * 0.35 + Math.floor(i / 2) * (r.size[2] * 0.28));
        rd.rotation.y = 90 * DEG;
        rd.scale.setScalar(0.95);
        g.add(rd);
        rounds.push(rd);
      }
      perRack[r.id] = rounds;
    }
  }
  g.userData.rounds = perRack;
  return g;
}

/**
 * Build the whole fighting compartment.
 * @param {object} opts { lod }
 */
export function buildInterior(opts = {}) {
  const lod = opts.lod ?? 0;
  const g = new THREE.Group();
  g.name = 'TigerInterior';
  // Everything above the ring turns with the turret, about the ring's centre.
  // Children keep vehicle coordinates; the inner group undoes the pivot offset.
  const turretPivot = new THREE.Group();
  turretPivot.name = 'interior_turret';
  turretPivot.position.z = L.turretCentreZ;
  const tg = new THREE.Group();
  tg.position.z = -L.turretCentreZ;
  turretPivot.add(tg);
  g.add(turretPivot);

  // ---- Interior surfaces ---------------------------------------------------
  // The inside of the same horseshoe the exterior is bent into: straight from
  // the cheeks to the tangent, then round the back. Painted ivory.
  const ivory = M.interior().clone();
  ivory.side = THREE.DoubleSide;
  const r = L.turretRadius - 0.082, cz = L.turretCentreZ, zc = L.turretFrontZ - 0.09, xc = 0.785;
  const tan = Math.atan2(xc, zc - cz) + Math.acos(r / Math.hypot(xc, zc - cz));
  const plan = [[xc, zc]];
  for (let i = 0, n = lod === 0 ? 40 : 18; i <= n; i++) {
    const a = tan + (2 * Math.PI - 2 * tan) * i / n;
    plan.push([Math.sin(a) * r, cz + Math.cos(a) * r]);
  }
  plan.push([-xc, zc]);
  const roofAt = (z) => (z <= L.turretRoofBreakZ ? L.turretRoofY : L.turretRoofY + (L.turretRoofFrontY - L.turretRoofY)
    * (z - L.turretRoofBreakZ) / (L.turretFrontZ - L.turretRoofBreakZ)) - 0.027;
  {
    const pos = [], idx = [];
    plan.forEach(([x, z], i) => {
      pos.push(x, L.hullRoofY, z, x, roofAt(z), z);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    tg.add(new THREE.Mesh(geo, ivory));
  }
  // Roof, with real holes where the cupola and the loader's hatch are.
  {
    const shape = new THREE.Shape(plan.filter(([, z]) => z < L.turretRoofBreakZ).map(([x, z]) => new THREE.Vector2(x, z)));
    const hole = new THREE.Path();
    hole.absarc(L.cupolaX, L.cupolaZ, 0.325, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const flat = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), ivory);
    flat.rotation.x = Math.PI / 2;
    flat.position.y = L.turretRoofY - 0.027;
    tg.add(flat);
    const dz = zc - L.turretRoofBreakZ + 0.05, dy = roofAt(L.turretRoofBreakZ) - roofAt(zc);
    const front = box(2.02, 0.004, Math.hypot(dz, dy), ivory, 0, (roofAt(L.turretRoofBreakZ) + roofAt(zc)) / 2, L.turretRoofBreakZ + dz / 2 - 0.02);
    front.rotation.x = Math.atan2(dy, dz);
    tg.add(front);
  }
  // Front, either side of the gun and over it.
  for (const sx of [-1, 1]) tg.add(box(0.44, 0.62, 0.02, ivory, sx * 0.565, 2.14, zc));
  tg.add(box(0.70, 0.10, 0.02, ivory, 0, 2.42, zc));

  // The platform turns with the turret and hangs from the ring on three legs.
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.80, 0.02, 32), M.interiorSteel());
  basket.position.set(0, L.turretFloorY - 0.01, cz);
  tg.add(basket);
  for (const a of [60, 180, 300]) {
    const leg = cyl(0.022, 0.022, L.turretRingY - L.turretFloorY, 8, M.interiorSteel(),
      Math.sin(a * DEG) * 0.79, (L.turretRingY + L.turretFloorY) / 2, cz + Math.cos(a * DEG) * 0.79);
    tg.add(leg);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(L.turretRingDia / 2, 0.035, 8, 48), M.interiorSteel());
  ring.position.set(0, L.turretRingY, cz);
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  // Hull below the ring: red oxide primer in the tub, ivory above the sponsons.
  const zA = -1.02, zB = 2.14, zm = (zA + zB) / 2, len = zB - zA;
  const floorAt = (L.sponsonFloorY + L.sponsonFloorFrontY) / 2 + 0.02;
  g.add(box(L.hullWidthLower - 0.13, 0.02, len, M.interiorLower(), 0, L.hullFloorY + 0.035, zm));
  for (const sx of [-1, 1]) {
    g.add(box(0.02, floorAt - L.hullFloorY, len, M.interiorLower(), sx * (L.hullHalfWL - 0.07), (L.hullFloorY + floorAt) / 2, zm));
    g.add(box(L.hullHalfWU - L.hullHalfWL - 0.03, 0.02, len, M.interiorLower(), sx * (L.hullHalfWU + L.hullHalfWL - 0.17) / 2, floorAt, zm));
    g.add(box(0.02, L.hullRoofY - floorAt, len, M.interior(), sx * (L.hullHalfWU - 0.09), (floorAt + L.hullRoofY) / 2, zm));
    // Sponson roof, outboard of the turret ring.
    g.add(box(0.52, 0.02, len, M.interior(), sx * 1.21, L.hullRoofY - 0.035, zm));
  }
  g.add(box(L.hullWidthUpper - 0.20, L.hullRoofY - L.hullFloorY, 0.02, M.interiorLower(), 0, (L.hullRoofY + L.hullFloorY) / 2, zA));   // firewall
  g.add(box(L.hullWidthUpper - 0.20, 0.02, 1.10, M.interior(), 0, L.hullRoofY - 0.035, 1.58));
  g.add(box(L.hullWidthUpper - 0.20, 0.44, 0.02, M.interior(), 0, 1.58, zB));

  // ---- Stations ------------------------------------------------------------
  const commander = buildCommanderStation(lod);
  const gunner = buildGunnerStation();
  const loader = buildLoaderStation();
  const breech = buildBreech();
  tg.add(commander, gunner, loader, breech);

  const hull = buildHullStations();
  g.add(hull);

  const ammo = buildAmmoStowage(lod);
  g.add(ammo);

  // ---- Fittings ------------------------------------------------------------
  if (lod === 0) {
    // The hand-held fire extinguisher in the fighting compartment. This is the
    // ONLY fire protection the crew space has — the automatic system covers the
    // engine bay and nothing else.
    const ext = cyl(0.045, 0.045, 0.30, 10, new THREE.MeshStandardMaterial({ color: 0x9a2020, roughness: 0.6 }),
      0.80, 1.30, 0.95);
    ext.name = 'hand_extinguisher';
    g.add(ext);
    g.userData.handExtinguisher = ext;

    // Intercom junction box.
    tg.add(box(0.12, 0.10, 0.06, M.darkSteel(), 0.86, 2.20, 0.10));
    // Turret light.
    const lamp = cyl(0.05, 0.05, 0.05, 10,
      new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0x554020, roughness: 0.4 }),
      -0.05, L.turretRoofY - 0.06, -0.55);
    tg.add(lamp);
    g.userData.turretLamp = lamp;
    // Gas mask canisters and a water bottle, stowed where crews stowed them.
    for (const sx of [-1, 1]) {
      tg.add(cyl(0.055, 0.055, 0.24, 8, M.darkSteel(), sx * 0.62, 1.98, -0.72));
    }
  }

  g.userData = {
    turretPivot, turret: tg, lod, commander, gunner, loader, breech, hull, ammo,
    sight: gunner.userData.sight,
    cupolaDrum: commander.userData.cupolaDrum,
    fireLamp: hull.userData.fireLamp,
    readyRack: loader.userData.readyRack,
    visionBlocks: commander.userData.visionBlocks,
    steeringWheel: hull.userData.steeringWheel,
    commanderSeat: commander.userData.seat,
    handExtinguisher: g.userData?.handExtinguisher,
    turretLamp: g.userData?.turretLamp,
  };
  return g;
}

/** Animate the interior from the vehicle's state. */
export function updateInterior(model, vehicle, dt) {
  const u = model.userData;
  if (!u) return;

  if (u.turretPivot) u.turretPivot.rotation.y = vehicle.turretAz || 0;

  // The driver's fire warning lamp, lit by the Feuerlöschanlage thermostat.
  if (u.fireLamp) {
    const lit = vehicle.fire?.warningLamp || vehicle.fire?.stage === 'detected';
    u.fireLamp.material.emissive.setHex(lit ? 0xff2010 : 0x000000);
  }

  // The gunner's handwheels turn as he lays the gun.
  if (u.gunner?.userData.elevWheel) {
    u.gunner.userData.elevWheel.rotation.x += (vehicle.gunElev - (u._lastElev ?? vehicle.gunElev)) * 40;
    u._lastElev = vehicle.gunElev;
  }
  if (u.gunner?.userData.travWheel) {
    const d = (vehicle.turretAz - (u._lastAz ?? vehicle.turretAz));
    u.gunner.userData.travWheel.rotation.x += d * 60;   // 720 turns per circle
    u._lastAz = vehicle.turretAz;
  }
  if (u.gunner?.userData.azimuthDial) {
    u.gunner.userData.azimuthDial.rotation.y = -vehicle.turretAz;
  }

  // The breech runs back on recoil, then returns.
  if (u.breech) {
    u.breech.position.z = -(vehicle.recoil || 0) * 0.58;
  }

  // The ready rack empties as the loader works through it.
  if (u.readyRack?.userData.rounds) {
    const stock = vehicle.rackStock?.ready_r ?? 4;
    u.readyRack.userData.rounds.forEach((r, i) => { r.visible = i < stock; });
  }

  // Sponson bins empty too, coarsely.
  if (u.ammo?.userData.rounds) {
    for (const [rackId, rounds] of Object.entries(u.ammo.userData.rounds)) {
      const rack = model.userData.ammo;
      const stock = vehicle.rackStock?.[rackId] ?? 0;
      const cap = (vehicle.spec.AMMO_RACKS.find((x) => x.id === rackId)?.capacity) || 1;
      const shown = Math.ceil((stock / cap) * rounds.length);
      rounds.forEach((r, i) => { r.visible = i < shown; });
    }
  }

  // The commander's seat rises when he goes head-out and drops when he buttons up.
  if (u.commanderSeat) {
    const target = vehicle.commanderHeadOut ? 0.30 : 0;
    u.commanderSeat.position.y += ((STATIONS.commander.seat[1] + target) - u.commanderSeat.position.y)
      * Math.min(1, dt * 3);
  }

  // Damaged optics go dark.
  if (u.visionBlocks) {
    const broken = vehicle.components?.cupola_optics?.destroyed;
    for (const b of u.visionBlocks) b.material = broken ? M.darkSteel() : M.glass();
  }
}
