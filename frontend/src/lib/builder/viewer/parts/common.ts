import * as THREE from 'three';

/** Colores leídos de los tokens de global.css (@theme): el visor no usa colores fuera de la paleta. */
function token(name: string, fallback: string): THREE.Color {
  const value = typeof document !== 'undefined'
    ? getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    : '';
  return new THREE.Color(value || fallback);
}

export const PALETTE = {
  ink950: token('--color-ink-950', '#0a0a0a'),
  ink900: token('--color-ink-900', '#111111'),
  ink850: token('--color-ink-850', '#171717'),
  ink800: token('--color-ink-800', '#202027'),
  ink700: token('--color-ink-700', '#30303b'),
  ink500: token('--color-ink-500', '#777783'),
  ink400: token('--color-ink-400', '#a1a1aa'),
  ink200: token('--color-ink-200', '#d4d4dc'),
  violet300: token('--color-violet-300', '#c4b5fd'),
  violet400: token('--color-violet-400', '#a78bfa'),
  violet500: token('--color-violet-500', '#8b5cf6'),
  violet700: token('--color-violet-700', '#6d28d9'),
  violet950: token('--color-violet-950', '#1e1038'),
  rose400: token('--color-rose-400', '#ff5cad'),
  rose500: token('--color-rose-500', '#ff2d95'),
  ok: token('--color-ok', '#6fd39b'),
  warn: token('--color-warn', '#f0b85a'),
  danger: token('--color-danger', '#ff6b7d'),
  brandFrame: token('--color-brand-frame', '#9b83ff'),
  brandInner: token('--color-brand-frame-inner', '#b9a4ff'),
  brandT: token('--color-brand-t', '#f5f5f7'),
  brandZ: token('--color-brand-z', '#ff426f'),
};

/** Materiales compartidos (se liberan una sola vez al desmontar el visor). */
export const MATERIALS = {
  matte: new THREE.MeshStandardMaterial({ color: PALETTE.ink700, roughness: 0.78, metalness: 0.2 }),
  graphite: new THREE.MeshStandardMaterial({ color: PALETTE.ink500, roughness: 0.55, metalness: 0.4 }),
  dark: new THREE.MeshStandardMaterial({ color: PALETTE.ink800, roughness: 0.85, metalness: 0.15 }),
  metal: new THREE.MeshStandardMaterial({ color: PALETTE.ink400, roughness: 0.32, metalness: 0.95 }),
  fin: new THREE.MeshStandardMaterial({ color: PALETTE.ink500, roughness: 0.4, metalness: 0.85 }),
  // Placa del M.2: verde muy oscuro derivado del tono «ok» de la paleta
  pcbGreen: new THREE.MeshStandardMaterial({ color: PALETTE.ok.clone().multiplyScalar(0.16), roughness: 0.7, metalness: 0.2 }),
  label: new THREE.MeshStandardMaterial({ color: PALETTE.ink200, roughness: 0.9 }),
};

export function disposeShared(): void {
  Object.values(MATERIALS).forEach((material) => material.dispose());
}

/** Material emisivo propio de cada pieza (franjas de luz que la secuencia RGB anima). */
export function glowMaterial(color: THREE.Color, intensity = 1.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: PALETTE.ink950,
    emissive: color.clone(),
    emissiveIntensity: intensity,
    roughness: 0.4,
    toneMapped: false,
  });
}

export function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Ventilador: aro, buje y aspas; el grupo se gira en su eje Y local (rotación animada por la escena). */
export function fan(radius: number, blades = 7): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.06, 6, 28), MATERIALS.graphite);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, radius * 0.12, 18), MATERIALS.dark);
  group.add(hub);
  const rotor = new THREE.Group();
  rotor.name = 'rotor';
  const bladeGeometry = new THREE.BoxGeometry(radius * 0.62, radius * 0.04, radius * 0.24);
  for (let i = 0; i < blades; i += 1) {
    const blade = new THREE.Mesh(bladeGeometry, MATERIALS.graphite);
    const angle = (i / blades) * Math.PI * 2;
    blade.position.set(Math.cos(angle) * radius * 0.6, 0, Math.sin(angle) * radius * 0.6);
    blade.rotation.y = -angle;
    blade.rotation.x = 0.35;
    rotor.add(blade);
  }
  group.add(rotor);
  group.userData.rotor = rotor;
  return group;
}

export interface PartModel {
  group: THREE.Group;
  /** Contorno (aristas) que cambia de color con hover y estados. */
  outline: THREE.LineSegments;
  /** Halo translúcido (mezcla aditiva) que hace visible el estado aunque las aristas sean finas. */
  halo: THREE.Mesh;
  /** Materiales emisivos de la pieza (luces). */
  glows: THREE.MeshStandardMaterial[];
  /** Rotores de ventiladores (se aceleran en el encendido). */
  rotors: THREE.Object3D[];
  /** Tamaño aproximado (para la silueta de la pieza pendiente). */
  size: THREE.Vector3;
}

/** Arma el modelo final: contorno a partir de la caja envolvente y lista de rotores. */
export function finishPart(group: THREE.Group, glows: THREE.MeshStandardMaterial[] = []): PartModel {
  const bounds = new THREE.Box3().setFromObject(group);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x + 0.02, size.y + 0.02, size.z + 0.02));
  const outline = new THREE.LineSegments(
    outlineGeometry,
    new THREE.LineBasicMaterial({ color: PALETTE.violet400, transparent: true, opacity: 0, toneMapped: false }),
  );
  outline.position.copy(center).sub(group.position);
  outline.name = 'outline';
  group.add(outline);
  const halo = new THREE.Mesh(
    new THREE.BoxGeometry(size.x + 0.08, size.y + 0.08, size.z + 0.08),
    new THREE.MeshBasicMaterial({
      color: PALETTE.violet400, transparent: true, opacity: 0, toneMapped: false,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }),
  );
  halo.position.copy(outline.position);
  halo.name = 'halo';
  halo.raycast = () => {};
  group.add(halo);
  const rotors: THREE.Object3D[] = [];
  group.traverse((object) => {
    if (object.userData.rotor) rotors.push(object.userData.rotor as THREE.Object3D);
  });
  return { group, outline, halo, glows, rotors, size };
}
