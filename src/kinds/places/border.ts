import { Person } from '../../cast.js';
import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { INK, type InkName } from '../../ink.js';
import { type Setting, set } from '../../lettering.js';
import { type Point, clamp, follow, leave, lerp, settle, smooth, span, wobble } from '../../math.js';
import { Things } from '../../things/things.js';
import type { Room, Turn } from '../../turning.js';
import type { Frame, Stage } from '../../types.js';
import { fitted } from '../../signs.js';
import { Officer, Suitcase, Sunhat, seal, tail } from './officer.js';
import { type Picture, SHEETS } from './picture.js';

type Border = Extract<Extract<Chapter, { readonly kind: 'places' }>['pages'][number], { readonly view: 'border' }>;

/** So many pushes and the barrier gives in. */
const PUSHES = 4;

export const border = (stage: Stage, env: Env, { asks, answer, thing }: Border): Picture => {
  const { atlas, paper, still } = stage;
  const officer = new Officer(atlas);
  const person = new Person(atlas, env.person);
  const hat = new Sunhat(atlas);
  const luggage = new Suitcase(atlas);
  const mark = seal(atlas);
  const point = tail(atlas);
  const box = thing && Things.box(thing);

  let pushes = 0;
  let rattle = 9;
  let raised = 0;
  /** Seconds since the question, and since the answer was due. */
  let asked = 0;
  let replied = 0;

  const plan = ({ art, safe }: Room) => {
    const { tall, view } = stage;
    const [right, foot] = [art.x + art.w, art.y + art.h];
    // In a wide picture they speak side by side, in a narrow one the answer hangs under the question.
    const aside = tall && art.w > 750;
    const mine = tall ? Math.min(200, (foot - safe.y) * (aside ? 0.36 : 0.3)) : 290 * Math.min(1, art.w / 800 + 0.05);
    const my = tall ? foot + 4 : 470;
    const by = tall ? foot - mine * 0.58 : 312;
    // The whole of the cap under the name of the chapter, and the desk above the barrier.
    const k = tall ? Math.min(0.74, (by - 21 - safe.y) / 656) : Math.min(0.95, art.w / 800, (176 - safe.y) / 636);
    const oy = tall ? Math.max(art.y + art.h * 0.72, safe.y + 636 * k) : 176;
    const floor = tall ? foot - 24 : 384;
    // The kiosk may lean out of the page on its far side, so that there is room to speak.
    const far = tall ? art.x + 232 * k : Math.max(art.x + 296 * k, Math.min(art.x + art.w / 2 - 78, right + 6 - 700 * k));
    // The cards hang so far in front of the rest that near the edge they move outwards.
    const edge = right * 0.96;
    const free = edge - far - 262 * k;
    const top = Math.max(safe.y, art.y) + 6;
    const crown = my - mine * 1.32;
    const room = crown - 34 - top;
    const most = Math.max(tall ? clamp(free / 20, 26, 36) : 31, 14.6 / view.k);
    // Whoever says more gets more of what the two cards and the gap between them leave.
    const share = answer ? clamp(asks.length / (asks.length + answer.length), 0.3, 0.7) : 0.7;
    const across = clamp(share, 0.42, 0.52);
    const speech = (text: string, part: number, h: number): Setting => fitted(text, aside ? free * part - 56 : Math.min(330, free) - 36, h, most);
    const question = speech(asks, across, aside ? oy - 180 * k - top : (room - 70) * share);
    const reply = answer ? speech(answer, 1 - across, aside ? room - 26 : (room - 70) * (1 - share)) : null;
    // With room to spare it comes in from the edge.
    const ox = far + (aside ? clamp((free - question.w - Math.max(mine, reply ? reply.w + 36 : 0) - 94) * 0.35, 0, 150) : 0);
    const x0 = ox + 262 * k;
    const mx = tall ? right - 78 : Math.min(ox + 370, right - 144);
    // Level with the cap, if that leaves room for the answer.
    const under = aside ? top : top + Math.max(0, room - question.h - 30 - (reply ? reply.h + 40 : 0));
    const start = clamp(oy - 440 * k - question.h / 2 - 15, top, under);
    // However short it is, it stays with whoever says it.
    const near = ({ w }: Setting, x: number): number => Math.min(Math.max(x, x0 + w / 2 + 36), edge - w / 2 - 18);
    return {
      k, ox, oy, floor, mine, mx, my,
      bar: { x: ox - 274 * k, y: by, long: mx - ox + 274 * k - mine * 0.06 },
      question: { ...question, x: near(question, ox), y: start + question.h / 2 + 15 },
      reply: reply ? { ...reply, x: near(reply, mx), y: Math.max(aside ? top : start + question.h + 40, crown - 61 - reply.h) + reply.h / 2 + 15 } : null,
      // In the queue behind the luggage, or trying to slip under the barrier.
      plane: tall ? { x: ox - 10 * k, y: Math.min(by + 58, foot - 14), size: Math.min(104, mine * 0.8) } : { x: mx + 232, y: my - 34, size: 136 },
    };
  };

  const card = ({ x, y, w, h, ...block }: Setting & Point2, ink: InkName, e: number, to: Point, late: number): void => {
    if (e <= 0) return;
    const lift = (1 - e) * 90;
    const a = Math.min(1, e * 2);
    const [cw, ch] = [w + 36, h + 26];
    const [px, py] = [clamp(to[0], x - cw / 2 + 26, x + cw / 2 - 26), clamp(to[1], y - ch / 2 + 22, y + ch / 2 - 22)];
    // The point leaves the edge that faces whoever is speaking.
    const beside = Math.abs(to[0] - x) - cw / 2 > Math.abs(to[1] - y) - ch / 2;
    const [ex, ey] = beside ? [x + (Math.sign(to[0] - x) * cw) / 2, py] : [px, y + (Math.sign(to[1] - y) * ch) / 2];
    paper.push(0, -lift * 0.4, 0);
    paper.put(point, ex, ey, { c: INK.white, z: 64 + lift, on: 30, a, r: Math.atan2(to[1] - ey, to[0] - ex) - Math.PI / 2 });
    paper.rect(x, y, cw, ch, { c: INK.white, z: 66 + lift, on: 30, a, off: 2.4, seed: late + 4 });
    set(stage, { ...block, w, h }, x, y, { c: INK[ink], z: 67 + lift, on: 66 + lift, a });
    paper.pop();
  };

  const passport = (x: number, y: number, r: number, k: number, stamped: boolean, up: boolean): void => {
    const z = 56;
    paper.push(x, y, r, k);
    paper.rect(0, 0, 214, 156, { c: INK.beetroot, z, on: 40, off: 1.5 });
    paper.rect(0, 0, 200, 142, { c: INK.tissue, z: z + 1, on: z, off: 1 });
    paper.rect(-50, -16, 84, 96, { c: INK.sky, z: z + 2, on: z + 1, off: 1 });
    if (up) stage.goose(-34, 66, 118, { pose: 'peek', z: z + 4, on: z + 2 });
    paper.rect(0, 52, 198, 38, { c: INK.tissue, z: z + 5, on: z + 4, off: 0.6 });
    for (const [ly, w] of [[-46, 76], [-24, 58], [-2, 68]] as const) paper.rect(50 - (76 - w) / 2, ly, w, 9, { c: INK.lilac, z: z + 2, on: z + 1, off: 0.6 });
    for (const ly of [46, 60]) paper.rect(0, ly, 176, 7, { c: INK.lilac, z: z + 6, on: z + 5, off: 0.5 });
    if (stamped) paper.put(mark, 48, 8, { c: INK.raspberry, r: 0.3, z: z + 6.4, on: z + 6 });
    paper.pop();
  };

  const scene = (f: Frame, { room, here, gone, up }: Turn): void => {
    const e = settle(span(here, 0.1, 1)) * (1 - leave(span(gone, 0, 0.55)));
    if (e <= 0) return;
    const { hh, hw, tall } = stage;
    const p = plan(room);
    const { k, ox, mine, mx } = p;
    const down = (1 - e) * hh * 2;
    const [oy, floor, my] = [p.oy + down, p.floor + down, p.my + down];

    // Once round takes the passport ten seconds. Held still, it is being looked at.
    const clock = still ? 4.4 : Math.max(0, f.bt - 0.7);
    const round = Math.floor(clock / 10);
    const t = clock - round * 10;
    const away = smooth(t, 1.1, 1.9) * (1 - smooth(t, 8.2, 9));
    const over = smooth(t, 3.1, 3.6) * (1 - smooth(t, 4.9, 5.4));
    const slam = smooth(t, 6.05, 6.2) * (1 - smooth(t, 6.35, 6.9));
    const held = thing ? smooth(t, 2.1, 2.9) * (1 - smooth(t, 7.2, 7.9)) : 0;
    [asked, replied] = up ? [asked + f.dt, replied + f.dt] : [0, 0];
    const speak = still ? 0 : Math.max(0, Math.sin(Math.floor(f.t * 9) * 1.9)) * (1 - span(asked, 0.6, 3));

    paper.rect(ox, oy - 250 * k, 540 * k, 840 * k, { c: INK.night, z: 6, off: 3 });
    paper.push(ox, oy, 0, k);
    officer.body(paper, held > 0.3 ? 0.9 : lerp(0.9, 0.1, away), held, Math.floor(Math.sin(Math.PI * over) * 4) * 0.022 + held * 0.05 + (still ? 0 : wobble((Math.floor(f.t * 6) / 6) * 0.5) * 0.008), speak);
    paper.pop();
    for (const [gx, w] of [[-120, 46], [-62, 16]] as const) paper.rect(ox + gx * k, oy - 300 * k, w * k, 560 * k, { c: INK.white, a: 0.2, shade: 0, z: 30, r: 0.42 });
    const lintel = oy - 680 * k;
    for (const side of [-1, 1]) paper.rect(ox + side * 268 * k, (lintel + floor + 10) / 2, 34 * k, floor + 10 - lintel, { c: INK.straw, z: 36, off: 2, seed: side + 2 });
    paper.rect(ox, oy - 668 * k, 596 * k, 60 * k, { c: INK.straw, z: 38, off: 2 });

    paper.rect(ox, (oy + floor) / 2 + 30 * k, 560 * k, floor - oy + 40, { c: INK.petrol, z: 20, off: 2 });
    paper.rect(0, floor + hh, hw * 2 + 80, hh * 2, { c: INK.night, z: 8, off: 3 });
    paper.rect(ox, oy + 16 * k, 640 * k, 52 * k, { c: INK.straw, z: 40, on: 20, off: 3, seed: 6 });

    const pk = mine / 260;
    const from: Point = [mx - 96 * pk - 78 * k, my - 158 * pk];
    const to: Point = [ox - 34 * k, oy - 66 * k];

    // The barrier, between them and everything on the other side.
    rattle += f.dt;
    const open = pushes >= PUSHES;
    raised = still ? (open ? 1 : 0) : follow(raised, open && up ? 1 : 0, 2.4, f.dt);
    const { x: bx, long } = p.bar;
    const by = p.bar.y + down;
    const thick = tall ? 34 : 40;
    const shake = still ? 0 : Math.sin(rattle * 46) * Math.exp(-rattle * 6) * 0.022;
    const hot = up && stage.spot('barrier', env.say.placesBarrier, bx + long * 0.45, by, long * 0.8, 58, () => {
      pushes = open ? 0 : pushes + 1;
      const quiet = pushes === PUSHES || pushes === 0;
      rattle = quiet ? 9 : 0;
      stage.sound.hit(quiet ? 'click' : 'wrong');
    });
    paper.push(bx, by, shake - raised * 1.43 - (hot && !open ? 0.008 : 0));
    paper.rect(long / 2 - 30, 0, long + 60, thick, { c: INK.poppy, c2: INK.white, pattern: 'stripes', repeat: 104 * (thick / 40), z: 54, on: 20, off: 1.6 });
    paper.pop();
    const post = my + (tall ? -8 : 40);
    paper.rect(bx, (by + post) / 2, thick * 1.5, post - by, { c: INK.marigold, z: 58, on: 8, off: 2 });
    paper.rect(bx, by, 26, 26, { c: INK.night, z: 60, on: 58, r: 0.5, off: 1.5 });

    luggage.draw(paper, mx + mine * 0.3, my - 2, mine / 260, 40);
    person.draw(paper, mx, my, mine, f.t, { flip: true, arm: -1.42 + (still ? 0 : wobble(f.t * 0.6, 2) * 0.03), far: 0.15, z: 60, on: 10, nod: -0.05 });
    hat.draw(paper, mx + 3 * pk, my - 272 * pk, pk * 0.94, -0.09 + (still ? 0 : wobble(f.t, 4) * 0.02));

    // What they were stopped for goes up to the light, is turned over, and goes back.
    const about = smooth(t, 3.4, 3.9) + smooth(t, 5.4, 5.9);
    const hand: Point = thing ? [lerp(196, 176, held), lerp(-68, -364, held)] : [lerp(196, 34, slam), lerp(-384, -112, slam)];
    paper.push(ox, oy, 0, k);
    officer.arm(paper, -178, -236, lerp(-118, -116, away), lerp(-40, -62, away));
    paper.pop();
    passport(lerp(from[0], to[0], away), lerp(from[1], to[1], away) - Math.sin(Math.PI * away) * 60 * k, over * Math.PI + lerp(-0.1, 0.03, away), k, !thing && (still || round > 0 || t > 6.2), up);
    paper.push(ox, oy, 0, k);
    if (!thing) officer.stamp(paper, hand[0], hand[1] + 26, lerp(100, 72, slam));
    officer.arm(paper, 178, -236, hand[0], hand[1] - (thing ? 0 : 34));
    if (thing && box) {
      // Held by its back, so that nothing of it is hidden.
      const low = -box.y - box.h / 2;
      paper.push(hand[0], hand[1] + lerp(60 - (box.h / 2) * 0.78, 0, held), still ? 0.2 : about * Math.PI);
      stage.thing(thing, -(box.x + box.w / 2) * 0.78, low * 0.78, 156, { z: 50 + held * 36, on: 40, edge: 'white' });
      paper.pop();
    }
    paper.pop();

    const mouth: Point = [ox + 60 * k, oy - 326 * k];
    card({ ...p.question, y: p.question.y + down }, 'night', settle(still ? 1 : Math.min(span(here, 0.5, 1), up ? span(asked, 0, 0.5) : 1)), mouth, 1);
    if (p.reply) card({ ...p.reply, y: p.reply.y + down }, 'raspberry', settle(still || !up ? 1 : span(replied, 1.5, 2.1)), [mx + mine * 0.02, my - mine * 0.94], 2);
  };

  return {
    sea: () => stage.hh + 130,
    draw: (after, f, turn) => {
      if (after === SHEETS - 1) scene(f, turn);
    },
    plane: (f, { room }) => {
      const { plane: at } = plan(room);
      const go = smooth(raised, 0.35, 1);
      const sway = still ? 0 : wobble(f.t * 0.6, 6);
      return { x: at.x - go * stage.hw * 2, y: at.y - go * stage.hh * 0.5 + sway * 6, r: 0.06 - go * 0.5, face: -1, size: at.size };
    },
    tap: (x, y) => {
      const { k, ox, oy, mx, my, mine, reply } = plan(stage);
      if (still) return false;
      // Either of them will say it again.
      if (Math.abs(x - ox) < 268 * k && y < oy && y > oy - 680 * k) asked = 0;
      else if (reply && Math.abs(x - mx) < mine * 0.32 && y < my && y > my - mine * 1.3) replied = 1.5;
      else return false;
      stage.sound.hit('tap');
      return true;
    },
    left: () => {
      pushes = 0;
    },
  };
};

interface Point2 {
  readonly x: number;
  readonly y: number;
}
