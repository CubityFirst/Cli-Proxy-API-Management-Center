/** Keeps the burn-first popover inside the visible part of the page. */

type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

const MARGIN = 8;

/** Offset that brings `box` inside `bounds`. When it cannot fit, its top left stays visible. */
export const shiftIntoBounds = (box: Box, bounds: Box): { x: number; y: number } => {
  const axis = (start: number, end: number, min: number, max: number) => {
    const back = Math.min(0, max - MARGIN - end);
    return Math.max(back, min + MARGIN - start);
  };
  return {
    x: axis(box.left, box.right, bounds.left, bounds.right),
    y: axis(box.top, box.bottom, bounds.top, bounds.bottom),
  };
};

/** Viewport below the app header, narrowed by every ancestor that clips its content. */
export const visibleBounds = (element: HTMLElement): Box => {
  const headerHeight = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--header-height')
  );
  const bounds = {
    left: 0,
    top: headerHeight || 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  };
  for (
    let node = element.parentElement;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const rect = node.getBoundingClientRect();
    bounds.left = Math.max(bounds.left, rect.left);
    bounds.top = Math.max(bounds.top, rect.top);
    bounds.right = Math.min(bounds.right, rect.right);
    bounds.bottom = Math.min(bounds.bottom, rect.bottom);
  }
  return bounds;
};
