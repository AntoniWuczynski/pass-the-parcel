// Packs everything into dist/pass-the-parcel, the folder that is the skill, and that into dist/pass-the-parcel.skill, the file to send.
//   assets/page.html    the finished page with an empty place for the words
//   assets/schema.json  what may go into that place
//   references/chapters the same for people who read, one file for each kind of chapter
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { build } from 'esbuild';
import type { Shelf } from '../src/things/drawing.ts';
import { table } from './json.ts';
import { type Schema, layOut, shared, signatures, summary } from './reference.ts';
import { untranslated } from './words.ts';

const root = join(import.meta.dirname, '..');
const from = (...path: string[]): string => join(root, ...path);
const skill = from('dist/pass-the-parcel');
const read = (path: string): string => readFileSync(from(path), 'utf8');

const bundle = async (entry: string): Promise<string> => {
  const { outputFiles } = await build({
    entryPoints: [from(entry)], bundle: true, minify: true, write: false, target: 'es2022', legalComments: 'none', loader: { '.woff2': 'dataurl' }, logLevel: 'warning',
    ...(entry.endsWith('.ts') ? { format: 'iife' as const } : {}),
  });
  return outputFiles[0]?.text ?? '';
};

const licences = [
  'The page contains two typefaces, cut up and trimmed, and two small libraries.',
  read('src/fonts/OFL-Archivo.txt'), read('src/fonts/OFL-PoltawskiNowy.txt'), `zod\n\n${read('node_modules/zod/LICENSE')}`, `tiny-sdf\n\n${read('src/licences/tiny-sdf.txt')}`,
].join('\n\n----------------------------------------\n\n');
if (licences.includes('-->')) throw new Error('A licence would end the comment that it stands in');

const [css, js] = await Promise.all([bundle('src/page/style.css'), bundle('src/main.ts')]);
const page = read('src/page/index.html')
  .replace('<!-- style -->', () => `<style>${css}</style>`)
  // The page is what gets passed on, and the licences have to go with it.
  .replace('<!-- licences -->', () => `<!--\n${licences}\n-->`)
  .replace('<!-- script -->', () => `<script>${js}</script>`);

// The sources import each other the way a browser would, so node needs them in one piece as well.
const maker = from('.cache/schema.mjs');
await build({ stdin: { contents: `import * as z from 'zod/mini'; import { contentSchema } from './src/content.ts'; export { WORDS } from './src/say.ts'; export { SUBJECTS } from './src/things/library.ts'; export const schema = z.toJSONSchema(contentSchema, { io: 'input' });`, resolveDir: root }, bundle: true, format: 'esm', outfile: maker, logLevel: 'warning' });
const { schema, SUBJECTS, WORDS }: { readonly schema: Schema; readonly SUBJECTS: Readonly<Record<string, Shelf>>; readonly WORDS: Readonly<Record<string, Readonly<Record<string, string>>>> } = await import(`${maker}?${Date.now()}`);

rmSync(skill, { recursive: true, force: true });
mkdirSync(join(skill, 'assets'), { recursive: true });
cpSync(from('skill/pass-the-parcel'), skill, { recursive: true, filter: (path) => !/__pycache__|\.DS_Store|\.mypy_cache|\.ruff_cache/.test(path) });
writeFileSync(join(skill, 'assets/page.html'), page);
writeFileSync(join(skill, 'assets/schema.json'), JSON.stringify(schema));
writeFileSync(join(skill, 'assets/words.json'), JSON.stringify(WORDS, null, 1));
const translations = join(skill, 'assets/words');
const translated = (existsSync(translations) ? readdirSync(translations) : []).map((file) => basename(file, '.json')).sort();
for (const code of translated) {
  const wrong = untranslated(Object.assign({}, ...Object.values(WORDS)), table(join(translations, `${code}.json`)));
  if (wrong.length) throw new Error(`${code}: ${wrong.join(', ')}`);
}
writeFileSync(join(skill, 'assets/LICENCES.txt'), licences);
mkdirSync(join(skill, 'references/chapters'), { recursive: true });
const kinds: string[] = [];
for (const [kind, takes] of signatures(schema)) {
  const folder = `src/kinds/${kind}`;
  if (!existsSync(from(folder, 'guide.md'))) continue;
  kinds.push(summary(read(`${folder}/guide.md`)));
  writeFileSync(join(skill, 'references/chapters', `${kind}.md`), `${read(`${folder}/guide.md`).trim()}

### What it takes

\`\`\`
${takes}
\`\`\`

### Juno's

\`\`\`json
${layOut(table(from(folder, 'example.json')))}
\`\`\`
`);
}
const index = join(skill, 'references/chapters.md');
writeFileSync(index, Object.entries({ ...shared(schema), kinds: kinds.join('\n\n') }).reduce((text, [name, value]) => text.replace(`<!-- ${name} -->`, () => value), readFileSync(index, 'utf8')));
const writing = join(skill, 'references/writing.md');
const languages = new Intl.DisplayNames('en', { type: 'language' });
writeFileSync(writing, readFileSync(writing, 'utf8').replace('<!-- languages -->', () => ['English', ...translated.map((code) => languages.of(code) ?? code)].join(', ')));
const things = join(skill, 'references/things.md');
writeFileSync(things, readFileSync(things, 'utf8').replace('<!-- things -->', () => Object.entries(SUBJECTS).map(([subject, shelf]) => `- ${subject}: ${Object.keys(shelf).join(', ')}`).join('\n')));
const { status, stderr } = spawnSync('python3', ['-m', 'zipfile', '-c', 'pass-the-parcel.skill', 'pass-the-parcel'], { cwd: from('dist'), encoding: 'utf8' });
if (status) throw new Error(stderr);
console.log(`page ${(page.length / 1024).toFixed(0)} KB, schema ${(JSON.stringify(schema).length / 1024).toFixed(0)} KB`);
