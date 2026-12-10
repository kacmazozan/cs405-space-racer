// Keyboard state: isDown('ArrowLeft') is true while that key is held.
// We use event.code (the key's position) and not event.key (the letter it types),
// so Caps Lock, Shift and the keyboard layout make no difference.

const down = new Set();

addEventListener('keydown', (e) => {
  down.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();   // do not scroll the page
});
addEventListener('keyup', (e) => down.delete(e.code));
addEventListener('blur', () => down.clear());   // window lost focus: no stuck keys

export const isDown = (code) => down.has(code);

// Call action() once each time the key is pressed (not again while it is held).
export function onPress(code, action) {
  addEventListener('keydown', (e) => { if (e.code === code && !e.repeat) action(); });
}

// Two opposite keys as one number: -1, 0 or +1 (both held = 0).
export const axis = (negative, positive) => Number(isDown(positive)) - Number(isDown(negative));
