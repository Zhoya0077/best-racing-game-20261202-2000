// Ember Ridge GP — keyboard and mouse.
//
// A set of held keys, a one-shot press check, and the driving controls
// for one frame: throttle, steering and drift. Arrows or WASD to drive,
// SPACE to drift, ENTER to start, R to restart, P to pause, M to mute;
// a mouse click also starts from the title screen.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set();
    this.clicked = false;
    this.attached = false;
  }

  attach(canvas) {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    if (canvas) {
      canvas.addEventListener('click', () => {
        this.clicked = true;
      });
    }
  }

  // True once for a key pressed since the last check, then consumed.
  consume(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  consumeClick() {
    const c = this.clicked;
    this.clicked = false;
    return c;
  }

  // The driving controls for one frame.
  controls() {
    const up = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    const down = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift: this.keys.has('Space'),
    };
  }

  // Forget one-shot presses (used when restarting, so a stale ENTER
  // cannot skip the fresh countdown).
  clearPressed() {
    this.pressed.clear();
    this.clicked = false;
  }
}
