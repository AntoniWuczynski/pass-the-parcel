import type { Donkey, Person } from '../../cast.js';
import type { Env } from '../../env.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { clamp, hash, lerp, mix3, smooth } from '../../math.js';
import type { Frame, Rect, Stage } from '../../types.js';
import type { Limbs } from '../../alive.js';
import { DOOR, type Leaf, type Parts } from './parts.js';

/** The house in the street, as it stands there on every page. Everything is in units of its own, see `DOOR`. */

/** Whatever and whoever a page needs to draw itself. */
export interface Crew {
  readonly stage: Stage;
  readonly env: Env;
  readonly p: Parts;
  readonly leaf: Leaf;
  readonly person: Person;
  readonly donkey: Donkey;
  readonly limbs: Limbs;
}

interface Edges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** One moment of the story. Whatever has no unit runs from 0 to 1. */
export interface Now {
  readonly f: Frame;
  /** Seconds into the page that is up. */
  readonly bt: number;
  /** How far the door has been unlocked, how far it has been thrown open, and how far the camera has gone back across the street. */
  readonly ajar: number;
  readonly party: number;
  readonly away: number;
  /** The light is off. */
  readonly dark: number;
  /** The window. */
  readonly edges: Edges;
  /** The part of it that belongs to the picture. */
  readonly room: Rect;
  /** How far the door is open, in radians, and the middle of the gap that leaves. */
  readonly angle: number;
  readonly gap: number;
  /** Something has just hit the door. */
  readonly knock: number;
}

/** How far a page has to be turned for the donkey to belong to the next picture. */
export const HANDOVER = 0.5;

/** Movement goes in steps, like stop motion. */
export const twos = (t: number): number => Math.floor(t * 12) / 12;
/** A blow that dies away without coming back. */
export const jolt = (since: number): number => (since < 0 ? 0 : (1 - clamp(since / 0.3)) ** 3);

/** Something that can be tapped, in whatever units are being drawn in. */
export const touch = (stage: Stage, id: string, label: string, x: number, y: number, w: number, h: number, act: () => void): boolean => {
  const [sx, sy, k] = stage.paper.where(x, y);
  return stage.spot(id, label, sx, sy, w * k, h * k, act);
};

const DUSK = mix3(INK.beetroot, INK.raspberry, 0.34);
/** Upstairs first. The one above the door is always there, the others where the street is wide enough. */
export const WINDOWS = [[200, -985], [640, -985], [1010, -420], [1080, -985], [1450, -420], [1520, -985], [1890, -420]] as const;
const SIGN = { x: 590, y: -492 } as const;
/** Where the letterbox and the cat flap are on the door. */
export const SLOT = { x: 214, y: -334 } as const;
export const FLAP = { x: 240, y: -150 } as const;

export const wall = ({ stage: { paper } }: Crew, { ajar, party, away, dark, edges, room }: Now): void => {
  const { left, right, bottom } = edges;
  const night = Math.max(party, away);
  const brick = mix3(mix3(INK.beetroot, DUSK, ajar), mix3(INK.aubergine, INK.night, 0.35), night);
  paper.rect(200, -600, 9000, 5000, { c: brick, c2: mix3(brick, INK.aubergine, 0.17), pattern: 'bricks', repeat: 62, z: 0, shade: 0 });
  for (let i = 0; i < 34; i++) {
    const row = Math.floor(hash(i, 1) * 22);
    const column = Math.floor(hash(i, 2) * 11) - 1;
    const x = 62 * (column * 2 + (row % 2 ? 1 : 0)) + 14;
    if (x > -110 && x < 510 && row < 13) continue;
    paper.rect(x, -31 - row * 62, 116, 54, { c: mix3(brick, INK.raspberry, 0.1 + hash(i, 3) * 0.22), z: 2.5, off: 4, seed: i });
  }

  // Only in the picture once the camera has gone back.
  const glass = mix3(INK.straw, INK.night, dark);
  if (away > 0.01) for (const [x, y] of lit(room, edges)) {
    paper.rect(x, y, 216, 256, { c: INK.white, z: 7, off: 5, seed: x });
    paper.rect(x, y, 172, 212, { c: glass, z: 7.5, on: 7, off: 3, seed: x + 1 });
    if (x !== 200) {
      paper.rect(x, y, 172, 12, { c: INK.white, z: 9, on: 7, off: 1 });
      paper.rect(x, y, 12, 212, { c: INK.white, z: 9, on: 7, off: 1 });
    }
    paper.rect(x, y + 134, 250, 26, { c: INK.snow, z: 14, off: 3, seed: x + 2 });
  }

  const street = mix3(mix3(INK.aubergine, mix3(INK.aubergine, INK.beetroot, 0.4), ajar), INK.night, night);
  paper.rect((left + right) / 2, 26 + (bottom + 900) / 2, right - left + 2400, bottom + 900, { c: street, z: 5, off: 5 });
};

