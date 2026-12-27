import * as z from 'zod/mini';
import { type Content, contentSchema } from './content.js';
import { Director } from './director.js';
import { type Env, environment } from './env.js';
import { createGL } from './gl.js';
import { open } from './kinds/layers.js';
import { headline } from './lettering.js';
import { plain } from './plain.js';
import { el } from './text.js';
import type { Layer, Pointer } from './types.js';

const root = document.documentElement;
const canvas = document.querySelector('canvas');
const show = document.querySelector<HTMLElement>('#show');

/** What the page was told, or what is wrong with it. */
const read = (): Content | string => {
  const text = document.querySelector('#content')?.textContent ?? '';
  let told: unknown;
  try {
    told = JSON.parse(text);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  const checked = z.safeParse(contentSchema, told);
  return checked.success ? checked.data : z.prettifyError(checked.error);
};

/** `#layer-3-2` is the second page of the third layer. */
const route = (layers: readonly Layer[]): readonly [number, number] | null => {
  const [, layer = '0', beat = '1'] = /^#layer-(\d+)(?:-(\d+))?$/.exec(location.hash) ?? [];
  return layers[Number(layer) - 1] ? [Number(layer) - 1, Number(beat) - 1] : null;
};

const begin = async (stage: HTMLElement, surface: HTMLCanvasElement, env: Env, layers: readonly Layer[]): Promise<void> => {
  await Promise.all([headline(false, 100), headline(true, 100), '20px Poltawski', 'italic 20px Poltawski'].map((f) => document.fonts.load(f, 'Aą')));
  const gl = createGL(surface);
  if (!gl) {
    plain(stage, layers, env);
    root.dataset['ready'] = '1';
    return;
  }
  // A frame can be there before it has a size, and it can lose it again.
  const seen = (): boolean => innerWidth > 0 && innerHeight > 0;
  while (!seen()) await new Promise((again) => setTimeout(again, 50));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const director = new Director(gl, surface, stage, layers, env, still);
  stage.querySelector('.wait')?.remove();
  // A phone may take the drawing surface away while the page is in the background. The address remembers the place.
  surface.addEventListener('webglcontextlost', (e) => e.preventDefault());
  surface.addEventListener('webglcontextrestored', () => location.reload());

  let quality = Math.min(devicePixelRatio || 1, 2);
  const fit = (): void => {
    if (seen()) director.resize(innerWidth, innerHeight, quality);
  };
  fit();
  addEventListener('resize', fit);

  let pointer: Pointer = { x: 0, y: 0, px: innerWidth / 2, py: innerHeight / 2, down: false, here: false, vx: 0, vy: 0 };
  let start: { readonly x: number; readonly y: number; readonly at: number } | null = null;
  let moved = 0;
  let kept = false;
  const point = (e: PointerEvent, down: boolean): void => {
    const k = Math.min(innerWidth / 640, innerHeight / 1000);
    pointer = {
      px: e.clientX, py: e.clientY, x: (e.clientX - innerWidth / 2) / k, y: (e.clientY - innerHeight / 2) / k,
      down, here: down || e.pointerType === 'mouse', vx: pointer.vx * 0.6 + e.movementX * 24, vy: pointer.vy * 0.6 + e.movementY * 24,
    };
  };
  let onSpot = false;
  const down = (e: PointerEvent): void => {
    point(e, true);
    start = { x: e.clientX, y: e.clientY, at: e.timeStamp };
    moved = 0;
  };
  surface.addEventListener('pointerdown', (e) => {
    surface.setPointerCapture(e.pointerId);
    down(e);
    onSpot = false;
    kept = director.press(pointer);
  });
  // A swipe may begin on something that can be tapped. The tap itself is the button's own business. A chapter can keep the drag.
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !(e.target instanceof Element && e.target.closest('.spot:not([data-drag="1"]), .long'))) return;
    down(e);
    onSpot = true;
    kept = false;
  });
  addEventListener('pointermove', (e) => {
    if (start) moved = Math.max(moved, Math.hypot(e.clientX - start.x, e.clientY - start.y));
    point(e, start !== null);
    if (start) director.drag(pointer);
  });
  const up = (e: PointerEvent): void => {
    if (!start) return;
    point(e, false);
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const quick = e.timeStamp - start.at < 500;
    start = null;
    director.lift();
    if (moved < 8) {
      if (!onSpot) director.tap(pointer);
    } else if (!kept && quick && e.pointerType !== 'mouse' && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && director.where.mode === 'open') {
      if (dx < 0) director.next();
      else director.back();
    }
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', () => {
    start = null;
    pointer = { ...pointer, down: false, here: false };
    director.lift();
  });
  document.addEventListener('pointerleave', () => { pointer = { ...pointer, here: false }; });

  let wheeled = 0;
  let rested = 0;
  addEventListener('wheel', (e) => {
    if (director.ui.reading || (e.target instanceof Element && e.target.closest('.long'))) return;
    if (director.wheel(e.deltaY)) return;
    if (e.timeStamp - rested > 220) wheeled = 0;
    rested = e.timeStamp;
    if (!Number.isFinite(wheeled)) return;
    wheeled += e.deltaY;
    if (Math.abs(wheeled) > 90) {
      if (wheeled > 0) director.next();
      else director.back();
      wheeled = Number.NaN;
    }
  }, { passive: true });

  /** Words that do something when typed. */
  const turning = layers.flatMap((l) => l.typed ?? []).map((w) => w.toLowerCase());
  const answer = env.secret?.word.toLowerCase();
  let typed = '';
  const overheard = (key: string): boolean => {
    if ([...key].length !== 1) return false;
    typed = `${typed}${key.toLowerCase()}`.slice(-60);
    // A space in the middle of a phrase does not turn the page.
    if (key === ' ' && turning.some((word) => word.split(' ').some((_, i, all) => i > 0 && typed.endsWith(`${all.slice(0, i).join(' ')} `)))) return true;
    const said = (word: string): boolean => typed.endsWith(word) && (typed = '') === '';
    if (answer && said(answer)) director.solved();
    else if (turning.some(said)) director.next();
    else if (said('boogie')) director.boogie();
    else if (said('exit')) director.toFloor();
    else if (said('honk')) director.sound.hit('honk');
    else return false;
    return true;
  };

  addEventListener('keydown', (e) => {
    if (director.ui.reading || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLTextAreaElement) return;
    if (director.key(e.key) || overheard(e.key)) {
      e.preventDefault();
      return;
    }
    const onButton = e.target instanceof HTMLButtonElement;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || (!onButton && (e.key === ' ' || e.key === 'Enter'))) director.next();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') director.back();
    else if (e.key === 'Escape') director.toFloor();
    else return;
    e.preventDefault();
  });

  const go = (): void => {
    const to = route(layers);
    if (to && (to[0] !== layers.findIndex((l) => l.id === director.where.layer) || to[1] !== director.where.beat)) director.jump(...to);
  };
  addEventListener('hashchange', go);
  go();

  let last = performance.now();
  let slow = 0;
  let frames = 0;
  let broken = '';
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    // The first frame can carry a time from before the loop began.
    const real = Math.max(0, now - last) / 1000;
    last = now;
    // Fewer pixels before fewer frames. A new size empties the canvas, so this comes before anything is drawn.
    if (real < 0.25) {
      slow = slow * 0.95 + real * 0.05;
      if (++frames > 90 && slow > 0.0215 && quality > 1) {
        quality = Math.max(1, quality - 0.25);
        frames = 0;
        fit();
      }
    }
    try {
      director.frame(Math.min(real, 0.05), pointer);
    } catch (e) {
      // One bad frame should not stop the show. Say it once.
      const said = e instanceof Error ? e.message : String(e);
      if (said !== broken) console.error(e);
      broken = said;
    }
    root.dataset['mode'] = director.where.mode;
    root.dataset['atlas'] = director.fill;
    pointer = { ...pointer, vx: pointer.vx * 0.9, vy: pointer.vy * 0.9 };
  };
  requestAnimationFrame(loop);
  root.dataset['ready'] = '1';
};

const start = (stage: HTMLElement, surface: HTMLCanvasElement): void => {
  const told = read();
  if (typeof told === 'string') {
    root.classList.add('plain');
    root.dataset['ready'] = '1';
    console.error(told);
    stage.replaceChildren(el('pre', 'broken', `This parcel was packed wrong.\n\n${told}`));
    return;
  }
  const env = environment(told);
  root.lang = env.language;
  const layers = told.layers.map((chapter, i): Layer => ({ ...open(chapter, env), id: `layer-${i + 1}` }));
  begin(stage, surface, env, layers).catch((e: unknown) => {
    console.error(e);
    plain(stage, layers, env);
  });
};

if (canvas && show) start(show, canvas);
