// Coreografía de los eventos del visor (tabla 9.2). Todo el estado visual se deriva del Builder:
// el visor no guarda una selección propia, solo lo que está mostrando ahora.
import * as THREE from 'three';
import type { Product } from '../../api';
import { BUILDER_CATEGORIES } from '../constants';
import { compatibilityPercent } from '../calculations';
import type { BuilderCategory, CompatibilityResult, SelectedProduct } from '../types';
import { Effects } from './effects';
import { Labels, partLabel } from './labels';
import { ASSEMBLY, CAMERA, ENGINE_TO_CATEGORY, MOUNTS, type Mount, type Vec3 } from './layout';
import { createPart, createSilhouette, isSataStorage, PALETTE, type CaseModel, type PartModel } from './parts';
import { ActionQueue, ease, lerp, type Tweener } from './tween';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export type PartState = 'ok' | 'warn' | 'danger' | 'review' | null;

interface Slot {
  category: BuilderCategory;
  silhouette: THREE.LineSegments;
  silhouetteKey: keyof typeof MOUNTS;
  part: PartModel | null;
  product: Product | null;
  quantity: number;
  mountKey: keyof typeof MOUNTS;
  queue: ActionQueue;
  label: CSS2DObject;
  alert: CSS2DObject;
  state: PartState;
  hover: number;
  blink: number;
  shake: number;
  exploded: number;
  /** Progreso de entrada (0 = fuera, 1 = montada); afecta la posición. */
  offset: THREE.Vector3;
  rotationOffset: THREE.Euler;
  fanSpeed: number;
  materials: THREE.Material[];
}

export interface ChoreoHooks {
  focusCategory(category: BuilderCategory): void;
  setCounter(count: number, total: number): void;
  setStatus(text: string, tone: 'idle' | 'ok' | 'warn' | 'danger' | 'review'): void;
  /** Textos de los conflictos (en móvil se listan bajo el visor en lugar de flotar sobre el modelo). */
  setLegend?(texts: string[]): void;
}

const CODES = Object.fromEntries(BUILDER_CATEGORIES.map((c) => [c.value, c.code])) as Record<BuilderCategory, string>;
const v3 = (v: Vec3) => new THREE.Vector3(...v);
const STATE_COLORS: Record<Exclude<PartState, null>, THREE.Color> = {
  ok: PALETTE.ok,
  warn: PALETTE.warn,
  danger: PALETTE.danger,
  review: PALETTE.ink400,
};

export class Choreographer {
  readonly root = new THREE.Group();
  readonly slots = new Map<BuilderCategory, Slot>();
  readonly effects: Effects;
  reduced: boolean;
  private explodedOn = false;
  private lastPercent: number | null = null;
  private powerOn = 0;
  private powerTime = -1;
  private caseFlash = 0;
  private pendingPowerOn = false;
  private bulkRunning = false;
  private conflicts: { id: string; a: BuilderCategory; b: BuilderCategory; text: string }[] = [];
  private conflictLabels = new Map<string, CSS2DObject>();
  private cameraTravel: { cancel: () => void } | null = null;
  private returnTimer = 0;
  private lastDiagnostic: CompatibilityResult | null = null;

  constructor(
    private tweener: Tweener,
    private labels: Labels,
    private caseModel: CaseModel,
    private camera: THREE.PerspectiveCamera,
    private controlsTarget: THREE.Vector3,
    private hooks: ChoreoHooks,
    reduced: boolean,
  ) {
    this.reduced = reduced;
    this.effects = new Effects(tweener);
    this.root.add(caseModel.group, this.effects.group);
    for (const category of ASSEMBLY) this.createSlot(category);
  }

  // Construcción

