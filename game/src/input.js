// Dawn Canyon GP — input.js
// One job: the keyboard (and the title screen's mouse clicks). One object,
// read by the race loop. Arrows and WASD both drive.

export function createInput() {
  const keys = new Set();
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    // Clicks on the title screen: the render hands back a hit area each frame.
    clickX: -1,
    clickY: -1,
    clicked: false,
  };

  function sync() {
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    input.pressed = e.code;
    sync();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    sync();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    sync();
  });

  return input;
}
