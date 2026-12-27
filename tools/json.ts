import { readFileSync } from 'node:fs';

type Json = string | number | boolean | null | readonly Json[] | JsonTable;
export interface JsonTable {
  readonly [key: string]: Json;
}

const isTable = (value: Json | undefined): value is JsonTable => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reads what has to be a { }. */
export const parsed = (text: string, where = 'this'): JsonTable => {
  const value = JSON.parse(text) as Json;
  if (!isTable(value)) throw new Error(`${where} should hold a { }`);
  return value;
};

export const table = (path: string): JsonTable => parsed(readFileSync(path, 'utf8'), path);

/** The { } in a [ ]. */
export const list = (value: Json | undefined): readonly JsonTable[] => (Array.isArray(value) ? value.filter(isTable) : []);

export const strings = (value: Json | undefined): readonly string[] => (Array.isArray(value) ? value.filter((one) => typeof one === 'string') : []);
