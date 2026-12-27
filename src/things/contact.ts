import { createGL } from '../gl.js';
import { makeGrain } from '../grain.js';
import { HEX, INK, type InkName } from '../ink.js';
import { Paper } from '../paper.js';
import { Atlas } from '../sdf.js';
import { LIBRARY, type ThingName } from './library.js';
import { Things, isHuman } from './things.js';

/** A contact sheet of the library, for tools/things.ts. Not part of the page. */

/** Where one picture of a thing stands in its cell: its feet, its height, and whether it is only an outline. */
interface Shot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly flat?: boolean;
}

const LAYOUTS = {
  /** For drawing: large, as an outline, at 60 and at 30. */
  work: { w: 300, h: 196, shots: [{ x: 90, y: 172, size: 160 }, { x: 232, y: 96, size: 86, flat: true }, { x: 214, y: 172, size: 60 }, { x: 270, y: 172, size: 30 }] },
  colour: { w: 180, h: 200, shots: [{ x: 90, y: 178, size: 160 }] },
  flat: { w: 214, h: 226, shots: [{ x: 107, y: 206, size: 190, flat: true }] },
  small: { w: 78, h: 78, shots: [{ x: 39, y: 69, size: 60 }] },
  huge: { w: 640, h: 660, shots: [{ x: 320, y: 630, size: 600 }] },
} as const satisfies Readonly<Record<string, { readonly w: number; readonly h: number; readonly shots: readonly Shot[] }>>;
type LayoutName = keyof typeof LAYOUTS;

const root = document.documentElement;
const isThing = (name: string): name is ThingName => name in LIBRARY;
const isLayout = (name: string): name is LayoutName => name in LAYOUTS;
const isInk = (name: string): name is InkName => name in INK;

/** What the drawings may not do, in the words of the schema. */
const faults = (name: ThingName): string[] => {
  const { x, y, w, h } = Things.box(name);
  const said: string[] = [];
  if (x < -101.5 || x + w > 101.5) said.push(`reaches from ${x.toFixed(0)} to ${(x + w).toFixed(0)} across`);
  if (y < -201.5) said.push(`is ${(-y).toFixed(0)} high`);
  if (Math.abs(y + h) > 3) said.push(`stands at ${(y + h).toFixed(0)}`);
  if (Math.max(w, h) < 178 && !isHuman(name)) said.push(`fills only ${w.toFixed(0)} by ${h.toFixed(0)}`);
  const { parts } = Things.drawing(name);
  if (parts.length > 16) said.push(`has ${parts.length} parts`);
  parts.forEach((part, i) => {
    if (part.d.length > 900) said.push(`part ${i} is ${part.d.length} characters long`);
    if (!/^\s*[Mm][-+\d\s,.eEMmLlHhVvCcSsQqTtAaZz]+$/.test(part.d)) said.push(`part ${i} is not a path`);
    if ((part.d.match(/m/gi) ?? []).length !== Things.outlines(name)[i]?.length) said.push(`part ${i} has an outline that comes to nothing`);
    if (part.repeat && (part.repeat < 2 || part.repeat > 80)) said.push(`part ${i} repeats every ${part.repeat}`);
  });
  return said.map((s) => `${name} ${s}`);
};

const draw = (surface: HTMLCanvasElement): void => {
  const gl = createGL(surface);
  if (!gl) throw new Error('No WebGL');
  const asked = new URLSearchParams(location.hash.slice(1));
  const [show, ground, ink] = [asked.get('show') ?? '', asked.get('ground') ?? '', asked.get('ink') ?? ''];
  const names = (asked.get('names') ?? '').split(',').filter(isThing);
  const layout = LAYOUTS[isLayout(show) ? show : 'work'];
  const columns = Math.min(Number(asked.get('columns')) || Math.floor(1520 / layout.w), names.length);
  const width = columns * layout.w;
  const height = Math.ceil(names.length / columns) * layout.h;
  const dpr = devicePixelRatio;
  surface.width = width * dpr;
  surface.height = height * dpr;
  surface.style.cssText = `width:${width}px;height:${height}px;display:block`;
  const [r, g, b] = isInk(ground) ? INK[ground] : [0.55, 0.57, 0.62];
  gl.viewport(0, 0, surface.width, surface.height);

  const largest = Math.max(...layout.shots.map((s) => s.size));
  const atlas = new Atlas(gl, 14);
  const things = new Things(atlas, Math.max(200, largest * 0.8));
  const blank = gl.createTexture();
  const paper = new Paper(gl, makeGrain(gl), blank);
  const paint = (): void => {
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    paper.begin(atlas, { x: 0, y: 0, k: 1, turn: 0 }, width, height, dpr);
    names.forEach((name, i) => {
      const [left, top] = [(i % columns) * layout.w, Math.floor(i / columns) * layout.h];
      for (const { x, y, size, ...rest } of layout.shots) {
        const flat = 'flat' in rest;
        if (flat) {
          paper.push(left + x, top + y, 0, size / 200);
          paper.put(things.silhouette(name), 0, 0, { c: INK.night, shade: 0 });
          paper.pop();
        } else things.draw(paper, name, left + x, top + y, size, isInk(ink) ? { ink } : {});
      }
    });
    paper.flush();
  };
  if (!asked.get('blind') && layout.w > 100) {
    names.forEach((name, i) => {
      const label = document.createElement('div');
      label.textContent = name;
      label.style.cssText = `position:absolute;left:${(i % columns) * layout.w + 6}px;top:${(Math.floor(i / columns) + 1) * layout.h - 18}px;font:12px system-ui;white-space:nowrap;color:${ground === 'night' || ground === 'aubergine' ? HEX.white : HEX.night}`;
      document.body.append(label);
    });
  }
  let frames = 0;
  const again = (): void => {
    paint();
    if (++frames < 3) requestAnimationFrame(again);
    else Object.assign(root.dataset, { atlas: atlas.fill, ready: '1' });
  };
  again();
  for (const fault of names.flatMap(faults)) console.log(fault);
};

const surface = document.querySelector('canvas');
if (surface) draw(surface);
