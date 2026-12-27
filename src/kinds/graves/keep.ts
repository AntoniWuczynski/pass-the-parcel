import type { Frame, Stage } from '../../types.js';

/**
 * Keeps a choice that depends on how much space there is. That space moves while a page is being turned, and nobody may
 * change places in front of everybody. So a moment into its page a choice stands, until the page comes up again.
 */
export const keep = <T>(stage: Stage, first: T): ((f: Frame, here: boolean, choice: T) => T) => {
  let kept = first;
  let known = '';
  return (f, here, choice) => {
    const window = `${stage.width} ${stage.height}`;
    if (window !== known || stage.still || (here && f.bt < 0.4)) [kept, known] = [choice, window];
    return kept;
  };
};
