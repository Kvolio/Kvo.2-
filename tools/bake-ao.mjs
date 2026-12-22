// ===========================================================================
//  OCCLUSION BAKE
//
//  Casts rays from every vertex of the Tiger against the whole assembled
//  vehicle and stores how much sky each one can see, a byte per triangle corner,
//  in assets/tiger-ao.bin. It is the soft darkness under the turret overhang,
//  behind the exhaust shrouds and round every bolt that makes separate shapes
//  read as one heavy object, and it costs the game nothing at run time.
//
//    npm run bake            (under a minute on four cores; only needed after
//                             changing geometry)
//
//  The game runs without the file: it falls back to an estimate.
// ===========================================================================

import { writeFile, mkdir } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { authorTiger, spareLinks, PART_ORDER } from '../src/render/tiger/index.js';
import { authorInterior, INTERIOR_ORDER, FITTINGS, roundLayout } from '../src/render/tiger/interior.js';
import { wheelLayout, trackPath, sampleTrack } from '../src/render/tiger/gear.js';
import { L } from '../src/data/tiger1h.js';

const RAYS = isMainThread ? +(process.argv[2] || 80) : workerData.rays;

// ---------------------------------------------------------------------------
//  A flat bounding-volume hierarchy over a triangle soup
// ---------------------------------------------------------------------------
class BVH {
  constructor(tris) {                                    // Float32Array, 9 per triangle
    const n = tris.length / 9;
    this.t = tris; this.order = new Uint32Array(n);
    const c = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.order[i] = i;
      for (let k = 0; k < 3; k++) {
        const a = tris[i * 9 + k], b = tris[i * 9 + 3 + k], d = tris[i * 9 + 6 + k];
        lo[i * 3 + k] = Math.min(a, b, d); hi[i * 3 + k] = Math.max(a, b, d); c[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2;
      }
    }
    const nodes = [];
    const build = (s, e) => {
      const id = nodes.length, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], cb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      nodes.push(null);
      for (let i = s; i < e; i++) {
        const o = this.order[i] * 3;
        for (let k = 0; k < 3; k++) {
          b[k] = Math.min(b[k], lo[o + k]); b[k + 3] = Math.max(b[k + 3], hi[o + k]);
          cb[k] = Math.min(cb[k], c[o + k]); cb[k + 3] = Math.max(cb[k + 3], c[o + k]);
        }
      }
      if (e - s <= 6) { nodes[id] = [...b, s, e - s, 0]; return id; }
      const ex = [cb[3] - cb[0], cb[4] - cb[1], cb[5] - cb[2]], ax = ex.indexOf(Math.max(...ex));
      const mid = (s + e) >> 1;
      const seg = this.order.subarray(s, e);
      seg.sort((p, q) => c[p * 3 + ax] - c[q * 3 + ax]);
      build(s, mid);
      const right = build(mid, e);
      nodes[id] = [...b, right, 0, ax];
      return id;
    };
    build(0, n);
    this.n = new Float32Array(nodes.length * 9);
    nodes.forEach((d, i) => this.n.set(d, i * 9));
    this.stack = new Int32Array(128);
  }

  /** Nearest hit. Returns distance (negative if a back face), or Infinity. */
  cast(ox, oy, oz, dx, dy, dz, tmax) {
    const N = this.n, T = this.t, O = this.order, st = this.stack;
    const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
    let best = tmax, back = false, hit = false, sp = 0, id = 0;
    for (;;) {
      const o = id * 9;
      let a = (N[o] - ox) * ix, b = (N[o + 3] - ox) * ix, t0 = Math.min(a, b), t1 = Math.max(a, b);
      a = (N[o + 1] - oy) * iy; b = (N[o + 4] - oy) * iy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      a = (N[o + 2] - oz) * iz; b = (N[o + 5] - oz) * iz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      if (t1 >= Math.max(t0, 0) && t0 < best) {
        const cnt = N[o + 7];
        if (cnt === 0) { st[sp++] = N[o + 6]; id += 1; continue; }
        for (let i = N[o + 6], e = i + cnt; i < e; i++) {
          const k = O[i] * 9;
          const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2];
          const e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (det > -1e-12 && det < 1e-12) continue;
          const inv = 1 / det, tx = ox - T[k], ty = oy - T[k + 1], tz = oz - T[k + 2];
          const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (t > 0 && t < best) { best = t; back = det < 0; hit = true; }
        }
      }
      if (!sp) break;
      id = st[--sp];
    }
    return hit ? (back ? -best : best) : Infinity;
  }
}

