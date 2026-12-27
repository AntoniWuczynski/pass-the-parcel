import type { Chapter } from '../../content.js';
import type { Env } from '../../env.js';
import { HEX, INK, type InkName } from '../../ink.js';
import { layer, views } from '../../layer.js';
import { type RGB, TAU, clamp, follow, glide, hash, lerp, mix3, smooth, wobble } from '../../math.js';
import type { Look } from '../../paper.js';
import { fill } from '../../say.js';
import type { Frame, Layer, Rect, Scene, Stage } from '../../types.js';
import { fillPoints, tiled } from '../../wrap.js';
import { gap } from '../../gap.js';
import { HIGH, type Live, type Share, WIDE, dealt } from './cuts.js';
import { drawn } from './pictures/index.js';
import { type Lying, assign, bare, legible, spread, tissueOf } from './sheets.js';

type Tissue = Extract<Chapter, { readonly kind: 'tissue' }>;

/** One note for each sheet that finds its place. The last one is always the same. */
const SCALE = [65, 67, 69, 70, 72, 74, 76] as const;
const LAST = 77;
/** How far the coloured ends stick out of the finished picture. */
const FLAGS = 35;
/** Where the clock stands when nothing is allowed to move. */
const SNAPSHOT = 14;

/** Tissue is folded once each way: two quarters turned from the light, and the line between them. */
const FOLD = [[WIDE / 4, -HIGH / 4, WIDE / 2, HIGH / 2, 0.07], [-WIDE / 4, HIGH / 4, WIDE / 2, HIGH / 2, 0.04], [0, 0, 3, HIGH, 0.14], [0, 0, WIDE, 3, 0.14]] as const;

interface Sheet {
  readonly name: string;
  /** What is held up when it is touched. */
  readonly words: string;
  /** Whether that says more than the label. */
  readonly more: boolean;
  readonly share: Share;
  readonly strong: RGB;
  readonly double: RGB;
  readonly tint: RGB;
  readonly letters: RGB;
  readonly button: HTMLButtonElement;
  /** Where it was put down, measured from the middle, if anybody has moved it. */
  put: Omit<Lying, 'end'> | null;
  x: number;
  y: number;
  r: number;
  up: number;
  rx: number;
  ry: number;
  /** 0 lying about, 1 in its place. */
  home: number;
  going: boolean;
  landed: boolean;
  /** 1 while another sheet is being looked at. */
  pale: number;
}

/** A label of one line, or of two if the name is long and has a gap in it. */
interface Tab {
  readonly lines: readonly string[];
  readonly wide: number;
  /** How far beside the middle of its sheet it is stuck. A long one would stick out of the window otherwise. */
  readonly aside: number;
}

const halves = (name: string): readonly string[] => {
  const gaps = Array.from(name.matchAll(/\s+/g), (m) => m.index);
  if (!gaps.length) return [name];
  const at = gaps.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at).trim()];
};

/** What is on every sheet, by rank, and what colour it is. */
const dealing = (data: Tissue): readonly { readonly rank: number; readonly ink: InkName }[] => {
  const { inks } = drawn(data.picture, data.sheets.length);
  return assign(data.sheets.map((s) => s.ink), inks).map((rank, i) => ({ rank, ink: data.sheets[i]?.ink ?? inks[rank] ?? 'raspberry' }));
};

