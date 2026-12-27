// Contact sheets of the library of things, made with the engine itself.
// Usage: node tools/things.ts [subject or name ...] [--show=work|colour|flat|small|huge] [--ground=pink] [--ink=snow] [--per=30] [--columns=5] [--blind=seed] [--dpr=1] [--out=label]
// Without names it is the whole library. `work` shows a thing large, as an outline, at 60 and at 30 pixels. The sheets land in shots/things.
// `--blind` shuffles them and leaves the names out: say what each one is, then look into the .txt beside the picture.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import type { Shelf } from '../src/things/drawing.ts';
import { flag, launch, root, steps } from './page.ts';

/** How many things of each size fit on a sheet that can still be looked at. */
const SHEETFUL: Readonly<Record<string, number>> = { work: 30, colour: 48, flat: 42, small: 200, huge: 4 };

const cache = join(root, '.cache/things');
const out = join(root, 'shots/things');
for (const folder of [cache, out]) mkdirSync(folder, { recursive: true });

const common = { bundle: true, minify: true, logLevel: 'warning', target: 'es2022' } as const;
await build({ ...common, entryPoints: [join(root, 'src/things/library.ts')], format: 'esm', outfile: join(cache, 'library.mjs') });
await build({ ...common, entryPoints: [join(root, 'src/things/contact.ts')], format: 'iife', outfile: join(cache, 'contact.js') });
const { SUBJECTS, THING_NAMES }: { readonly SUBJECTS: Readonly<Record<string, Shelf>>; readonly THING_NAMES: readonly string[] } = await import(`${pathToFileURL(join(cache, 'library.mjs')).href}?${Date.now()}`);

const shelved = Object.values(SUBJECTS).flatMap((shelf) => Object.keys(shelf));
const twice = shelved.filter((name, i) => shelved.indexOf(name) !== i);
if (twice.length) throw new Error(`In two subjects at once: ${twice.join(', ')}`);
const unknown = steps.filter((name) => !(name in SUBJECTS) && !THING_NAMES.includes(name));
if (unknown.length) throw new Error(`There is no ${unknown.join(', ')}`);
const onShelf = (name: string): readonly string[] => {
  const shelf = SUBJECTS[name];
  return shelf ? Object.keys(shelf) : [name];
};
let names = steps.length ? steps.flatMap(onShelf) : [...THING_NAMES];

const blind = Number(flag('blind'));
if (blind) names = names.map((name, i) => ({ name, at: Math.sin((i + 1) * 127.1 * blind) * 43758.5453 % 1 })).sort((a, b) => a.at - b.at).map(({ name }) => name);

const show = flag('show', 'work');
const per = Number(flag('per')) || SHEETFUL[show];
if (!per) throw new Error(`--show can be ${Object.keys(SHEETFUL).join(', ')}`);
const sheet = join(cache, 'sheet.html');
writeFileSync(sheet, '<!doctype html><meta charset="utf-8"><body style="margin:0;position:relative"><canvas></canvas><script src="contact.js"></script>');
const { page, open, close } = await launch(sheet);
for (let i = 0; i < names.length; i += per) {
  const some = names.slice(i, i + per);
  await open(new URLSearchParams({ names: some.join(','), show, ground: flag('ground'), ink: flag('ink'), columns: flag('columns'), blind: flag('blind') }).toString());
  const file = join(out, `${flag('out') || steps.join('-').slice(0, 40) || 'all'}-${show}${per < names.length ? `-${i / per + 1}` : ''}.png`);
  await page.locator('canvas').screenshot({ path: file });
  console.log(file, 'atlas', await page.evaluate(() => document.documentElement.dataset['atlas']));
  if (blind) writeFileSync(file.replace(/png$/, 'txt'), some.map((name, k) => `${k + 1} ${name}`).join('\n'));
}
await close();
if (!steps.length) console.log(`${names.length} things, ${(JSON.stringify(SUBJECTS).length / 1024).toFixed(1)} KB`);