// ---------------------------------------------------------------------------
const soup = (list) => {                                  // [geometry, matrix][] -> Float32Array
  let n = 0; for (const [g] of list) n += g.index.count * 3;
  const out = new Float32Array(n), v = new THREE.Vector3(); let k = 0;
  for (const [g, m] of list) {
    const p = g.attributes.position, ix = g.index.array;
    for (let i = 0; i < ix.length; i++) { v.fromBufferAttribute(p, ix[i]).applyMatrix4(m); out[k++] = v.x; out[k++] = v.y; out[k++] = v.z; }
  }
  return out;
};
const T = (p) => new THREE.Matrix4().makeTranslation(...p);

// Cosine-weighted directions about +Z, stratified.
const DIRS = Array.from({ length: RAYS }, (_, i) => {
  const u = (i + 0.5) / RAYS, a = i * 2.399963, r = Math.sqrt(u);
  return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)];
});

/** Cast for vertices from..to of one part. `ao` is -1 where the vertex is buried. */
function castRange(g, matrix, bvh, reach, ground, from, to) {
  const P = g.attributes.position, N = g.attributes.normal;
  const ao = new Float32Array(to - from);
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = from; i < to; i++) {
    p.fromBufferAttribute(P, i).applyMatrix4(matrix); nn.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
    const { x: a, y: b, z: c } = nn;
    // Branchless orthonormal basis.
    const s = c >= 0 ? 1 : -1, k = -1 / (s + c), l = a * b * k;
    const ux = 1 + s * a * a * k, uy = s * l, uz = -s * a, vx = l, vy = s + b * b * k, vz = -b;
    const ox = p.x + a * 0.0015, oy = p.y + b * 0.0015, oz = p.z + c * 0.0015;
    let sum = 0, inside = 0;
    for (const [d0, d1, d2] of DIRS) {
      const dx = ux * d0 + vx * d1 + a * d2, dy = uy * d0 + vy * d1 + b * d2, dz = uz * d0 + vz * d1 + c * d2;
      const t = bvh.cast(ox, oy, oz, dx || 1e-9, dy || 1e-9, dz || 1e-9, reach);
      if (t === Infinity) {
        // The ground is lit, but not as brightly as the sky, and least of all
        // close under the hull.
        sum += ground && dy < 0 ? 0.80 : 1;
      } else if (t < 0) { if (t > -0.06) inside++; else sum += 0; }
      else { const f = t / reach; sum += f * f * 0.85; }
    }
    ao[i - from] = inside > RAYS * 0.35 ? -1 : sum / (RAYS - inside);
  }
  return ao;
}