const open = (data: Tissue, env: Env) => (stage: Stage): Scene => {
  const { atlas, paper, sound, still } = stage;
  const { has, now } = views(data.pages);
  const picture = drawn(data.picture, data.sheets.length).draw(atlas, env.person?.style ?? 'short');
  const shares = dealt(atlas, picture.bits, data.sheets.length);

  const sheets = dealing(data).flatMap(({ rank, ink }, i): Sheet[] => {
    const [share, sheet] = [shares[rank], data.sheets[i]];
    if (!share || !sheet) return [];
    const { name, when, line } = sheet;
    const c = tissueOf(ink);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', fill(env.say.tissueLay, { name }));
    button.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
    stage.props.append(button);
    return [{
      name, share, button,
      words: [`*${name}*${when ? `, ${when}` : ''}`, line].filter(Boolean).join('\n\n'), more: !!(when || line),
      strong: c, double: mix3(c, INK.aubergine, 0.35), tint: mix3(INK.white, c, 0.24), letters: legible(c),
      put: null, x: 0, y: 0, r: 0, up: 0, rx: 0, ry: 0, home: 0, going: false, landed: false, pale: 0,
    }];
  });
  const count = sheets.length;
  /** Bottom to top. The one that was touched last lies on top. */
  const order = sheets.map((_, i) => i);

  let k = 0.3;
  let places: readonly Lying[] = [];
  /** Where they lie. */
  let bed: Rect = stage.safe;
  let tabs: readonly Tab[] = [];
  let letters = 29;
  let made = '';
  let held = -1;
  let grip: readonly [number, number] = [0, 0];
  let from: readonly [number, number] = [0, 0];
  let read = -1;
  let readFor = 0;
  /** After a sheet is let go the slips stay away for a moment, so that it can be seen where it went. */
  let hush = 0;
  let stirred = false;
  let started = false;
  let landed = 0;
  let done = 0;
  let whole = 0;
  /** Whether the last frame was one of the page on which they are put together. */
  let joined = false;
  let grown = 0;
  /** Seconds since the finished picture was touched. */
  let touched = 1e3;
  let middle: readonly [number, number] = [0, 0];
  /** How large the picture is, half across and half down, while it can be seen. */
  let half: readonly [number, number] = [0, 0];

  const wide = (text: string, size: number): number => stage.write(text, 0, 0, size, { a: 0 }, { narrow: true });
  /** The whole width below the page's buttons, for a window with no room beside them. */
  const below = (): Rect => {
    const { art } = stage;
    const y = Math.max(art.y, gap(stage, data.name).low);
    return { x: art.x, y, w: art.w, h: art.y + art.h - y };
  };
  /** The middle of the finished picture and how large it is: as large as it can be without touching anything that belongs to the page. */
  const hung = (): { readonly x: number; readonly y: number; readonly large: number } => {
    const { art, safe, tall } = stage;
    const { left, right, top, turn } = gap(stage, data.name);
    const rooms = tall
      ? [below(), safe, { x: left, y: top, w: right - left, h: art.y + art.h - top }]
      : [safe, { x: art.x, y: art.y + art.h * 0.066, w: turn - art.x, h: art.h * 0.868 }];
    const size = (r: Rect): number => Math.min((r.w - FLAGS) / WIDE, r.h / HIGH);
    const room = rooms.reduce((a, b) => (size(b) > size(a) ? b : a));
    const large = Math.max(40 / HIGH, size(room));
    const across = WIDE * large;
    // In the middle, unless there is so much room that it belongs next to the words.
    const x = !tall && art.w > across * 1.6 ? art.x : art.x + (art.w - FLAGS - across) / 2;
    return { x: clamp(x, room.x, room.x + room.w - FLAGS - across) + across / 2, y: room.y + room.h / 2, large };
  };
  const lay = (): void => {
    const { safe, view, tall } = stage;
    const size = Math.max(29, 15 / view.k);
    const split = sheets.map(({ name }) => halves(name));
    const labels = split.map((two, i) => ({ one: wide(sheets[i]?.name ?? '', size), two: Math.max(...two.map((l) => wide(l, size))) }));
    bed = safe;
    let layout = spread(labels, bed, size, 15 / view.k);
    if (!layout) {
      if (tall) bed = below();
      // With the smallest letters. If there is too little room even for those, they say their names when they are touched.
      layout = spread(labels, bed, size, 12 / view.k) ?? bare(count, bed);
    }
    ({ k, places, letters } = layout);
    tabs = letters ? labels.map((l, i): Tab => {
      const long = layout.two && l.one > WIDE * k;
      const wide = ((long ? l.two : l.one) * letters) / size + letters * 0.9;
      const x = places[i]?.x ?? 0;
      return { lines: (long && split[i]) || [sheets[i]?.name ?? ''], wide, aside: clamp(0, (wide - bed.w) / 2 - x, (bed.w - wide) / 2 - x) };
    }) : [];
  };

  const scatter = (): void => {
    for (const s of sheets) s.going = s.landed = false;
    landed = done = whole = 0;
  };
  const send = (s: Sheet): void => {
    s.going = true;
    if (sheets[held] === s) held = -1;
  };
  for (const s of sheets) s.button.addEventListener('click', () => {
    send(s);
    // On to the next one, or the focus is lost with this button and another Enter turns the page.
    sheets.find((next) => !next.going)?.button.focus();
  });

  /** The topmost loose sheet at a point, its label included. */
  const at = (x: number, y: number): number => order.findLast((i) => {
    const [s, tab] = [sheets[i], tabs[i]];
    if (!s || s.going) return false;
    const [dx, dy] = [x - s.x, y - s.y];
    const u = dx * Math.cos(s.r) + dy * Math.sin(s.r);
    const v = -dx * Math.sin(s.r) + dy * Math.cos(s.r);
    const high = (HIGH / 2) * k;
    const out = v * (places[i]?.end ?? 1);
    return (Math.abs(u) < (WIDE / 2) * k && Math.abs(v) < high) || (!!tab && Math.abs(u - tab.aside) < tab.wide / 2 && out > 0 && out < high + letters * 1.3 * tab.lines.length);
  }) ?? -1;

  const drop = (s: Sheet): void => {
    const [dx, dy] = [s.x - middle[0], s.y - middle[1]];
    if (Math.hypot(dx, dy) < WIDE * k * 0.56) s.going = true;
    else {
      s.put = { x: dx, y: dy, r: clamp(s.r, -0.24, 0.24) };
      sound.hit('flutter', 0.5);
    }
  };

  const settle = (f: Frame, together: boolean): void => {
    const { pointer: p } = f;
    const mine = sheets[held];
    if (mine && !p.down) {
      if (Math.hypot(p.x - from[0], p.y - from[1]) * stage.view.k > 8) {
        drop(mine);
        hush = 1.1;
        read = -1;
      }
      held = -1;
    }
    hush -= f.dt;
    readFor -= f.dt;
    // A pointer that only happens to rest there has not asked for anything.
    stirred = f.beat >= 0 && f.bt > 1 && (stirred || p.vx !== 0 || p.vy !== 0);
    if (!together) {
      const over = held < 0 && hush < 0 && stirred && p.here && !p.down ? at(p.x, p.y) : -1;
      const focused = sheets.findIndex((s) => s.button === document.activeElement);
      const picked = over >= 0 ? over : focused;
      if (picked >= 0) [read, readFor] = [picked, 0.15];
      if (readFor < 0 || sheets[read]?.going || held >= 0) read = -1;
    }

    // Whoever comes straight to this page sees them lying about first.
    const wait = f.beat > 0 ? 0.1 : 1.4;
    let rank = 0;
    sheets.forEach((s, i) => {
      const inHand = i === held;
      if (together && !s.going && f.bt > wait + rank++ * 0.2) {
        s.going = true;
        sound.hit('flutter', 0.4);
      }
      const lie = s.put ?? places[i] ?? { x: 0, y: 0, r: 0 };
      // A touch shakes the finished picture loose, and it falls into place again.
      const shake = s.landed && !still ? smooth(touched, i * 0.03, i * 0.03 + 0.16) * (1 - smooth(touched, 0.5 + i * 0.07, 0.8 + i * 0.07)) : 0;
      const a = (i / count) * TAU + 0.6;
      const tx = inHand ? p.x - grip[0] : middle[0] + (s.going ? Math.cos(a) * shake * 58 * k : lie.x);
      const ty = inHand ? p.y - grip[1] : middle[1] + (s.going ? Math.sin(a) * shake * 58 * k : lie.y);
      const rate = still ? 1e3 : inHand ? 24 : s.landed ? 60 : s.going ? 8.5 : 5;
      s.x = follow(s.x, tx, rate, f.dt);
      s.y = follow(s.y, ty, rate, f.dt);
      const away = Math.hypot(tx - s.x, ty - s.y);
      const quick = still ? 1e3 : 10;
      s.r = follow(s.r, s.going ? Math.sin(a * 3) * shake * 0.05 : inHand ? lie.r * 0.55 + clamp(p.vx * 0.00012, -0.12, 0.12) : lie.r, quick, f.dt);
      s.up = follow(s.up, inHand ? 1 : s.going && !s.landed ? clamp(away / 160) * 0.8 : i === read && !together ? 0.22 : shake * 0.24, quick, f.dt);
      // It leans on the corner it is held by, and drags behind a quick hand.
      const breath = still ? 0 : wobble(f.t * 0.8, i) * 0.035 * (1 - s.home);
      s.rx = follow(s.rx, inHand ? clamp((-grip[1] / (HIGH * k)) * 0.5 + p.vy * 0.00035, -0.5, 0.5) : breath, 9, f.dt);
      s.ry = follow(s.ry, inHand ? clamp((grip[0] / (WIDE * k)) * 0.5 - p.vx * 0.00035, -0.5, 0.5) : -breath * 0.7, 9, f.dt);
      s.home = follow(s.home, s.landed ? 1 - shake * 0.12 : 0, still ? 1e3 : shake ? 20 : 5, f.dt);
      s.pale = follow(s.pale, whole > 0 && read >= 0 && read !== i ? 1 : 0, quick, f.dt);
      if (s.going && !s.landed && away < 5 && Math.abs(s.r) < 0.02) {
        s.landed = true;
        landed++;
        sound.hit('click');
        sound.note(landed === count ? LAST : SCALE[landed - 1] ?? LAST, 0.11);
      }
    });
  };

  const drawSheet = (s: Sheet, i: number, t: number): void => {
    const loose = 1 - s.home;
    const z = 2 + s.up * 74;
    const flat: Look = { z, rx: s.rx, ry: s.ry, shade: 0, a: 1 - s.pale * 0.9 };
    const { once, twice, live } = s.share;
    paper.push(s.x, s.y, s.r, k);
    // Tissue is a little milky, or the ground would turn every colour to mud.
    paper.rect(0, 0, WIDE, HIGH, { ...flat, c: INK.white, off: 3, a: 0.5 * loose, seed: i });
    paper.multiply(true);
    paper.rect(0, 0, WIDE, HIGH, { ...flat, c: s.tint, off: 3, a: lerp(0.025, 1, loose), shade: lerp(0.16, 0.5, s.up) * loose, seed: i });
    if (once) paper.put(once, 0, 0, { ...flat, c: s.strong, seed: i + 1 });
    if (twice) paper.put(twice, 0, 0, { ...flat, c: s.double, seed: i + 9 });
    // Loose pieces turn with the sheet, so their places shrink as it tips.
    const [cx, cy] = [Math.cos(s.ry), Math.cos(s.rx)];
    const frame: Live = {
      t, touched,
      put: (shape, x, y, { twice: dark = false, s: size = 1, r = 0, rx = 0, ry = 0, a = 1, flip = false } = {}) => {
        const c = dark ? s.double : s.strong;
        paper.put(shape, (x - WIDE / 2) * cx, (y - HIGH / 2) * cy, { ...flat, c, c2: c, s: size, r, rx: s.rx + rx, ry: s.ry + ry, mirror: flip, a: a * (flat.a ?? 1), seed: dark ? 5 : 2 });
      },
      under: (y) => (y === undefined ? paper.clip() : paper.clip(-WIDE / 2, -HIGH / 2, WIDE, y)),
    };
    for (const each of live) each(frame);
    for (const [x, y, w, h, a] of FOLD) paper.rect(x * cx, y * cy, w, h, { ...flat, c: INK.aubergine, a: a * lerp(0.22, 1, loose) });
    paper.multiply(false);
    paper.pop();
  };

  /** How far the middle of a label is from the middle of its sheet. */
  const reach = (tab: Tab): number => (HIGH / 2) * k + letters * (tab.lines.length * 0.5 - 0.29);
  const drawTab = (s: Sheet, i: number): void => {
    const [tab, lie] = [tabs[i], places[i]];
    const a = smooth(1 - s.home, 0.2, 0.9);
    if (!tab || !lie || a < 0.02) return;
    const z = 3 + s.up * 74;
    const high = letters * (0.32 + tab.lines.length);
    paper.push(s.x, s.y, s.r);
    const y = lie.end * reach(tab) * Math.cos(s.rx);
    paper.rect(tab.aside, y, tab.wide, high, { c: INK.white, z: z + 1, on: z, off: 2, a, seed: i + 2 });
    tab.lines.forEach((line, n) => stage.write(line, tab.aside, y + (n - (tab.lines.length - 1) / 2) * letters * 0.98 + letters * 0.31, letters, { c: s.letters, z: z + 2, on: z + 1, a, shade: 0.4 }, { align: 'middle', narrow: true }));
    paper.pop();
  };

  /** Coloured ends that stick out of the finished picture, one for each sheet. */
  const flags = (a: number): void => {
    const [w, h] = [WIDE * k, HIGH * k];
    const step = h / count;
    let hot = -1;
    sheets.forEach((s, i) => {
      const y = middle[1] - h / 2 + (i + 0.5) * step;
      const out = i === read ? 1 : 0;
      const x = middle[0] + w / 2 + 4 + out * 9;
      paper.rect(x, y, 44, Math.min(52, step * 0.7), { c: s.strong, z: 1.6, off: 2, a, seed: i + 3 });
      if (a > 0.9 && stage.spot(`sheet-${i}`, s.name, x, y, 44, Math.min(step, 52), () => { [read, readFor] = read === i ? [-1, 0] : [i, 60]; })) hot = i;
    });
    if (hot >= 0 && hot !== read) [read, readFor] = [hot, 0.15];
    else if (hot >= 0) readFor = Math.max(readFor, 0.15);
    if (readFor < 0) read = -1;
  };

  const goose = (rider: Sheet | undefined, t: number): void => {
    if (whole > 0) {
      const bird = picture.goose(t);
      if (!bird) return;
      const [left, right] = bird.within ?? [0, WIDE];
      const [x, y] = [middle[0] - (WIDE / 2) * k, middle[1] - (HIGH / 2) * k];
      paper.clip(x + left * k, y, (right - left) * k, HIGH * k);
      stage.goose(x + bird.x * k, y + bird.y * k, bird.size * k + 10, bird.how);
      paper.clip();
      return;
    }
    if (!rider) return;
    // She stands on a label, and goes wherever it goes.
    const size = clamp(HIGH * k * 0.36, 50, 124);
    const [dx, dy] = [WIDE * k * 0.27, (HIGH / 2) * k - letters * 0.42];
    const [c, s] = [Math.cos(rider.r), Math.sin(rider.r)];
    stage.goose(rider.x + dx * c - dy * s, rider.y + dx * s + dy * c, size, { z: 8 + rider.up * 74, on: 4 + rider.up * 74, r: rider.r * 0.4 });
  };

  const focus = (): void => {
    const { view } = stage;
    sheets.forEach((s, i) => {
      s.button.disabled = s.going;
      if (document.activeElement !== s.button) return;
      const tab = tabs[i];
      const [w, h] = [(tab?.wide ?? WIDE * k) * view.k, (tab ? letters * 1.4 * tab.lines.length : HIGH * k) * view.k];
      const [aside, far] = tab ? [tab.aside, (places[i]?.end ?? 1) * reach(tab)] : [0, 0];
      const [sin, cos] = [Math.sin(s.r), Math.cos(s.r)];
      const [x, y] = [(s.x + aside * cos - far * sin) * view.k + view.x, (s.y + aside * sin + far * cos) * view.k + view.y];
      s.button.style.width = `${w}px`;
      s.button.style.height = `${h}px`;
      s.button.style.transform = `translate(${x - w / 2}px,${y - h / 2}px) rotate(${s.r}rad)`;
    });
  };

  return {
    frame: (f) => {
      const { safe } = stage;
      const together = now(f) === 'together';
      const size = `${Math.round(safe.w)}|${Math.round(safe.h)}|${Math.round(safe.y)}|${stage.view.k.toFixed(3)}`;
      if (size !== made && !together || !started) {
        made = size;
        lay();
      }
      if (joined && !together) scatter();
      joined = together;
      const small = k;
      const goal = hung();
      const moved = glide(grown);
      middle = [lerp(bed.x + bed.w / 2, goal.x, moved), lerp(bed.y + bed.h / 2, goal.y, moved)];
      if (!started) {
        started = true;
        sheets.forEach((s, i) => {
          const lie = places[i] ?? { x: 0, y: 0, r: 0 };
          [s.x, s.y, s.r] = [middle[0] + lie.x * 1.25, middle[1] + lie.y * 1.25, lie.r * 2];
        });
      }
      touched += f.dt;
      k = lerp(small, goal.large, moved);
      settle(f, together);
      const all = landed === count;
      if (all && !together && has('together')) {
        done += f.dt;
        if (done > 1 && done - f.dt <= 1) stage.next();
      }
      const lit = all && (together || !has('together'));
      whole = lit ? whole + f.dt : 0;
      grown = still ? (lit ? 1 : 0) : clamp(grown + (lit ? f.dt : -f.dt * 2) / 1.2);

      const life = still ? 0 : whole;
      const clock = still ? SNAPSHOT : whole;
      const light = sheets.reduce((sum, s) => sum + s.home, 0) / count;
      const [x, y] = middle;
      const [w, h] = [WIDE * k, HIGH * k];
      half = [w / 2, h / 2];
      paper.glow(x, y, h * 0.86, mix3(INK.white, INK.straw, 0.22), 0.45 * light + 0.45 * smooth(grown), 1);
      if (whole > 0) flags(smooth(grown, 0.6, 1));
      paper.rect(x, y, w, h, { c: INK.white, a: 0.3 + 0.7 * light, shade: 0, z: 1, off: 1 });
      const line = 1 - smooth(light, 0.4, 1);
      for (const [ox, oy, lw, lh] of [[0, -h / 2, w + 10, 5], [0, h / 2, w + 10, 5], [-w / 2, 0, 5, h + 10], [w / 2, 0, 5, h + 10]] as const) paper.rect(x + ox, y + oy, lw, lh, { c: mix3(INK.tissue, INK.beetroot, 0.6), a: line, shade: 0, off: 0.6 });

      const rider = sheets[count - 1];
      if (whole > 0) {
        const pile = [...order].sort((a, b) => Number(sheets[a]?.share.over) - Number(sheets[b]?.share.over));
        const under = pile.filter((i) => !sheets[i]?.share.over);
        for (const i of under) if (sheets[i]) drawSheet(sheets[i], i, life);
        goose(rider, clock);
        for (const i of pile.slice(under.length)) if (sheets[i]) drawSheet(sheets[i], i, life);
        paper.clip(x - w / 2, y - h / 2, w, h);
        for (const p of picture.light(clock)) paper.glow(x + (p.x - WIDE / 2) * k, y + (p.y - HIGH / 2) * k, p.r * k, INK[p.ink], smooth(grown) * p.a);
        paper.clip();
      } else {
        // The labels lie on top of everything, except for the sheet that is being held.
        const lying = order.filter((i) => i !== held);
        for (const i of lying) if (sheets[i]) drawSheet(sheets[i], i, life);
        for (const i of lying) if (sheets[i]) drawTab(sheets[i], i);
        const mine = sheets[held];
        if (mine !== rider) goose(rider, clock);
        if (mine) {
          drawSheet(mine, held, life);
          drawTab(mine, held);
        }
        if (mine === rider) goose(rider, clock);
      }

      const s = sheets[read];
      if (s && whole > 0) {
        // Over the half that has less of this sheet on it. Whoever walks about in the picture is in the lower one.
        const low = (s.share.once?.quad.y ?? 0) + (s.share.once?.quad.h ?? 0) / 2 >= 0;
        stage.slip(s.words, x, y + (low ? -h : h) / 2 + (low ? 10 : -10), { side: low ? 'below' : 'above', width: h * stage.view.k < 400 ? 340 : 270 });
      } else if (s && (s.more || !tabs.length)) {
        const [tab, end] = [tabs[read], places[read]?.end];
        // Towards the middle of them all, or in a single row past the end without the label.
        const low = Math.abs(s.y - middle[1]) > h / 4 ? s.y > middle[1] : !!tab && end === 1;
        const past = tab && end === (low ? -1 : 1) ? letters * 1.2 * tab.lines.length : 0;
        const edge = s.y + (h / 2 + past) * (low ? -1 : 1);
        // Where there is no room beside the sheet it goes to the other end of them all, or it would cover what it is about.
        const near = !tab || (low ? edge - bed.y : bed.y + bed.h - edge) * stage.view.k > 190;
        const far = low ? bed.y - 16 / stage.view.k : bed.y + bed.h + 16 / stage.view.k;
        stage.slip(s.words, s.x, near ? edge : far, { side: low === near ? 'above' : 'below', width: near ? 250 : 340 });
      }
      focus();
      k = small;
    },
    grab: (x, y) => {
      if (whole > 0) return false;
      const i = at(x, y);
      const s = sheets[i];
      if (!s) return false;
      held = i;
      grip = [x - s.x, y - s.y];
      from = [x, y];
      order.splice(order.indexOf(i), 1);
      order.push(i);
      sound.hit('flutter');
      return true;
    },
    tap: (x, y) => {
      if (whole > 0) {
        const inside = Math.abs(x - middle[0]) < half[0] && Math.abs(y - middle[1]) < half[1];
        if (inside) [touched, read] = [0, -1];
        return inside;
      }
      const i = at(x, y);
      if (i < 0) return false;
      [read, readFor] = [i, 8];
      return true;
    },
  };
};

