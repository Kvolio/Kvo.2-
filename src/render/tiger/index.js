// ===========================================================================
//  TIGER I Ausf. H — assembly
//
//  Turns the authored parts into a scene graph the game can drive.
//
//  Everything that moves together is one mesh, everything shares one material,
//  and everything that repeats is instanced: the whole vehicle is under twenty
//  draw calls at any level of detail. The old model used about six hundred,
//  which is why it had to be simplified to run at all.
//
//  There is no mirroring at the root. The parts are authored in the vehicle
//  frame, +X the crew's left, and stay in it.
// ===========================================================================

import * as THREE from 'three';
import { L, TIGER_1H } from '../../data/tiger1h.js';
import { DEG, Mesher, MAT, V, noise3, smooth, clamp01 } from './kit.js';
import { buildHull, buildFeifel, buildHullHatch, buildAerial, skirtY } from './hull.js';
import {
  RING, TRUNNION, buildTurret, buildBin, buildCupola, buildCupolaGlass, buildCupolaLid,
  buildLoaderLid, buildMantlet, buildBarrel, onWall,
} from './turret.js';
import {
  buildRoadWheel, buildSprocket, buildIdler, buildSuspension, buildLink, wheelLayout, trackPath, sampleTrack,
} from './gear.js';
import { tigerMaterial } from './surface.js';
import { numberTexture, crossTexture } from './decals.js';

// ---------------------------------------------------------------------------
//  Where the green and the dirt go
// ---------------------------------------------------------------------------

/**
 * Sprayed or not. The pattern itself is worked out per pixel in surface.js: held
 * on vertices it stretched across the big plates in straight-edged stripes.
 */
const camo = () => 1;

/** How much of the road is on it: heavy below the mudguards, thin above. */
function grime([x, y, z], n) {
  let g = 0;
  g += 0.95 * (1 - smooth(0.45, 1.20, y));
  // The panniers above the track catch what it throws, most at the tail.
  const side = smooth(1.30, 1.60, Math.abs(x));
  g += side * (1 - smooth(1.15, 1.70, y)) * (0.42 + 0.20 * smooth(0, -2.6, z));
  g += (1 - smooth(1.2, 1.55, y)) * smooth(2.2, 3.0, z) * 0.30;
  g += smooth(-2.45, -2.9, z) * (1 - smooth(0.75, 1.35, y)) * 0.34;
  // The front mudguards and the glacis take what the front of the track throws up.
  g += smooth(2.15, 2.7, z) * (1 - smooth(1.35, 1.55, y)) * (0.18 + 0.24 * smooth(0.55, 1.2, Math.abs(x)));
  // A fan of splash behind each outer wheel, on the pannier side above it.
  g += side * (1 - smooth(1.30, 1.72, y)) * 0.34 * Math.pow(0.5 + 0.5 * Math.sin((z + y * 0.9) * 6.09 + 0.8), 3);
  // And above the guards it thins out over half a metre, not at the skirt line.
  g += side * (1 - smooth(1.30, 1.84, y)) * 0.34;
  // Horizontal tops: boots, dust, dew.
  g += Math.max(0, n[1]) * 0.24;
  g += (noise3(x * 2.1, y * 2.1, z * 2.1) - 0.5) * 0.30;
  return clamp01(g);
}
/** Wheels were swapped about, and came out of the factory plain. */
const plain = () => 0.12;
/** Earth packs where a wheel has corners: inside the rim, and round the hub. */
const gearGrime = (p) => {
  const r = Math.hypot(p[0], p[1]), bump = (c, w) => Math.exp(-(((r - c) / w) ** 2));
  return clamp01(0.47 + 0.46 * bump(0.318, 0.026) + 0.42 * bump(0.128, 0.022) + 0.26 * bump(0.395, 0.02) + 0.55 * (noise3(p[0] * 7, p[1] * 7, p[2] * 7) - 0.42));
};
const linkGrime = (p, n) => clamp01(0.44 - 0.42 * smooth(0.034, 0.041, p[1]) + (n[1] < -0.5 ? 0.06 : 0.12) + 0.2 * (noise3(p[0] * 9, p[1] * 9, p[2] * 9) - 0.5));

