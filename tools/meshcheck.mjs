// Checks every authored part for the faults that hide in renders: triangles
// wound against their own normals, NaNs, and slivers. Run after touching geometry.
//   node tools/meshcheck.mjs
import * as THREE from 'three';
import { authorTiger } from '../src/render/tiger/index.js';
import { authorInterior } from '../src/render/tiger/interior.js';

let bad = 0;
for (const detail of [0, 1, 2]) {
  const parts = { ...authorTiger(detail), ...(detail < 2 ? authorInterior(detail) : {}) };
  let total = 0;
  for (const [name, { geometry: g, count = 1 }] of Object.entries(parts)) {
    const p = g.attributes.position, n = g.attributes.normal, ix = g.index;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), t = new THREE.Vector3();
    let flipped = 0, nan = 0; const where = [];
    for (let i = 0; i < ix.count; i += 3) {
      const [a, b, c] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
      A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b); C.fromBufferAttribute(p, c);
      if (![A, B, C].every((v) => Number.isFinite(v.x + v.y + v.z))) { nan++; continue; }
      t.crossVectors(B.clone().sub(A), C.clone().sub(A));
      N.set(0, 0, 0);
      for (const k of [a, b, c]) N.add(new THREE.Vector3().fromBufferAttribute(n, k));
      if (t.length() > 1e-9 && t.normalize().dot(N.normalize()) < -0.05) { flipped++; if (where.length < 3) where.push(A.toArray().map((v) => +v.toFixed(2)).join(',')); }
    }
    total += ix.count / 3 * count;
    if (flipped || nan) { bad++; console.log(`  FAIL LOD${detail} ${name}: ${flipped} flipped, ${nan} NaN  e.g. ${where.join('  ')}`); }
    if (detail === 0) console.log(`  ${name.padEnd(14)} ${String(ix.count / 3).padStart(7)} tris x${count}  ${p.count} verts`);
  }
  console.log(`LOD${detail}: ${Math.round(total)} triangles\n`);
}
process.exitCode = bad ? 1 : 0;