/** The windows there is room for. None of them ends up behind the words. */
export const lit = (room: Rect, edges: Edges): readonly (readonly [number, number])[] => WINDOWS.filter(([x], i) => i < 3 || (x + 150 < edges.right && x - 150 > room.x));

export const inside = ({ stage: { paper, still }, p }: Crew, { f, ajar, party, dark, angle }: Now, draw: () => void): void => {
  if (angle <= 0.01) return;
  // Whoever is in there turns the light off before looking out.
  const light = mix3(mix3(INK.marigold, INK.night, smooth(ajar, 0, 0.3)), INK.straw, party);
  paper.clip(0, -DOOR.h, DOOR.w, DOOR.h);
  paper.rect(200, -365, 440, 760, { c: mix3(light, INK.night, dark), z: 0, shade: 0 });
  if (party > 0) paper.put(p.rays, 236, -330, { c: mix3(mix3(INK.straw, INK.white, 0.62), INK.night, dark), z: 1, shade: 0, a: party, r: still ? 0 : f.t * 0.06 });
  paper.rect(200, -26, 440, 52, { c: mix3(mix3(INK.poppy, INK.aubergine, smooth(ajar, 0, 0.3) * (1 - party)), INK.night, dark), z: 1, off: 2 });
  draw();
  paper.clip();
};

/** `eyes` and `goose` draw whoever is behind the two flaps, `slot` and `cat` say how far those are lifted. */
export const door = ({ stage: { paper }, p, leaf }: Crew, { angle, knock }: Now, slot: number, eyes: () => void, cat: number, goose: () => void): void => {
  leaf.rect(200, -365, DOOR.w, DOOR.h, { c: INK.leaf, z: 2, off: 2, seed: 3 });
  const panel = { c: mix3(INK.leaf, INK.bottle, 0.42), z: 3 };
  leaf.put(p.arch, 108, -515, panel);
  leaf.put(p.arch, 292, -515, panel);
  leaf.rect(200, -140, 330, 220, panel);
  leaf.put(p.ring, 250, -434 - knock * 16, { c: INK.straw, z: 9 + knock * 14, on: 3, s: 0.82 });
  leaf.put(p.hub, 250, -464, { c: INK.poppy, z: 12, on: 3 });

  leaf.rect(FLAP.x, -88, 134, 142, { c: INK.straw, z: 5, off: 3 });
  leaf.rect(FLAP.x, -88, 110, 118, { c: INK.night, z: 5.5, on: 5, off: 2 });
  if (cat > 0) {
    paper.clip(FLAP.x - 55, -147, 110, 118);
    goose();
    paper.clip();
    paper.put(p.cat, FLAP.x, FLAP.y, { c: INK.marigold, c2: INK.straw, z: 12, on: 5, rx: cat * 1.32 });
  } else leaf.put(p.cat, FLAP.x, FLAP.y, { c: INK.marigold, z: 7 });

  leaf.rect(SLOT.x, SLOT.y, 206, 78, { c: INK.marigold, z: 5, off: 3, seed: 4 });
  leaf.rect(SLOT.x, SLOT.y, 172, 46, { c: INK.night, z: 5.5, on: 5, off: 2, seed: 7 });
  if (slot > 0.02) {
    paper.clip(SLOT.x - 84, SLOT.y - 22, 168, 44);
    eyes();
    paper.clip();
  }
  if (angle < 0.02) paper.put(p.flap, SLOT.x, SLOT.y - 25, { c: INK.straw, c2: INK.marigold, z: 9, on: 5, rx: slot * 1.32 });
  else leaf.put(p.flap, SLOT.x, SLOT.y - 25, { c: INK.straw, z: 7 });
};