// ---------------------------------------------------------------------------
//  Authoring. Pure geometry: no textures, no DOM. Used by the game, by the
//  occlusion bake and by the mesh checker.
// ---------------------------------------------------------------------------

/**
 * @param {0|1|2} detail
 * @returns {Record<string,{geometry:THREE.BufferGeometry, pivot:number[], yaw?:number, count?:number, group:string}>}
 */
export function authorTiger(detail) {
  const parts = {};
  const put = (name, m, o = {}) => {
    const pivot = o.pivot || [0, 0, 0];
    parts[name] = {
      geometry: m.build({ pivot, name, grime: o.grime || grime, camo: o.camo || camo }),
      pivot, yaw: o.yaw || 0, count: o.count || 1, group: o.group || 'hull',
    };
  };

  const hull = buildHull(detail);
  hull.both((m) => buildSuspension(m));
  put('hull', hull);
  put('feifel', buildFeifel(detail));
  for (const [name, s] of [['driverHatch', 1], ['radioHatch', -1]]) {
    const h = buildHullHatch(detail, s);
    put(name, h.m, { pivot: h.pivot });
  }
  if (detail < 2) put('aerial', buildAerial());

  put('turret', buildTurret(detail), { pivot: RING, group: 'turret' });
  put('bin', buildBin(detail), { pivot: RING, group: 'turret' });
  put('cupola', buildCupola(detail), { pivot: RING, group: 'turret' });
  if (detail === 0) put('cupolaGlass', buildCupolaGlass(), { pivot: RING, group: 'turret' });
  const cl = buildCupolaLid(detail), ll = buildLoaderLid(detail);
  put('cupolaLid', cl.m, { pivot: cl.pivot, group: 'turret' });
  parts.cupolaLid.hinge = cl.yaw;
  put('loaderLid', ll.m, { pivot: ll.pivot, group: 'turret' });
  put('mantlet', buildMantlet(detail), { pivot: TRUNNION, group: 'gun' });
  put('barrel', buildBarrel(detail), { pivot: TRUNNION, group: 'gun' });

  put('wheel', buildRoadWheel(detail), { group: 'wheel', count: 48, camo: plain, grime: gearGrime });
  put('sprocket', buildSprocket(detail), { group: 'sprocket', count: 2, camo: plain, grime: gearGrime });
  put('idler', buildIdler(detail), { group: 'idler', count: 2, camo: plain, grime: gearGrime });
  put('link', buildLink(detail), { group: 'link', count: L.trackLinks * 2, camo: plain, grime: linkGrime });
  return parts;
}

/** Spare links on the nose, matrices for the shared link geometry. */
export function spareLinks() {
  // A continuous run lying across the nose plate, twelve links, guide horns out.
  const out = [], n = 12, a = 24 * DEG;
  const c = [0, 0.925, 0]; c[2] = 3.118 - (1.185 - c[1]) * Math.tan(a) + 0.022;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * L.trackPitch;
    // link x -> up the plate, link y (ground face) -> into the plate, link z -> across
    const up = [0, Math.cos(a), Math.sin(a)], inw = [0, Math.sin(a), -Math.cos(a)];
    const X = new THREE.Vector3(...up), Y = new THREE.Vector3(...inw), Z = new THREE.Vector3().crossVectors(X, Y);
    const m = new THREE.Matrix4().makeBasis(X, Y, Z);
    const lie = (((i * 37) % 7) - 3) * 0.0012;
    m.setPosition(x, c[1] + lie, c[2] + 0.044 + lie * 0.6);
    out.push(m);
  }
  return out;
}

// ---------------------------------------------------------------------------
//  Geometry cache and baked occlusion
// ---------------------------------------------------------------------------
const cache = [null, null, null];
const PART_ORDER = ['hull', 'feifel', 'driverHatch', 'radioHatch', 'turret', 'bin', 'cupola', 'cupolaLid', 'loaderLid', 'mantlet', 'barrel', 'wheel', 'sprocket', 'idler', 'link'];
export { PART_ORDER };
const LIDS = new Set(['driverHatch', 'radioHatch', 'cupolaLid', 'loaderLid']);

