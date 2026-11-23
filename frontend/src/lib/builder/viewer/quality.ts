// Calidad adaptativa: mide los fps durante 2 s y, si caen de 45, baja la calidad por pasos:
// 1) apaga el brillo, 2) partículas a la mitad, 3) partículas a cero, 4) pixelRatio 1.

export interface QualityTargets {
  setBloom(enabled: boolean): void;
  setParticles(scale: number): void;
  setPixelRatio(ratio: number): void;
}

export const QUALITY_STEPS = ['alta', 'sin brillo', 'partículas 50 %', 'sin partículas', 'pixelRatio 1'] as const;

export class AdaptiveQuality {
  level = 0;
  fps = 60;
  private frames = 0;
  private windowStart = 0;
  /** Registro de mediciones (lo usan las pruebas de rendimiento). */
  readonly history: { fps: number; level: number }[] = [];

  constructor(private targets: QualityTargets, private minFps = 45, private windowMs = 2000) {}

  frame(now: number): void {
    if (!this.windowStart) this.windowStart = now;
    this.frames += 1;
    const elapsed = now - this.windowStart;
    if (elapsed < this.windowMs) return;
    this.fps = (this.frames * 1000) / elapsed;
    this.history.push({ fps: Math.round(this.fps), level: this.level });
    this.frames = 0;
    this.windowStart = now;
    if (this.fps < this.minFps) this.degrade();
  }

  /** Reinicia la ventana (tras pausar el render, la primera medición no es válida). */
  reset(): void {
    this.frames = 0;
    this.windowStart = 0;
  }

  degrade(): void {
    if (this.level >= QUALITY_STEPS.length - 1) return;
    this.level += 1;
    this.apply();
  }

  set(level: number): void {
    this.level = Math.max(0, Math.min(QUALITY_STEPS.length - 1, level));
    this.apply();
  }

  private apply(): void {
    this.targets.setBloom(this.level < 1);
    this.targets.setParticles(this.level >= 3 ? 0 : this.level >= 2 ? 0.5 : 1);
    if (this.level >= 4) this.targets.setPixelRatio(1);
  }
}
