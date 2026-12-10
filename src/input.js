// Keyboard and mouse. isDown('ArrowLeft') is true while that key is held.
// We use event.code (the key's position) and not event.key (the letter it types),
// so Caps Lock, Shift and the keyboard layout make no difference.

const down = new Set();

addEventListener('keydown', (e) => {
  down.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();   // do not scroll the page
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());   // window lost focus: no stuck keys

// The mouse. x and y are -1 ... 1, with 0 in the middle of the window and +y up, as the GPU counts them.
// The left button is stored like a key: isDown('MouseLeft').
export const mouse = { x: 0, y: 0, active: false };   // active = the mouse steers the ship

// How far the mouse was dragged (moved with the left button held), in pixels, since the last call.
let dragX = 0, dragY = 0, lastX = 0, lastY = 0;
export function takeDrag() {
  const drag = { x: dragX, y: dragY };
  dragX = dragY = 0;
  return drag;
}

addEventListener('pointermove', (e) => {
  if (isDown('MouseLeft')) {
    dragX += e.clientX - lastX;
    dragY += e.clientY - lastY;
  }
  lastX = e.clientX;
  lastY = e.clientY;
  mouse.x = e.clientX / innerWidth * 2 - 1;
  mouse.y = 1 - e.clientY / innerHeight * 2;
  mouse.active = true;
});
addEventListener('pointerdown', (e) => { if (e.button === 0) down.add('MouseLeft'); });
addEventListener('pointerup', (e) => { if (e.button === 0) down.delete('MouseLeft'); });
// The mouse left the window: stop steering with it, the ship flies straight on.
document.documentElement.addEventListener('pointerleave', () => { mouse.active = false; });

export const isDown = (code) => down.has(code);

// Call action() once each time the key is pressed (not again while it is held).
export function onPress(code, action) {
  addEventListener('keydown', (e) => { if (e.code === code && !e.repeat) action(); });
}

// Two opposite keys as one number: -1, 0 or +1 (both held = 0).
export const axis = (negative, positive) => Number(isDown(positive)) - Number(isDown(negative));
