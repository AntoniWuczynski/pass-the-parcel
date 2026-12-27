import { INK } from './ink.js';
import { type RGB, hex } from './math.js';

/** What the person in the pictures may look like. Paper yellow unless they say otherwise. */

export const SKIN = ['paper', 'pale', 'light', 'olive', 'tan', 'brown', 'deep'] as const;
export const HAIR = ['black', 'dark', 'brown', 'auburn', 'ginger', 'blond', 'grey', 'white', 'pink', 'blue', 'green'] as const;
export const STYLES = ['short', 'long', 'bun', 'curls', 'bald', 'headscarf'] as const;

export const SKIN_RGB: Readonly<Record<(typeof SKIN)[number], RGB>> = {
  paper: INK.straw, pale: hex('#ffe3d6'), light: hex('#f6c9a8'), olive: hex('#dba577'), tan: hex('#c4834f'), brown: hex('#8d5230'), deep: hex('#55301f'),
};
export const HAIR_RGB: Readonly<Record<(typeof HAIR)[number], RGB>> = {
  black: INK.night, dark: INK.aubergine, brown: hex('#5c3222'), auburn: hex('#8c3420'), ginger: hex('#dd6a1f'), blond: hex('#f3cf73'), grey: hex('#a9adbb'), white: INK.white, pink: INK.raspberry, blue: INK.cornflower, green: INK.leaf,
};
