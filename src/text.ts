import { HEX, INK, type InkName } from './ink.js';
import { DROP, EM, direct, fromRight, headline, laid, metrics, pieces, variant, wide } from './lettering.js';
import { type Composed, compose, starred } from './lines.js';
import { type RGB, clamp, follow, hash, leave, lerp, settle } from './math.js';
import type { Look, Paper } from './paper.js';
import type { Say } from './say.js';
import type { Atlas, Shape } from './sdf.js';
import type { Beat, Lettering, Rect, Proof } from './types.js';

/** The page lays the headline out as ordinary text. Then each letter is cut from paper and put where the browser put it. */

/** What faces the other way in a script that runs from right to left. */
const MIRRORED: ReadonlyMap<string, string> = new Map(['()', ')(', '[]', '][', '«»', '»«'].map(([a = '', b = '']) => [a, b]));
/** Brackets of which only the right half is drawn on. After another sign the browser leaves out the empty half. */
const HALF_EMPTY = /[（［｛「『【〔〈《〖]/;
/** Letters turn about a point this far above the baseline. */
const MIDLINE = DROP * EM;

interface Glyph {
  readonly shape: Shape;
  /** Distance from the pen to the middle of the letter, in thousandths of an em. */
  readonly middle: number;
}

export class Glyphs {
  private readonly cache = new Map<string, Glyph | null>();
  readonly ascent = metrics('A', headline(false)).fontBoundingBoxAscent / EM;

  constructor(private readonly atlas: Atlas) {}

  get(char: string, cut: number, narrow: boolean): Glyph | null {
    // Whatever there is only one cut of takes up room in the atlas only once.
    const text = variant(char, cut);
    const key = `${narrow ? 'n' : 'w'}${text}`;
    const known = this.cache.get(key);
    if (known !== undefined) return known;
    const m = metrics(text, headline(narrow));
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const middle = m.width / 2;
    const glyph = char.trim() === '' || w < 1 ? null : {
      middle,
      shape: this.atlas.draw(
        (c) => {
          c.font = headline(narrow);
          direct(c, text);
          c.fillText(text, -middle, MIDLINE);
        },
        { x: -m.actualBoundingBoxLeft - middle, y: MIDLINE - m.actualBoundingBoxAscent, w, h },
        // A whole word is cut no finer than two letters, or a few long ones would fill the atlas.
        Math.max(28, Math.round(Math.min(2, Math.max(w, h) / EM) * 190)),
      ),
    };
    this.cache.set(key, glyph);
    return glyph;
  }

  /** Cuts out a line and lays it down. Returns how wide it is. */
  write(paper: Paper, text: string, x: number, y: number, size: number, look: Look = {}, { align = 'left', narrow = false, cut = 0 }: Lettering = {}): number {
    const k = size / EM;
    const { pieces: all, wide } = laid(text, narrow);
    const left = x - wide * k * (align === 'left' ? 0 : align === 'right' ? 1 : 0.5);
    all.forEach(({ text: piece, pen }, i) => {
      const glyph = this.get(piece, i + cut, narrow);
      if (glyph) paper.put(glyph.shape, left + (pen + glyph.middle) * k, y - MIDLINE * k, { ...look, s: k, seed: i });
    });
    return wide * k;
  }
}

interface Letter {
  readonly char: string;
  readonly cut: number;
  readonly narrow: boolean;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly c: RGB;
  readonly delay: number;
  readonly seed: number;
  lift: number;
}

