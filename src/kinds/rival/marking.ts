import { cut, disc, pts } from '../../cut.js';
import { INK } from '../../ink.js';
import { wide } from '../../lettering.js';
import { clamp, follow, glide, hash, leave, lerp, mix3, settle, wobble } from '../../math.js';
import { type Marked, type Stroke, corrected } from './homework.js';
import { type Act, type Board, type Company, type Crop, type Moment, type Page, WOOD, WOOD_EDGE, WOOD_GRAIN, blink, button, cordShape, hoofShape, inBox, keyed, landed, nailShape, pawShape, spare, stretched, trim, twos } from './parts.js';

/** One of the two marks the other one's homework, under the eyes of the family of whoever wrote it. */

type Marking = Extract<Page, { readonly view: 'marking' }>;

const CROPS = [[50, 0, 680, 790], [96, 184, 610, 472], [70, 300, 700, 186]] as const satisfies readonly Crop[];
/** The one for a low room, where the sheet lies across and every remark has a line to itself. */
const LOW = 2;
/** Beside the words there has to be room for a tail. */
const BESIDE = { cat: [[6, 0, 734, 790], [86, 192, 644, 464]], donkey: [[-130, 0, 870, 790], [-130, 232, 860, 424]] } as const satisfies Record<string, readonly Crop[]>;

interface Setup {
  /** Where the one with the pencil is, and how large. */
  readonly who: readonly [number, number, number];
  /** The sheet: left, right, the top of the table, and where it ends. */
  readonly sheet: readonly [number, number, number, number];
  readonly goose: readonly [number, number, number];
}
const SETUPS: Readonly<Record<'cat' | 'donkey', readonly Setup[]>> = {
  cat: [
    { who: [232, 574, 1.3], sheet: [430, 676, 350, 738], goose: [604, 362, 112] },
    { who: [226, 732, 1.3], sheet: [424, 696, 310, 700], goose: [624, 322, 100] },
    { who: [138, 858, 1.5], sheet: [300, 660, 262, 540], goose: [80, 516, 130] },
  ],
  donkey: [
    { who: [176, 768, 400], sheet: [448, 694, 350, 738], goose: [622, 362, 112] },
    { who: [170, 768, 400], sheet: [436, 700, 310, 700], goose: [630, 322, 100] },
    { who: [36, 690, 420], sheet: [300, 660, 262, 540], goose: [80, 516, 130] },
  ],
};
/** Frames on the wall: middle, size, how crooked. The last one is not family. */
const FRAMES = {
  cat: [[500, 124, 158, 186, -0.012], [668, 96, 118, 128, 0.014], [708, 248, 82, 100, 0.17]],
  donkey: [[238, 128, 158, 186, -0.012], [418, 92, 118, 128, 0.014], [574, 138, 112, 132, 0.075]],
} as const;
const INKS = [INK.beetroot, INK.raspberry, INK.bottle] as const;

/** Red marks somebody has added by hand. */
const MOST = 60;
/** A pencil that has been chewed on for some time: its size, and how far it sticks out of a mouth at most. */
const CHEWED = 0.8;
const BITE = 198;

