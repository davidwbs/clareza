type Drag = { node: HTMLElement; id: number; startX: number; left: number; moved: boolean };
let drag: Drag | undefined;
const frames = new WeakMap<HTMLElement, number>();

document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !(event.target instanceof Element)) return;
  const node = event.target.closest<HTMLElement>('[data-testid="card-carousel"]');
  if (!node) return;
  const frame = frames.get(node);
  if (frame !== undefined) {
    cancelAnimationFrame(frame);
    frames.delete(node);
  }
  drag = { node, id: event.pointerId, startX: event.clientX, left: node.scrollLeft, moved: false };
});

document.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  const offset = event.clientX - drag.startX;
  if (!drag.moved && Math.abs(offset) < 6) return;
  if (!drag.moved) {
    drag.moved = true;
    drag.node.dataset.dragging = 'true';
    drag.node.setPointerCapture(event.pointerId);
  }
  event.preventDefault();
  drag.node.scrollLeft = drag.left - offset;
});

function settle(event: PointerEvent) {
  if (!drag || event.pointerId !== drag.id) return;
  const { node, left, startX, moved } = drag;
  drag = undefined;
  const width = node.clientWidth;
  if (!width || (!moved && !node.dataset.dragging)) return;
  const distance = startX - event.clientX;
  const startPage = Math.round(left / width);
  const page = moved && event.type === 'pointerup' && Math.abs(distance) >= width * 0.15
    ? startPage + Math.sign(distance) : startPage;
  const target = Math.max(0, Math.min(page * width, node.scrollWidth - width));
  const start = node.scrollLeft;
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160;
  const begin = performance.now();

  const step = (now: number) => {
    const progress = duration ? Math.min(1, (now - begin) / duration) : 1;
    node.scrollLeft = start + (target - start) * (1 - (1 - progress) ** 3);
    if (progress < 1) frames.set(node, requestAnimationFrame(step));
    else {
      frames.delete(node);
      delete node.dataset.dragging;
    }
  };
  frames.set(node, requestAnimationFrame(step));
}

document.addEventListener('pointerup', settle);
document.addEventListener('pointercancel', settle);