const escape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const emphasise = (s: string): string => escape(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
/** A title that the browser may only break between words, even if there are no spaces between them. */
const breakable = (title: string): string => emphasise(starred(title).join('\u200b')).replace(/(\s?)\u200b/g, (_, space: string) => space || '<wbr>');

/** Languages in which a word of one letter must not be the last on a line. */
const BOUND = /^(?:be|bg|cs|pl|ru|sk|uk)\b/;
const bound = (s: string): string => (BOUND.test(document.documentElement.lang) ? s.replace(/(?<=^|\s)(\p{L}) (?=\S)/gu, '$1\u00a0') : s);
/** Paragraphs split by a blank line, *stars* in italics. */
export const prose = (s: string): string => s.split(/\n\n/).map((p) => `<p dir="auto">${emphasise(bound(p)).replace(/\n/g, '<br>')}</p>`).join('');

const hexToRgb = new Map<string, RGB>(Object.entries(HEX).map(([name, value]) => [value, INK[name as InkName]]));

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** The same with markup inside. Only for markup made here or passed through `prose`, never for words a parcel brought along. */
export const filled = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html: string): HTMLElementTagNameMap[K] => {
  const node = el(tag, className);
  node.innerHTML = html;
  return node;
};

interface Block {
  readonly node: HTMLElement;
  readonly beat: Beat;
  readonly ground: InkName;
  letters: Letter[];
  card: Rect | null;
  age: number;
  /** Seconds since it was told to go, or -1. */
  gone: number;
}

/** The box the words fill. Balanced lines leave their element wider than they are. Text and stamp are still on their way when they are measured, so the height is that of the element. */
const boxOf = (root: HTMLElement): Rect => {
  const { top: y, height: h } = root.getBoundingClientRect();
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let [x0, x1] = [Infinity, -Infinity];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      x0 = Math.min(x0, r.left);
      x1 = Math.max(x1, r.right);
    }
  }
  return x1 < x0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y, w: x1 - x0, h };
};

/** Grounds each stamp would vanish on. */
const HIDES: Readonly<Record<Proof, readonly InkName[]>> = { counted: ['snow', 'white'], estimated: ['straw', 'marigold'], told: ['mint'], opinion: ['pink'] };

const IN = 0.75;
const OUT = 0.42;

const fontSize = (e: HTMLElement): number => Number.parseFloat(getComputedStyle(e).fontSize);

/** What the picture gets of a window's height if the words are above or below it, and what it is left with before anything has to be scrolled. */
const PICTURE = [0.47, 0.4] as const;
/** In a window no higher than this every line counts. */
const LOW = 720;
/** What a headline may take of the height, and what it costs to take all of it: above or below the picture, beside it, and where there is plenty of room. */
const HEAD = { shared: [0.18, 1], beside: [0.34, 1], roomy: [0.42, 0.25] } as const;
/** The more there is to read, the more has to give way, a little of everything at a time. */
const SNUG = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1] as const;

/** Sets a headline no higher than `high`, and says whether it could. */
type Setter = (high: number, snug: number) => boolean;

export class Words {
  private blocks: Block[] = [];
  /** Where the current words are, in CSS pixels. */
  box: Rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(private readonly host: HTMLElement, private readonly glyphs: Glyphs | null, private readonly say: Say, private readonly still: boolean, private readonly ask: (beat: Beat) => void) {}

  /** Where a beat's words are going to be, before anybody sees them. */
  measure(beat: Beat): Rect {
    const node = this.write(beat);
    const inner = node.firstElementChild;
    if (inner instanceof HTMLElement) this.fit(node, inner, beat);
    const box = inner instanceof HTMLElement ? boxOf(inner) : this.box;
    node.remove();
    return box;
  }

