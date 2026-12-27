import type { JsonTable } from './json.ts';

const holes = (text: string): string => [...text.matchAll(/\{\w+\}/g)].map(([hole]) => hole).sort().join(' ');

/** What is wrong with a translation of the page's own words: missing, unknown, or with other {holes} than the English. */
export const untranslated = (english: Readonly<Record<string, string>>, theirs: JsonTable): readonly string[] => [
  ...Object.keys(theirs).filter((word) => !(word in english)).map((word) => `${word} is not a word of the page`),
  ...Object.entries(english).flatMap(([word, text]) => {
    const said = theirs[word];
    if (typeof said !== 'string' || !said.trim()) return [`${word} is missing`];
    return holes(said) === holes(text) ? [] : [`${word} needs ${holes(text) || 'no holes'}`];
  }),
];
