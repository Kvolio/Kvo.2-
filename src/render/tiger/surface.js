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
  const s1 = fbm(S, 14, 14, 4, 83, 0.5), s2 = fbm(S, 70, 70, 3, 89, 0.62);
  const cast = new Float32Array(N); for (let i = 0; i < N; i++) { const p = s2[i]; cast[i] = s1[i] * 1.25 + p * 0.42 - Math.max(0, 0.34 - p) * 1.1; }
  const [px, py] = slopes(plate, S, S / 512 * 3.0), [cx, cy] = slopes(cast, S, S / 512 * 3.4);
  const normals = dataTexture(S, [px, py, cx, cy]);
  _tex = { size, grime, normals };
  return _tex;
}

// ---------------------------------------------------------------------------
//  Shader
// ---------------------------------------------------------------------------
const VERT_HEAD = /* glsl */`
attribute vec4 aColor; attribute vec4 aSurf; attribute vec4 aAux; attribute vec3 aRest;
varying vec3 vRest;
varying vec4 vSurf; varying vec4 vAux; varying vec3 vBase; varying vec2 vUvM; varying float vUpN; varying float vGear;
#ifdef TIGER_DECAL
attribute vec2 uv1; varying vec2 vUvD;
#endif
`;
const VERT_BODY = /* glsl */`
vRest = position + aRest; vSurf = aSurf; vAux = aAux; vBase = aColor.rgb * aColor.rgb; vUvM = uv;
#ifdef TIGER_DECAL
vUvD = uv1;
#endif
vGear = 1.0;
#if defined(USE_INSTANCING) && !defined(TIGER_INSIDE)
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
  // By number, not by place: a link that moves must carry its own scars with it.
  float id = float(gl_InstanceID);
  vUvM += vec2(fract(id * 0.6180) * 7.0, fract(id * 0.7549) * 5.0);
  vBase *= 0.84 + 0.32 * fract(id * 0.5698);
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
varying vec3 vRest;
float tRough, tMetal, tAO, tCast, tChip;
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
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
  // A man with a spray gun walking round the tank: loose diagonal clouds, soft
  // at the edges, that take no notice of where one plate stops and another starts.
  float spray = 0.0;
  if (vAux.z > 0.5) {
    vec3 q = vRest + 40.0;
    float w = vnoise(q * 0.9) - 0.5;
    float a = vnoise(vec3(q.x * 1.35 + w * 1.8, q.y * 1.55 - q.z * 0.70, q.z * 1.75 + q.y * 0.55 + w * 1.6));
    // The gun held close leaves a tight edge, held away a cloudy one.
    spray = 0.475 + ((a - 0.5) * 1.9 + (vnoise(q * 4.7) - 0.5) * 0.26) * mix(0.75, 1.5, vnoise(q * 2.3 + 9.0));
  }
  spray += (gB.r - 0.5) * 0.05 + (gC.g - 0.5) * 0.045;
  float green = smoothstep(0.38, 0.70, spray) * step(0.5, vAux.z) * uCamo;
  vec3 yel = uYellow * mix(vec3(0.84, 0.82, 0.78), vec3(1.15, 1.15, 1.16), gA.r);
  yel = mix(yel, yel * vec3(1.05, 0.99, 0.88), gB.r * 0.6);
  vec3 grn = uGreen * (0.80 + 0.30 * gB.r + 0.22 * vnoise(vRest * 3.4 + 17.0));
  // Overspray never fully covers: the yellow grins through at the margins.
  vec3 coat = mix(yel, mix(grn, yel, 0.16 + 0.12 * gC.g), green);
  coat *= 0.95 + 0.10 * gC.g;
  coat *= 0.93 + 0.14 * vnoise(vRest * 1.15 + 71.0);           // no two plates weathered alike
  // Long scrapes: branches, rubble, other tanks.
  float scrape = smoothstep(0.86, 0.97, texture2D(uGrime, vec2(vUvM.x * 0.42 + vUvM.y * 0.05, vUvM.y * 6.5)).b) * smoothstep(0.55, 0.80, gA.b);
  coat = mix(coat, coat * 0.70, scrape * 0.30 * gC.g);
  coat *= 1.0 + 0.10 * max(vUpN, 0.0);                       // sun-bleached on top
  vec3 col = mix(vBase * (0.80 + 0.40 * gB.r), vBase * coat, paint);
  #ifdef TIGER_DECAL
  {
    vec4 dc = texture2D(uDecal, vUvD);
    col = dc.rgb * (0.86 + 0.20 * gB.r);
    diffuseColor.a = dc.a * (1.0 - 0.9 * smoothstep(0.84, 0.95, texture2D(uGrime, vRest.zy * vec2(2.9, 9.0) + 0.21).b * 0.60 + texture2D(uGrime, vRest.zy * 7.3).b * 0.42));
    paint = 1.0;
  }
  #endif
  tRough = mix(tRough, tRough + (gB.g - 0.5) * 0.20 + (gA.r - 0.5) * 0.26 * paint - green * 0.04, 0.9);

  // Rust on whatever was never painted.
  float bare = (1.0 - paint) * step(0.2, vSurf.y);
  float rust = bare * smoothstep(0.42, 0.80, gB.b * 0.6 + gA.r * 0.5) * (1.0 - smoothstep(0.55, 0.75, vSurf.y));
  col = mix(col, vec3(0.155, 0.066, 0.030) * (0.7 + 0.7 * gC.g), rust * 0.72);
  tMetal *= 1.0 - rust * 0.8; tRough = mix(tRough, 0.92, rust);

  // Metal polished by rolling contact is bright only where it touches, and
  // ragged at the margin, with the dirt still black in the low places.
  if (paint < 0.5 && vSurf.y > 0.82) {
    float pol = smoothstep(0.36, 0.60, gC.g * 0.40 + gB.r * 0.42 + gC.b * 0.22);
    col = mix(vec3(0.050, 0.043, 0.036), col, pol); tRough = mix(0.80, tRough, pol); tMetal = mix(0.35, tMetal, pol);
  }
  // Ash handles: grey, greasy where they are held, the grain running along them.
  if (paint < 0.5 && vSurf.y < 0.01 && abs(vSurf.x - 0.82) < 0.006) {
    float grain = vnoise(vRest * vec3(14.0, 260.0, 14.0)) * 0.6 + vnoise(vRest * vec3(30.0, 600.0, 30.0)) * 0.4;
    col *= 0.62 + 0.62 * grain; col = mix(col, col * vec3(0.55, 0.50, 0.44), smoothstep(0.45, 0.75, gA.b * 0.6 + gB.r * 0.4));
  }

  // ---- Wear -------------------------------------------------------------------
  // Paint wears before it chips: a run of edge that hands and boots find goes
  // pale and smooth, and only here and there is it knocked right through. The
  // broad mottle decides which stretches have had the traffic.
  float traffic = smoothstep(0.42, 0.86, gA.r * 0.62 + gA.b * 0.44);
  float rub = paint * edge * smoothstep(0.22, 0.62, gB.r * 0.55 + gC.g * 0.35 + traffic * 0.25);
  col = mix(col, col * 1.16 + vec3(0.030, 0.027, 0.021), rub * 0.62);
  tRough -= rub * 0.13;
  vec4 gD = texture2D(uGrime, vUvM * 13.7 + 0.63);
  float bite = edge * (0.0 + 0.55 * traffic * traffic + 0.06) * (1.0 - 0.45 * tCast) + (gD.b - 0.5) * 0.66 + (gC.b - 0.5) * 0.36 + (gB.b - 0.5) * 0.30;
  float chip = paint * smoothstep(0.50, 0.58, bite);
  float open = paint * smoothstep(0.955, 0.985, gD.b * 0.62 + gA.b * 0.40);
  chip = max(chip, open * 0.55);
  float core = paint * smoothstep(0.68, 0.76, bite);
  col = mix(col, vec3(0.074, 0.052, 0.038), chip * 0.66);      // red-oxide primer
  col = mix(col, vec3(0.074, 0.068, 0.060), core);             // and steel under that
  tMetal = mix(tMetal, 0.65, core * 0.8); tRough = mix(tRough, 0.50, core * 0.7);
  tChip = chip;

  #if !defined(USE_INSTANCING) && !defined(TIGER_INSIDE) && !defined(TIGER_DECAL)
  // Exhausts. Scale and rust in layers on the pipes, and black round the mouths.
  if (paint < 0.5 && vSurf.x > 0.88 && vSurf.y > 0.05 && vSurf.y < 0.2) {
    float s1 = gB.r * 0.6 + gC.g * 0.4;
    col = mix(vec3(0.050, 0.026, 0.017), vec3(0.185, 0.072, 0.028), smoothstep(0.38, 0.70, s1));
    col = mix(col, vec3(0.13, 0.115, 0.10), smoothstep(0.60, 0.82, gA.r * 0.5 + gC.b * 0.5) * 0.7);
  }
  vec3 fx = (vec3(abs(vRest.x), vRest.yz) - vec3(0.365, 2.02, -2.95)) * vec3(1.0, 0.72, 0.9);
  float soot = (1.0 - smoothstep(0.10, 0.36, length(fx) + (gB.r - 0.5) * 0.14)) * step(vRest.z, -2.55);
  soot = max(soot, smoothstep(4.62, 4.80, vRest.z) * 0.42 * smoothstep(0.30, 0.75, gB.r * 0.5 + gA.r * 0.5));
  col = mix(col, vec3(0.018, 0.015, 0.012), soot * 0.86); tRough = mix(tRough, 0.95, soot);
  #endif

  // ---- Weather ------------------------------------------------------------------
  float wall = smoothstep(0.35, 0.95, upright);
  // Few and short: a run needs somewhere to start, so they hang below dirty places.
  float dirtRun = wall * smoothstep(0.80, 0.98, run) * run2 * (0.20 + 0.80 * smoothstep(0.55, 0.85, gA.b));
  col *= 1.0 - dirtRun * vec3(0.30, 0.33, 0.36) * uDirt;
  float paleRun = wall * smoothstep(0.86, 0.99, run2) * smoothstep(0.55, 0.85, gA.r);
  // Scuffs and handling, across the plate as much as down it.
  float scuff = smoothstep(0.60, 0.90, gB.g * 0.45 + gA.r * 0.35 + gC.r * 0.30) * paint;
  col = mix(col, col * 1.10 + vec3(0.018, 0.016, 0.012), scuff * 0.45);
  // Oil and handling: broad, dark, slightly glossy.
  float greasy = smoothstep(0.62, 0.95, gA.b) * (1.0 - wall * 0.5) * 0.30;
  col *= 1.0 - greasy * 0.40; tRough -= greasy * 0.22;

  float settle = max(vUpN, 0.0) * 0.30 + pow(1.0 - vAux.y, 1.4) * 0.52 + grime * 0.92 + paleRun * 0.10;
  settle *= mix(0.30, 1.0, step(0.05, paint + vSurf.y));        // rubber sheds it
  float lit = step(0.010, vBase.r + vBase.g + vBase.b);           // a hole gathers no dust
  settle *= lit;
  float dust = clamp(settle * (0.45 + 0.95 * gA.r) + (gC.g - 0.5) * 0.22 * settle, 0.0, 1.0) * uDirt;
  dust *= 1.0 - core * 0.6;
  vec3 earth = mix(uDust, uMud, smoothstep(0.45, 1.0, grime) * smoothstep(0.15, 0.95, gB.r) * 0.75);
  earth *= 0.86 + 0.28 * gC.g;
  col = mix(col, earth, min(dust, 0.90) * 0.86);
  tRough = mix(tRough, 0.97, dust * 0.9);
  tMetal *= 1.0 - dust * 0.92;

  // Splashes of mud thrown up off the track.
  float splat = lit * mix(0.35, 1.0, step(0.05, paint + vSurf.y)) * smoothstep(0.40, 0.95, grime) * smoothstep(0.56, 0.84, gC.b * 0.45 + gB.r * 0.40 + gC.g * 0.20);
  col = mix(col, uMud * (0.85 + 0.35 * gC.g), splat * 0.62 * uDirt);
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
  vec2 rolled = (t1.rg - 0.5) * 0.20 + (t2.rg - 0.5) * 0.10;
  vec2 sand = (t1.ba - 0.5) * 0.15 + (t2.ba - 0.5) * 0.24;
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
export function tigerMaterial({ decal = null, size = 512, camo = 1, inside = false } = {}) {
  const headless = typeof document === 'undefined';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 });
  m.name = decal ? 'tiger-decal' : 'tiger-surface';
  m.envMapIntensity = 0.62;
  if (decal) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  if (headless) return m;
  const T = surfaceTextures(size);
  m.userData.uniforms = {
    uGrime: { value: T.grime }, uNormals: { value: T.normals },
    uYellow: { value: col(0x9c8650) }, uGreen: { value: col(0x4c5432) },
    uDust: { value: col(0x8f7c5e) }, uMud: { value: col(0x54442f) },
    uDirt: { value: 1 }, uBump: { value: 1 }, uCamo: { value: camo }, uDecal: { value: decal },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.uniforms);
    if (inside) s.vertexShader = `#define TIGER_INSIDE\n${s.vertexShader}`;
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
  m.customProgramCacheKey = () => (decal ? 'tiger-decal-4' : inside ? 'tiger-inside-4' : 'tiger-surface-4');
  return m;
}

/** The same surface indoors: ivory paint, a season's grime, no sky to reflect. */
export function interiorMaterial() {
  const m = tigerMaterial({ camo: 0, inside: true });
  m.name = 'tiger-interior';
  m.envMapIntensity = 0.07;
  const u = m.userData.uniforms;
  if (u) { u.uYellow.value = col(0xcfc6ab); u.uDirt.value = 0.55; u.uBump.value = 0.6; u.uDust.value = col(0x7d705c); u.uMud.value = col(0x4a3f31); }
  return m;
}