/** A usable guess at occlusion, for when the baked file is missing. */
function analyticAO(parts) {
  for (const [name, { geometry: g, group }] of Object.entries(parts)) {
    const W = g.userData.world, N = g.attributes.normal, X = g.attributes.aAux;
    if (!W) continue;
    for (let i = 0; i < X.count; i++) {
      const x = W[i * 3], y = W[i * 3 + 1], z = W[i * 3 + 2], ny = N.getY(i);
      let ao = 0.92 - 0.10 * Math.max(0, -ny);
      if (group === 'hull' && name === 'hull') {
        const under = (1 - smooth(1.05, 1.30, Math.abs(x))) * (1 - smooth(1.05, 1.25, y)) * smooth(2.95, 2.5, Math.abs(z));
        ao *= 1 - 0.78 * under;
        if (y < skirtY(z) + 0.05 && ny < -0.2) ao *= 0.35;
        if (y > 1.78 && Math.hypot(x, z - L.turretCentreZ) < 1.32) ao *= 0.45;
      }
      X.setY(i, ao);
    }
    X.needsUpdate = true;
  }
}

/**
 * The bake stores one byte per triangle corner in the order the mesher emitted
 * them. Corner order survives small floating-point differences between browsers;
 * the order of merged vertices would not.
 */
export function applyAO(parts, bytes, index, lod, order = PART_ORDER) {
  let used = 0;
  for (const name of order) {
    const e = index[`${lod}/${name}`], p = parts[name];
    if (!e || !p) continue;
    const g = p.geometry;
    if (g.index.count !== e.n) { console.warn(`[tiger] occlusion for ${name} is stale; run npm run bake`); continue; }
    const X = g.attributes.aAux, ix = g.index.array;
    for (let i = 0; i < e.n; i++) X.array[ix[i] * 4 + 1] = bytes[e.at + i];
    // Lids are baked shut, which leaves their undersides black. Nobody sees an
    // underside until the lid is open, and then it stands in daylight.
    if (LIDS.has(name)) {
      const N = g.attributes.normal, full = X.array instanceof Float32Array ? 1 : 255;
      for (let i = 0; i < X.count; i++) if (N.getY(i) < -0.3) X.setY(i, Math.max(X.getY(i), 0.72 * (X.normalized ? 1 : full)));
    }
    X.needsUpdate = true; used++;
  }
  return used;
}

let bake = null;
/** Fetch the baked occlusion once. Resolves whether or not it is there. */
export function loadTigerBake(url = new URL('../../../assets/tiger-ao.bin', import.meta.url)) {
  if (bake) return bake;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') { bake = Promise.resolve(null); return bake; }
  bake = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => {
    if (!buf) return null;
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x4f414754) return null;                     // 'TGAO'
    const n = dv.getUint32(4, true);
    const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
    const bytes = new Uint8Array(buf, 8 + n);
    bake.data = { bytes, index };
    cache.forEach((parts, lod) => { if (parts) applyAO(parts, bytes, index, lod); });
    return bake.data;
  }).catch(() => null);
  return bake;
}

function geometry(lod) {
  if (!cache[lod]) {
    cache[lod] = authorTiger(lod);
    // Parts that move are stored about their pivot; the paint needs to know
    // where they were when the crew sprayed the whole tank.
    for (const p of Object.values(cache[lod])) {
      if (p.count > 1 || !p.pivot.some(Boolean)) continue;
      const n = p.geometry.attributes.position.count, R = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) R.set(p.pivot, k * 3);
      p.geometry.setAttribute('aRest', new THREE.BufferAttribute(R, 3));
    }
    analyticAO(cache[lod]);
    const b = loadTigerBake();
    if (b.data) applyAO(cache[lod], b.data.bytes, b.data.index, lod);
    for (const p of Object.values(cache[lod])) delete p.geometry.userData.world;
  }
  return cache[lod];
}

// ---------------------------------------------------------------------------
//  Decals
// ---------------------------------------------------------------------------

