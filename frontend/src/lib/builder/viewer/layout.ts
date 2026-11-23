// Posiciones de montaje dentro del gabinete (1 unidad ≈ 10 cm) y ejes reales de montaje.
// Gabinete torre: X ancho (panel de vidrio en +X, hacia la cámara), Y alto, Z profundo (+Z = frente).
// La placa base va vertical sobre la pared del fondo (x ≈ -0.95) y las piezas sobresalen hacia +X.
import type { BuilderCategory } from '../types';

export type Vec3 = [number, number, number];

export const CASE = { width: 2.3, height: 4.7, depth: 4.6 };
export const BOARD_X = -0.98;

export interface Mount {
  /** Posición final de la pieza (centro del grupo). */
  position: Vec3;
  /** Desde dónde entra (desplazamiento relativo a la posición final). */
  from: Vec3;
  /** Rotación inicial extra en Z/X/Y (para el M.2 que entra inclinado y gira). */
  fromRotation?: Vec3;
  /** Dirección de separación en la vista explosionada. */
  explode: Vec3;
  /** Punto que mira la cámara al enfocar la pieza. */
  focus: Vec3;
}

export const MOUNTS: Record<BuilderCategory | 'storage_sata', Mount> = {
  placa_madre: {
    position: [BOARD_X, 2.85, -0.75],
    from: [0, 0, -3.2],
    explode: [-0.9, 0, 0],
    focus: [BOARD_X, 2.85, -0.75],
  },
  // CPU «baja» al zócalo siguiendo la normal de la placa
  cpu: {
    position: [BOARD_X + 0.08, 3.55, -0.95],
    from: [1.6, 0, 0],
    explode: [1.2, 0.5, 0],
    focus: [BOARD_X + 0.1, 3.55, -0.95],
  },
  refrigeracion: {
    position: [BOARD_X + 0.86, 3.55, -0.95],
    from: [2.2, 0, 0],
    explode: [2.4, 0.9, 0],
    focus: [BOARD_X + 0.8, 3.55, -0.95],
  },
  ram: {
    position: [BOARD_X + 0.24, 3.5, 0.02],
    from: [1.4, 0, 0],
    explode: [1.4, 0.2, 0.9],
    focus: [BOARD_X + 0.3, 3.5, 0.05],
  },
  // M.2 entra horizontal e inclinado, y gira a su lugar
  almacenamiento: {
    position: [BOARD_X + 0.06, 2.95, -0.55],
    from: [0.9, 0.1, 0.9],
    fromRotation: [0, 0, 0.55],
    explode: [1.1, 0.35, 0.4],
    focus: [BOARD_X + 0.1, 2.95, -0.55],
  },
  storage_sata: {
    position: [0.25, 0.62, 1.55],
    from: [0, 0, 2.2],
    explode: [0.8, -0.2, 1.4],
    focus: [0.25, 0.62, 1.55],
  },
  // GPU se desliza a lo largo de la ranura PCIe (eje Z) antes de encajar
  gpu: {
    position: [BOARD_X + 0.68, 2.42, -0.3],
    from: [0.25, 0, 3.4],
    explode: [1.6, -0.3, 0.6],
    focus: [BOARD_X + 0.7, 2.42, -0.3],
  },
  // Fuente entra desde atrás
  fuente: {
    position: [-0.15, 0.5, -1.35],
    from: [0, 0, -3.4],
    explode: [0.6, -0.9, -1.4],
    focus: [-0.15, 0.5, -1.35],
  },
};

/** Orden real de ensamblaje (también el de «Armar por mí»). */
export const ASSEMBLY: BuilderCategory[] = ['placa_madre', 'cpu', 'refrigeracion', 'ram', 'almacenamiento', 'gpu', 'fuente'];

/** Clave del motor de compatibilidad → categoría del Builder. */
export const ENGINE_TO_CATEGORY: Record<string, BuilderCategory> = {
  cpu: 'cpu',
  motherboard: 'placa_madre',
  ram: 'ram',
  gpu: 'gpu',
  storage: 'almacenamiento',
  psu: 'fuente',
  cooling: 'refrigeracion',
};

export const CAMERA = {
  /** Posición de reposo: desde el panel de vidrio, un poco arriba y al frente. */
  home: [9.4, 5.0, 7.4] as Vec3,
  far: [17, 9, 14] as Vec3,
  target: [-0.1, 2.2, -0.1] as Vec3,
  exploded: [12.5, 6.4, 9.8] as Vec3,
};
