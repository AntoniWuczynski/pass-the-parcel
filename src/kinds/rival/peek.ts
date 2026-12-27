import { type Outline, cut, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { type Point, type RGB, clamp, follow, glide, hash, leave, lerp, settle, smooth, wobble } from '../../math.js';
import { DOLL } from './costume.js';
import { type Hearts, type Pen, SPREAD, type Times, lettered, pour } from './hearts.js';
import { type Act, type Board, type Company, type Crop, type Moment, TAPE, across, blink, fall, heartShape, inBox, keyed, pawShape, roomIn, spare, stretched, tapeShape, torn, trim, twos } from './parts.js';

/** A hole somebody made, a patch somebody hoped would do, and somebody still in there. */

const HOLE = { x: 400, y: 268 } as const;
const HEAD = { size: 1.95, chin: 358 } as const;
/** Seconds the tape holds. */
const PATIENCE = 4;
/** Seconds a heart is in the air. */
const FLIGHT = 0.85;

/** All of it, all but the label, then the label beside the hole, and for a very low room the hearts beside it as well. */
const CROPS = [[50, 0, 680, 790], [66, 54, 648, 590], [10, 120, 970, 524], [60, 20, 1200, 490]] as const satisfies readonly Crop[];
const BESIDE = 2;
const LOW = 3;
/** How high a room above the words has to be for the hearts to go under the hole, as a share of its width. */
const STACKED = 0.43;
/** A number on its own may stand to the right of the hole there: from here on, and up to here. */
const CORNER = [690, 290] as const;
/** For each of them: where the hearts begin, how high they may be heaped, and the size of the goose. */
const CLOSE = [[50, 470, 150], [66, 464, 126], [66, 464, 126], [706, 40, 132]] as const;
/** How much of the last one the hole and the goose take. */
const HOLED = 880;
/** Letters should be this large, in CSS pixels, and never smaller than that. */
const READABLE = 12.5;
const TINY = 11.2;
/** On a tall screen the name of the chapter takes this many of them. */
const NAMED = 74;
/** Who it is from, in the corner above the hearts: its size, how far they have to stay below it, and from which scale on it can be read. */
const FROM = { size: 1.35, room: 126, legible: 0.3 } as const;

const RAGGED: Outline = pts('-262,-20 -226,-92 -168,-108 -150,-168 -72,-150 -20,-196 46,-158 118,-184 158,-120 232,-104 236,-34 274,22 214,72 206,136 124,140 82,190 4,158 -66,192 -112,148 -190,150 -204,84 -266,48');
/** Which edges of the hole were folded back, and how far. */
const FOLDED = [[1, [-226, -176]], [5, [116, -262]], [8, [286, -152]], [15, [12, 272]], [19, [-300, 176]]] as const satisfies readonly (readonly [number, Point])[];
/** This one hangs down to where the hearts may be, just like the tail: from left to right, and how low. */
const LOWEST = { flap: 3, left: 388, right: 492, low: 552 } as const;
const SHEET: Outline = pts('-392,-1400 1500,-1400 1500,532 -386,520');
/** The sheet is cut off cleanly here and goes on as plain paper, for windows wider than that. */
const SEAM = 1860;
/** How long each piece of torn edge is, and where the sheet begins on the left at that height. */
const HEM = 1240;
const EDGE = 12;
/** In a low room the picture may get this wide, and with it this small, for the sake of the lettering. */
const WIDEST = 1700;
/** Seconds each heap has the line below to itself. */
const TURN = 1.9;
/** Ways for a tail to hang out of it: where it starts, where the edge of the hole is, and what it covers from left to right. */
const TAILS = [[512, true, 402, 452, 612], [624, false, 402, 526, 690], [193, true, 404, 130, 292]] as const;
/** Tape: x, y, turn, length. */
const STRIPS = [[-206, -6, 1.36, 1.25], [214, 14, 1.75, 1.3], [-24, -226, 0.16, 1.2], [-268, -132, -0.72, 0.95], [262, -196, 0.6, 1], [-236, 226, 0.5, 1.05], [96, 256, -0.14, 1.2], [276, 176, -0.8, 0.95]] as const;

export const peekAct = ({ stage, env, letters, cat, rival, after }: Company, times: Times | undefined): Act => {
  const { atlas, paper, sound } = stage;
  const inside = torn(RAGGED, 26, 7, 5);
  const sheet = cut(atlas, [torn(SHEET, 34, 8, 2), inside], 660);
  const fibre = cut(atlas, [torn(SHEET, 30, 13, 9), inside.map(([x, y], i) => [x * (0.955 + hash(i) * 0.03), y * (0.94 + hash(i, 2) * 0.04)] as const)], 660);
  const flaps = FOLDED.map(([from, tip], i) => {
    const a = RAGGED[from] ?? [0, 0];
    const b = RAGGED[from + 1] ?? [0, 0];
    return cut(atlas, [torn([a, [lerp(a[0], tip[0], 0.55), lerp(a[1], tip[1], 0.55) - 6], tip, [lerp(b[0], tip[0], 0.6) + 5, lerp(b[1], tip[1], 0.6)], b], 18, 3, i + 1)], 110);
  });
  const patches = [
    { shape: cut(atlas, [torn(pts('-290,-104 -40,-138 262,-112 286,-6 120,34 -90,18 -276,44'), 30, 4, 6)], 260), x: 6, y: -84, r: 0.03, look: { c: INK.tissue, c2: INK.pink, pattern: 'stripes', repeat: 46 }, off: [-0.15, 0.35] },
    { shape: cut(atlas, [torn(pts('-280,-58 -60,-34 140,-62 278,-36 262,108 40,142 -250,116'), 30, 4, 7)], 260), x: -4, y: 106, r: -0.04, look: { c: INK.raspberry, c2: INK.beetroot, pattern: 'gingham', repeat: 58 }, off: [0.5, 0.1] },
  ] as const;
  const tapes = [tapeShape(atlas, 1), tapeShape(atlas, 2)];
  /** Where the picture has to stop early, the sheet is torn off there. */
  const hem = cut(atlas, [torn(pts('-656,-44 656,-44 656,0 -656,0'), 30, 6, 4)], 300);
  const heart = heartShape(atlas);
  const paw = pawShape(atlas);
  const pen: Pen = { wide, number: env.number };

  const lettering = typeof times === 'object' ? lettered(times, pen) : 0;

  let since = -1;
  let waited = 0;
  let pulling: Point | null = null;
  let pullX = 0;
  let pullY = 0;
  let side = -1;
  let headX = -46;
  let lids = 0;
  /** Seconds it has been hiding. */
  let hidden = 9;
  /** Where it can be touched: middle and reach. */
  let face: readonly [number, number, number] = [0, 0, 0];
  let poked = { x: 0, y: 0, t: 9 };
  let made = '';
  let heaps: Hearts = { hearts: [], signs: [], turns: [], sunk: false, below: 0, worth: 1 };
  let floor = 774;
  let tail: (typeof TAILS)[number] | undefined = TAILS[0];
  let hanging = true;
  let least = 24;
  let start = 0;
  /** How near is near enough for a finger. */
  let reach = 44;

  const burst = (): void => {
    if (since >= 0) return;
    since = stage.still ? 99 : 0;
    pulling = null;
    sound.hit('tear');
  };
  const onPatch = (x: number, y: number): boolean => since < 0 && inBox(x, y, HOLE.x - 300, HOLE.y - 260, HOLE.x + 310, HOLE.y + 280);
  const hide = (): void => {
    hidden = 0;
    side = -side;
    sound.hit('flutter');
  };

  /** Whether there is room for the label that says who from. */
  const signed = (b: Board): boolean => !b.crop || (b.crop >= BESIDE && b.px > FROM.legible);
  const begins = (b: Board): number => (b.tall || b.crop ? (CLOSE[b.crop] ?? CLOSE[0])[0] : 8);

  const arrange = (b: Board): void => {
    const key = `${b.crop}|${b.end}|${Math.round(b.px * 100)}|${b.tall}`;
    if (key === made) return;
    made = key;
    const [, top, goose] = CLOSE[b.crop] ?? CLOSE[0];
    const x = begins(b);
    const end = b.tall || b.crop ? b.end : 776;
    least = Math.max(23, READABLE / b.px);
    reach = Math.max(44, 26 / b.px);
    const base = b.hem - 16;
    // First without a key. Most need none.
    for (const key of [0, 1]) {
      const from = x + Math.max(goose + 6, key * (goose * 0.4 + least * (wide(`= ${env.number(heaps.worth)}`) + 0.6)));
      const places = [[from, top + (b.crop === LOW && signed(b) ? FROM.room : 0)] as const, ...(typeof times === 'number' && b.crop === BESIDE ? [CORNER] : [])];
      const poured = places.map(([left, high]) => {
        const [w, h] = [end - 6 - left, base - high];
        return pour(times, { x: left, w, h, least, tiny: TINY / b.px, most: clamp((w * h * b.px * b.px) / 200, 60, 260) }, pen);
      });
      start = from;
      heaps = poured.reduce((one, other) => ((other.signs[0]?.size ?? 0) > (one.signs[0]?.size ?? 0) ? other : one));
      if (heaps.worth === 1) break;
    }
    floor = base - heaps.below;
    const filled = [
      ...heaps.signs.map((s) => [s.x, (wide(s.text, s.narrow) * s.size) / 2, s.y - s.size * 0.72] as const),
      ...heaps.hearts.map((h) => [h.x, 20 * h.s, h.y - 18 * h.s] as const),
    ];
    const free = (left: number, right: number, low: number): boolean => b.crop !== LOW && filled.every(([x, half, y]) => floor + y > low || x + half < left || x - half > right);
    tail = TAILS.find(([, , , left, right]) => free(left, right, 572));
    hanging = free(LOWEST.left, LOWEST.right, LOWEST.low);
  };

  /** Which heap has its turn: the one that is pointed at, or the next one. */
  const turned = ({ b, hand, now }: Moment): number => {
    const { turns, hearts } = heaps;
    const at = poked.t < TURN * 2 ? poked.x : now && hand.here && hand.x > (CLOSE[b.crop] ?? CLOSE[0])[0] ? hand.x : null;
    if (at !== null) return turns.reduce((best, t, i) => (Math.abs(t.x - at) < Math.abs((turns[best]?.x ?? 0) - at) ? i : best), 0);
    if (!stage.still) return Math.floor(Math.max(0, since - SPREAD) / TURN) % turns.length;
    const counts = turns.map((_, i) => hearts.filter((h) => h.heap === i).length);
    return counts.indexOf(Math.max(...counts));
  };

  const onHeap = (x: number, y: number): boolean => {
    const down = y - floor;
    return (heaps.turns.length > 0 && inBox(x, y, start, 0, Infinity, floor + heaps.below + 16))
      || heaps.hearts.some((h) => Math.hypot(x - h.x, down - h.y) < reach)
      || heaps.signs.some((s) => Math.abs(x - s.x) < Math.max(reach, (wide(s.text, s.narrow) * s.size) / 2) && down > s.y - s.size && down < s.y + 16);
  };

  const signs = (drop: number): void => {
    for (const { text, x, y, size } of heaps.signs)
      letters.write(text, x, floor + y + drop, size, { c: INK.beetroot, a: smooth(since, SPREAD * 0.8, SPREAD * 0.8 + 0.5), z: 11, on: 10 }, 'middle');
  };
  /** A number behind the hearts it stands in. Its commas lie in front of them, or they would pass for points. */
  const figure = (drop: number, front: boolean): void => {
    for (const { text, x, y, size } of heaps.signs) {
      const line = floor + y + drop + (1 - settle((since - 0.3) / 0.9)) * (size + 80);
      if (!front) stage.write(text, x, line, size, { c: INK.beetroot, z: 12, on: 10 }, { align: 'middle' });
      else for (const { index } of text.matchAll(/,/g)) stage.write(',', x + (wide(text.slice(0, index), false) - wide(text, false) / 2) * size, line, size, { c: INK.beetroot, z: 19, on: 14 });
    }
  };

  const outpour = (m: Moment, drop: number): void => {
    if (heaps.sunk) figure(drop, false);
    const { b, hand } = m;
    const { hearts, turns } = heaps;
    const turn = turns.length ? turned(m) : -1;
    const said = turns[turn];
    if (said) {
      const [size, y] = [heaps.below / 0.98, floor + heaps.below + drop];
      const all = (wide(said.figure) + 0.28 + wide(said.label)) * size;
      const left = clamp(said.x - all / 2, start, b.end - 6 - all);
      const a = smooth(since, SPREAD * 0.8, SPREAD * 0.8 + 0.5);
      letters.write(said.figure, left, y, size, { c: INK.raspberry, a, z: 11, on: 10 });
      letters.write(said.label, left + all, y, size, { c: INK.beetroot, a, z: 11, on: 10 }, 'right');
    }
    const hop = Math.sin(clamp(poked.t / 0.5) * Math.PI);
    for (let i = 0; i < hearts.length; i++) {
      const h = hearts[i];
      if (!h) continue;
      const u = clamp((since - h.late - 0.05) / FLIGHT);
      if (u <= 0) continue;
      const x0 = HOLE.x + (hash(i, 8) - 0.5) * 330;
      const y0 = HOLE.y + (hash(i, 9) - 0.5) * 150;
      const air = 1 - u;
      const near = Math.max(hand.here ? clamp(1 - Math.hypot(hand.x - h.x, hand.y - floor - h.y) / 74) : 0, hop > 0 ? clamp(1.3 - Math.hypot(poked.x - h.x, poked.y - floor - h.y) / 90) * hop * (0.8 + hash(i, 14) * 2.2) : 0);
      look.c = h.heap === turn ? INK.beetroot : h.c;
      look.r = h.r + air * (hash(i, 11) - 0.5) * 9 + near * 0.3;
      look.rx = air * (hash(i, 12) - 0.5) * 4;
      look.z = 12 + hash(i, 13) * 4 + Math.sin(u * Math.PI) * 130 + near * 16;
      look.on = 10;
      look.s = h.s * (1 + near * 0.12);
      look.seed = i % 31;
      paper.put(heart, lerp(x0, h.x, u), lerp(y0, floor + h.y, u * u) + drop - Math.sin(u * Math.PI) * (150 + hash(i, 10) * 210) * air - near * 9, look);
    }
    if (heaps.sunk) figure(drop, true);
    else signs(drop);
  };

  /** Stuck on by whoever taped it up. It says who from, as far as a paw can. */
  const label = (b: Board, drop: number): void => {
    const name = rival ? Math.min(32, 176 / wide(rival)) : 0;
    const [w, h] = rival ? [206, 88] : [136, 58];
    const [x, y, size] = b.crop === BESIDE ? [722, 140, 1.15] : b.crop ? [CLOSE[LOW][0] + 10, 24, FROM.size] : [56, Math.max(-30 - spare(b) * 1.4, b.tall ? b.top + NAMED / b.px : -Infinity), 1];
    paper.push(x + (w / 2) * size, y + (h / 2) * size + drop, -0.055, size);
    paper.rect(0, 0, w, h, { c: INK.white, z: 13, on: 10, off: 4, seed: 5 });
    letters.write(env.say.from, 14 - w / 2, 34 - h / 2, 23, { c: INK.raspberry, z: 13.6, on: 13 });
    paper.put(paw, w / 2 - 34, 30 - h / 2, { c: INK.aubergine, z: 13.4, on: 13, r: 0.3, s: 0.86 });
    if (rival) letters.write(rival, 14 - w / 2, h / 2 - 17, name, { c: INK.beetroot, z: 13.8, on: 13 });
    paper.pop();
  };

  return {
    crops: () => {
      const [whole, closer, beside, [x, y, w, h]] = CROPS;
      const room = roomIn(stage);
      const under = stretched(stage, beside);
      if (!stage.tall) return [whole, whole, under];
      const pixels = room.w * stage.view.k;
      const asked = (HOLED * pixels) / Math.max(1, pixels - TINY * lettering);
      return [whole, closer, room.h > room.w * STACKED ? under : closer, stretched(stage, [x, y, asked < WIDEST ? Math.max(w, asked) : w, h])];
    },
    begin: () => {
      waited = 0;
    },
    draw: (m) => {
      const { f, b, hand, go, now, next } = m;
      if (go >= 1) {
        since = 99;
        return;
      }
      const [, , goose] = CLOSE[b.crop] ?? CLOSE[0];
      arrange(b);
      if (now) waited += f.dt;
      else if (go > 0 && since < 0) since = 60;
      if (now && since < 0 && waited > PATIENCE && !pulling) burst();
      if (since >= 0) since += f.dt;
      hidden += f.dt;
      poked.t += f.dt;

      if (pulling) {
        const dx = hand.x - pulling[0];
        const dy = hand.y - pulling[1];
        const give = 1 / (1 + Math.hypot(dx, dy) / 260);
        pullX = follow(pullX, dx * give, 18, f.dt);
        pullY = follow(pullY, dy * give, 18, f.dt);
        if (Math.hypot(dx, dy) > 130) burst();
        else if (!hand.down) pulling = null;
      } else {
        pullX = follow(pullX, 0, 9, f.dt);
        pullY = follow(pullY, 0, 9, f.dt);
      }
      const drop = leave(go) * 1180;
      const open = since >= 0;

      // Whoever it is does not like to be looked at from close by.
      const quick = stage.still ? 1e3 : 1;
      const close = hand.here && now && Math.hypot(hand.x - HOLE.x - headX, (hand.y - HEAD.chin + 78) * 1.2) < (open ? 120 : 150);
      lids = follow(lids, close || blink(f.t, 0.83) ? 1 : 0, 16 * quick, f.dt);
      if (lids > 0.97 && close && !open) side = hand.x > HOLE.x ? -1 : 1;
      headX = follow(headX, open ? (hidden < 2.6 ? side * 84 : 0) : side * 62, (close || open ? 5 : 1.6) * quick, f.dt);
      const dx = hand.here ? clamp((hand.x - HOLE.x - headX) / 260, -1, 1) : wobble(f.t * 0.7) * 0.8;
      const dy = hand.here ? clamp((hand.y - HEAD.chin + 78) / 260, -1, 1) : 0.2;
      const ducked = smooth(hidden, 0, 0.22) * (1 - smooth(hidden, 1.1, 1.7)) * 300;

      paper.rect(HOLE.x, HOLE.y + drop, 660, 430, { c: INK.night, z: 0.2, shade: 0 });
      if (go > 0 && after?.view === 'costume' && next) {
        // The sheet falls, and there is a whole cat behind it.
        const e = glide(go / 0.8);
        const [x, y] = across(next, b, DOLL.x, DOLL.y);
        const tall = (DOLL.size * next.s) / b.s;
        const size = lerp(HEAD.size, tall, e);
        const under = b.hem - 4 + drop;
        if (e < 1) {
          if (under < b.bottom) paper.clip(b.left, b.top, b.right - b.left, under - b.top);
          cat.doll(paper, lerp(HOLE.x + headX, x, e), lerp(HEAD.chin, y - 338 * tall, e) + 338 * size, size, f.t, { dx, dy });
          trim(paper, b);
        }
      } else cat.front(paper, HOLE.x + headX, HEAD.chin + wobble(f.t * 0.8, 3) * 3 + drop + ducked, f.t, { dx, dy, lids }, { z: 1 }, 0, HEAD.size);

      const turn = leave(go) * -0.1;
      // Pieces meet at whole pixels, or there would be a gap or a double shadow between them.
      const down = (y: number): number => b.top + Math.round((y - b.top) * b.px) / b.px;
      const along = (x: number): number => b.left + Math.round((x - b.left) * b.px) / b.px;
      const under = b.crop ? down(b.hem - 12 + drop) : b.tall ? b.hem + 26 : b.bottom;
      const seam = along(SEAM);
      if (b.right > seam) {
        paper.clip(seam, b.top, b.right - seam, under - b.top);
        paper.push(HOLE.x, HOLE.y + drop, turn);
        // From the same middle, or the grain would not match.
        paper.rect(0, 0, (b.right - HOLE.x + 100) * 2, 3000, { c: INK.pink, z: 10, on: 8 });
        paper.pop();
      }
      paper.clip(b.left, b.top, Math.min(b.right, seam) - b.left, under - b.top);
      paper.push(HOLE.x, HOLE.y + drop, turn);
      paper.put(fibre, 0, 0, { c: INK.snow, z: 9 });
      paper.put(sheet, 0, 0, { c: INK.pink, z: 10, on: 8 });
      flaps.forEach((flap, i) => { if (hanging || i !== LOWEST.flap) paper.put(flap, 0, 0, { c: INK.snow, z: 19, on: 10 }); });
      paper.pop();
      // The tail flops out as soon as the tape is off.
      if (tail && since > 0.7) {
        const [x, left, edge] = tail;
        const rim = edge + drop;
        paper.clip(b.left, rim, b.right - b.left, Math.max(0, Math.min(b.bottom, under) - rim));
        cat.tail(paper, x, HOLE.y + 104 + drop - (1 - settle((since - 0.7) / 0.7)) * 200, f.t, { z: 13, on: 10, r: left ? Math.PI - 0.1 : Math.PI + 0.1, mirror: left, s: 1.06 }, 4);
      }
      if (b.crop)
        for (let x = EDGE; x < b.right; x += HEM) {
          paper.clip(along(x), under, along(x + HEM) - along(x), down(under + 40) + 8 / b.px - under);
          paper.put(hem, x + HEM / 2, under + 16, { c: INK.snow, z: 9, mirror: true });
          paper.put(hem, x + HEM / 2, under + 12, { c: INK.pink, z: 10, shade: 0 });
        }
      trim(paper, b);
      if (signed(b)) label(b, drop);

      paper.push(HOLE.x, HOLE.y + drop, turn);
      const nervous = open || stage.still ? 0 : smooth(waited, 2.4, PATIENCE) * Math.sin(twos(f.t) * 47) * 3.4;
      patches.forEach((p, i) => {
        const u = since - i * 0.12;
        if (u > 1.1) return;
        const t = Math.max(0, u);
        const [ox, spin] = p.off;
        paper.put(p.shape, p.x + pullX * 0.7 + ox * t * 520, p.y + pullY * 0.7 + nervous + fall(t) * 1500 - t * 260, {
          ...p.look, z: 14 + i * 2 + Math.hypot(pullX, pullY) * 0.2 + t * 170, on: 10, r: p.r + pullX * 0.0006 + spin * t * 2.2, rx: t * 1.9,
        });
      });
      STRIPS.forEach(([x, y, r, s], i) => {
        const shape = tapes[i % 2];
        const u = since - hash(i, 3) * 0.3;
        if (!shape || u > 1.2) return;
        const t = Math.max(0, u);
        paper.put(shape, x + pullX * 0.35 + (x > 0 ? 1 : -0.2) * t * 330, y + pullY * 0.35 - t * 320 + fall(t) * 1500, { ...TAPE, z: 18 + t * 220, on: 14, r: r + t * (hash(i, 4) - 0.5) * 7, rx: t * 3.4, s });
      });
      paper.pop();

      // The goose has the next piece ready.
      const gx = begins(b) + (b.tall || b.crop ? 0 : 8) + goose * 0.52;
      const stands = floor + drop;
      const tape = tapes[0];
      stage.goose(gx, stands, goose, { pose: 'stand', flip: true, z: 16, on: 10 });
      if (tape) paper.put(tape, gx + goose * 0.45, stands - goose * 0.68, { ...TAPE, z: 24, on: 10, r: 1.44 + wobble(twos(f.t), 2) * 0.05, s: (goose / 150) * 0.44 });
      if (open) {
        outpour(m, drop);
        if (heaps.worth > 1) {
          const a = smooth(since, SPREAD * 0.8, SPREAD * 0.8 + 0.5);
          const text = `= ${env.number(heaps.worth)}`;
          letters.write(text, gx - goose * 0.12, floor + least * 0.98 + drop, least, { c: INK.beetroot, z: 11, on: 10, a });
          paper.put(heart, gx - goose * 0.12 - least * 0.5, floor + least * 0.66 + drop, { c: INK.raspberry, z: 11.5, on: 10, a, s: least / 46 });
        }
      }
      const { size } = HEAD;
      face = [HOLE.x + headX, HEAD.chin - 74 * size, 100 * size];
      if (!now) return;
      if (!open) keyed(stage, b, 'rival-open', env.say.rivalOpen, HOLE.x, HOLE.y, 520, 360, burst);
      else keyed(stage, b, 'rival-cat', env.say.rivalCat, face[0], face[1], 140 * size, 130 * size, hide);
    },
    tap: (x, y) => {
      if (onPatch(x, y)) burst();
      else if (since < 0) return false;
      else if (Math.hypot((x - HOLE.x) / 270, (y - HOLE.y) / 190) < 1 || Math.hypot(x - face[0], y - face[1]) < face[2]) hide();
      else if (onHeap(x, y)) {
        poked = { x, y, t: 0 };
        sound.hit('flutter');
      } else return false;
      return true;
    },
    grab: (x, y) => {
      if (!onPatch(x, y)) return false;
      pulling = [x, y];
      return true;
    },
  };
};

/** Reused for every heart, every frame. */
const look: { c?: RGB; r?: number; rx?: number; z?: number; on?: number; s?: number; seed?: number } = {};
