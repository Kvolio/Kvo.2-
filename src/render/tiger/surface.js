// ===========================================================================
//  SURFACE
//
//  One material covers the whole vehicle. What a point is made of, how close it
//  is to an edge, how much sky it can see, whether it was under the green when
//  the crew sprayed it and how much of the Belgorod road has settled on it all
//  arrive as vertex data from the mesher; this turns them into paint.
//
//  The order is the order it happened in: yellow from the factory, green over it
//  from a compressor in a field, the sun, chips and scuffs where boots and
//  branches go, rain carrying dirt down the plates, dust on everything that faces
//  up, mud on everything below the mudguards.
//
//  Two small tiling textures supply the detail. They hold data, not pictures:
//    grime    R broad mottle   G fine grain   B chip islands   A vertical runs
//    normals  RG rolled plate  BA sand-cast steel
// ===========================================================================

import * as THREE from 'three';

// ---------------------------------------------------------------------------
//  Fast tiling value noise on typed arrays
// ---------------------------------------------------------------------------
function octave(out, S, px, py, seed, amp) {
  const lat = new Float32Array(px * py);
  let h = seed | 0;
  for (let i = 0; i < lat.length; i++) {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0;
    let t = Math.imul(h ^ (h >>> 12), 0x297a2d39); t ^= t >>> 15;
    lat[i] = (t >>> 0) / 4294967295;
  }
  const X0 = new Int32Array(S), X1 = new Int32Array(S), FX = new Float32Array(S);
  for (let x = 0; x < S; x++) {
    const u = x / S * px, i = Math.floor(u), f = u - i;
    X0[x] = i % px; X1[x] = (i + 1) % px; FX[x] = f * f * (3 - 2 * f);
  }
  for (let y = 0; y < S; y++) {
    const v = y / S * py, j = Math.floor(v), g = v - j, fy = g * g * (3 - 2 * g);
    const r0 = (j % py) * px, r1 = ((j + 1) % py) * px, o = y * S;
    for (let x = 0; x < S; x++) {
      const f = FX[x], a = lat[r0 + X0[x]], b = lat[r0 + X1[x]], c = lat[r1 + X0[x]], d = lat[r1 + X1[x]];
      const top = a + (b - a) * f;
      out[o + x] += amp * (top + (c + (d - c) * f - top) * fy);
    }
  }
}
function fbm(S, px, py, oct, seed, gain = 0.5) {
  const out = new Float32Array(S * S); let amp = 1, sum = 0;
  for (let i = 0; i < oct; i++) {
    if (px << i > S / 2) break;
    octave(out, S, px << i, py << i, seed + i * 7919, amp); sum += amp; amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
/** Stretch to fill 0..1, so thresholds in the shader mean what they say. */
function level(a, lo = 0.02, hi = 0.98) {
  const s = Float32Array.from({ length: 4096 }, (_, i) => a[(i * 7919) % a.length]).sort();
  const p = s[Math.floor(lo * 4095)], q = s[Math.floor(hi * 4095)], k = 1 / (q - p);
  for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(1, (a[i] - p) * k));
  return a;
}

function dataTexture(S, channels) {
  const d = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++) { const a = channels[c]; for (let i = 0; i < a.length; i++) d[i * 4 + c] = a[i] * 255 + 0.5; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function slopes(h, S, k) {
  const X = new Float32Array(S * S), Y = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const yu = ((y + 1) % S) * S, yd = ((y + S - 1) % S) * S, o = y * S;
    for (let x = 0; x < S; x++) {
      const dx = (h[o + (x + 1) % S] - h[o + (x + S - 1) % S]) * k;
      const dy = (h[yu + x] - h[yd + x]) * k;
      X[o + x] = Math.max(0, Math.min(1, 0.5 - dx * 0.5)); Y[o + x] = Math.max(0, Math.min(1, 0.5 - dy * 0.5));
    }
  }
  return [X, Y];
}

let _tex = null;
/** The two detail textures. Takes a few hundred milliseconds; cached. */
export function surfaceTextures(size = 512) {
  if (_tex && _tex.size === size) return _tex;
  const S = size, N = S * S;
  const mottle = level(fbm(S, 3, 3, 6, 11));
  const grain = level(fbm(S, 40, 40, 4, 23, 0.62));
  // Chip islands: two noises multiplied, so chips come in clusters with hard edges.
  const c1 = level(fbm(S, 14, 14, 5, 37, 0.58)), c2 = level(fbm(S, 5, 5, 3, 41));
  const chips = new Float32Array(N); for (let i = 0; i < N; i++) chips[i] = c1[i] * 0.72 + c2[i] * 0.28;
  const runs = level(fbm(S, 26, 2, 5, 53, 0.6));
  const grime = dataTexture(S, [mottle, grain, level(chips), runs]);

  // Rolled plate under thin paint: long shallow waviness, roller scale, brush drag.
  const r1 = fbm(S, 6, 5, 4, 71), r2 = fbm(S, 64, 64, 3, 73, 0.6), r3 = fbm(S, 90, 10, 2, 79);
  const plate = new Float32Array(N); for (let i = 0; i < N; i++) plate[i] = r1[i] * 1.0 + r2[i] * 0.30 + r3[i] * 0.10;
  // Sand casting: coarse, lumpy, pitted.
  const s1 = fbm(S, 11, 11, 4, 83, 0.55), s2 = fbm(S, 46, 46, 3, 89, 0.7);
  const cast = new Float32Array(N); for (let i = 0; i < N; i++) { const p = s2[i]; cast[i] = s1[i] * 1.5 + p * 0.75 - Math.max(0, 0.36 - p) * 1.6; }
  const [px, py] = slopes(plate, S, S / 512 * 3.0), [cx, cy] = slopes(cast, S, S / 512 * 3.4);
  const normals = dataTexture(S, [px, py, cx, cy]);
  _tex = { size, grime, normals };
  return _tex;
}

// ---------------------------------------------------------------------------
//  Shader
// ---------------------------------------------------------------------------
const VERT_HEAD = /* glsl */`
attribute vec4 aColor; attribute vec4 aSurf; attribute vec4 aAux;
varying vec4 vSurf; varying vec4 vAux; varying vec3 vBase; varying vec2 vUvM; varying float vUpN; varying float vGear;
#ifdef TIGER_DECAL
attribute vec2 uv1; varying vec2 vUvD;
#endif
`;
const VERT_BODY = /* glsl */`
vSurf = aSurf; vAux = aAux; vBase = aColor.rgb * aColor.rgb; vUvM = uv;
#ifdef TIGER_DECAL
vUvD = uv1;
#endif
vGear = 1.0;
#ifdef USE_INSTANCING
{
  // Wheels and links sit under the sponsons among each other. What sky each one
  // sees depends on where in the running gear it is, so work that out here.
  vec3 q = (instanceMatrix * vec4(position, 1.0)).xyz;
  vec3 nn = normalize(mat3(instanceMatrix) * normal);
  vUpN = nn.y;
  float inb = smoothstep(1.02, 1.78, abs(q.x) + max(0.0, nn.x * sign(q.x)) * 0.10);
  float roofed = smoothstep(-2.85, -2.35, q.z) * (1.0 - smoothstep(2.30, 3.02, q.z));
  float low = 1.0 - smoothstep(0.30, 1.06, q.y);
  float open = mix(0.16, 1.0, inb);
  vGear = mix(1.0, open * mix(0.42, 1.0, low), roofed * 0.92 + 0.08 * (1.0 - inb));
  // Offset the texture per instance, or 192 links wear identically.
  vUvM += vec2(instanceMatrix[3].z * 3.71 + instanceMatrix[3].x, instanceMatrix[3].y * 2.93);
}
#else
vUpN = normalize(normal).y;
#endif
`;
const FRAG_HEAD = /* glsl */`
uniform sampler2D uGrime; uniform sampler2D uNormals;
uniform vec3 uYellow; uniform vec3 uGreen; uniform vec3 uDust; uniform vec3 uMud; uniform float uDirt; uniform float uCamo;
varying vec4 vSurf; varying vec4 vAux; varying vec3 vBase; varying vec2 vUvM; varying float vUpN; varying float vGear;
#ifdef TIGER_DECAL
uniform sampler2D uDecal; varying vec2 vUvD;
#endif
float tRough, tMetal, tAO, tCast, tChip;
`;
const FRAG_COLOR = /* glsl */`
{
  vec4 gA = texture2D(uGrime, vUvM * 0.31);
  vec4 gB = texture2D(uGrime, vUvM * 1.63 + 0.37);
  vec4 gC = texture2D(uGrime, vUvM * 5.90 + 0.11);
  float run  = texture2D(uGrime, vec2(vUvM.x * 0.74, vUvM.y * 0.21)).a;
  float run2 = texture2D(uGrime, vec2(vUvM.x * 2.30 + 0.4, vUvM.y * 0.52)).a;
  float paint = vSurf.z, edge = vAux.x, grime = vAux.w;
  tCast = vSurf.w; tMetal = vSurf.y; tRough = vSurf.x;
  tAO = vAux.y * vGear;
  float upright = 1.0 - abs(vUpN);

  // ---- Paint ----------------------------------------------------------------
  float spray = vAux.z + (gA.r - 0.5) * 0.30 + (gB.r - 0.5) * 0.14 + (gC.g - 0.5) * 0.10;
  float green = smoothstep(0.44, 0.60, spray) * uCamo;
  vec3 yel = uYellow * mix(vec3(0.84, 0.82, 0.78), vec3(1.15, 1.15, 1.16), gA.r);
  yel = mix(yel, yel * vec3(1.05, 0.99, 0.88), gB.r * 0.6);
  vec3 grn = uGreen * (0.80 + 0.44 * gB.r);
  // Overspray never fully covers: the yellow grins through at the margins.
  vec3 coat = mix(yel, mix(grn, yel, 0.16 + 0.12 * gC.g), green);
  coat *= 0.95 + 0.10 * gC.g;
  coat *= 1.0 + 0.10 * max(vUpN, 0.0);                       // sun-bleached on top
  vec3 col = mix(vBase * (0.80 + 0.40 * gB.r), vBase * coat, paint);
  #ifdef TIGER_DECAL
  {
    vec4 dc = texture2D(uDecal, vUvD);
    col = dc.rgb * (0.86 + 0.20 * gB.r);
    diffuseColor.a = dc.a * (1.0 - smoothstep(0.80, 0.93, gB.b * 0.72 + gC.g * 0.30));
    paint = 1.0;
  }
  #endif
  tRough = mix(tRough, tRough + (gB.g - 0.5) * 0.24 - green * 0.04, 0.8);

  // Rust on whatever was never painted.
  float bare = (1.0 - paint) * step(0.2, vSurf.y);
  float rust = bare * smoothstep(0.42, 0.80, gB.b * 0.6 + gA.r * 0.5) * (1.0 - smoothstep(0.55, 0.75, vSurf.y));
  col = mix(col, vec3(0.155, 0.066, 0.030) * (0.7 + 0.7 * gC.g), rust * 0.72);
  tMetal *= 1.0 - rust * 0.8; tRough = mix(tRough, 0.92, rust);

  // ---- Wear -------------------------------------------------------------------
  // Edges first: the paint goes where things touch it. A few chips land in the
  // open too, in clusters.
  float bite = edge * (0.30 + 0.46 * gA.r) + (gC.b - 0.5) * 0.62 + (gB.b - 0.5) * 0.46;
  float chip = paint * smoothstep(0.50, 0.58, bite);
  float open = paint * smoothstep(0.90, 0.94, gC.b * 0.62 + gA.b * 0.40);
  chip = max(chip, open * 0.7);
  float core = paint * smoothstep(0.66, 0.76, bite);
  col = mix(col, vec3(0.115, 0.052, 0.034), chip * 0.80);      // red-oxide primer
  col = mix(col, vec3(0.085, 0.078, 0.072), core);             // and steel under that
  tMetal = mix(tMetal, 0.65, core * 0.8); tRough = mix(tRough, 0.50, core * 0.7);
  tChip = chip;
  // Rubbed smooth rather than chipped, just inside the edge.
  tRough -= paint * edge * (1.0 - chip) * 0.14 * gA.r;

  // ---- Weather ------------------------------------------------------------------
  float wall = smoothstep(0.35, 0.95, upright);
  float dirtRun = wall * smoothstep(0.55, 0.92, run) * (0.40 + 0.60 * run2);
  col *= 1.0 - dirtRun * 0.34 * uDirt;
  float paleRun = wall * smoothstep(0.66, 0.97, run2) * smoothstep(0.35, 0.75, gA.r);
  // Oil and handling: broad, dark, slightly glossy.
  float greasy = smoothstep(0.62, 0.95, gA.b) * (1.0 - wall * 0.5) * 0.30;
  col *= 1.0 - greasy * 0.40; tRough -= greasy * 0.22;

  float settle = max(vUpN, 0.0) * 0.30 + (1.0 - vAux.y) * 0.50 + grime * 0.92 + paleRun * 0.10;
  float dust = clamp(settle * (0.45 + 0.95 * gA.r) + (gC.g - 0.5) * 0.22 * settle, 0.0, 1.0) * uDirt;
  dust *= 1.0 - core * 0.6;
  vec3 earth = mix(uDust, uMud, smoothstep(0.55, 1.0, grime) * smoothstep(0.30, 0.75, gB.r));
  earth *= 0.86 + 0.28 * gC.g;
  col = mix(col, earth, min(dust, 0.90) * 0.86);
  tRough = mix(tRough, 0.97, dust * 0.9);
  tMetal *= 1.0 - dust * 0.92;

  // Splashes of mud thrown up off the track.
  float splat = smoothstep(0.30, 0.90, grime) * smoothstep(0.60, 0.70, gC.b * 0.55 + gB.b * 0.50);
  col = mix(col, uMud * (0.75 + 0.5 * gC.g), splat * 0.80 * uDirt);
  tRough = mix(tRough, 0.98, splat); tMetal *= 1.0 - splat;

  // Dirt lies in corners whatever the light is doing.
  col *= mix(0.62, 1.0, smoothstep(0.0, 0.85, tAO));
  diffuseColor.rgb = col;
  tRough = clamp(tRough, 0.16, 1.0);
}
`;
const FRAG_NORMAL = /* glsl */`
{
  vec4 t1 = texture2D(uNormals, vUvM * 1.05);
  vec4 t2 = texture2D(uNormals, vUvM * 2.70 + 0.23);
  vec2 rolled = (t1.rg - 0.5) * 0.50 + (t2.rg - 0.5) * 0.30;
  vec2 sand = (t1.ba - 0.5) * 0.85 + (t2.ba - 0.5) * 1.05;
  vec2 d = mix(rolled, sand, tCast) * uBump;
  // Paint has a thickness: chips have a lip.
  float e = tChip; d += vec2(dFdx(e), dFdy(e)) * 0.0;
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vUvM), st1 = dFdy(vUvM);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : faceDirection * inversesqrt(det);
  normal = normalize(T * (d.x * sc) + B * (d.y * sc) + normal);
}
`;

const col = (h) => new THREE.Color(h);

/**
 * @param {object} [o]
 * @param {THREE.Texture} [o.decal]
 * @param {number} [o.size]  detail texture size
 */
export function tigerMaterial({ decal = null, size = 512, camo = 1 } = {}) {
  const headless = typeof document === 'undefined';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  m.name = decal ? 'tiger-decal' : 'tiger-surface';
  m.envMapIntensity = 0.62;
  if (decal) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  if (headless) return m;
  const T = surfaceTextures(size);
  m.userData.uniforms = {
    uGrime: { value: T.grime }, uNormals: { value: T.normals },
    uYellow: { value: col(0xa8935f) }, uGreen: { value: col(0x59603c) },
    uDust: { value: col(0xa39073) }, uMud: { value: col(0x5b4a36) },
    uDirt: { value: 1 }, uBump: { value: 1 }, uCamo: { value: camo }, uDecal: { value: decal },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.uniforms);
    if (decal) { s.vertexShader = `#define TIGER_DECAL\n${s.vertexShader}`; s.fragmentShader = `#define TIGER_DECAL\n${s.fragmentShader}`; }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}\nuniform float uBump;`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(tMetal, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= tAO;
        reflectedLight.indirectSpecular *= tAO * mix(1.0, 0.55, roughnessFactor);
        reflectedLight.directDiffuse *= mix(0.72, 1.0, smoothstep(0.0, 0.55, tAO));
        reflectedLight.directSpecular *= smoothstep(0.0, 0.45, tAO);`);
  };
  m.customProgramCacheKey = () => (decal ? 'tiger-decal-1' : 'tiger-surface-1');
  return m;
}