function heal(g, ao) {
  const n = ao.length, bad = Uint8Array.from(ao, (v) => (v < 0 ? 1 : 0));
  // Vertices buried in a neighbouring part saw nothing useful. Give them the
  // value of the nearest vertices that did, or they smear black across a plate.
  const ix = g.index.array;
  for (let pass = 0; pass < 12; pass++) {
    const acc = new Float32Array(n), w = new Float32Array(n); let left = 0;
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) {
      const q = ix[i + k], r = ix[i + (k + 1) % 3];
      if (bad[q] && !bad[r]) { acc[q] += ao[r]; w[q]++; } if (bad[r] && !bad[q]) { acc[r] += ao[q]; w[r]++; }
    }
    for (let i = 0; i < n; i++) if (bad[i]) { if (w[i]) { ao[i] = acc[i] / w[i]; bad[i] = 0; } else left++; }
    if (!left) break;
  }
  for (let i = 0; i < n; i++) if (bad[i]) ao[i] = 0.35;
  // Eighty rays leave a grain that shows as creases on flat plate. Average each
  // vertex with the neighbours that share its facing.
  const N = g.attributes.normal, P = g.attributes.position;
  for (let pass = 0; pass < 2; pass++) {
    const acc = Float32Array.from(ao), w = new Float32Array(n).fill(1);
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) {
      const q = ix[i + k], r = ix[i + (k + 1) % 3];
      if (N.getX(q) * N.getX(r) + N.getY(q) * N.getY(r) + N.getZ(q) * N.getZ(r) < 0.96) continue;
      const d = Math.hypot(P.getX(q) - P.getX(r), P.getY(q) - P.getY(r), P.getZ(q) - P.getZ(r)), k2 = 0.5 / (1 + d * 25);
      acc[q] += ao[r] * k2; w[q] += k2; acc[r] += ao[q] * k2; w[r] += k2;
    }
    for (let i = 0; i < n; i++) ao[i] = acc[i] / w[i];
  }
  return ao;
}

/** Everything a job needs, rebuilt identically in each worker. */
const scenes = [];
function scene(lod) {
  if (scenes[lod]) return scenes[lod];
  const parts = authorTiger(lod);
  const placed = (name) => [parts[name].geometry, T(parts[name].pivot)];
  const wheels = [], track = [];
  for (const s of [1, -1]) {
    const face = (f) => new THREE.Matrix4().makeRotationY(s * f * Math.PI / 2);
    for (const w of wheelLayout()) wheels.push([parts.wheel.geometry, T([s * w.x, w.y, w.z]).multiply(face(w.f))]);
    wheels.push([parts.sprocket.geometry, T([s * L.trackX, L.sprocketY, L.sprocketZ]).multiply(face(1))]);
    wheels.push([parts.idler.geometry, T([s * L.trackX, L.idlerY, L.idlerZ]).multiply(face(1))]);
    // The track as a ribbon is enough to occlude with.
    const path = trackPath(), rib = [], n = 192, h = L.trackWidth / 2;
    for (let i = 0; i < n; i++) {
      const a = sampleTrack(path, i / n * path.length), b = sampleTrack(path, (i + 1) / n * path.length), x0 = s * L.trackX - h, x1 = s * L.trackX + h;
      rib.push(x0, a.y, a.z, x1, a.y, a.z, x1, b.y, b.z, x0, a.y, a.z, x1, b.y, b.z, x0, b.y, b.z);
    }
    track.push(new Float32Array(rib));
  }
  const spares = lod < 2 ? spareLinks().map((m) => [parts.link.geometry, m]) : [];
  const join = (...a) => { const n = a.reduce((q, x) => q + x.length, 0), o = new Float32Array(n); let k = 0; for (const x of a) { o.set(x, k); k += x.length; } return o; };
  const hullSet = soup([placed('hull'), placed('driverHatch'), placed('radioHatch'), ...wheels, ...spares]);
  const turretSet = soup(['turret', 'bin', 'cupola', 'cupolaLid', 'loaderLid', 'mantlet', 'barrel'].map(placed));
  const feifel = soup([placed('feifel')]);
  // The ribbon has no inside, so its "back faces" must not read as buried.
  const both = (r) => { const o = new Float32Array(r.length * 2); o.set(r); for (let i = 0; i < r.length; i += 9) { o.set(r.subarray(i, i + 3), r.length + i); o.set(r.subarray(i + 6, i + 9), r.length + i + 3); o.set(r.subarray(i + 3, i + 6), r.length + i + 6); } return o; };
  const all = new BVH(join(hullSet, turretSet, feifel, ...track.map(both)));

  // Indoors nothing sees the sky: a short reach, so corners darken and open
  // walls do not. The moving pieces only shade themselves.
  const inside = lod < 2 ? authorInterior(lod) : {};
  let room = null;
  if (lod < 2) {
    const list = ['iTurret', 'iCupola', 'iGun', 'iBreech', 'iHull', 'iSeat'].map((k) => [inside[k].geometry, T(inside[k].pivot)]);
    for (const at of Object.values(roundLayout())) for (const p of at) list.push([inside.iRound.geometry, T(p)]);
    for (const k of ['iElev', 'iTrav']) list.push([inside[k].geometry, T(FITTINGS[k].at)]);
    room = new BVH(soup(list));
  }

  const self = {};
  const setup = (name) => {
    const p = parts[name] || inside[name], g = p.geometry;
    if (inside[name] && p.group !== 'free') return { g, m: T(p.pivot), bvh: room, reach: 0.55, ground: false };
    // Instanced parts: only what the part does to itself. The shader adds the rest.
    if (['wheel', 'sprocket', 'idler', 'link', 'free'].includes(p.group)) {
      const I = new THREE.Matrix4();
      return { g, m: I, bvh: self[name] || (self[name] = new BVH(soup([[g, I]]))), reach: 0.30, ground: false };
    }
    return { g, m: T(p.pivot), bvh: all, reach: 1.25, ground: true };
  };
  return (scenes[lod] = { parts, setup });
}

