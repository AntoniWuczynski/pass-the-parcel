import { type RGB, hex } from './math.js';

export const INKS = [
  'aubergine', 'night', 'beetroot', 'raspberry', 'poppy', 'marigold', 'straw', 'bottle', 'leaf', 'mint', 'petrol', 'cornflower', 'sky', 'pink', 'tissue', 'lilac', 'snow', 'white',
] as const;
export type InkName = (typeof INKS)[number];

/** Printed patterns the shader knows how to draw on a cut-out, in the shader's own order. */
export const PATTERNS = ['plain', 'stripes', 'dots', 'gingham', 'ruled', 'squared', 'zigzag', 'scales', 'wood', 'halftone', 'bricks'] as const;
export type PatternName = (typeof PATTERNS)[number];

/** The box of coloured paper. Hex for CSS, RGB for the shaders. */
export const HEX: Readonly<Record<InkName, string>> = {
  aubergine: '#241331',
  night: '#15183a',
  beetroot: '#7a1238',
  raspberry: '#e3265e',
  poppy: '#f0452b',
  marigold: '#f7a600',
  straw: '#ffd166',
  bottle: '#0e4f3c',
  leaf: '#2fa15a',
  mint: '#b9e6cf',
  petrol: '#17505c',
  cornflower: '#2c5bd4',
  sky: '#cfe7f5',
  pink: '#ffb6cf',
  tissue: '#ffdce8',
  lilac: '#a78be0',
  snow: '#eef1f6',
  white: '#ffffff',
};

export const INK = Object.fromEntries(INKS.map((name) => [name, hex(HEX[name])])) as Record<InkName, RGB>;
