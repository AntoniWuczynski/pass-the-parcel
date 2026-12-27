import type { JsonTable } from './json.ts';

/** Says in a few lines what the schema says at length, so that whoever writes a parcel never has to read the schema. */

export interface Schema {
  readonly $ref?: string;
  readonly $defs?: Readonly<Record<string, Schema>>;
  readonly type?: string;
  readonly const?: string;
  readonly enum?: readonly string[];
  readonly pattern?: string;
  readonly maxLength?: number;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
  readonly items?: Schema | false;
  readonly prefixItems?: readonly Schema[];
  readonly oneOf?: readonly Schema[];
  readonly anyOf?: readonly Schema[];
  readonly additionalProperties?: Schema | boolean;
  /** A path the rest of the parcel must have filled in. */
  readonly needs?: string;
}

/** Every chapter and every page has these, so they are explained once. */
const CHAPTER = ['kind', 'name', 'tag', 'paper', 'wrap', 'pages'];
const PAGE = ['title', 'body', 'proof', 'source'];

const range = (least: number | undefined, most: number | undefined): string => (least === most ? `${least}` : `${least ?? 0}-${most ?? 'any'}`);

const short = (s: Schema): string => {
  const options = s.oneOf ?? s.anyOf;
  if (s.$ref) return s.$ref.split('/').at(-1) ?? '';
  if (options) return options.map(short).join(' | ');
  if (s.const) return `"${s.const}"`;
  if (s.enum) return s.enum.map((e) => `"${e}"`).join(' | ');
  if (s.pattern?.includes('\\d{4}-')) return 'date';
  if (s.pattern?.includes('[0-5]\\d')) return 'time';
  if (s.pattern?.includes('{3,14}')) return 'one word, 3-14 letters from A to Z';
  if (s.type === 'string') return s.maxLength ? `text up to ${s.maxLength}` : 'text';
  if (s.type === 'integer' || s.type === 'number') return (s.maximum ?? Infinity) < Number.MAX_SAFE_INTEGER ? `number ${range(s.minimum, s.maximum)}` : 'number';
  if (s.type === 'boolean') return 'true | false';
  if (s.type === 'array') {
    const each = [...new Set((s.prefixItems ?? (s.items ? [s.items] : [])).map(short))];
    return `${range(s.minItems, s.maxItems)} of ${each.join(', ')}`;
  }
  return `{ ${written(listed(s))} }`;
};

type Field = readonly [name: string, takes: string];

const listed = (s: Schema): readonly Field[] => Object.entries(s.properties ?? {}).map(([name, one]): Field => [s.required?.includes(name) ? name : `${name}?`, short(one)]);

const said = (field: Field): string => field.join(': ');

/** Neighbours that take the same share one mention of it. */
const written = (all: readonly Field[]): string =>
  all.reduce<Field[]>((done, [name, takes]) => {
    const last = done.at(-1);
    return last?.[1] === takes && takes.length > 40 ? [...done.slice(0, -1), [`${last[0]}, ${name}`, takes]] : [...done, [name, takes]];
  }, []).map(said).join(', ');

const line = (name: string, all: readonly Field[], needs = ''): string => [name.padEnd(12), written(all) || '-', needs && `(needs ${needs})`].filter(Boolean).join(' ');

const kindsOf = (schema: Schema): readonly Schema[] => {
  const layers = schema.properties?.['layers']?.items;
  return layers ? layers.oneOf ?? [] : [];
};

const viewsOf = (kind: Schema | undefined): readonly Schema[] => {
  const pages = kind?.properties?.['pages']?.items;
  return pages ? pages.oneOf ?? [pages] : [];
};

/** What a page takes where its chapter does not have less room, which is the longest that any of them takes. */
const usual = (schema: Schema): Schema => {
  const views = kindsOf(schema).flatMap(viewsOf);
  const longest = (name: string): Schema => views.map((v) => v.properties?.[name] ?? {}).reduce((a, b) => ((b.maxLength ?? 0) > (a.maxLength ?? 0) ? b : a));
  return { properties: Object.fromEntries(PAGE.map((name) => [name, longest(name)])), required: ['title'] };
};

/** The kinds of chapter by name, each with what it takes: one line for the chapter, one for what all its pages take, and one for each page. */
export const signatures = (schema: Schema): ReadonlyMap<string, string> => {
  const plain = listed(usual(schema)).map(said);
  return new Map(kindsOf(schema).map((kind) => {
    const views = viewsOf(kind).map((v) => ({ name: v.properties?.['view']?.const ?? '', needs: v.needs, takes: listed(v).filter((f) => !f[0].startsWith('view') && !plain.includes(said(f))) }));
    const shared = views.length > 1 ? (views[0]?.takes ?? []).filter((f) => views.every(({ takes }) => takes.some((g) => said(g) === said(f)))) : [];
    const own = (takes: readonly Field[]): readonly Field[] => takes.filter((f) => !shared.some((g) => said(g) === said(f)));
    return [kind.properties?.['kind']?.const ?? '', [
      line('chapter', listed(kind).filter(([name]) => !CHAPTER.includes(name.replace('?', '')))),
      ...(shared.length ? [line('every page', shared)] : []),
      ...views.map(({ name, takes, needs }) => line(name, own(takes), needs)),
    ].join('\n')];
  }));
};

const oneEach = (s: Schema, without: readonly string[] = []): string => listed(s).filter(([name]) => !without.includes(name.replace('?', ''))).map(([name, takes]) => `${name.padEnd(10)} ${takes}`).join('\n');

/** What is the same for every parcel, chapter and page, for the places marked in chapters.md. */
export const shared = (schema: Schema): Readonly<Record<string, string>> => {
  const properties = kindsOf(schema)[0]?.properties ?? {};
  return {
    parcel: oneEach(schema, ['layers', 'ui', 'counts']),
    chapter: oneEach({ properties: Object.fromEntries(CHAPTER.flatMap((name) => (properties[name] ? [[name, properties[name]]] : []))), required: ['name', 'tag'] }, ['kind', 'pages']),
    page: oneEach(usual(schema)),
    inks: (schema.$defs?.['ink']?.enum ?? []).join(', '),
  };
};

/** The beginning of a guide, up to its table: what the chapter is and what it needs. */
export const summary = (guide: string): string => guide.split(/\n\| view/)[0]?.trim() ?? '';

/** One line for each field of a chapter and one for each page. */
export const layOut = ({ pages = [], ...rest }: JsonTable): string => {
  const top = Object.entries(rest).map(([name, value]) => `  ${JSON.stringify(name)}: ${JSON.stringify(value)}`);
  return `{\n${[...top, `  "pages": [\n${(Array.isArray(pages) ? pages : []).map((p) => `    ${JSON.stringify(p)}`).join(',\n')}\n  ]`].join(',\n')}\n}`;
};
