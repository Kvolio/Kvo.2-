// ===========================================================================
//  MARKINGS
//
//  The turret number is black with a white outline, three digits, brushed on by
//  hand: that is how both of the 503's Tigers in the reference pack, 211 and 231,
//  are marked, and how the battalion numbered every tank it took to Zitadelle.
//  (An "S" and two digits, which this model used to carry, belongs to the heavy
//  company of the SS regiment on their flank.)
//
//  The Balkenkreuz is a narrow dark core with broad white flanks and OPEN ends.
//
//  Digits are drawn as strokes rather than with a font, so they are the same on
//  every machine and have the slightly soft corners a two-inch brush leaves.
// ===========================================================================

import * as THREE from 'three';

const hasCanvas = () => typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined';
function canvas(w, h) {
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  return new OffscreenCanvas(w, h);
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Each digit as strokes in a 0.56 x 1 cell, y down. 'A' is an arc: cx cy rx ry a0 a1 */
const Q = Math.PI / 2;
const DIGIT = {
  0: (p) => { p.ellipse(0.28, 0.27, 0.20, 0.20, 0, 2 * Q, 4 * Q); p.lineTo(0.48, 0.73); p.ellipse(0.28, 0.73, 0.20, 0.20, 0, 0, 2 * Q); p.closePath(); },
  1: (p) => { p.moveTo(0.14, 0.24); p.lineTo(0.34, 0.07); p.lineTo(0.34, 0.93); },
  2: (p) => { p.moveTo(0.08, 0.30); p.ellipse(0.28, 0.28, 0.20, 0.21, 0, 2 * Q, 4.25 * Q); p.lineTo(0.08, 0.92); p.lineTo(0.49, 0.92); },
  3: (p) => { p.moveTo(0.09, 0.22); p.ellipse(0.27, 0.26, 0.19, 0.19, 0, 2.2 * Q, 5 * Q); p.moveTo(0.27, 0.45); p.ellipse(0.27, 0.69, 0.21, 0.24, 0, 3 * Q, 5.85 * Q); },
  4: (p) => { p.moveTo(0.34, 0.07); p.lineTo(0.07, 0.68); p.lineTo(0.50, 0.68); p.moveTo(0.38, 0.44); p.lineTo(0.38, 0.93); },
  5: (p) => { p.moveTo(0.47, 0.08); p.lineTo(0.13, 0.08); p.lineTo(0.11, 0.45); p.ellipse(0.27, 0.66, 0.21, 0.26, 0, 2.7 * Q, 5.8 * Q); },
  6: (p) => { p.moveTo(0.40, 0.08); p.quadraticCurveTo(0.07, 0.34, 0.07, 0.68); p.ellipse(0.28, 0.69, 0.21, 0.24, 0, 2 * Q, 6 * Q); },
  7: (p) => { p.moveTo(0.07, 0.08); p.lineTo(0.49, 0.08); p.lineTo(0.21, 0.93); },
  8: (p) => { p.ellipse(0.28, 0.26, 0.17, 0.19, 0, 0, 4 * Q); p.moveTo(0.49, 0.69); p.ellipse(0.28, 0.69, 0.21, 0.24, 0, 0, 4 * Q); },
  9: (p) => { p.moveTo(0.49, 0.31); p.ellipse(0.28, 0.31, 0.21, 0.24, 0, 0, 4 * Q); p.quadraticCurveTo(0.49, 0.66, 0.16, 0.92); },
};

const cache = new Map();

/** @returns {{texture: THREE.Texture, aspect: number}|null} */
export function numberTexture(text) {
  if (!hasCanvas()) return null;
  const key = `n${text}`;
  if (cache.has(key)) return cache.get(key);
  const H = 512, cell = 0.66 * H * 0.84, pad = 0.08 * H;
  const w = Math.round(cell * text.length + pad * 2);
  const c = canvas(w, H), g = c.getContext('2d');
  g.lineCap = 'butt'; g.lineJoin = 'miter'; g.miterLimit = 3;
  // The outline is the figure itself, painted all round a hair's breadth out, so
  // it is the same width at the ends of a stroke as along it.
  const ring = Array.from({ length: 28 }, (_, i) => [Math.cos(i / 28 * Math.PI * 2) * 0.036, Math.sin(i / 28 * Math.PI * 2) * 0.036]);
  for (const [style, offs] of [['#d3cdbb', ring], ['#211f1c', [[0, 0]]]]) {
    g.strokeStyle = style;
    [...text].forEach((ch, i) => {
      const f = DIGIT[ch]; if (!f) return;
      for (const [ox, oy] of offs) {
        g.save();
        g.translate(pad + cell * i + cell * 0.10, pad + 2);
        g.scale(H * 0.84, H * 0.84);
        // No two digits are painted quite upright.
        g.rotate((((ch.charCodeAt(0) * 7 + i * 5) % 5) - 2) * 0.006);
        g.translate(ox, oy);
        g.lineWidth = 0.140;
        g.beginPath(); f(g); g.stroke();
        g.restore();
      }
    });
  }
  const r = { texture: texture(c), aspect: w / H };
  cache.set(key, r);
  return r;
}

export function crossTexture() {
  if (!hasCanvas()) return null;
  if (cache.has('x')) return cache.get('x');
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), u = S / 100;
  const bar = 8.5, white = 10.5, reach = 46;                  // half-width of black, width of white, half-length
  g.translate(S / 2, S / 2);
  g.fillStyle = '#dcd6c6';
  for (let i = 0; i < 4; i++) {                             // eight white flanks, ends left open
    g.save(); g.rotate(i * Math.PI / 2);
    g.fillRect(-(bar + white) * u, -reach * u, white * u, (reach - bar) * u);
    g.fillRect(bar * u, -reach * u, white * u, (reach - bar) * u);
    g.restore();
  }
  g.fillStyle = '#1f1d1b';
  g.fillRect(-bar * u, -reach * u, bar * 2 * u, reach * 2 * u);
  g.fillRect(-reach * u, -bar * u, reach * 2 * u, bar * 2 * u);
  const r = { texture: texture(c), aspect: 1 };
  cache.set('x', r);
  return r;
}