/** Tissue that has been folded once each way, handled a little, and smoothed flat again. A square of colour lies on it for every sheet in the layer. */
const paint = (inks: readonly InkName[]) => (c: CanvasRenderingContext2D, size: number): void => {
  const half = size / 2;
  const tone = (a: number, ink: InkName): void => {
    c.globalAlpha = a;
    c.fillStyle = HEX[ink];
  };
  // Each quarter catches the light at its own angle.
  tone(0.5, 'snow');
  c.fillRect(half, 0, half, half);
  tone(0.2, 'sky');
  c.fillRect(0, half, half, half);
  for (let i = 0; i < 34; i++) {
    const long = size * (0.05 + hash(i, 1) ** 2 * 0.26);
    const across = size * (0.012 + hash(i, 2) * 0.05);
    const bend = (hash(i, 3) - 0.5) * long;
    tiled(c, size, hash(i, 4) * size, hash(i, 5) * size, size * 0.34, () => {
      c.rotate(hash(i, 6) * TAU);
      const kink = across * (hash(i, 7) - 0.5) * 0.9;
      tone(0.17, 'sky');
      fillPoints(c, [[-long, 0], [bend, kink], [long, 0], [bend * 0.4, kink + across]]);
      tone(0.75, 'sky');
      fillPoints(c, [[-long, 0], [bend, kink - 0.8], [long, 0], [bend, kink + 0.8]]);
    });
  }
  tone(1, 'sky');
  c.fillRect(half - 1, 0, 2, size);
  c.fillRect(0, half - 1, size, 2);
  c.globalCompositeOperation = 'multiply';
  const across = Math.ceil(Math.sqrt(inks.length));
  const side = (size / across) * 0.62;
  inks.forEach((ink, i) => {
    const row = Math.floor(i / across);
    const many = Math.min(across, inks.length - row * across);
    const x = (((i % across) + 0.5 + (row % 2 ? 0.2 : -0.05)) * size) / many;
    const y = ((row + 0.5) * size) / Math.ceil(inks.length / across);
    tiled(c, size, x, y, size * 0.5, () => {
      c.rotate((hash(i, 8) - 0.5) * 0.9);
      c.fillStyle = `rgb(${tissueOf(ink).map((v) => Math.round(v * 255)).join()})`;
      c.globalAlpha = 0.72;
      fillPoints(c, [[-side, -side * 0.62], [side * 0.96, -side * 0.66], [side, side * 0.62], [-side * 0.97, side * 0.6]]);
      c.globalAlpha = 0.3;
      fillPoints(c, [[0, -side * 0.64], [side * 0.96, -side * 0.66], [side, side * 0.62], [0, side * 0.61]]);
    });
  });
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
};

export const tissue = (data: Tissue, env: Env): Omit<Layer, 'id'> =>
  layer(data, env, {
    apart: { size: 'l', at: 'left', ink: 'beetroot', text: 'aubergine' },
    together: { size: 'l', tallSize: 'm', at: 'left', ink: 'beetroot', text: 'aubergine' },
  }, {
    ground: 'tissue',
    open: open(data, env),
    plain: data.sheets.map(({ name, when, line }) => [when ? `${name}, ${when}` : name, line ?? ''] as const),
    wrapping: {
      face: 'white', back: 'snow', tagInk: 'beetroot',
      meaning: 'White tissue paper, with a square of colour on it for every sheet in this layer.',
      paint: paint(dealing(data).map((d) => d.ink)),
    },
  });
