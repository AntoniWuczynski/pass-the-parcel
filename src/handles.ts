import type { Stage } from './types.js';

/**
 * Buttons over things that can be dragged. A button would swallow the press, so it is handed on to the picture underneath.
 * If it turns out to have been a tap, the picture can ask `tap` to do what the button does, because a button can be larger than the thing it lies on.
 */
export const handles = (stage: Stage): { readonly button: Stage['spot']; readonly tap: () => boolean; readonly dispose: () => void } => {
  const { canvas } = stage.gl;
  const acts = new Map<EventTarget, () => void>();
  let pressed: EventTarget | null = null;
  const down = (e: PointerEvent): void => {
    if (!e.isTrusted) return;
    pressed = e.target && acts.has(e.target) ? e.target : null;
    if (pressed && canvas instanceof HTMLCanvasElement) canvas.dispatchEvent(new PointerEvent('pointerdown', e));
  };
  // After a finger the click comes on top of the tap. Clicks from the keyboard count as 0.
  const click = (e: MouseEvent): void => {
    if (e.detail > 0 && e.target && acts.has(e.target)) e.stopPropagation();
  };
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('click', click, true);
  return {
    button: (id, label, x, y, w, h, act) => {
      const hot = stage.spot(id, label, x, y, w, h, act);
      const node = stage.props.querySelector<HTMLElement>(`.spot.${id}`);
      if (node) {
        node.dataset['drag'] = '1';
        acts.set(node, act);
      }
      return hot;
    },
    tap: () => {
      const act = pressed && acts.get(pressed);
      pressed = null;
      act?.();
      return Boolean(act);
    },
    dispose: () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('click', click, true);
    },
  };
};
