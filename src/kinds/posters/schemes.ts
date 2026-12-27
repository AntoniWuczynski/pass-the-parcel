import type { InkName } from '../../ink.js';

/** What goes with each main colour. Dark for masses, pale for letters on them, hot for whatever has to shout, cool for the rest. */
export interface Scheme {
  readonly main: InkName;
  readonly deep: InkName;
  readonly pale: InkName;
  readonly hot: InkName;
  readonly cool: InkName;
}

const COMPANY: Readonly<Record<InkName, readonly [deep: InkName, pale: InkName, hot: InkName, cool: InkName]>> = {
  aubergine: ['night', 'white', 'marigold', 'lilac'],
  night: ['aubergine', 'white', 'raspberry', 'cornflower'],
  beetroot: ['aubergine', 'tissue', 'marigold', 'pink'],
  raspberry: ['aubergine', 'white', 'marigold', 'leaf'],
  poppy: ['night', 'white', 'straw', 'petrol'],
  marigold: ['aubergine', 'white', 'raspberry', 'cornflower'],
  straw: ['night', 'white', 'raspberry', 'cornflower'],
  bottle: ['night', 'mint', 'poppy', 'leaf'],
  leaf: ['aubergine', 'white', 'marigold', 'bottle'],
  mint: ['bottle', 'white', 'poppy', 'petrol'],
  petrol: ['night', 'tissue', 'poppy', 'sky'],
  cornflower: ['night', 'white', 'poppy', 'sky'],
  sky: ['night', 'white', 'poppy', 'cornflower'],
  pink: ['beetroot', 'white', 'raspberry', 'petrol'],
  tissue: ['beetroot', 'white', 'raspberry', 'cornflower'],
  lilac: ['aubergine', 'white', 'straw', 'raspberry'],
  snow: ['night', 'white', 'poppy', 'cornflower'],
  white: ['aubergine', 'white', 'raspberry', 'cornflower'],
};

export const schemeOf = (main: InkName): Scheme => {
  const [deep, pale, hot, cool] = COMPANY[main];
  return { main, deep, pale, hot, cool };
};