  private write(beat: Beat): HTMLElement {
    const node = el('section', `beat at-${beat.at ?? 'left'} tall-${beat.tall ?? 'auto'}`);
    node.style.setProperty('--ink', HEX[beat.ink ?? 'white']);
    node.style.setProperty('--accent', HEX[beat.accent ?? beat.ink ?? 'white']);
    node.style.setProperty('--text', HEX[beat.text ?? beat.ink ?? 'white']);
    const inner = el('div', 'words');
    // Figures have no direction of their own, so a headline of nothing else goes where the text goes.
    inner.dir = !/\p{L}/u.test(beat.title ?? '') && fromRight(beat.body ?? '') ? 'rtl' : 'auto';
    if (beat.title) {
      const h = filled('h2', `cut ${beat.size ?? 'l'}${beat.tallSize ? ` tall-${beat.tallSize}` : ''}${beat.narrow ? ' narrow' : ''}`, breakable(beat.title));
      inner.append(h);
    }
    if (beat.body) inner.append(filled('div', 'copy', prose(beat.body)));
    if (beat.proof) {
      const proof = el('button', `proof ${beat.proof}`, this.say[beat.proof]);
      proof.type = 'button';
      proof.setAttribute('aria-label', `${this.say[beat.proof]}. ${this.say.how}`);
      proof.addEventListener('click', () => this.ask(beat));
      inner.append(proof);
    }
    node.append(inner);
    if (beat.card) node.classList.add('on-card');
    this.host.append(node);
    return node;
  }

  show(beat: Beat, ground: InkName): void {
    this.clear();
    const node = this.write(beat);
    const block: Block = { node, beat, ground, letters: [], card: null, age: 0, gone: -1 };
    this.blocks.push(block);
    this.layout(block);
    requestAnimationFrame(() => node.classList.add('here'));
  }

  /** Cuts the letters of a headline before they are needed, one small job each. */
  ahead(beat: Beat): (() => void)[] {
    const { glyphs } = this;
    if (!glyphs || !beat.title) return [];
    return pieces(beat.title.replace(/\*/g, '')).filter((p) => p.trim()).map((piece, i) => () => void glyphs.get(piece, i, beat.narrow ?? false));
  }

  clear(): void {
    for (const b of this.blocks)
      if (b.gone < 0) {
        b.gone = 0;
        b.node.classList.add('gone');
        b.node.inert = true;
      }
  }

  /** Gone at once, because a photograph of them is taking over. */
  drop(): void {
    for (const b of this.blocks) b.letters = [];
    this.clear();
  }

  relayout(): void {
    for (const b of this.blocks) if (b.gone < 0) this.layout(b);
  }

  /** Finds room for the words. What still does not fit when everything has given way can be scrolled. */
  private fit(node: HTMLElement, inner: HTMLElement, beat: Beat): HTMLElement | null {
    const heading = node.querySelector('h2');
    const copy = node.querySelector<HTMLElement>('.copy');
    const tall = node.matches('.tall *');
    const tight = tall || innerHeight <= LOW;
    const shares = node.matches(tall ? ':not(.at-centre, .tall-centre)' : '.at-top, .at-bottom');
    copy?.classList.remove('long');
    node.classList.toggle('deep', tight);
    node.style.setProperty('--snug', '0');
    const { offsetTop: top, clientHeight: high } = node;
    const room = (snug: number): number => (shares ? top + high - innerHeight * (beat.share ?? lerp(PICTURE[0], PICTURE[1], snug ** 2)) : high);
    const [head, thrift] = HEAD[!tight ? 'roomy' : shares ? 'shared' : 'beside'];
    const set = heading && (this.byHand(node, inner, heading, copy, beat, innerHeight * head * (copy ? 1 : 1.5), thrift / innerHeight) || this.balanced(node, heading, copy, beat));
    const fits = (snug: number): boolean => {
      node.style.setProperty('--snug', `${snug}`);
      const left = room(snug) - inner.offsetHeight + (heading?.offsetHeight ?? 0);
      return set ? set(left, snug) : left >= 0;
    };
    if (!SNUG.some(fits)) {
      node.style.setProperty('--snug', '.5');
      for (let share = 0.15; set && !set(room(0.5) * share, 1); share += 0.05);
      if (copy) {
        node.style.setProperty('--room', `${room(0.5) - inner.offsetHeight + copy.offsetHeight}px`);
        copy.classList.add('long');
      }
    }
    // Only if they have to, or they would not stand in the middle.
    node.classList.remove('deep');
    node.classList.toggle('deep', tight && inner.offsetHeight > node.clientHeight - (top - node.offsetTop) * 2);
    return heading;
  }

