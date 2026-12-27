import type { Env } from './env.js';
import { HEX } from './ink.js';
import { el, filled, prose } from './text.js';
import type { Beat, Layer } from './types.js';

const chapter = (layer: Layer, env: Env): HTMLElement => {
  const section = el('section', 'plain-layer');
  const ink = (b: Beat | undefined): string => HEX[b?.text ?? b?.ink ?? 'white'];
  section.style.setProperty('--ink', ink(layer.beats[0]));
  section.id = layer.id;
  section.style.background = HEX[layer.ground];
  section.append(el('h2', '', layer.name));
  layer.beats.forEach((b, i) => {
    const page = el('article');
    page.style.setProperty('--ink', ink(b));
    if (b.ground) page.style.background = HEX[b.ground];
    if (b.title) page.append(el('h3', '', b.title.replace(/\*/g, '')));
    if (b.body) page.append(filled('div', '', prose(b.body)));
    if (b.proof) {
      const how = el('details');
      how.append(el('summary', '', env.say[b.proof]), filled('div', '', prose(b.source ?? '')));
      page.append(how);
    }
    if (i === 0 && layer.plain?.length) {
      const list = el('dl');
      for (const [what, more] of layer.plain) list.append(el('dt', '', what), el('dd', '', more));
      page.append(list);
    }
    section.append(page);
  });
  return section;
};

/** Every word, no scissors. For browsers without WebGL. */
export const plain = (root: HTMLElement, layers: readonly Layer[], env: Env): void => {
  document.documentElement.classList.add('plain');
  const head = el('header');
  head.append(el('h1', '', env.title), el('p', '', env.say.plain), filled('div', '', prose(env.about)));
  root.replaceChildren(head, ...layers.map((l) => chapter(l, env)));
};
