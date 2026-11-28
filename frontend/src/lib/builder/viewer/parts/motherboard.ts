import * as THREE from 'three';
import { box, finishPart, MATERIALS, PALETTE, type PartModel } from './common';

let tracesTexture: THREE.CanvasTexture | null = null;

/** Pistas tenues dibujadas una sola vez en un canvas. */
function traces(): THREE.CanvasTexture {
  if (tracesTexture) return tracesTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = `#${PALETTE.ink800.getHexString()}`;
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = `#${PALETTE.violet700.getHexString()}`;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1;
  let seed = 7;
  const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 70; i += 1) {
    let x = random() * 256;
    let y = random() * 320;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 3; s += 1) {
      if (random() > 0.5) x += (random() - 0.5) * 120;
      else y += (random() - 0.5) * 120;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  tracesTexture = new THREE.CanvasTexture(canvas);
  tracesTexture.colorSpace = THREE.SRGBColorSpace;
  return tracesTexture;
}

export function disposeMotherboardTexture(): void {
  tracesTexture?.dispose();
  tracesTexture = null;
}

export function createMotherboard(): PartModel {
  const group = new THREE.Group();
  const pcbMaterial = new THREE.MeshStandardMaterial({ map: traces(), roughness: 0.8, metalness: 0.2 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.05, 2.44), [
    pcbMaterial, MATERIALS.dark, MATERIALS.dark, MATERIALS.dark, MATERIALS.dark, MATERIALS.dark,
  ]);
  group.add(board);

  // Zócalo de la CPU
  group.add(box(0.05, 0.62, 0.62, MATERIALS.graphite, 0.05, 0.7, -0.2));
  group.add(box(0.02, 0.5, 0.5, MATERIALS.dark, 0.08, 0.7, -0.2));
  // Disipadores VRM
  group.add(box(0.14, 0.2, 0.9, MATERIALS.graphite, 0.09, 1.18, -0.3));
  group.add(box(0.14, 0.9, 0.2, MATERIALS.graphite, 0.09, 0.62, -0.88));
  // Ranuras DIMM
  for (let i = 0; i < 4; i += 1) {
    group.add(box(0.07, 1.33, 0.05, i % 2 ? MATERIALS.dark : MATERIALS.graphite, 0.06, 0.65, 0.62 + i * 0.1));
  }
  // Ranuras PCIe
  group.add(box(0.07, 0.07, 0.9, MATERIALS.metal, 0.06, -0.43, -0.55));
  group.add(box(0.07, 0.06, 0.9, MATERIALS.graphite, 0.06, -1.05, -0.55));
  // M.2 (zócalo y tornillo)
  group.add(box(0.02, 0.22, 0.12, MATERIALS.dark, 0.04, 0.1, 0.0));
  // Chipset
  group.add(box(0.06, 0.4, 0.4, MATERIALS.graphite, 0.06, -0.8, 0.6));
  // Conectores traseros
  group.add(box(0.5, 1.2, 0.08, MATERIALS.graphite, 0.25, 0.8, -1.18));
  return finishPart(group);
}