/** A patch of paint conforming to `at(u, v) -> {p, n}`, u to the viewer's right, v up. */
function decalMesh(tex, at, nu, nv, pivot) {
  const P = [], N = [], U = [], U1 = [], A = [], S = [], X = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const { p, n } = at(i / nu, j / nv);
    P.push(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]); N.push(...n);
    U.push(p[2] + (n[0] > 0 ? 2.7 : 9.1), p[1]); U1.push(i / nu, j / nv);
    A.push(1, 1, 1, 1); S.push(0.74, 0, 1, 0); X.push(0, 0.92, 0, grime(p, n) * 0.8);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    I.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  const f = (name, arr, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(arr, k));
  f('position', P, 3); f('normal', N, 3); f('uv', U, 2); f('uv1', U1, 2);
  f('aColor', A, 4); f('aSurf', S, 4); f('aAux', X, 4);
  g.setIndex(I);
  const m = new THREE.Mesh(g, tigerMaterial({ decal: tex }));
  m.renderOrder = 1; m.receiveShadow = true; m.name = 'decal';
  return m;
}

/** The turret number, brushed straight on to the curved wall. */
function turretNumber(text, s) {
  const t = numberTexture(text);
  if (!t) return null;
  const h = 0.385, w = h * t.aspect, cy = 2.230, mid = s * 97 * DEG;
  return decalMesh(t.texture, (u, v) => {
    // Seen from outside, rightward runs toward the tail on the left side.
    const a = mid + (u - 0.5) * (w / L.turretRadius);
    return onWall.exact(a, cy + (v - 0.5) * h, 0.0025);
  }, 16, 2, RING);
}

function hullCross(s) {
  const t = crossTexture();
  if (!t) return null;
  const d = 0.315, z0 = -0.34, y0 = 1.612, x = s * (L.hullHalfWU + 0.002);
  return decalMesh(t.texture, (u, v) => ({
    p: [x, y0 + (v - 0.5) * d, z0 - s * (u - 0.5) * d], n: [s, 0, 0],
  }), 1, 1, [0, 0, 0]);
}

/** A smooth sample of the turret wall at plan angle `a` from +z toward +x. */
onWall.exact = (a, y, proud) => {
  const step = 0.02, l = onWall(a - step, y).p, r = onWall(a + step, y).p;
  // Interpolate the polyline finely enough that digits do not wobble.
  const R = (ang) => { const q = onWall(ang, y).p; return Math.hypot(q[0], q[2] - RING[2]); };
  const rad = (R(a - step) + R(a) * 2 + R(a + step)) / 4;
  const t = V.norm(V.sub(r, l)), n = V.norm([t[2], 0, -t[0]]);
  const out = n[0] * Math.sin(a) + n[2] * Math.cos(a) > 0 ? n : V.mul(n, -1);
  return { p: [Math.sin(a) * rad + out[0] * proud, y, RING[2] + Math.cos(a) * rad + out[2] * proud], n: out };
};

// ---------------------------------------------------------------------------
//  Build
// ---------------------------------------------------------------------------
/** A link that has never been run on: the same shape, none of it polished. */
const spares = new WeakMap();
function spareGeometry(g) {
  if (spares.has(g)) return spares.get(g);
  const o = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, k === 'aColor' || k === 'aSurf' ? a.clone() : a);
  o.setIndex(g.index); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox;
  const C = o.attributes.aColor, S = o.attributes.aSurf;
  for (let i = 0; i < C.count; i++) if (S.getY(i) > 0.82) { C.setXYZ(i, 0.21, 0.19, 0.17); S.setXYZW(i, 0.62, 0.5, 0, 1); }
  spares.set(g, o);
  return o;
}
let shared = null;
const surface = () => (shared || (shared = tigerMaterial()));

/**
 * Build a Tiger.
 * @param {object} [opts]
 * @param {0|1|2} [opts.lod]
 * @param {boolean} [opts.feifel]    Feifel air cleaners fitted (field-removable)
 * @param {string}  [opts.turmNummer]
 * @param {boolean} [opts.aerial]
 */