  /** The browser breaks the lines, and the letters get smaller until they fit. For a word that is too long for any line, and for a page without scissors. */
  private balanced(node: HTMLElement, heading: HTMLElement, copy: HTMLElement | null, beat: Beat): Setter {
    heading.classList.remove('by-hand');
    heading.innerHTML = breakable(beat.title ?? '');
    heading.style.overflowWrap = '';
    node.style.setProperty('--fit', '1');
    // The longest word decides how large the headline can be. It is cut in two before that is hardly larger than the text.
    let most = 1;
    const word = (heading.clientWidth + 1) / heading.scrollWidth;
    const least = (fontSize(copy ?? node) * 1.2) / fontSize(heading);
    if (word < least) {
      heading.style.overflowWrap = 'anywhere';
      most = clamp(word * 1.9, least);
    } else while (most > word) most *= 0.94;
    return (high, snug) => {
      for (let fit = most; fit > lerp(0.6, 0.4, snug) || fit === most; fit *= 0.94) {
        node.style.setProperty('--fit', fit.toFixed(3));
        if (heading.offsetHeight <= high) return true;
      }
      return false;
    };
  }

  /** The lines and the size of the letters are found together. Not if a word is too long for any line. */
  private byHand(node: HTMLElement, inner: HTMLElement, heading: HTMLElement, copy: HTMLElement | null, beat: Beat, head: number, thrift: number): Setter | null {
    if (!this.glyphs) return null;
    node.style.setProperty('--fit', '1');
    const most = fontSize(heading);
    const { lineHeight, wordSpacing } = getComputedStyle(heading);
    const { narrow = false } = beat;
    const lead = Number.parseFloat(lineHeight) / most;
    const space = Number.parseFloat(wordSpacing) / most + wide(' ', narrow);
    const all = starred(beat.title ?? '').map((text, i, words) => ({ text, gap: /\s$/.test(words[i - 1] ?? '') ? space : 0, wide: wide(text.replace(/\*/g, '').trim(), narrow) }));
    const way = (high: number): Composed | null => {
      const text = fontSize(copy ?? node);
      return compose(all, { wide: Math.min(node.clientWidth, Number.parseFloat(getComputedStyle(inner).maxWidth) || Infinity), high, most, least: Math.min(most, text * 1.2), text, lead, thrift });
    };
    const best = way(head) ?? way(Infinity);
    if (!best) return null;
    const highest = Math.max(head, best.size * lead * (best.starts.size + 1));
    heading.classList.add('by-hand');
    return (high, snug) => {
      const found = way(Math.min(high, highest));
      if (!found || found.cost > best.cost + 0.15 + snug) return false;
      node.style.setProperty('--fit', (found.size / most).toFixed(4));
      heading.innerHTML = emphasise(all.map(({ text }, i) => (found.starts.has(i + 1) ? `${text.trimEnd()}\n` : text)).join(''));
      return true;
    };
  }

