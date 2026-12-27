import { alike } from './contrast.js';
import type { Env } from './env.js';
import type { InkName } from './ink.js';
import { long } from './lines.js';
import { lost } from './things/grounds.js';
import { type Thing, Things } from './things/things.js';
import type { Beat, Frame, Layer, Wrapping } from './types.js';
import { motifs } from './wrap.js';

/** Joins what a parcel says to the pictures that go with it. */

type Spoken = Pick<Beat, 'title' | 'body' | 'proof' | 'source'>;
type Undefinable<T> = { readonly [K in keyof T]?: T[K] | undefined };
/** How a page is set: everything about it that is not its words. Words given here are used when the parcel brings none. `size` is the largest it may be, long headlines are set smaller. */
export type Setting = Beat;

type Size = NonNullable<Beat['size']>;
/** The longest headline that still looks good at each size, with the words beside the picture. */
const LONGEST: readonly (readonly [Size, number])[] = [['xl', 26], ['l', 46], ['m', 78], ['s', Number.POSITIVE_INFINITY]];
const sized = (title: string, most: Size): Size => {
  const from = LONGEST.findIndex(([size]) => size === most);
  return LONGEST.find(([, longest], i) => i >= from && long(title) <= longest)?.[0] ?? 's';
};

interface Wrap {
  readonly thing: Thing;
  readonly n?: number | undefined;
  readonly face?: InkName | undefined;
  /** One colour for everything. */
  readonly ink?: InkName | undefined;
}

interface Told<V extends string> {
  readonly name: string;
  readonly tag: string;
  readonly paper?: string | undefined;
  readonly wrap?: Wrap | undefined;
  readonly pages: readonly (Undefinable<Spoken> & { readonly view: V })[];
}

interface Rest extends Pick<Layer, 'ground' | 'open' | 'plain' | 'typed'> {
  /** `meaning` says what the pattern is made of, in English. */
  readonly wrapping: Omit<Wrapping, 'tag'>;
}

/** Paper for this parcel only, in the usual colour of the chapter. If that is pale and swallows the thing, the ink of the tag is as much its own. */
const papered = ({ thing, n = 9, face, ink }: Wrap, { face: usual, tagInk = usual }: Rest['wrapping']): Pick<Wrapping, 'face' | 'paint'> => {
  const shown: Thing = ink ? { parts: Things.drawing(thing).parts.map(({ d }) => ({ d, ink })) } : thing;
  return motifs(shown, n, face ?? (alike(usual, 'white') && lost(shown, usual) ? tagInk : usual));
};

export const layer = <V extends string>(data: Told<V>, env: Env, settings: Readonly<Record<V, Setting>>, { wrapping, ...rest }: Rest): Omit<Layer, 'id'> => {
  const { wrap } = data;
  const own = wrap ? papered(wrap, wrapping) : {};
  // Only the parcel's own language is worth reading in the small print.
  const spare = wrap || !env.language.startsWith('en') ? '' : wrapping.meaning;
  return {
    ...rest,
    name: data.name,
    wrapping: { ...wrapping, ...own, tag: data.tag, meaning: data.paper ?? spare },
    beats: data.pages.map((page): Beat => {
      const setting = settings[page.view];
      const title = page.title ?? setting.title ?? '';
      const most = setting.size ?? 'l';
      return { ...setting, title, size: sized(title, most), tallSize: setting.tallSize ?? most, body: page.body ?? setting.body, proof: page.proof ?? setting.proof, source: page.source ?? setting.source };
    }),
  };
};

/** Finds the pages of a chapter by what they show. Whatever the parcel left out is never on. */
export const views = <P extends { readonly view: string }>(pages: readonly P[]) => {
  const at = new Map<string, number>(pages.map((p, i) => [p.view, i]));
  const begun = (f: Frame, i: number | undefined): number => (i === undefined ? 0 : f.on[i] ?? 0);
  return {
    /** What a page was told, or nothing if it is not there. */
    page: <V extends P['view']>(view: V): Extract<P, { readonly view: V }> | undefined => pages.find((p): p is Extract<P, { readonly view: V }> => p.view === view),
    has: (view: P['view']): boolean => at.has(view),
    /** 0 before a page and 1 from then on, moving in between. */
    begun: (f: Frame, view: P['view']): number => begun(f, at.get(view)),
    /** 1 while a page is up and 0 on every other, crossing over in between. */
    shown: (f: Frame, view: P['view']): number => {
      const i = at.get(view);
      return i === undefined ? 0 : begun(f, i) * (1 - begun(f, i + 1));
    },
    now: (f: Frame): P['view'] | undefined => pages[Math.max(0, f.beat)]?.view,
  };
};