export function buildTiger(opts = {}) {
  const lod = opts.lod ?? 0;
  const parts = geometry(lod);
  const mat = surface();
  const root = new THREE.Group();
  root.name = 'Tiger1H';

  const mesh = (name, parent, rel = [0, 0, 0]) => {
    const p = parts[name];
    if (!p) return null;
    const m = new THREE.Mesh(p.geometry, mat);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    m.position.set(p.pivot[0] - rel[0], p.pivot[1] - rel[1], p.pivot[2] - rel[2]);
    parent.add(m);
    return m;
  };

  // ---- Hull -----------------------------------------------------------------
  mesh('hull', root);
  if (opts.feifel !== false) mesh('feifel', root);
  const hullHatches = {
    driver_hatch: mesh('driverHatch', root),
    radio_hatch: mesh('radioHatch', root),
  };
  if (opts.aerial !== false) {
    const a = mesh('aerial', root);
    if (a) { a.userData.whip = true; a.castShadow = false; }
  }

  // ---- Turret ---------------------------------------------------------------
  const turret = new THREE.Group(); turret.name = 'turret'; turret.position.set(...RING); root.add(turret);
  mesh('turret', turret, RING); mesh('bin', turret, RING);
  const cupola = new THREE.Group(); cupola.name = 'cupola';
  const cAt = [L.cupolaX, L.turretRoofY, L.cupolaZ];
  cupola.position.set(...V.sub(cAt, RING)); turret.add(cupola);
  mesh('cupola', cupola, cAt); mesh('cupolaGlass', cupola, cAt);
  // The lid swings about a pin set at 45 degrees; a yawed frame puts that pin on X.
  const lp = parts.cupolaLid, lidFrame = new THREE.Group(), cupolaHatch = new THREE.Group();
  lidFrame.position.set(...V.sub(lp.pivot, cAt)); lidFrame.rotation.y = lp.hinge; cupola.add(lidFrame);
  lidFrame.add(cupolaHatch);
  const lid = mesh('cupolaLid', cupolaHatch, lp.pivot); lid.rotation.y = -lp.hinge;
  const loaderHatch = mesh('loaderLid', turret, RING);

  // ---- Gun --------------------------------------------------------------------
  const gun = new THREE.Group(); gun.name = 'gun'; gun.position.set(...V.sub(TRUNNION, RING)); turret.add(gun);
  const mantlet = mesh('mantlet', gun, TRUNNION);
  const barrel = mesh('barrel', gun, TRUNNION);

  // ---- Running gear. Instances live in vehicle space, so the shader can tell how
  //      deep under the sponson each one is. ---------------------------------------
  const inst = (name, n) => {
    const m = new THREE.InstancedMesh(parts[name].geometry, mat, n);
    m.name = name; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const layout = wheelLayout();
  const wheelMesh = inst('wheel', layout.length * 2), sprMesh = inst('sprocket', 2), idlMesh = inst('idler', 2);
  const gear = {}, spinners = [];
  ['left', 'right'].forEach((side, si) => {
    const s = si === 0 ? 1 : -1;
    const g = new THREE.Group(); g.name = `gear_${side}`; root.add(g);
    const spin = (mesh_, index, x, y, z, f, phase) => {
      const o = new THREE.Object3D();
      o.position.set(s * x, y, z);
      o.userData.facing = s * f; o.userData.phase = phase;
      o.rotation.order = 'XYZ';
      g.add(o);
      spinners.push({ o, mesh: mesh_, index });
      return o;
    };
    const wheels = layout.map((w, i) => spin(wheelMesh, si * layout.length + i, w.x, w.y, w.z, w.f, i * 1.7));
    g.userData.wheels = wheels;
    g.userData.sprocket = spin(sprMesh, si, L.trackX, L.sprocketY, L.sprocketZ, 1, 0);
    g.userData.idler = spin(idlMesh, si, L.trackX, L.idlerY, L.idlerZ, 1, 0.4);
    gear[side] = g;
  });
  root.userData.spinners = spinners;
  placeSpinners(root);

  // ---- Track --------------------------------------------------------------------
  const path = trackPath(), tracks = {};
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    const g = new THREE.Group(); g.name = `track_${side}`; root.add(g);
    const links = new THREE.InstancedMesh(parts.link.geometry, mat, L.trackLinks);
    links.name = `links_${side}`; links.castShadow = true; links.receiveShadow = true; links.frustumCulled = false;
    g.add(links);
    g.userData = { links, path, side: s, linkCount: L.trackLinks, pitch: path.length / L.trackLinks, offset: 0 };
    layTrack(g.userData);
    tracks[side] = g;
  }
  if (lod < 2) {
    const sp = spareLinks();
    const m = new THREE.InstancedMesh(spareGeometry(parts.link.geometry), mat, sp.length);
    sp.forEach((x, i) => m.setMatrixAt(i, x));
    m.name = 'spareTrack'; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m);
  }

  // ---- Markings -------------------------------------------------------------------
  const nr = opts.turmNummer ?? '313';
  for (const s of [1, -1]) {
    const n = nr && turretNumber(nr, s); if (n) turret.add(n);
    const c = hullCross(s); if (c) root.add(c);
  }

  Object.assign(root.userData, {
    turret, gun, mantlet, barrel, cupola, cupolaHatch, loaderHatch, hullHatches, gear, tracks, lod, spec: TIGER_1H,
  });
  return root;
}