export const markingAct = ({ stage, env, letters, cat, donkey, costume, rival, before }: Company, { by = 'cat', mark, notes = [] }: Marking): Act => {
  const { atlas, paper, sound, still } = stage;
  const poly = (list: string, res = 90) => cut(atlas, [pts(list)], res);
  const seat = poly('-92,-12 -60,-22 62,-22 94,-11 88,8 -84,9', 110);
  const leg = poly('-9,0 9,0 6,200 -5,200', 110);
  const slab = poly('28,0 1500,0 1500,46 0,46', 300);
  const curl = poly('-104,-13 103,-15 107,3 100,14 -101,15 -107,1', 120);
  const head = poly('-88,-23 92,-23 106,24 -104,24', 120);
  const nail = nailShape(atlas);
  const cord = cordShape(atlas);
  const print = by === 'cat' ? hoofShape(atlas) : pawShape(atlas);
  const label = cut(atlas, [disc(46, 15, 0.03, 4)], 90);
  const ring = cut(atlas, [disc(41, 15, 0.03, 4), disc(37, 15, 0.03, 4)], 90);
  const pencil = poly('-9,-262 9,-262 9,-32 0,-24 -9,-32', 170);
  const lead = poly('-9,-32 0,-24 9,-32 1.5,0 -1.5,0', 40);
  const large = mark ? Math.min(58, 66 / wide(mark, false)) : 0;
  const ink = by === 'cat' ? INK.cornflower : INK.aubergine;

  const red = Array.from({ length: MOST }, () => ({ x: 0, y: 0, length: 0, r: 0 }));
  let made = 0;
  let lastX = 0;
  let lastY = 0;
  let tipX = 604;
  let tipY = 440;
  let writing = false;
  let looks = 0;
  let nod = 0;
  let shift = 0;
  let setup: Setup = { who: [0, 0, 1], sheet: [0, 1, 0, 1], goose: [0, 0, 1] };
  let plan: Marked = { rows: [], strokes: [], notes: [], done: 0 };
  let planned = '';
  let stamped = false;

  /** The part of the sheet that hangs in the picture. */
  const sheetEnd = (b: Board): number => (b.crop ? b.hem : setup.sheet[3]);
  const arrange = (b: Board): void => {
    const key = `${b.crop}|${b.end}|${Math.round(b.px * 100)}`;
    if (key === planned) return;
    planned = key;
    setup = SETUPS[by][b.crop] ?? setup;
    const corner = mark ? 52 : 0;
    let least = Math.max(19, 12.5 / b.px);
    let most = least;
    if (b.crop === LOW && notes.length) {
      const [x0, , top, y1] = setup.sheet;
      const [far, gy, size] = setup.goose;
      const widest = Math.max(...notes.map((note) => wide(note)));
      const x1 = clamp(x0 + 40 + corner + widest * Math.min(least, 152 / notes.length), x0 + 260, b.end - far * 1.6);
      setup = { ...setup, sheet: [x0, x1, top, y1], goose: [x1 + far, gy, size] };
      // Rather a little smaller than broken into two lines.
      most = Math.min(Math.max(least, 44), (x1 - x0 - 34 - corner) / widest);
      if (most < least * 0.7) most = least;
      least = Math.min(least, most);
    }
    const [x0, x1, top] = setup.sheet;
    if (b.crop !== LOW) most = Math.max(least, Math.min(38, (x1 - x0 - 32) / 7));
    const y0 = b.crop === LOW ? b.hem - 178 : top + 54;
    plan = corrected(notes, { x0: x0 + 17, y0, x1: x1 - 15, y1: sheetEnd(b) - 13 }, [corner, corner && 100], least, most);
  };

  const add = (x0: number, y0: number, x1: number, y1: number): void => {
    const m = red[made++ % MOST];
    if (m) Object.assign(m, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, length: Math.hypot(x1 - x0, y1 - y0), r: Math.atan2(y1 - y0, x1 - x0) });
  };
  const wrong = (x: number, y: number): void => {
    add(x - 13, y - 12, x + 13, y + 13);
    add(x + 12, y - 13, x - 12, y + 12);
    [tipX, tipY] = [x, y];
    sound.hit('tap');
  };
  const line = ({ x0, y0, x1, y1 }: Pick<Stroke, 'x0' | 'y0' | 'x1' | 'y1'>, thick: number, seed: number): void =>
    paper.rect((x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) + thick * 0.5, thick, { c: INK.poppy, r: Math.atan2(y1 - y0, x1 - x0), z: 8.4, on: 8, shade: 0.4, off: 0.9, seed });

  const portrait = (b: Board, i: number, lift: number, sitter: () => void): void => {
    const [x, y, w, h, r] = FRAMES[by][i] ?? FRAMES[by][0];
    const oy = y - lift * 620 - spare(b);
    paper.put(cord, x, oy - h / 2 - 27, { c: INK.beetroot, z: 3, s: w / 170 });
    paper.put(nail, x, oy - h / 2 - 27, { c: INK.night, z: 6 });
    paper.push(x, oy, r);
    paper.rect(0, 0, w + 26, h + 26, { c: INKS[i] ?? INK.petrol, z: 7, off: 2.4, seed: w });
    paper.rect(0, 0, w, h, { c: INK.tissue, z: 6, on: 7, off: 1, seed: h, shade: 0 });
    if (r < 0.1) paper.clip(-w / 2, -h / 2, w, h);
    sitter();
    paper.pop();
    trim(paper, b);
  };
  const family = (m: Moment): void => {
    const { f, b, hand, come, go } = m;
    const lift = (i: number): number => 1 - landed(come, i) + leave(clamp(go / 0.6));
    const at = (i: number): readonly [number, number] => [hand.here ? clamp((hand.x - (FRAMES[by][i]?.[0] ?? 0)) / 260, -1, 1) : wobble(f.t * 0.5, i) * 0.6, hand.here ? clamp((hand.y - 200) / 260, -1, 1) : 0.3];
    if (by === 'cat') {
      const relative = (i: number, y: number, size: number, ears: number, flip: boolean) => (): void =>
        donkey.draw(paper, (flip ? 50 : -50) * (size / 240), y + 146 * (size / 240), size, f.t + i * 3.7, { front: true, flip, ears, z: 8, on: 6, lids: blink(f.t, 0.7, i * 2) });
      portrait(b, 0, lift(3), relative(0, 58, 268, 0.55, false));
      portrait(b, 1, lift(5), relative(1, 40, 196, -0.35, true));
      portrait(b, 2, lift(7), () => {
        const [dx, dy] = at(2);
        paper.push(-3, 32, 0, 0.5);
        cat.front(paper, 0, 0, f.t, { dx, dy, flat: 0.5 }, { z: 8 });
        paper.push(0, 3);
        costume.draw(paper, 'nose', 17, f.t);
        paper.pop();
        paper.push(0, -82);
        costume.draw(paper, 'ears', 19, f.t);
        paper.pop();
        paper.pop();
      });
      return;
    }
    const relative = (i: number, y: number, size: number) => (): void => {
      const [dx, dy] = at(i);
      cat.front(paper, 0, y, f.t + i * 3.1, { dx, dy, lids: blink(f.t, 0.8, i * 2) }, { z: 8 }, 0, size);
    };
    portrait(b, 0, lift(3), relative(0, 64, 1.02));
    portrait(b, 1, lift(5), relative(1, 44, 0.72));
    portrait(b, 2, lift(7), () => {
      const size = 178;
      const k = size / 240;
      donkey.draw(paper, -50 * k, 48 + 146 * k, size, f.t, { front: true, ears: -0.9, z: 8, on: 6, lids: blink(f.t, 0.7) });
      paper.push(0, 48 - 98 * k, 0, k * 0.95);
      costume.feline(paper, 18);
      paper.pop();
    });
  };

  const table = ({ f, b, come, go }: Moment, up: number): void => {
    const [x0, x1, top, y1] = setup.sheet;
    const [sx, sw] = [(x0 + x1) / 2, x1 - x0];
    const deskY = top + up;
    if (!b.crop) {
      paper.rect(486, deskY + 234, 30, 410, { c: WOOD_EDGE, z: 3, r: 0.02 });
      paper.rect(Math.min(b.right - 46, 1010), deskY + 234, 32, 410, { c: WOOD_EDGE, z: 3, r: -0.02 });
    }
    // Of the table top only as much as fits under the name of the chapter.
    if (b.crop === LOW) paper.rect((b.left + b.right) / 2, deskY + 35, b.right - b.left + 80, 22, { c: WOOD, c2: WOOD_GRAIN, pattern: 'wood', repeat: 16, z: 6 });
    else paper.put(slab, 388, deskY, { c: WOOD, c2: WOOD_GRAIN, pattern: 'wood', repeat: 16, z: 6 });
    const left = b.crop === LOW ? b.left - 60 : 388;
    paper.rect((left + b.right + 60) / 2, deskY + 62, b.right + 60 - left, 32, { c: WOOD_EDGE, z: 7, on: 3, off: 1 });

    // The sheet lies on the table, folds over the edge and hangs.
    const long = y1 - top - 44;
    if (b.crop !== LOW) {
      paper.put(head, sx, deskY + 22, { c: INK.snow, z: 8, on: 6, s: sw / 204 });
      paper.put(print, x0 + 33, deskY + 26, { c: ink, z: 8.3, on: 8, s: 0.92, r: -0.2, shade: 0.4 });
      const name = by === 'cat' ? 'Claude' : rival;
      if (name) letters.write(name, x0 + 62, deskY + 36, Math.min(26, (sw - 72) / wide(name)), { c: ink, z: 8.4, on: 8, shade: 0.4 });
    }
    paper.rect(sx, deskY + 44 + long / 2, sw, long, { c: INK.white, z: 8, on: 1, off: 1.6 });
    if (!b.crop) paper.put(curl, sx, deskY + 44 + long + 6, { c: mix3(INK.snow, INK.lilac, 0.25), z: 14, on: 2, s: sw / 204 });
    plan.rows.forEach((row, n) => {
      for (let x = row.x0, i = 0; x < row.x1 - 12; i++) {
        const w = Math.min(14 + hash(n * 9 + i, 3) * 32, row.x1 - x);
        paper.rect(x + w / 2, row.y + up + (hash(n * 9 + i, 4) - 0.5) * 2.4, w, 5.4, { c: ink, z: 8.2, on: 8, shade: 0, off: 0.9, seed: i + n * 3 });
        x += w + 7;
      }
    });
    if (mark) {
      const [mx, my] = [x1 - 14, sheetEnd(b) - 58 + up];
      const drop = 1 - landed(come, 7);
      paper.put(label, mx, my, { c: INK.straw, z: 11 + drop * 90, on: 8, r: drop * 2 + go * 0.4 });
      paper.put(ring, mx, my, { c: INK.raspberry, z: 11.3 + drop * 90, on: 11 + drop * 90, r: drop * 2 + go * 0.4, shade: 0 });
    }
  };

  /** Everything in red, and where the tip of the pencil should be for it. */
  const correct = ({ f, b, now }: Moment, up: number): readonly [number, number] | null => {
    const t = now && !still ? f.bt : 99;
    let goal: readonly [number, number] | null = null;
    paper.push(0, up);
    plan.strokes.forEach((s, i) => {
      const u = clamp((t - s.at) / s.takes);
      if (u <= 0) return;
      const [x, y] = [lerp(s.x0, s.x1, u), lerp(s.y0, s.y1, u)];
      line({ ...s, x1: x, y1: y }, 6, i);
      if (t < s.at + s.takes + 0.14) goal = [x, y];
    });
    for (const n of plan.notes) {
      const u = clamp((t - n.at) / n.takes);
      if (u <= 0) continue;
      const text = u < 1 ? n.parts.slice(0, Math.ceil(u * n.parts.length)).join('') : n.parts.join('');
      letters.write(text, n.x, n.y, n.size, { c: INK.poppy, z: 8.8, on: 8, shade: 0.5 }, n.leftward ? 'right' : 'left');
      if (u < 1) goal = [n.x + (n.leftward ? -1 : 1) * u * n.wide, n.y - n.size * (0.2 + 0.3 * Math.abs(Math.sin(twos(f.t) * 9)))];
    }
    if (mark && t > plan.done) {
      const [mx, my] = [setup.sheet[1] - 14, sheetEnd(b) - 58];
      if (t < plan.done + 0.55) goal = [mx + 16, my + Math.sin(twos(f.t) * 14) * 14];
      if (t > plan.done + 0.25) {
        if (!stamped && now) sound.hit('stamp');
        stamped = true;
        stage.write(mark, mx, my + large * 0.35, large, { c: INK.poppy, z: 12.4, on: 11, r: -0.06 }, { align: 'middle', cut: 2 });
      }
    }
    for (let i = 0; i < Math.min(made, MOST); i++) {
      const m = red[i];
      if (m) paper.rect(m.x, m.y, m.length + 4, 5.6, { c: INK.poppy, r: m.r, z: 8.5, on: 8, shade: 0.3, off: 0.9, seed: i });
    }
    paper.pop();
    return goal;
  };

  const byCat = ({ f, b, come }: Moment, up: number, sink: number, glance: number): void => {
    const [cx, cy, size] = setup.who;
    const low = (1 - landed(come, 2)) * 620 + sink;
    if (!b.crop) {
      for (const [x, r] of [[-54, 0.1], [50, -0.1]] as const) paper.put(leg, cx + x - 20, cy + 22 + low, { c: WOOD_EDGE, z: 3, r });
      paper.rect(cx - 16, cy + 118 + low, 150, 13, { c: WOOD_EDGE, z: 4, off: 1.4 });
      paper.put(seat, cx - 26, cy + 22 + low, { c: INK.poppy, z: 6 });
    }
    // The paper doll turns on its pin and comes back as somebody with a job.
    const turned = before?.view === 'costume';
    const round = turned ? clamp((come - 0.42) / 0.4) : 1;
    if (round <= 0) return;
    const x = turned ? lerp(300, cx, settle(round)) : cx;
    const y = turned ? lerp(688, cy, settle(round)) + sink : cy + low;
    cat.atDesk(paper, x, y, size, f.t, { tipX: (tipX - x) / size, tipY: (tipY + up - y) / size, glance, lids: blink(f.t, 0.77), turn: turned ? (glide(round) - 1) * (Math.PI / 2) : 0, z: 12 });
  };

  const byDonkey = ({ f, b, come }: Moment, up: number, sink: number, glance: number): void => {
    const [bx, by, size] = setup.who;
    const k = size / 240;
    const x = bx + shift;
    const y = by + (1 - landed(come, 2)) * 620 + sink;
    const [px, py] = [x + 50 * k, y - 132 * k];
    const breath = wobble(f.t * 1.3, 3) * 0.02;
    // In a low room its whole face does not fit in.
    const front = glance > 0.5 && b.crop !== LOW;
    donkey.draw(paper, x, y, size, f.t, { nod, ears: glance ? -0.9 : lerp(-0.75, -0.35, clamp(nod + 0.5)), front, z: 12, on: 2, lids: Math.max(blink(f.t, 0.8), glance ? 0.45 : 0) });
    const wood = { c: INK.poppy, z: 26, on: 12, s: CHEWED };
    if (front) {
      cat.specs(paper, px, py - (14 + 44) * k, 22, true, 0, 0.66 * k);
      paper.push(px + 66 * k, py - 12 * k, Math.PI / 2 - 0.08);
      paper.put(pencil, 0, 0, { ...wood, r: Math.PI });
      paper.put(lead, 0, 0, { ...wood, c: INK.beetroot, r: Math.PI });
      paper.pop();
      return;
    }
    const turn = nod + breath;
    const [mx, my] = [px + (Math.cos(turn) * 103 + Math.sin(turn) * 16) * k, py + (Math.sin(turn) * 103 - Math.cos(turn) * 16) * k];
    paper.push(px, py, turn);
    cat.specs(paper, 76 * k, -53 * k, 22, false, 0.52, 0.74 * k);
    paper.rect(52 * k, -66 * k, 34 * k, 2.6 * k, { c: INK.marigold, z: 22, on: 16, r: 0.3 });
    paper.pop();
    const [dx, dy] = [tipX - mx, tipY + up - my];
    const far = Math.hypot(dx, dy);
    const reach = Math.min(1, BITE / Math.max(1, far));
    const r = Math.atan2(-dx, dy);
    paper.put(pencil, mx + dx * reach, my + dy * reach, { ...wood, r });
    paper.put(lead, mx + dx * reach, my + dy * reach, { ...wood, c: INK.beetroot, r });
  };

  const onSheet = (x: number, y: number): boolean => inBox(x, y, setup.sheet[0], setup.sheet[2], setup.sheet[1], setup.sheet[3]);
  const look = (): void => {
    looks = 2.4;
    sound.hit(by === 'cat' ? 'flutter' : 'bray');
  };

  return {
    crops: () => (stage.tall ? [CROPS[0], CROPS[1], stretched(stage, CROPS[LOW])] : BESIDE[by]),
    floor: 754,
    begin: () => {
      made = 0;
      stamped = false;
    },
    draw: (m) => {
      const { f, b, hand, come, go, now } = m;
      arrange(b);
      looks = Math.max(0, looks - f.dt);
      const sink = leave(clamp(go / 0.7)) * 1040;
      const up = (1 - landed(come, 1)) * 620 + sink;
      if (!b.crop) family(m);
      table(m, up);
      const asked = correct(m, up);

      const [x0, x1, top] = setup.sheet;
      const over = now && hand.here && inBox(hand.x, hand.y, x0, top + 6, x1, sheetEnd(b));
      const idly = Math.sin(twos(f.t) * 2.1) * 5;
      const rest: readonly [number, number] = b.crop === LOW ? [x0 + 14, b.hem + 162] : by === 'cat' ? [x0 - 14, top + (b.crop ? 272 : 176) + idly] : [x0 - 20 + idly, top + 330];
      const [goalX, goalY] = over ? [clamp(hand.x, x0 + 8, x1 - 8), clamp(hand.y, top + 40, sheetEnd(b) - 8)] : asked ?? rest;
      const quick = still ? 1e3 : over ? 30 : 16;
      tipX = follow(tipX, goalX, quick, f.dt);
      tipY = follow(tipY, goalY, quick, f.dt);
      const settled = over && Math.hypot(tipX - goalX, tipY - goalY) < 26;
      if (settled && !writing) [lastX, lastY] = [tipX, tipY];
      writing = settled;
      if (writing && Math.hypot(tipX - lastX, tipY - lastY) > 12) {
        add(lastX, lastY, tipX, tipY);
        if (made % 9 === 1) sound.hit('tap');
        [lastX, lastY] = [tipX, tipY];
      }

      const [wx, wy, size] = setup.who;
      const face: readonly [number, number, number] = by === 'cat' ? [wx + 30, wy - 310 * size, 120 * size] : [wx + shift + 104 * (size / 240), wy - 168 * (size / 240), 100 * (size / 240)];
      const seen = by === 'cat' && now && hand.here && Math.hypot(hand.x - face[0], hand.y - face[1]) < face[2];
      const idle = now && !over && f.bt > plan.done + 1.6 && (still ? false : (f.bt - plan.done - 1.6) % 9 < 3);
      const glance = looks > 0 || seen || idle ? 1 : 0;
      if (by === 'cat') byCat(m, up, sink, glance);
      else {
        // It cannot reach everything from where it stands, and it will not admit that.
        const k = size / 240;
        const deep = clamp((tipY - top - 40) / 340);
        const want = Math.asin(clamp((tipY - lerp(-46, 96, deep) - (wy - 132 * k)) / (104 * k), -0.62, 0.86)) + 0.15;
        nod = follow(nod, over || asked ? want : -0.26, still ? 1e3 : 7, f.dt);
        shift = follow(shift, clamp(tipX - 150 - wx - 154 * k, -52, 74), still ? 1e3 : 2.6, f.dt);
        byDonkey(m, up, sink, glance);
      }

      const [gx, gy, goose] = setup.goose;
      stage.goose(gx, gy + up, goose, { pose: b.crop === LOW ? 'peek' : 'stand', z: 20, on: 8 });
      if (!now) return;
      keyed(stage, b, 'rival-pencil', env.say.rivalPencil, (x0 + x1) / 2, (top + 44 + sheetEnd(b)) / 2, x1 - x0, sheetEnd(b) - top - 44, () => wrong(lerp(x0 + 30, x1 - 30, hash(made, 21)), lerp(top + 70, sheetEnd(b) - 30, hash(made, 22))));
      button(stage, b, 'rival-marker', by === 'cat' ? rival ?? env.say.rivalCat : env.say.rivalDonkey, face[0], face[1], face[2] * 1.3, face[2] * 1.3, look);
    },
    tap: (x, y) => {
      if (!onSheet(x, y)) return false;
      wrong(x, y);
      return true;
    },
    grab: onSheet,
  };
};
