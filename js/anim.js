// Tweens atados al bucle de render (no a setTimeout): si un frame tarda, la animación no salta.
// smootherstep: velocidad Y aceleración cero en los extremos → arranques y frenadas muy suaves.
export const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export const linear = (t) => t;

const active = new Set();

export function tween(duration, onUpdate, ease = smoother) {
  return new Promise((resolve) => {
    active.add({ t: 0, duration: Math.max(duration, 1e-3), onUpdate, ease, resolve });
  });
}

export const wait = (seconds) => tween(seconds, () => {}, linear);

export function updateTweens(dt) {
  for (const a of active) {
    a.t = Math.min(1, a.t + dt / a.duration);
    a.onUpdate(a.ease(a.t), a.t);
    if (a.t >= 1) { active.delete(a); a.resolve(); }
  }
}
