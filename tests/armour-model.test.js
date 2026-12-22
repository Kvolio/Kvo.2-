// The armour the shells meet and the armour the player sees must be the same
// armour. Rays are fired at both, and the plate has to be where the steel is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TIGER_1H } from '../src/data/tiger1h.js';
import { traceArmour, hitAspect } from '../src/sim/ArmorArray.js';
import { buildTiger } from '../src/render/TigerModel.js';

const still = { spec: TIGER_1H, pos: { x: 0, y: 0, z: 0 }, heading: 0, pitch: 0, roll: 0, turretAz: 0 };
const VIEWS = [['front', 0, -1], ['rear', 0, 1], ['left', -1, 0], ['right', 1, 0]];

test('every armour plate lies on the visible steel', () => {
  const model = buildTiger({ lod: 2, feifel: false });
  model.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  for (const [name, dx, dz] of VIEWS) {
    let hits = 0, near = 0;
    const off = [];
    for (let y = 0.60; y <= 2.85; y += 0.09) for (let a = -2.6; a <= 2.6; a += 0.13) {
      const o = dz ? { x: a, y, z: -dz * 20 } : { x: -dx * 20, y, z: a };
      const hit = traceArmour(still, o, { x: dx, y: 0, z: dz });
      if (!hit) continue;
      // Two places where the plate is deliberately not where the first steel is:
      // the open turret race, closed by the ring; and the tub sides run on past
      // the nose as towing lugs, so end-on they stand in front of it.
      if (y > 1.80 && y < 1.87) continue;
      if (dz && Math.abs(a) > 0.89 && Math.abs(a) < 0.97 && y < 1.25) continue;
      ray.set(new THREE.Vector3(o.x, o.y, o.z), new THREE.Vector3(dx, 0, dz));
      const steel = ray.intersectObject(model, true);
      hits++;
      if (steel.some((s) => Math.abs(s.distance - hit.distance) < 0.09)) near++;
      else off.push(`${hit.plate.id}@${a.toFixed(2)},${y.toFixed(2)}`);
    }
    assert.ok(hits > 100, `${name}: the grid must actually strike the tank`);
    assert.ok(near / hits > 0.92, `${name}: ${near}/${hits} on the steel; off: ${off.map((s) => s.split('@')[0]).sort().join(' ')}`);
  }
});

test('there is no way through the side of the tank without meeting a plate', () => {
  for (const dx of [-1, 1]) for (let y = 0.50; y <= 2.40; y += 0.02) for (let z = -0.6; z <= 0.9; z += 0.1) {
    assert.ok(traceArmour(still, { x: -dx * 20, y, z }, { x: dx, y: 0, z: 0 }), `gap at y ${y.toFixed(2)} z ${z.toFixed(2)}`);
  }
});

test('a hit on the crew\'s left is reported as the left side', () => {
  assert.equal(hitAspect(still, { x: -1, y: 0, z: 0 }), 'left side');   // flying toward -X, so it came from +X
  assert.equal(hitAspect(still, { x: 1, y: 0, z: 0 }), 'right side');
  const hit = traceArmour(still, { x: 20, y: 1.6, z: 0 }, { x: -1, y: 0, z: 0 });
  assert.match(hit.plate.label, /^left/);
});
