// input.js — keyboard and mouse for the Kestrel.
// One job: turn key presses and clicks into game intents. No physics, no drawing.

/** The keys the game cares about, as a live boolean map. */
export function createKeys() {
  return { up: false, down: false, left: false, right: false };
}

/**
 * Wire the page's keyboard and the canvas mouse.
 * `handlers` is { onScan, onToggleAutopilot, onPause, onRestart, onMute, onHelp, onStart,
 * onPickTarget(worldX, worldY), onCanvasClick(worldX, worldY) }.
 * Returns { keys, detach }.
 */
export function bindInput(canvas, toWorld, handlers) {
  const keys = createKeys();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  function onKeyDown(e) {
    const mapped = KEYMAP[e.code];
    if (mapped) {
      keys[mapped] = true;
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyE': handlers.onScan?.(); break;
      case 'KeyT': handlers.onToggleAutopilot?.(); break;
      case 'KeyP': case 'Escape': handlers.onPause?.(); break;
      case 'KeyR': handlers.onRestart?.(); break;
      case 'KeyM': handlers.onMute?.(); break;
      case 'KeyH': handlers.onHelp?.(); break;
      case 'Enter': case 'Space': handlers.onStart?.(); break;
    }
  }
  function onKeyUp(e) {
    const mapped = KEYMAP[e.code];
    if (mapped) {
      keys[mapped] = false;
      e.preventDefault();
    }
  }
  function onClick(e) {
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const world = toWorld(px, py);
    handlers.onCanvasClick?.(world.x, world.y);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  return {
    keys,
    detach() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('click', onClick);
    },
  };
}
