// A picture of the cover and of every page of a parcel, and all of them on one sheet.
// Usage: node tools/tour.ts, with the same options as shot.ts
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { list, parsed } from './json.ts';
import { flag, height, launch, packed, root, width } from './page.ts';

const WINDOWS = 5;
const file = packed();
const { layers } = parsed(/id="content">(.*?)<\/script>/s.exec(readFileSync(file, 'utf8'))?.[1] ?? '{}');
const stops = [['cover', '']];
for (const [i, layer] of list(layers).entries()) for (const [j, page] of list(layer['pages']).entries()) stops.push([`${String(i + 1).padStart(2, '0')}-${j + 1}-${String(layer['kind'])}-${String(page['view'])}`, `layer-${i + 1}-${j + 1}`]);

const out = join(root, 'shots', flag('out', `tour-${width}`));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await Promise.all(Array.from({ length: Math.min(WINDOWS, stops.length) }, async (_, w) => {
  const { page, open, close } = await launch(file);
  for (const [name = '', hash = ''] of stops.filter((__, i) => i % WINDOWS === w)) {
    await open(hash);
    await page.waitForTimeout(Number(flag('wait', '2300')));
    await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 88 });
  }
  await close();
}));

const across = width > height ? 4 : 8;
const { page, close } = await launch(file);
await page.setViewportSize({ width: Math.round(1920 / Number(flag('dpr', '1'))), height: 100 });
const cards = stops.map(([name = '']) => `<figure><img src="data:image/jpeg;base64,${readFileSync(join(out, `${name}.jpg`)).toString('base64')}"><figcaption>${name}</figcaption></figure>`);
await page.setContent(`<style>body{margin:8px;background:#555;display:grid;grid-template-columns:repeat(${across},1fr);gap:8px}figure{margin:0;color:#fff;font:13px system-ui}img{width:100%;display:block}</style>${cards.join('')}`);
await page.screenshot({ path: join(out, 'sheet.png'), fullPage: true });
await close();
console.log(`${stops.length} pictures in ${out}`);
