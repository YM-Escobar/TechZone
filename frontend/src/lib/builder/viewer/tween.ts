// Motor de interpolación propio (requestAnimationFrame lo maneja el bucle de render de la escena).

export type Easing = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  out: (t: number) => 1 - (1 - t) ** 2,
  outBack: (t: number) => {
    const c1 = 1.4;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
} satisfies Record<string, Easing>;

interface ActiveTween {
  start: number;
  duration: number;
  easing: Easing;
  update: (k: number) => void;
  resolve: () => void;
  cancelled: boolean;
}

export class Tweener {
  private tweens = new Set<ActiveTween>();
  /** Factor global de duración (reduced-motion usa fundidos cortos). */
  speed = 1;

  /** Interpola k de 0 a 1 durante `duration` ms. La promesa se resuelve al terminar o cancelarse. */
  run(duration: number, update: (k: number) => void, easing: Easing = ease.outCubic): { promise: Promise<void>; cancel: () => void } {
    let tween!: ActiveTween;
    const promise = new Promise<void>((resolve) => {
      tween = { start: performance.now(), duration: Math.max(1, duration * this.speed), easing, update, resolve, cancelled: false };
    });
    this.tweens.add(tween);
    return {
      promise,
      cancel: () => {
        if (tween.cancelled) return;
        tween.cancelled = true;
        this.tweens.delete(tween);
        tween.resolve();
      },
    };
  }

  to(duration: number, update: (k: number) => void, easing?: Easing): Promise<void> {
    return this.run(duration, update, easing).promise;
  }

  wait(ms: number): Promise<void> {
    return this.to(ms, () => {}, ease.linear);
  }

  get busy(): boolean {
    return this.tweens.size > 0;
  }

  tick(now: number): void {
    for (const tween of [...this.tweens]) {
      const raw = Math.min(1, (now - tween.start) / tween.duration);
      tween.update(tween.easing(raw));
      if (raw >= 1) {
        this.tweens.delete(tween);
        tween.resolve();
      }
    }
  }

  clear(): void {
    for (const tween of this.tweens) {
      tween.cancelled = true;
      tween.resolve();
    }
    this.tweens.clear();
  }
}

/** Cola de animaciones de una pieza: los eventos rápidos se encadenan en lugar de pisarse. */
export class ActionQueue {
  private tail: Promise<void> = Promise.resolve();

  push(action: () => Promise<void>): Promise<void> {
    this.tail = this.tail.then(action).catch((error) => console.error('Visor: animación fallida', error));
    return this.tail;
  }
}

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