const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const _qx = new THREE.Quaternion(), X_AXIS = new THREE.Vector3(1, 0, 0);
function placeSpinners(root) {
  const seen = new Set();
  for (const { o, mesh, index } of root.userData.spinners) {
    _q.setFromEuler(_e.set(0, o.userData.facing * Math.PI / 2, 0));
    _qx.setFromAxisAngle(X_AXIS, o.rotation.x + o.userData.phase);
    _m.compose(o.position, _qx.multiply(_q), _s);
    mesh.setMatrixAt(index, _m);
    seen.add(mesh);
  }
  for (const m of seen) m.instanceMatrix.needsUpdate = true;
}

/** Lay every link along the loop. Each link spans its own two pins, as real ones do. */
function layTrack(d) {
  const p = d.pitch;
  for (let i = 0; i < d.linkCount; i++) {
    const a = sampleTrack(d.path, i * p + d.offset), b = sampleTrack(d.path, (i + 1) * p + d.offset);
    const dz = b.z - a.z, dy = b.y - a.y;
    // Link +Z along the run; its ground face (+Y) must face OUT of the loop.
    // The loop runs rearward along the ground, so out is to the left of travel.
    const l = Math.hypot(dz, dy) || 1, tz = dz / l, ty = dy / l;
    // travel t=(tz,ty); outward o = (ty, -tz) in (z,y): on the ground tz=-1 -> o.y=+1? flip below
    const oz = -ty, oy = tz;
    const X = d.side;
    // Basis: x across, y outward, z along. Right-handed: x = y cross z.
    const cx = oy * tz - oz * ty;                          // sign of the across axis
    _m.set(
      cx, 0, 0, X * L.trackX,
      0, oy, ty, (a.y + b.y) / 2,
      0, oz, tz, (a.z + b.z) / 2,
      0, 0, 0, 1);
    d.links.setMatrixAt(i, _m);
  }
  d.links.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------------------
//  Drive it
// ---------------------------------------------------------------------------
const lerpTo = (o, axis, target, k) => { o.rotation[axis] += (target - o.rotation[axis]) * Math.min(1, k); };

export function updateTiger(model, vehicle, dt) {
  const u = model.userData;
  if (!u) return;
  u.turret.rotation.y = vehicle.turretAz || 0;
  u.gun.rotation.x = -(vehicle.gunElev || 0);
  // The tube runs back up to 580 mm in the cradle; the mantlet does not.
  u.barrel.position.z = -(vehicle.recoil || 0) * 0.58;

  const h = vehicle.hatchOpen || {};
  lerpTo(u.cupolaHatch, 'x', h.cupola_hatch ? -100 * DEG : 0, dt * 4);
  lerpTo(u.loaderHatch, 'x', h.loader_hatch ? 95 * DEG : 0, dt * 4);
  // Hull lids lift on pins toward the centre line and stand open over the roof.
  lerpTo(u.hullHatches.driver_hatch, 'z', h.driver_hatch ? 100 * DEG : 0, dt * 3.5);
  lerpTo(u.hullHatches.radio_hatch, 'z', h.radio_hatch ? -100 * DEG : 0, dt * 3.5);

  const dl = vehicle.driveline;
  if (!dl) return;
  const left = dl.trackSpeedL ?? dl.speed ?? 0, right = dl.trackSpeedR ?? dl.speed ?? 0;
  animateTrack(u.tracks.left.userData, left, dt, vehicle.components?.track_l?.destroyed);
  animateTrack(u.tracks.right.userData, right, dt, vehicle.components?.track_r?.destroyed);
  if (Math.abs(left) + Math.abs(right) > 0.005) {
    const rs = L.trackPitch * 20 / (2 * Math.PI);
    for (const [g, v] of [[u.gear.left, left], [u.gear.right, right]]) {
      for (const w of g.userData.wheels) w.rotation.x += v * dt / (L.roadWheelDia / 2);
      g.userData.sprocket.rotation.x += v * dt / rs;
      g.userData.idler.rotation.x += v * dt / (L.idlerDia / 2);
    }
    placeSpinners(model);
  }
}

function animateTrack(d, speed, dt, broken) {
  if (broken) {
    if (d.brokenApplied) return;
    d.brokenApplied = true;
    // Off the sprocket and shed: the ground run stays where it lay, the rest of
    // it lies in a heap behind and beside.
    const m = new THREE.Matrix4(), e = new THREE.Euler();
    for (let i = 0; i < d.linkCount; i++) {
      const s = sampleTrack(d.path, i * d.pitch);
      const r = (k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) - 0.5; };
      const down = s.y > 0.30 ? Math.min(s.y - 0.05, 0.62 + 0.1 * r(1)) : 0;
      _p.set(d.side * (L.trackX + (down ? 0.10 : 0) + r(2) * 0.08), s.y - down, s.z + r(3) * 0.06);
      _q.setFromEuler(e.set(Math.PI + r(4) * 0.35, r(5) * 0.25, r(6) * 0.25));
      m.compose(_p, _q, _s);
      d.links.setMatrixAt(i, m);
    }
    d.links.instanceMatrix.needsUpdate = true;
    return;
  }
  if (d.brokenApplied) { d.brokenApplied = false; layTrack(d); }
  if (Math.abs(speed) < 0.005) return;
  d.offset = (d.offset + speed * dt) % d.path.length;
  layTrack(d);
}