  private layout(block: Block): void {
    const { node, beat } = block;
    const { ground = block.ground, foot = ground } = beat;
    if (beat.proof) node.querySelector('.proof')?.classList.toggle('shy', HIDES[beat.proof].includes(node.matches('.tall *') ? foot : ground));
    const inner = node.firstElementChild;
    if (!(inner instanceof HTMLElement)) return;
    const heading = this.fit(node, inner, beat);
    this.box = boxOf(inner);
    block.card = beat.card ? this.box : null;
    if (!heading || !this.glyphs) return;

    const size = fontSize(heading);
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const leftward = getComputedStyle(heading).direction === 'rtl';
    const letters: Letter[] = [];
    const total = heading.textContent?.length ?? 1;
    const step = Math.min(0.026, 0.62 / total);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const accent = text.parentElement?.tagName === 'EM';
      const c = hexToRgb.get(HEX[(accent ? beat.accent : beat.ink) ?? beat.ink ?? 'white']) ?? INK.white;
      const value = text.textContent ?? '';
      let end = 0;
      for (const char of pieces(value)) {
        const start = end;
        end += char.length;
        if (!char.trim()) continue;
        range.setStart(text, start);
        range.setEnd(text, end);
        const at = range.getBoundingClientRect();
        const narrow = beat.narrow ?? false;
        const x = HALF_EMPTY.test(char) ? at.right - wide(char, narrow) * size : at.left;
        const n = letters.length;
        letters.push({ char: (leftward && MIRRORED.get(char)) || char, cut: n, narrow, x, y: at.top + this.glyphs.ascent * size, size, c, delay: n * step, seed: n, lift: 0 });
      }
    }
    block.letters = letters;
  }

  update(dt: number): void {
    for (const b of this.blocks) {
      b.age += dt;
      if (b.gone >= 0) b.gone += dt;
    }
    this.blocks = this.blocks.filter((b) => {
      const over = b.gone > OUT + 0.25;
      if (over) b.node.remove();
      return !over;
    });
  }

  /** Expects the paper to be set up in plain CSS pixels. */
  draw(paper: Paper, dt: number, px: number, py: number, here: boolean): void {
    for (const b of this.blocks) {
      const out = b.gone < 0 ? 0 : leave(b.gone / OUT);
      if (b.card) {
        const p = this.still ? 1 : settle(b.age / IN);
        const pad = Math.min(34, b.card.w * 0.07);
        paper.rect(b.card.x + b.card.w / 2, b.card.y + b.card.h / 2 + (1 - p) * 40 - out * 30, b.card.w + pad * 2, b.card.h + pad * 1.6, {
          c: INK[b.beat.card ?? 'white'], off: 5, z: 4 + (1 - p) * 120 + out * 60, r: (1 - p) * 0.05 - out * 0.04, a: p * (1 - out), seed: 7,
        });
      }
      for (const l of b.letters) this.letter(paper, b, l, out, dt, px, py, here);
    }
  }

  private letter(paper: Paper, b: Block, l: Letter, out: number, dt: number, px: number, py: number, here: boolean): void {
    const glyph = this.glyphs?.get(l.char, l.cut, l.narrow);
    if (!glyph) return;
    const k = l.size / EM;
    const x = l.x + glyph.middle * k;
    const y = l.y - MIDLINE * k;
    if (this.still) {
      paper.put(glyph.shape, x, y, { c: l.c, s: k, z: 2, a: clamp(b.age / 0.3) * (1 - out) });
      return;
    }
    const p = settle((b.age - l.delay) / IN);
    const near = here ? Math.max(0, 1 - Math.hypot(px - x, py - y) / (l.size * 0.9 + 40)) : 0;
    l.lift = follow(l.lift, near, 9, dt);
    const h1 = hash(l.seed, 1) - 0.5;
    const h2 = hash(l.seed, 2) - 0.5;
    const fly = 1 - p;
    const depth = Math.min(3.2, 1.2 + l.size * 0.012);
    paper.put(glyph.shape, x + fly * h2 * 90 - out * (120 + h1 * 160), y - fly * (46 + h1 * 30) - out * (30 + h2 * 90), {
      c: l.c,
      s: k,
      z: depth + fly * (210 + h1 * 90) + l.lift * l.size * 0.16 + out * 90,
      r: fly * h1 * 1.7 + l.lift * h2 * 0.32 - out * (0.5 + h1),
      rx: fly * h2 * 1.6 + l.lift * h1 * 0.5,
      ry: fly * h1 * 1.6,
      a: clamp((b.age - l.delay) * 9) * (1 - out * out),
      seed: l.seed,
    });
  }
}
