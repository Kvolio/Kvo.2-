// ===========================================================================
//  FIGHTING COMPARTMENT — assembly
//
//  Hangs the authored interior (tiger/interior.js) on a scene graph the game can
//  drive: the turret half turns about the ring, the gun pitches in it, the
//  breech runs back in that, and the hull half stays where it is. One material,
//  one mesh for each thing that moves, the rounds instanced.
// ===========================================================================

import * as THREE from 'three';
import { M } from './Materials.js';
import { L, STATIONS, AMMO_RACKS } from '../data/tiger1h.js';
import { authorInterior, FITTINGS, GUN_PIVOT, INTERIOR_ORDER, roundLayout } from './tiger/interior.js';
import { applyAO, loadTigerBake } from './tiger/index.js';
import { interiorMaterial } from './tiger/surface.js';

const DEG = Math.PI / 180;
const cache = [null, null];

function geometry(lod) {
  if (!cache[lod]) {
    const parts = cache[lod] = authorInterior(lod);
    for (const p of Object.values(parts)) {
      // Without the bake, corners at least know they are indoors.
      const X = p.geometry.attributes.aAux;
      for (let i = 0; i < X.count; i++) X.setY(i, 0.62);
      delete p.geometry.userData.world;
    }
    loadTigerBake().then((b) => { if (b) applyAO(parts, b.bytes, b.index, lod, INTERIOR_ORDER); });
  }
  return cache[lod];
}

let material = null;

/**
 * Build the whole fighting compartment.
 * @param {object} opts { lod }
 */
export function buildInterior(opts = {}) {
  const lod = opts.lod ? 1 : 0;
  const parts = geometry(lod);
  const mat = material || (material = interiorMaterial());
  const g = new THREE.Group();
  g.name = 'TigerInterior';
  const mesh = (name, parent, at = [0, 0, 0]) => {
    const m = new THREE.Mesh(parts[name].geometry, mat);
    m.name = name; m.receiveShadow = true; m.position.set(...at);
    parent.add(m);
    return m;
  };

  // ---- Turret half: children keep vehicle coordinates, the inner group undoes
  //      the offset of the pivot. ----------------------------------------------
  const turretPivot = new THREE.Group();
  turretPivot.name = 'interior_turret';
  turretPivot.position.z = L.turretCentreZ;
  const tg = new THREE.Group();
  tg.position.z = -L.turretCentreZ;
  turretPivot.add(tg);
  g.add(turretPivot);
  mesh('iTurret', tg);
  const cupolaDrum = mesh('iCupola', tg);
  const commanderSeat = mesh('iSeat', tg, STATIONS.commander.seat);

  const gun = new THREE.Group();
  gun.name = 'interior_gun';
  gun.position.set(...GUN_PIVOT);
  tg.add(gun);
  mesh('iGun', gun);
  const breech = mesh('iBreech', gun);

  const fit = (name, parent) => {
    const f = FITTINGS[name], o = new THREE.Group();
    o.position.set(...f.at);
    if (f.dir) o.lookAt(new THREE.Vector3(...f.at).add(new THREE.Vector3(...f.dir)));
    else o.rotation.y = f.ry || 0;
    parent.add(o);
    return mesh(name, o);
  };
  const elevWheel = fit('iElev', tg), travWheel = fit('iTrav', tg);

  // The glass in the five slits, its own meshes because it can be shot out.
  const visionBlocks = [], R = 0.335, w = 2 * R * Math.sin(11 * DEG);
  for (let i = 0; i < 5; i++) {
    const b = i * 72 * DEG;
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.026, 0.012), M.glass());
    p.position.set(L.cupolaX + Math.sin(b) * R, L.cupolaSlitY, L.cupolaZ + Math.cos(b) * R);
    p.rotation.y = b;
    tg.add(p);
    visionBlocks.push(p);
  }

  // Where the roof lamp's light comes from.
  const turretLamp = new THREE.Object3D();
  turretLamp.position.set(-0.05, L.turretRoofY - 0.06, -0.55);
  tg.add(turretLamp);

  // ---- Hull half --------------------------------------------------------------
  mesh('iHull', g);
  const steeringWheel = fit('iSteer', g);

  // The fire warning lamp, on the driver's panel.
  const fireLamp = new THREE.Mesh(new THREE.SphereGeometry(0.013, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0x501010, emissive: 0x000000, roughness: 0.4 }));
  fireLamp.position.set(0.240, 1.545, 1.955);
  fireLamp.name = 'fire_warning_lamp';
  g.add(fireLamp);

  // ---- Ammunition ----------------------------------------------------------------
  const layout = roundLayout(), racks = {};
  const m4 = new THREE.Matrix4();
  for (const [id, at] of Object.entries(layout)) {
    const im = new THREE.InstancedMesh(parts.iRound.geometry, mat, at.length);
    // Alternate rounds lie nose to tail, as they were packed.
    at.forEach((p, i) => im.setMatrixAt(i, m4.makeRotationY(id === 'ready_r' || i % 2 ? 0 : Math.PI).setPosition(...p)));
    im.name = `rounds_${id}`; im.receiveShadow = true; im.frustumCulled = false;
    g.add(im);
    racks[id] = { mesh: im, shown: at.length, capacity: AMMO_RACKS.find((r) => r.id === id).capacity };
  }

  g.userData = {
    turretPivot, turret: tg, lod, gun, breech, elevWheel, travWheel, steeringWheel, racks,
    cupolaDrum, commanderSeat, visionBlocks, fireLamp, turretLamp,
  };
  return g;
}

/** Animate the interior from the vehicle's state. */
export function updateInterior(model, vehicle, dt) {
  const u = model.userData;
  if (!u?.turretPivot) return;
  const az = vehicle.turretAz || 0, el = vehicle.gunElev || 0;

  u.turretPivot.rotation.y = az;
  u.gun.rotation.x = -el;
  // The breech runs back on recoil, then returns.
  u.breech.position.z = -(vehicle.recoil || 0) * 0.58;

  // The gunner's handwheels turn as he lays the gun: 720 turns to a circle.
  let d = az - (u._lastAz ?? az);
  d = Math.atan2(Math.sin(d), Math.cos(d));
  u.travWheel.rotation.z += d * 60;
  u.elevWheel.rotation.z += (el - (u._lastElev ?? el)) * 40;
  u._lastAz = az; u._lastElev = el;

  // The driver's fire warning lamp, lit by the Feuerlöschanlage thermostat.
  const lit = vehicle.fire?.warningLamp || vehicle.fire?.stage === 'detected';
  u.fireLamp.material.emissive.setHex(lit ? 0xff2010 : 0x000000);

  // Racks empty as the loader works through them.
  for (const [id, r] of Object.entries(u.racks)) {
    const stock = vehicle.rackStock?.[id] ?? r.capacity;
    const n = Math.min(r.shown, Math.ceil(stock / r.capacity * r.shown));
    if (r.mesh.count !== n) r.mesh.count = n;
  }

  // The commander's seat rises when he goes head-out and drops when he buttons up.
  const seatY = STATIONS.commander.seat[1] + (vehicle.commanderHeadOut ? 0.30 : 0);
  u.commanderSeat.position.y += (seatY - u.commanderSeat.position.y) * Math.min(1, dt * 3);

  // Damaged optics go dark.
  const broken = !!vehicle.components?.cupola_optics?.destroyed;
  if (broken !== u._broken) {
    u._broken = broken;
    for (const b of u.visionBlocks) b.material = broken ? M.darkSteel() : M.glass();
  }
}
