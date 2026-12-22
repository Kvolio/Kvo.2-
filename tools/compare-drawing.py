#!/usr/bin/env python3
"""Lay the drawing over the model, in register.

    python3 tools/compare-drawing.py [OUT_DIR]

Drawing and orthographic renders are both 200 px to the metre, so nothing is
scaled: only the offset is found, by correlating the two sets of lines. Black is
the drawing, red is the model. Run tools/ortho.mjs first.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

REF = Path(__file__).resolve().parent.parent / 'docs/reference'
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else REF / 'comparison'
OUT.mkdir(parents=True, exist_ok=True)
VIEWS = {'side': ('left', None), 'plan': ('top', Image.Transpose.ROTATE_90),
         'front': ('front', None), 'rear': ('rear', None)}


def lines(img):
    a = np.asarray(img.convert('L'), float)
    gy, gx = np.gradient(a)
    return np.clip(np.hypot(gx, gy) / 40, 0, 1)


def soft(a, r):
    return np.asarray(Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), float)


for view, (ortho, turn) in VIEWS.items():
    ref = Image.open(REF / f'diagrams/views/{view}.png').convert('L')
    model = Image.open(REF / f'ortho/ortho-{ortho}.png').convert('L')
    sil = Image.open(REF / f'ortho/silhouette-{ortho}.png').convert('L')
    if turn is not None:
        model, sil = model.transpose(turn), sil.transpose(turn)
    r = 1 - np.asarray(ref, float) / 255
    e = np.maximum(lines(model), lines(sil))
    H, W = r.shape[0] + e.shape[0], r.shape[1] + e.shape[1]
    A, B = np.zeros((H, W)), np.zeros((H, W))
    a, b = soft(r, 3), soft(e, 3)
    A[:a.shape[0], :a.shape[1]] = a - a.mean()
    B[:b.shape[0], :b.shape[1]] = b - b.mean()
    c = np.fft.irfft2(np.fft.rfft2(A) * np.conj(np.fft.rfft2(B)), s=(H, W))
    dy, dx = np.unravel_index(np.argmax(c), c.shape)
    dy, dx = (dy - H if dy > r.shape[0] else dy), (dx - W if dx > r.shape[1] else dx)

    pad = 20
    out = np.full((r.shape[0] + 2 * pad, r.shape[1] + 2 * pad, 3), 255.0)
    y0, x0 = dy + pad, dx + pad
    ys, xs = max(0, -y0), max(0, -x0)
    ye, xe = min(e.shape[0], out.shape[0] - y0), min(e.shape[1], out.shape[1] - x0)
    k = np.clip(e[ys:ye, xs:xe] * 1.6, 0, 1)[..., None]
    win = out[y0 + ys:y0 + ye, x0 + xs:x0 + xe]
    win[:] = win * (1 - k) + np.array([225, 20, 20]) * k
    win = out[pad:pad + r.shape[0], pad:pad + r.shape[1]]
    win *= (1 - 0.8 * r)[..., None]
    Image.fromarray(out.astype('uint8')).save(OUT / f'overlay-{view}.png')
    print(f'{view:6} offset {dx:+d},{dy:+d} px')