if (!isMainThread) {
  parentPort.on('message', ({ id, lod, name, from, to }) => {
    const s = scene(lod).setup(name);
    const ao = castRange(s.g, s.m, s.bvh, s.reach, s.ground, from, to);
    parentPort.postMessage({ id, ao }, [ao.buffer]);
  });
} else {
  const t0 = Date.now(), CHUNK = 3000, jobs = [], results = {};
  const geos = [0, 1, 2].map((lod) => ({ ...authorTiger(lod), ...(lod < 2 ? authorInterior(lod) : {}) }));
  const names = (lod) => (lod < 2 ? [...PART_ORDER, ...INTERIOR_ORDER] : PART_ORDER);
  geos.forEach((parts, lod) => names(lod).forEach((name) => {
    const n = parts[name].geometry.attributes.position.count;
    results[`${lod}/${name}`] = new Float32Array(n);
    for (let from = 0; from < n; from += CHUNK) jobs.push({ id: jobs.length, lod, name, from, to: Math.min(n, from + CHUNK) });
  }));
  const threads = Math.max(1, availableParallelism());
  let next = 0, done = 0;
  await new Promise((resolve, reject) => {
    for (let i = 0; i < threads; i++) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { rays: RAYS } });
      const feed = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.postMessage && w.unref(); };
      w.on('error', reject);
      w.on('message', ({ id, ao }) => {
        const j = jobs[id]; results[`${j.lod}/${j.name}`].set(ao, j.from);
        if (++done === jobs.length) resolve(); else feed();
      });
      feed();
    }
  });
  const chunks = [], index = {}; let at = 0;
  geos.forEach((parts, lod) => names(lod).forEach((name) => {
    const g = parts[name].geometry, ao = heal(g, results[`${lod}/${name}`]);
    const ix = g.index.array, out = new Uint8Array(ix.length);
    for (let i = 0; i < ix.length; i++) out[i] = Math.round(Math.max(0, Math.min(1, ao[ix[i]])) * 255);
    index[`${lod}/${name}`] = { at, n: ix.length }; at += ix.length; chunks.push(out);
    if (lod === 0) console.log(`  ${name.padEnd(12)} ${String(ao.length).padStart(7)} verts  mean ${(ao.reduce((a, b) => a + b, 0) / ao.length).toFixed(2)}`);
  }));
  let json = JSON.stringify(index); while ((8 + json.length) % 4) json += ' ';
  const head = Buffer.alloc(8); head.writeUInt32LE(0x4f414754, 0); head.writeUInt32LE(json.length, 4);
  await mkdir(new URL('../assets/', import.meta.url), { recursive: true });
  const buf = Buffer.concat([head, Buffer.from(json), ...chunks]);
  await writeFile(new URL('../assets/tiger-ao.bin', import.meta.url), buf);
  console.log(`assets/tiger-ao.bin  ${(buf.length / 1024).toFixed(0)} KB  ${threads} threads  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  process.exit(0);
}
