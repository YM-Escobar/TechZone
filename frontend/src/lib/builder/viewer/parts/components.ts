// Fábricas de las piezas (una por categoría). Medidas en unidades del visor (≈ 10 cm).
import * as THREE from 'three';
import { box, fan, finishPart, glowMaterial, MATERIALS, PALETTE, type PartModel } from './common';

/** CPU: sustrato e IHS metálico, apoyada sobre la placa (eje X = normal de la placa). */
export function createCpu(): PartModel {
  const group = new THREE.Group();
  group.add(box(0.04, 0.42, 0.42, MATERIALS.graphite, 0, 0, 0));
  group.add(box(0.05, 0.32, 0.32, MATERIALS.metal, 0.045, 0, 0));
  return finishPart(group);
}

/** Disipador de torre: base, heatpipes, aletas instanciadas y ventilador al frente. */
export function createCooler(): PartModel {
  const group = new THREE.Group();
  group.add(box(0.12, 0.42, 0.42, MATERIALS.metal, -0.72, 0, 0));
  const pipeGeometry = new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8);
  for (let i = 0; i < 4; i += 1) {
    const pipe = new THREE.Mesh(pipeGeometry, MATERIALS.metal);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(-0.05, -0.15 + i * 0.1, 0);
    group.add(pipe);
  }
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 1.2, 0.5), MATERIALS.fin, 34);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 34; i += 1) {
    matrix.makeTranslation(-0.42 + i * 0.033, 0, 0);
    fins.setMatrixAt(i, matrix);
  }
  group.add(fins);
  const cap = box(1.16, 0.05, 0.52, MATERIALS.matte, 0.14, 0.62, 0);
  group.add(cap);
  const strip = glowMaterial(PALETTE.violet500, 1.4);
  group.add(box(1.0, 0.02, 0.04, strip, 0.14, 0.655, 0.2));
  const coolerFan = fan(0.5);
  coolerFan.rotation.x = Math.PI / 2;
  coolerFan.position.set(0.14, 0, 0.3);
  group.add(coolerFan);
  return finishPart(group, [strip]);
}

/** Módulo de RAM con disipador y franja RGB (se crean `count` módulos uno junto a otro). */
export function createRam(count = 2): PartModel {
  const group = new THREE.Group();
  const strips: THREE.MeshStandardMaterial[] = [];
  const slots = Math.max(1, Math.min(count, 4));
  for (let i = 0; i < slots; i += 1) {
    const z = (i - (slots - 1) / 2) * 0.1 * (4 / Math.max(slots, 2));
    group.add(box(0.36, 1.33, 0.035, MATERIALS.matte, 0, 0, z));
    group.add(box(0.06, 1.2, 0.045, MATERIALS.graphite, 0.12, 0, z));
    const strip = glowMaterial(i % 2 ? PALETTE.rose500 : PALETTE.violet500, 1.8);
    strips.push(strip);
    group.add(box(0.05, 1.26, 0.04, strip, 0.2, 0, z));
  }
  return finishPart(group, strips);
}

/** Tarjeta gráfica: carcasa, 2-3 ventiladores, backplate y franja de luz. */
export function createGpu(fans = 3, length = 3.0): PartModel {
  const group = new THREE.Group();
  // Cuerpo: X = alto de la tarjeta (sale de la placa), Y = grosor, Z = largo
  group.add(box(1.2, 0.42, length, MATERIALS.matte, 0, 0, 0));
  group.add(box(1.18, 0.04, length - 0.04, MATERIALS.graphite, 0, 0.23, 0)); // backplate (arriba)
  group.add(box(0.06, 0.5, 0.2, MATERIALS.metal, -0.6, 0.04, -length / 2 - 0.08)); // bracket
  group.add(box(0.12, 0.05, 0.8, MATERIALS.metal, -0.6, -0.24, -length / 2 + 0.6)); // conector PCIe
  const strip = glowMaterial(PALETTE.violet500, 1.6);
  group.add(box(0.04, 0.1, length * 0.7, strip, 0.61, 0.02, 0.1));
  const count = Math.max(2, Math.min(fans, 3));
  for (let i = 0; i < count; i += 1) {
    const gpuFan = fan(0.42);
    gpuFan.position.set(0.02, -0.22, (i - (count - 1) / 2) * (length / count));
    group.add(gpuFan);
  }
  return finishPart(group, [strip]);
}

/** Fuente: caja con rejilla (barras instanciadas) y ventilador inferior. */
export function createPsu(): PartModel {
  const group = new THREE.Group();
  group.add(box(1.5, 0.86, 1.6, MATERIALS.matte, 0, 0, 0));
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.6, 0.02), MATERIALS.graphite, 18);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 18; i += 1) {
    matrix.makeTranslation(-0.6 + i * 0.07, 0, -0.81);
    bars.setMatrixAt(i, matrix);
  }
  group.add(bars);
  const psuFan = fan(0.5, 9);
  psuFan.position.set(0, -0.44, 0);
  group.add(psuFan);
  const strip = glowMaterial(PALETTE.violet400, 1.2);
  group.add(box(0.02, 0.05, 1.3, strip, 0.76, 0.3, 0));
  return finishPart(group, [strip]);
}

/** SSD M.2: placa verde muy oscura con etiqueta, acostada sobre la placa base. */
export function createM2(): PartModel {
  const group = new THREE.Group();
  group.add(box(0.02, 0.22, 0.8, MATERIALS.pcbGreen, 0, 0, 0));
  group.add(box(0.012, 0.18, 0.5, MATERIALS.label, 0.016, 0, 0.05));
  group.add(box(0.02, 0.12, 0.12, MATERIALS.dark, 0.02, 0, -0.25));
  const led = glowMaterial(PALETTE.violet300, 2);
  group.add(box(0.015, 0.03, 0.03, led, 0.02, 0.08, 0.34));
  return finishPart(group, [led]);
}

/** Unidad SATA (2,5" o 3,5") en la jaula inferior. */
export function createSataDrive(large: boolean): PartModel {
  const group = new THREE.Group();
  const [w, h, d] = large ? [1.02, 0.26, 1.47] : [0.7, 0.1, 1.0];
  group.add(box(w, h, d, MATERIALS.graphite, 0, 0, 0));
  group.add(box(w * 0.7, 0.012, d * 0.5, MATERIALS.label, 0, h / 2 + 0.006, 0.05));
  return finishPart(group);
}

/** Pieza genérica para categorías sin forma propia. */
export function createGeneric(): PartModel {
  const group = new THREE.Group();
  group.add(box(0.6, 0.4, 0.6, MATERIALS.matte, 0, 0, 0));
  const strip = glowMaterial(PALETTE.violet500, 1.2);
  group.add(box(0.62, 0.03, 0.62, strip, 0, 0.21, 0));
  return finishPart(group, [strip]);
}