export const front = ({ stage: { paper }, p }: Crew, { party }: Now): void => {
  paper.rect(-22, -372, 46, 760, { c: INK.white, z: 6, off: 4, seed: 2 });
  paper.rect(422, -372, 46, 760, { c: INK.white, z: 6, off: 4, seed: 5 });
  paper.rect(200, -754, 536, 52, { c: INK.white, z: 8, off: 4, seed: 6 });
  paper.put(p.crest, 200, -778, { c: INK.white, z: 5 });
  paper.rect(200, 18, 560, 40, { c: INK.snow, z: 9, off: 4, seed: 8 });

  // The mat is pleased to see nobody until somebody has been let in.
  const turned = smooth(party, 0.1, 0.9);
  const spun = Math.sin(turned * Math.PI);
  paper.push(160, 70, 0.02 + (1 - turned) * Math.PI, 1 - spun * 0.45);
  paper.put(p.mat, 0, 0, { c: INK.poppy, z: 7 + spun * 60, on: 5 });
  paper.put(p.smile, 0, 6, { c: INK.straw, z: 7.6 + spun * 60, on: 7, s: 0.62 });
  for (const m of [-1, 1]) paper.rect(m * 24, -14, 11, 17, { c: INK.straw, z: 7.6 + spun * 60, on: 7, off: 2 });
  paper.pop();
};

export const lamp = ({ stage: { paper }, p }: Crew, dark: number): void => {
  paper.rect(SIGN.x, -668, 12, 60, { c: INK.straw, z: 12, off: 1 });
  paper.put(p.hub, SIGN.x, -606, { c: mix3(INK.straw, INK.petrol, dark), z: 12, s: 1.05 });
  paper.put(p.shade, SIGN.x, -636, { c: INK.poppy, z: 20 });
  if (dark < 1) paper.glow(SIGN.x, -590, 230, INK.straw, 0.2 * (1 - dark));
};

export interface Sign {
  /** Draws the sign as it is on this page, and turns it over where it changes. */
  draw(f: Frame): void;
}

/** The sign beside the door. A page that says nothing about it leaves it alone. */
export const sign = (stage: Stage, plates: readonly (string | undefined)[]): Sign => {
  const { paper } = stage;
  const texts = plates.map((_, i) => plates.slice(0, i + 1).findLast((t) => t !== undefined));
  // What would get small in wide letters is set in narrow ones, and then so is the rest of it.
  const narrow = plates.some((t) => t !== undefined && 186 / wide(t, false) < 50);
  const size = new Map(texts.map((t = '') => [t, Math.min(88, (88 * 186) / Math.max(1, stage.write(t, 0, 0, 88, { a: 0 }, { align: 'middle', narrow })))]));
  return {
    draw: (f) => {
      const next = f.on.findIndex((v, i) => i > 0 && v > 0 && v < 1 && texts[i] !== texts[i - 1]);
      const e = next > 0 ? smooth(f.on[next] ?? 0, 0.1, 0.9) : 1;
      const text = texts[next > 0 ? (e < 0.5 ? next - 1 : next) : Math.max(0, f.beat)];
      if (text === undefined) return;
      const rx = (e < 0.5 ? e : e - 1) * Math.PI;
      const big = size.get(text) ?? 88;
      paper.rect(SIGN.x, SIGN.y, 238, 142, { c: INK.night, z: 14, off: 4, rx });
      paper.rect(SIGN.x, SIGN.y, 220, 124, { c: INK.white, z: 14.5, on: 14, off: 3, rx, shade: 0 });
      paper.rect(SIGN.x, SIGN.y, 206, 110, { c: INK.night, z: 15, on: 14.5, off: 3, rx, shade: 0 });
      stage.write(text, SIGN.x, SIGN.y + big * 0.34, big, { c: INK.white, z: 17, on: 15, rx }, { align: 'middle', narrow });
    },
  };
};

/** How far the picture is from one place to another, for a camera that only slides and zooms. */
export interface Shot {
  readonly x: number;
  readonly y: number;
  readonly k: number;
}

/** Fits a part of the street into a room, standing on its floor. */
export const shot = (room: Rect, [x0, x1, y0, y1]: readonly [number, number, number, number]): Shot => {
  const k = Math.min(room.w / (x1 - x0), room.h / (y1 - y0));
  return { k, x: room.x + room.w / 2 - ((x0 + x1) / 2) * k, y: room.y + room.h - y1 * k };
};

export const between = (a: Shot, b: Shot, t: number): Shot => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), k: lerp(a.k, b.k, t) });