  private createSlot(category: BuilderCategory): void {
    const mountKey = category as keyof typeof MOUNTS;
    const reference = createPart(category, null);
    const silhouette = createSilhouette(reference.size);
    this.disposePart(reference);
    silhouette.position.copy(v3(MOUNTS[mountKey].position)).add(this.centerOffset(category));
    this.root.add(silhouette);
    const label = this.labels.create('');
    const alert = this.labels.create('!', 'warn');
    alert.element.classList.add('viewer-label--alert');
    this.root.add(label, alert);
    this.slots.set(category, {
      category, silhouette, silhouetteKey: mountKey, part: null, product: null, quantity: 0, mountKey,
      queue: new ActionQueue(), label, alert, state: null, hover: 0, blink: 0, shake: 0, exploded: 0,
      offset: new THREE.Vector3(), rotationOffset: new THREE.Euler(), fanSpeed: 0, materials: [],
    });
  }

  /** Corrección para que la silueta quede centrada sobre la pieza real (algunas piezas no están centradas en su origen). */
  private centerOffset(category: BuilderCategory): THREE.Vector3 {
    if (category === 'refrigeracion') return new THREE.Vector3(-0.03, 0, 0);
    return new THREE.Vector3();
  }

  private disposePart(model: PartModel): void {
    model.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose?.();
    });
    model.glows.forEach((m) => m.dispose());
    (model.outline.material as THREE.Material).dispose();
    (model.halo.material as THREE.Material).dispose();
  }

  /** Clona los materiales de la pieza para poder desvanecerla sin afectar a otras. */
  private ownMaterials(model: PartModel): THREE.Material[] {
    const owned: THREE.Material[] = [];
    const cache = new Map<THREE.Material, THREE.Material>();
    model.group.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || object === model.outline || object === model.halo) return;
      const swap = (m: THREE.Material) => {
        if (!cache.has(m)) {
          const clone = m.clone();
          clone.transparent = true;
          cache.set(m, clone);
          owned.push(clone);
        }
        return cache.get(m)!;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    model.glows.splice(0, model.glows.length, ...model.glows.map((g) => (cache.get(g) as THREE.MeshStandardMaterial) ?? g));
    return owned;
  }

  private setOpacity(slot: Slot, value: number): void {
    for (const material of slot.materials) material.opacity = value;
  }

  // Entrada en pantalla

  async intro(): Promise<void> {
    const edges = this.caseModel.edges.geometry;
    const total = this.caseModel.edgeCount;
    const floor = this.root.parent?.getObjectByName('floor') as THREE.Mesh | undefined;
    const silhouettes = ASSEMBLY.map((c) => this.slots.get(c)!.silhouette);
    if (this.reduced) {
      edges.setDrawRange(0, total);
      this.camera.position.set(...CAMERA.home);
      await this.tweener.to(150, (k) => {
        this.caseModel.glassMaterials.forEach((m, i) => (m.opacity = (i ? 0.1 : 0.32) * k));
        silhouettes.forEach((s) => ((s.material as THREE.LineDashedMaterial).opacity = 0.45 * k));
        if (floor) (floor.material as THREE.ShaderMaterial).uniforms.uOpacity.value = k;
      }, ease.linear);
      return;
    }
    const start = v3(CAMERA.far);
    const end = v3(CAMERA.home);
    edges.setDrawRange(0, 0);
    this.caseModel.glassMaterials.forEach((m) => (m.opacity = 0));
    silhouettes.forEach((s, i) => {
      (s.material as THREE.LineDashedMaterial).opacity = 0;
      void this.tweener.wait(400 + i * 60).then(() =>
        this.tweener.to(300, (k) => ((s.material as THREE.LineDashedMaterial).opacity = 0.45 * k)));
    });
    await this.tweener.to(1200, (k) => {
      edges.setDrawRange(0, Math.floor((total * k) / 2) * 2);
      this.caseModel.glassMaterials.forEach((m, i) => (m.opacity = (i ? 0.1 : 0.32) * k));
      this.camera.position.lerpVectors(start, end, k);
      this.camera.lookAt(this.controlsTarget);
      if (floor) (floor.material as THREE.ShaderMaterial).uniforms.uOpacity.value = k;
    }, ease.outCubic);
  }

  // Selección

  /** Aplica la selección del Builder. `bulk` = «Armar por mí» / cargar build (secuencia de montaje). */
  sync(selection: SelectedProduct[], bulk: boolean): void {
    const next = new Map<BuilderCategory, { product: Product; quantity: number }>();
    for (const item of selection) {
      const category = item.product.category as BuilderCategory;
      const current = next.get(category);
      if (current) current.quantity += item.quantity;
      else next.set(category, { product: item.product, quantity: item.quantity });
    }
    if (bulk) {
      void this.bulkAssemble(next);
      return;
    }
    let focus: BuilderCategory | null = null;
    for (const category of ASSEMBLY) {
      const slot = this.slots.get(category)!;
      const target = next.get(category);
      if (!target && slot.product) {
        void slot.queue.push(() => this.exit(slot, 350, true));
      } else if (target && (!slot.product || slot.product.id !== target.product.id || slot.quantity !== target.quantity)) {
        const replacing = Boolean(slot.product);
        slot.product = target.product;
        slot.quantity = target.quantity;
        void slot.queue.push(async () => {
          if (slot.part && replacing) await this.exit(slot, 300, false);
          await this.enter(slot, target.product, target.quantity);
        });
        focus = category;
      }
    }
    if (focus) this.travelTo(focus, true);
    this.updateCounter();
    this.applyDiagnostic(this.lastDiagnostic);
  }

  private async bulkAssemble(next: Map<BuilderCategory, { product: Product; quantity: number }>): Promise<void> {
    this.bulkRunning = true;
    const exits: Promise<void>[] = [];
    for (const slot of this.slots.values()) {
      if (slot.part) exits.push(slot.queue.push(() => this.exit(slot, this.reduced ? 150 : 250, true)));
    }
    await Promise.all(exits);
    let delay = 0;
    const entries: Promise<void>[] = [];
    for (const category of ASSEMBLY) {
      const target = next.get(category);
      const slot = this.slots.get(category)!;
      slot.product = target?.product ?? null;
      slot.quantity = target?.quantity ?? 0;
      if (!target) continue;
      const wait = delay;
      entries.push(slot.queue.push(async () => {
        await this.tweener.wait(wait);
        await this.enter(slot, target.product, target.quantity);
      }));
      delay += this.reduced ? 0 : 180;
    }
    this.applyDiagnostic(this.lastDiagnostic);
    await Promise.all(entries);
    this.bulkRunning = false;
    // El diagnóstico pudo llegar antes de asignar las piezas: se vuelve a aplicar
    this.applyDiagnostic(this.lastDiagnostic);
    this.updateCounter();
    if (this.pendingPowerOn) {
      this.pendingPowerOn = false;
      void this.runPowerOn();
    }
  }

  private mountFor(slot: Slot, product: Product): Mount {
    slot.mountKey = slot.category === 'almacenamiento' && isSataStorage(product) ? 'storage_sata' : slot.category;
    return MOUNTS[slot.mountKey];
  }

  private async enter(slot: Slot, product: Product, quantity: number): Promise<void> {
    if (slot.part) this.removePart(slot);
    const model = createPart(slot.category, product, quantity);
    const mount = this.mountFor(slot, product);
    slot.part = model;
    slot.materials = this.ownMaterials(model);
    model.group.position.set(...mount.position);
    this.root.add(model.group);
    // La silueta se mueve a la ranura real (M.2 o jaula SATA) y se oculta mientras la pieza entra
    slot.silhouette.position.set(...mount.position);
    const silhouetteMaterial = slot.silhouette.material as THREE.LineDashedMaterial;
    Labels.setText(slot.label, partLabel(CODES[slot.category], product.name, product.brand));
    slot.label.position.set(mount.focus[0] + 0.2, mount.focus[1] + model.size.y / 2 + 0.25, mount.focus[2]);
    slot.alert.position.copy(slot.label.position).add(new THREE.Vector3(0, 0.35, 0));

    if (this.reduced) {
      slot.offset.set(0, 0, 0);
      slot.rotationOffset.set(0, 0, 0);
      await this.tweener.to(150, (k) => {
        this.setOpacity(slot, k);
        silhouetteMaterial.opacity = 0.45 * (1 - k);
      }, ease.linear);
      slot.fanSpeed = this.powerOn ? 1 : 0;
      Labels.show(slot.alert, slot.state === 'warn');
      return;
    }
    const from = v3(mount.from);
    const rot = mount.fromRotation ?? [0, 0, 0];
    this.setOpacity(slot, 0);
    // Entra por su eje real de montaje y termina con un rebote leve
    await this.tweener.to(650, (k) => {
      slot.offset.copy(from).multiplyScalar(1 - k);
      slot.rotationOffset.set(rot[0] * (1 - k), rot[1] * (1 - k), rot[2] * (1 - k));
      this.setOpacity(slot, Math.min(1, k * 2.2));
      silhouetteMaterial.opacity = 0.45 * (1 - Math.min(1, k * 1.5));
    }, ease.outBack);
    slot.offset.set(0, 0, 0);
    slot.rotationOffset.set(0, 0, 0);
    const anchor = v3(mount.position);
    void this.effects.ring(anchor, new THREE.Vector3(1, 0, 0));
    this.effects.burst(anchor);
    slot.fanSpeed = this.powerOn ? 1 : 0;
    Labels.show(slot.alert, slot.state === 'warn');
  }

  private async exit(slot: Slot, duration: number, toSilhouette: boolean): Promise<void> {
    if (!slot.part) return;
    const silhouetteMaterial = slot.silhouette.material as THREE.LineDashedMaterial;
    if (toSilhouette) {
      slot.product = null;
      slot.quantity = 0;
    }
    const start = slot.offset.clone();
    await this.tweener.to(this.reduced ? 150 : duration, (k) => {
      if (!this.reduced) slot.offset.copy(start).add(new THREE.Vector3(0, 0.9 * k, 0));
      this.setOpacity(slot, 1 - k);
      if (toSilhouette) silhouetteMaterial.opacity = 0.45 * k;
    }, this.reduced ? ease.linear : ease.inCubic);
    this.removePart(slot);
    Labels.show(slot.label, false);
    Labels.show(slot.alert, false);
    this.updateCounter();
  }

  private removePart(slot: Slot): void {
    if (!slot.part) return;
    this.root.remove(slot.part.group);
    this.disposePart(slot.part);
    slot.materials.forEach((m) => m.dispose());
    slot.materials = [];
    slot.part = null;
    slot.offset.set(0, 0, 0);
    slot.state = null;
  }

  private updateCounter(): void {
    const count = [...this.slots.values()].filter((s) => s.product).length;
    this.hooks.setCounter(count, ASSEMBLY.length);
  }

  // Diagnóstico

  applyDiagnostic(result: CompatibilityResult | null): void {
    this.lastDiagnostic = result;
    const states = new Map<BuilderCategory, PartState>();
    const conflicts: typeof this.conflicts = [];
    if (result) {
      const reviewed = new Set<BuilderCategory>();
      for (const rule of result.results) {
        if (rule.status === 'compatible') continue;
        const categories = rule.components.map((c) => ENGINE_TO_CATEGORY[c]).filter(Boolean);
        if (rule.status === 'review_required') {
          categories.forEach((category) => reviewed.add(category));
          continue;
        }
        for (const category of categories) {
          const current = states.get(category);
          if (rule.status === 'incompatible') states.set(category, 'danger');
          else if (current !== 'danger') states.set(category, 'warn');
        }
        if (rule.status === 'incompatible' && categories.length >= 2) {
          conflicts.push({ id: rule.rule_id, a: categories[0], b: categories[1], text: this.conflictText(rule.rule_id, categories[0], categories[1], rule.message) });
        }
      }
      if (result.status === 'review_required') {
        // Se marcan las piezas sin verificar; si el diagnóstico no las detalla, todas las elegidas
        for (const [category, slot] of this.slots) {
          if (slot.product && !states.has(category) && (!reviewed.size || reviewed.has(category))) states.set(category, 'review');
        }
      }
    }
    for (const [category, slot] of this.slots) {
      const next = states.get(category) ?? null;
      if (next === 'danger' && slot.state !== 'danger' && !this.reduced) slot.shake = 1;
      slot.state = next;
      Labels.show(slot.alert, next === 'warn' && Boolean(slot.part));
    }
    this.setConflicts(conflicts);

    // Paso a 100 % compatible → secuencia de encendido (una vez por transición)
    const percent = compatibilityPercent(result);
    const tone = !result ? 'idle' : result.status === 'compatible' ? 'ok' : result.status === 'warning' ? 'warn' : result.status === 'incompatible' ? 'danger' : 'review';
    this.hooks.setStatus(
      !result ? 'SIN DIAGNÓSTICO' : result.status === 'compatible' ? '100 % COMPATIBLE' : result.status === 'warning' ? `COMPATIBLE · ${result.warning_count} AVISO${result.warning_count === 1 ? '' : 'S'}` : result.status === 'incompatible' ? `${result.incompatible_count} CONFLICTO${result.incompatible_count === 1 ? '' : 'S'}` : 'REQUIERE REVISIÓN',
      tone,
    );
    // El encendido solo tiene sentido con un equipo que arranca: placa, CPU, RAM, almacenamiento y fuente
    const bootable = (['placa_madre', 'cpu', 'ram', 'almacenamiento', 'fuente'] as BuilderCategory[])
      .every((category) => this.slots.get(category)?.product);
    const healthy = result?.status === 'compatible' || result?.status === 'warning';
    if (percent === 100 && healthy && bootable && this.lastPercent !== 100) {
      if (this.bulkRunning) this.pendingPowerOn = true;
      else void this.runPowerOn();
    } else if (percent !== 100 || !bootable || !healthy) {
      this.powerDown();
    }
    this.lastPercent = bootable && healthy ? percent : null;
  }

  private conflictText(ruleId: string, a: BuilderCategory, b: BuilderCategory, message: string): string {
    const spec = (category: BuilderCategory, key: string) => String((this.slots.get(category)?.product?.specs as Record<string, unknown> | undefined)?.[key] ?? '?');
    if (ruleId.includes('socket') && (a === 'cpu' || b === 'cpu')) {
      const other = a === 'cpu' ? b : a;
      const otherKey = other === 'refrigeracion' ? 'supported_sockets' : 'socket';
      const otherValue = other === 'refrigeracion' ? 'NO SOPORTADO' : spec(other, otherKey);
      return `SOCKET ${spec('cpu', 'socket')} ≠ ${otherValue}`;
    }
    if (ruleId.includes('memory_type')) {
      const left = a === 'ram' ? spec('ram', 'memory_type') : String((this.slots.get('cpu')?.product?.specs as Record<string, unknown> | undefined)?.supported_memory_types ?? '?');
      return `MEMORIA ${left} ≠ ${spec('placa_madre', 'memory_type')}`;
    }
    if (ruleId.includes('psu')) return `FUENTE ${spec('fuente', 'wattage_w')} W INSUFICIENTE`;
    if (ruleId.includes('model')) return 'CPU NO SOPORTADA POR LA PLACA';
    return message.length > 42 ? `${message.slice(0, 41).toUpperCase()}…` : message.toUpperCase();
  }

  private setConflicts(conflicts: typeof this.conflicts): void {
    const ids = new Set(conflicts.map((c) => c.id));
    for (const id of this.effects.arcIds()) {
      if (!ids.has(id)) {
        this.effects.setArc(id, null, null);
        const label = this.conflictLabels.get(id);
        if (label) {
          this.root.remove(label);
          label.element.remove();
          this.conflictLabels.delete(id);
        }
      }
    }
    this.conflicts = conflicts;
    this.hooks.setLegend?.(conflicts.map((c) => c.text));
    this.refreshArcs();
  }

  private partCenter(category: BuilderCategory): THREE.Vector3 | null {
    const slot = this.slots.get(category);
    if (!slot?.part) return null;
    return new THREE.Vector3(...MOUNTS[slot.mountKey].focus).add(slot.part.group.position).sub(v3(MOUNTS[slot.mountKey].position));
  }

  private refreshArcs(): void {
    for (const conflict of this.conflicts) {
      const mid = this.effects.setArc(conflict.id, this.partCenter(conflict.a), this.partCenter(conflict.b));
      let label = this.conflictLabels.get(conflict.id);
      if (!label) {
        label = this.labels.create(conflict.text, 'danger');
        this.root.add(label);
        this.conflictLabels.set(conflict.id, label);
      }
      Labels.setText(label, conflict.text);
      if (mid) {
        label.position.copy(mid).add(new THREE.Vector3(0, 0.25, 0));
        Labels.show(label, true);
      } else {
        Labels.show(label, false);
      }
    }
  }

  // Encendido

  private async runPowerOn(): Promise<void> {
    this.powerTime = performance.now();
    this.caseModel.powerLed.emissiveIntensity = 2.4;
    if (this.reduced) {
      this.powerOn = 1;
      for (const slot of this.slots.values()) slot.fanSpeed = 1;
      this.hooks.setCounter([...this.slots.values()].filter((s) => s.product).length, ASSEMBLY.length);
      return;
    }
    this.effects.setAirflow(true);
    const slots = [...this.slots.values()].filter((s) => s.part);
    const counter = slots.length;
    await this.tweener.to(1800, (k) => {
      this.powerOn = k;
      for (const slot of slots) slot.fanSpeed = ease.inOutCubic(Math.min(1, k * 1.6));
      this.caseFlash = k < 0.6 ? 0 : Math.sin(((k - 0.6) / 0.4) * Math.PI);
      this.hooks.setCounter(Math.round(counter * Math.min(1, k * 1.25)), ASSEMBLY.length);
    }, ease.linear);
    this.caseFlash = 0;
  }

  private powerDown(): void {
    if (!this.powerOn) return;
    this.powerOn = 0;
    this.powerTime = -1;
    this.caseModel.powerLed.emissiveIntensity = 0;
    this.effects.setAirflow(false);
    for (const slot of this.slots.values()) slot.fanSpeed = 0;
  }

  // Interacción

  pick(object: THREE.Object3D | null): BuilderCategory | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      for (const slot of this.slots.values()) if (slot.part?.group === current) return slot.category;
      current = current.parent;
    }
    return null;
  }

  targets(): THREE.Object3D[] {
    return [...this.slots.values()].flatMap((s) => (s.part ? [s.part.group] : []));
  }

  hover(category: BuilderCategory | null): void {
    for (const slot of this.slots.values()) {
      const on = slot.category === category && Boolean(slot.part);
      void this.tweener.to(150, (k) => (slot.hover = on ? Math.max(slot.hover, k) : Math.min(slot.hover, 1 - k)), ease.out);
      Labels.show(slot.label, on);
    }
  }

  private flashTimer = 0;

  /** En pantallas táctiles no hay hover: al tocar una pieza su etiqueta se ve unos segundos. */
  flashLabel(category: BuilderCategory): void {
    window.clearTimeout(this.flashTimer);
    this.hover(category);
    this.flashTimer = window.setTimeout(() => this.hover(null), 2500);
  }

  click(category: BuilderCategory): void {
    this.travelTo(category, false);
    this.hooks.focusCategory(category);
    const slot = this.slots.get(category);
    if (slot) void this.tweener.to(800, (k) => (slot.blink = Math.sin(k * Math.PI)), ease.linear);
  }

  /** La cámara viaja hacia la pieza (800 ms) y vuelve sola si no hay interacción en 1,5 s. */
  travelTo(category: BuilderCategory, autoReturn: boolean): void {
    if (this.reduced || this.explodedOn) return;
    const slot = this.slots.get(category);
    if (!slot) return;
    const focus = new THREE.Vector3(...MOUNTS[slot.mountKey].focus);
    const fromPos = this.camera.position.clone();
    const fromTarget = this.controlsTarget.clone();
    const direction = v3(CAMERA.home).sub(v3(CAMERA.target)).normalize();
    const toPos = focus.clone().add(direction.multiplyScalar(7.2));
    this.cameraTravel?.cancel();
    window.clearTimeout(this.returnTimer);
    const travel = this.tweener.run(800, (k) => {
      this.camera.position.lerpVectors(fromPos, toPos, k);
      this.controlsTarget.lerpVectors(fromTarget, focus, k);
    }, ease.inOutCubic);
    this.cameraTravel = travel;
    if (autoReturn) {
      void travel.promise.then(() => {
        this.returnTimer = window.setTimeout(() => this.home(), 1500);
      });
    }
  }

  home(duration = 800): void {
    if (this.reduced) return;
    const fromPos = this.camera.position.clone();
    const fromTarget = this.controlsTarget.clone();
    const toPos = v3(this.explodedOn ? CAMERA.exploded : CAMERA.home);
    const toTarget = v3(CAMERA.target);
    this.cameraTravel?.cancel();
    this.cameraTravel = this.tweener.run(duration, (k) => {
      this.camera.position.lerpVectors(fromPos, toPos, k);
      this.controlsTarget.lerpVectors(fromTarget, toTarget, k);
    }, ease.inOutCubic);
  }

  cancelAutoReturn(): void {
    window.clearTimeout(this.returnTimer);
  }

  get exploded(): boolean {
    return this.explodedOn;
  }

  /** Vista explosionada: separa las piezas por su eje de montaje, escalonadas cada 40 ms. */
  async toggleExploded(): Promise<boolean> {
    this.explodedOn = !this.explodedOn;
    const on = this.explodedOn;
    const order = on ? ASSEMBLY : [...ASSEMBLY].reverse();
    const runs = order.map((category, i) => {
      const slot = this.slots.get(category)!;
      const start = slot.exploded;
      const target = on ? 1 : 0;
      return this.tweener.wait(this.reduced ? 0 : i * 40).then(() =>
        this.tweener.to(this.reduced ? 150 : 700, (k) => (slot.exploded = lerp(start, target, k)), ease.inOutCubic));
    });
    if (!this.reduced) this.home(700);
    await Promise.all(runs);
    return on;
  }

  // Cuadro a cuadro

  update(dt: number, time: number): void {
    const pulseWarn = 0.55 + 0.45 * Math.sin((time / 1600) * Math.PI * 2);
    const pulseDanger = 0.5 + 0.5 * Math.sin((time / 1000) * Math.PI * 2);
    const blinkReview = 0.25 + 0.35 * (Math.sin((time / 2000) * Math.PI * 2) > 0 ? 1 : 0);

    for (const slot of this.slots.values()) {
      const part = slot.part;
      // Silueta: sigue la vista explosionada
      const mountExplode = v3(MOUNTS[slot.mountKey].explode).multiplyScalar(slot.exploded);
      slot.silhouette.position.copy(v3(MOUNTS[slot.mountKey].position)).add(mountExplode);
      if (!part) continue;
      const mount = MOUNTS[slot.mountKey];
      const lift = new THREE.Vector3(0.12 * slot.hover, 0.06 * slot.hover, 0);
      const shake = slot.shake > 0 ? Math.sin((1 - slot.shake) * Math.PI * 6) * 0.06 * slot.shake : 0;
      if (slot.shake > 0) slot.shake = Math.max(0, slot.shake - dt / 0.3);
      part.group.position.set(...mount.position).add(slot.offset).add(lift).add(mountExplode);
      part.group.position.z += shake;
      part.group.rotation.copy(slot.rotationOffset);

      // Contorno: hover/selección en rosa; estados de compatibilidad con ok/warn/danger
      const outline = part.outline.material as THREE.LineBasicMaterial;
      let color = PALETTE.violet400;
      let opacity = 0;
      if (slot.state === 'warn') {
        color = STATE_COLORS.warn;
        opacity = pulseWarn;
      } else if (slot.state === 'danger') {
        color = STATE_COLORS.danger;
        opacity = pulseDanger;
      }
      if (slot.hover > 0 || slot.blink > 0) {
        color = PALETTE.rose500;
        opacity = Math.max(opacity, slot.hover, slot.blink);
      }
      if (this.caseFlash > 0 && !slot.state) {
        color = STATE_COLORS.ok;
        opacity = Math.max(opacity, this.caseFlash);
      }
      const visibility = slot.materials[0]?.opacity ?? 1;
      outline.color.copy(color).multiplyScalar(1.5);
      outline.opacity = opacity * visibility;
      const halo = part.halo.material as THREE.MeshBasicMaterial;
      halo.color.copy(color);
      halo.opacity = (slot.state || slot.hover > 0 || slot.blink > 0 ? 0.16 : 0.08) * opacity * visibility;

      // Revisión: borde punteado gris que parpadea lento (reutiliza la silueta de la pieza)
      const dashed = slot.silhouette.material as THREE.LineDashedMaterial;
      if (slot.state === 'review') {
        dashed.color.copy(STATE_COLORS.review);
        dashed.opacity = blinkReview * 1.4 * visibility;
        slot.silhouette.position.copy(part.group.position);
      } else if (dashed.color.equals(STATE_COLORS.review)) {
        dashed.color.copy(PALETTE.violet400);
        dashed.opacity = 0;
      }

      // Ventiladores
      for (const rotor of part.rotors) rotor.rotation.y += dt * 18 * slot.fanSpeed;

      // Ola RGB violeta→rosa de abajo hacia arriba durante el encendido; luego respiración suave
      if (part.glows.length) {
        const height = part.group.position.y / 4.7;
        const wave = this.powerTime > 0 ? Math.max(0, 1 - Math.abs(((time - this.powerTime) / 1200) - height) * 3) : 0;
        const mix = this.powerOn ? 0.5 + 0.5 * Math.sin(time / 900 + height * 4) : 0;
        for (const glow of part.glows) {
          glow.emissive.copy(PALETTE.violet500).lerp(PALETTE.rose500, Math.max(wave, mix * 0.6));
          glow.emissiveIntensity = 1.2 + wave * 2.2 + (this.powerOn ? 0.4 : 0);
        }
      }
    }

    // Contorno del gabinete: destello en «ok» al pasar a 100 % compatible
    const edgeColor = this.caseModel.edgeMaterial.color;
    edgeColor.copy(PALETTE.violet500).lerp(PALETTE.ok, this.caseFlash).multiplyScalar(1.6);

    if (this.conflicts.length) this.refreshArcs();
    this.effects.update(dt, time / 1000);
  }

  dispose(): void {
    for (const slot of this.slots.values()) {
      this.removePart(slot);
      slot.silhouette.geometry.dispose();
      (slot.silhouette.material as THREE.Material).dispose();
      slot.label.element.remove();
      slot.alert.element.remove();
    }
    for (const label of this.conflictLabels.values()) label.element.remove();
    this.effects.dispose();
    this.caseModel.dispose();
  }
}
