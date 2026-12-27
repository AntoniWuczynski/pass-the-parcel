import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Page, chromium, webkit } from 'playwright-core';
import { type JsonTable, strings, table } from './json.ts';

export const root = join(import.meta.dirname, '..');
const flags = new Map(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=') as [string, string | undefined]));
export const flag = (name: string, otherwise = ''): string => flags.get(name) ?? otherwise;
export const has = (name: string): boolean => flags.has(name);
export const steps = process.argv.slice(2).filter((a) => !a.startsWith('--'));
export const [width = 1440, height = 900] = flag('size', '1440x900').split('x').map(Number);

const part = (kind: string, name: string): JsonTable => {
  const path = join(root, 'src/kinds', kind, name);
  return existsSync(path) ? table(path) : {};
};

/** Juno's whole parcel, put together from the examples of the chapters that examples/base.json lists. Or one chapter twice with `--kind=heap` or `--kind=heap/most`. */
const written = (kind: string, test: string): string => {
  const base = table(join(root, 'examples/base.json'));
  const chapters = kind ? [kind, kind] : strings(base['layers']);
  const path = join(root, '.cache/pages', `${kind ? `${kind}-${test}` : 'juno'}.json`);
  mkdirSync(join(root, '.cache/pages'), { recursive: true });
  writeFileSync(path, JSON.stringify({ ...base, counts: '../../examples/juno-counts.json', ...part(kind, `${test}.base.json`), layers: chapters.map((name) => part(name, `${test}.json`)) }));
  return path;
};

/** The page to open. `--content=parcel.json` packs any other parcel, `--page=parcel.html` is packed already. */
export const packed = (): string => {
  if (flag('page')) return resolve(flag('page'));
  const [kind = '', test = 'example'] = flag('kind').split('/');
  const content = flag('content') ? resolve(flag('content')) : written(kind, test);
  const page = join(root, '.cache/pages', `${basename(content, '.json')}.html`);
  const { stdout, stderr, status } = spawnSync('python3', [join(root, 'dist/pass-the-parcel/scripts/build.py'), content, '--short', '--out', page], { encoding: 'utf8' });
  console.log(`${stdout}${stderr}`.trim());
  if (status) process.exit(1);
  return page;
};

/** The way claude.ai shows an artifact: in a sandboxed frame, with a round button of its own over the corner. */
const framed = (packedPage: string): string => {
  const path = packedPage.replace(/\.html$/, '.framed.html');
  writeFileSync(path, `<!doctype html><style>*{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}i{position:fixed;right:13px;bottom:13px;width:46px;height:46px;border-radius:50%;background:#262624;opacity:.9}</style><iframe sandbox="allow-scripts"></iframe><i></i><script>document.querySelector('iframe').src=${JSON.stringify(basename(packedPage))}+location.hash</script>`);
  return path;
};

/** Opens a packed page from the disk, in a browser of the size asked for. */
export const launch = async (packedPage = packed()): Promise<{ readonly page: Page; readonly open: (hash: string) => Promise<void>; readonly close: () => Promise<void> }> => {
  const file = pathToFileURL(has('framed') ? framed(packedPage) : packedPage).href;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const browser = has('webkit') ? await webkit.launch({ executablePath: join(cache, 'webkit-2336/pw_run.sh') }) : await chromium.launch({
    executablePath: join(cache, 'chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(flag('dpr', '1')),
    hasTouch: has('touch'),
    isMobile: has('touch'),
    reducedMotion: has('reduced') ? 'reduce' : 'no-preference',
  });
  if (has('slow')) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(flag('slow', '4')) });
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(`[${m.type()}]`, m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob|about):/.test(r.url())) console.log('[asked the network]', r.url()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  return {
    page,
    open: async (hash) => {
      await page.goto('about:blank');
      await page.goto(`${file}${hash ? `#${hash}` : ''}`);
      await (has('framed') ? page.frameLocator('iframe') : page).locator('html[data-ready="1"]').waitFor({ state: 'attached', timeout: 15000 });
    },
    close: async () => await browser.close(),
  };
};
