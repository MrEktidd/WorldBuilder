// Keep two-finger gestures out of the globe's single-pointer tools until
// every finger lifts. Listen in the capture phase before those tools run.
export function bindPinchZoom(canvas, {start, zoom}) {
 const touches = new Map();
 let pinching = false;
 let span = 0;

 function touchSpan() {
  const [first, second] = touches.values();
  return second ? Math.max(12, Math.hypot(second.x - first.x, second.y - first.y)) : 0;
 }

 function updateTouch(event) {
  touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
 }

 canvas.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch') return;
  updateTouch(event);
  if (touches.size === 1 && !pinching) return;
  event.stopImmediatePropagation();
  canvas.setPointerCapture(event.pointerId);
  if (!pinching) {
   pinching = true;
   start();
  }
  span = touchSpan();
 }, true);

 canvas.addEventListener('pointermove', event => {
  if (event.pointerType !== 'touch' || !touches.has(event.pointerId)) return;
  updateTouch(event);
  if (!pinching) return;
  event.stopImmediatePropagation();
  const nextSpan = touchSpan();
  if (span && nextSpan && span !== nextSpan) zoom(span / nextSpan);
  span = nextSpan;
 }, true);

 function endTouch(event) {
  if (event.pointerType !== 'touch' || !touches.delete(event.pointerId)) return;
  if (pinching) event.stopImmediatePropagation();
  span = touchSpan();
  if (!touches.size) pinching = false;
 }
 for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, endTouch, true);
 }
}