/**
 * Measure a built Tiger against the historical figures. The whip aerial is
 * excluded: nobody quotes a tank's height to the tip of its antenna.
 */
export function measureTiger(THREE_NS, model) {
  model.updateMatrixWorld(true);
  const box = new THREE_NS.Box3(), one = new THREE_NS.Box3();
  const b = new THREE.Box3(), im = new THREE.Matrix4(), v = new THREE_NS.Vector3();
  const grow = (g, matrices) => {
    if (!g.boundingBox) g.computeBoundingBox();
    const p = g.attributes.position;
    for (const m of matrices) {
      // Tight for turned and tilted parts: transform the vertices, not the box.
      for (let i = 0; i < p.count; i += 1) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m));
    }
  };
  void one; void b;
  model.traverse((o) => {
    if (!o.isMesh || o.userData.whip || o.name === 'decal') return;
    if (o.isInstancedMesh) {
      const ms = [];
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); ms.push(new THREE.Matrix4().multiplyMatrices(o.matrixWorld, im)); }
      grow(o.geometry, ms);
    } else grow(o.geometry, [o.matrixWorld]);
  });
  const muzzleZ = box.max.z;
  return {
    widthOverTracks: box.max.x - box.min.x,
    // Hull length is quoted over the exhaust shrouds; the gun adds to the front.
    lengthGunForward: muzzleZ + L.hullHalfL,
    lengthOverAll: box.max.z - box.min.z,
    heightToCupola: box.max.y,
    lowestPoint: box.min.y,
    muzzleZ, rearZ: box.min.z,
    spec: {
      widthOverTracks: TIGER_1H.dims.width,
      lengthGunForward: TIGER_1H.dims.lengthWithGun,
      heightToCupola: TIGER_1H.dims.height,
    },
  };
}
void Mesher; void MAT;
