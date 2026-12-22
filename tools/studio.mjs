// Beauty renders of the Tiger, matched to the reference photographs.
//   node tools/studio.mjs [--out DIR] [--only hero,rear] [--w 1600 --h 1000] [--lod 0]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const a = process.argv.slice(2), arg = (n, d) => { const i = a.indexOf(`--${n}`); return i >= 0 ? a[i + 1] : d; };
const OUT = arg('out', 'docs/reference/studio'), only = arg('only', null), w = arg('w', 1600), h = arg('h', 1000);
await mkdir(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(400000);
p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 1500)); });
await p.goto(`http://localhost:8080/tools/studio.html?w=${w}&h=${h}&lod=${arg('lod', 0)}${arg('q', '')}`);
await p.waitForFunction(() => window.__ready);
const st = arg('state', null); if (st) await p.evaluate((s) => window.__studio.state(s), JSON.parse(st));
for (const s of only ? only.split(',') : await p.evaluate(() => window.__studio.shots)) {
  const url = await p.evaluate((n) => { const i = window.__studio.shot(n); return [document.getElementById('gl').toDataURL('image/png'), i]; }, s);
  const { writeFile } = await import('node:fs/promises');
  await writeFile(`${OUT}/${s}.png`, Buffer.from(url[0].split(',')[1], 'base64'));
  console.log(s, JSON.stringify(url[1]));
}
await b.close();
