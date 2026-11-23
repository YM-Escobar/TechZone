import * as THREE from 'three';
import type { Product } from '../../../api';
import type { BuilderCategory } from '../../types';
import { PALETTE, type PartModel } from './common';
import { createCooler, createCpu, createGeneric, createGpu, createM2, createPsu, createRam, createSataDrive } from './components';
import { createMotherboard } from './motherboard';

export { disposeShared, PALETTE, type PartModel } from './common';
export { createCase, type CaseModel } from './case';
export { disposeMotherboardTexture } from './motherboard';

function specs(product: Product | null): Record<string, unknown> {
  return (product?.specs ?? {}) as Record<string, unknown>;
}

export function isSataStorage(product: Product | null): boolean {
  if (!product) return false;
  const s = specs(product);
  const iface = (s.interface ?? {}) as Record<string, unknown>;
  return String(iface.protocol ?? '').toUpperCase() !== 'NVME' && String(s.form_factor ?? '') !== '2280';
}

/** Fábrica por categoría; usa algunos specs reales (largo de la GPU, módulos de RAM, formato del disco). */
export function createPart(category: BuilderCategory, product: Product | null, quantity = 1): PartModel {
  const s = specs(product);
  switch (category) {
    case 'placa_madre':
      return createMotherboard();
    case 'cpu':
      return createCpu();
    case 'refrigeracion':
      return createCooler();
    case 'ram':
      return createRam(Number(s.module_count ?? 2) * quantity);
    case 'gpu': {
      const length = Math.min(3.4, Math.max(1.8, Number(s.length_mm ?? 300) / 100));
      const fans = length < 2.3 ? 2 : 3;
      return createGpu(fans, length);
    }
    case 'fuente':
      return createPsu();
    case 'almacenamiento':
      return isSataStorage(product) ? createSataDrive(String(s.form_factor) === '3.5') : createM2();
    default:
      return createGeneric();
  }
}

/** Silueta de una pieza pendiente: caja con aristas punteadas en violeta tenue. */
export function createSilhouette(size: THREE.Vector3): THREE.LineSegments {
  const geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z));
  const material = new THREE.LineDashedMaterial({
    color: PALETTE.violet400, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0, toneMapped: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.computeLineDistances();
  return lines;
}
