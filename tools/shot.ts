// Screenshots of the built page.
// Usage: node tools/shot.ts [--kind=heap[/most] | --content=parcel.json | --page=parcel.html, or nothing for Juno] [--size=1440x900] [--dpr=1] [--wait=1800] [--slow=4] [--reduced] [--touch] [--framed, as in claude.ai] [--webkit] [--out=dir] step ...
// Steps: #hash opens a layer and photographs it after --wait. Or drive it by hand:
//   open:hash  wait:ms  shot:label  click:selector  key:ArrowRight  press:x,y  to:x,y[,steps]  release  tap:x,y   (x and y as fractions of the window)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { flag, has, height, launch, root, steps, width } from './page.ts';

const wait = Number(flag('wait', '1800'));
const out = join(root, 'shots', flag('out'));
mkdirSync(out, { recursive: true });
const { page, open, close } = await launch();

const shoot = async (label: string): Promise<void> => {
  const file = join(out, `${flag('kind').replace('/', '-') || 'page'}-${label}-${width}${has('reduced') ? '-reduced' : ''}.png`);
  await page.screenshot({ path: file });
  console.log(file);
};
const at = (text: string): [number, number, number] => {
  const [x = 0, y = 0, steps = 12] = text.split(',').map(Number);
  return [x * width, y * height, steps];
};

for (const step of steps) {
  if (step.startsWith('#')) {
    await open(step.slice(1));
    await page.waitForTimeout(wait);
    await shoot(step.slice(1) || 'cover');
    continue;
  }
  const cut = step.indexOf(':');
  const verb = cut < 0 ? step : step.slice(0, cut);
  const value = cut < 0 ? '' : step.slice(cut + 1);
  if (verb === 'open') await open(value);
  else if (verb === 'wait') await page.waitForTimeout(Number(value));
  else if (verb === 'shot') await shoot(value);
  else if (verb === 'click') await page.click(value);
  else if (verb === 'key') await page.keyboard.press(value);
  else if (verb === 'type') await page.keyboard.type(value, { delay: 60 });
  else if (verb === 'press') { const [x, y] = at(value); await page.mouse.move(x, y); await page.mouse.down(); }
  else if (verb === 'to') { const [x, y, n] = at(value); await page.mouse.move(x, y, { steps: n }); }
  else if (verb === 'release') await page.mouse.up();
  else if (verb === 'tap') { const [x, y] = at(value); await page.mouse.click(x, y); }
  else if (verb === 'eval') console.log(await page.evaluate(value));
  else throw new Error(`Unknown step ${step}`);
}
await close();
