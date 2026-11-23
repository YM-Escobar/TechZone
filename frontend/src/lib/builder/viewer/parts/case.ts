// Gabinete: estructura de vidrio oscuro con aristas en neón violeta, panel lateral templado y el
// isotipo de TechZone en el frente (dibujado en un canvas con las mismas formas del logo maestro).
import * as THREE from 'three';
import { CASE } from '../layout';
import { PALETTE } from './common';

export interface CaseModel {
  group: THREE.Group;
  edges: THREE.LineSegments;
  edgeMaterial: THREE.LineBasicMaterial;
  glassMaterials: THREE.MeshStandardMaterial[];
  logo: THREE.Mesh;
  powerLed: THREE.MeshStandardMaterial;
  /** Número de vértices de las aristas (para «dibujarlas» con drawRange). */
  edgeCount: number;
  dispose(): void;
}

function logoTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const k = size / 240;
  const hex = (c: THREE.Color) => `#${c.getHexString()}`;
  ctx.scale(k, k);
  ctx.lineJoin = 'miter';
  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  };
  ctx.strokeStyle = hex(PALETTE.brandFrame);
  ctx.lineWidth = 3;
  roundRect(15, 15, 210, 210, 38);
  ctx.strokeStyle = hex(PALETTE.brandInner);
  ctx.lineWidth = 4;
  roundRect(58, 58, 124, 124, 22);
  ctx.strokeStyle = hex(PALETTE.brandT);
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(82, 88);
  ctx.lineTo(158, 88);
  ctx.moveTo(120, 88);
  ctx.lineTo(120, 158);
  ctx.stroke();
  ctx.strokeStyle = hex(PALETTE.brandZ);
  ctx.lineWidth = 9;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(91, 122);
  ctx.lineTo(149, 122);
  ctx.lineTo(91, 157);
  ctx.lineTo(149, 157);
  ctx.stroke();
  ctx.fillStyle = hex(PALETTE.brandZ);
  ctx.beginPath();
  ctx.arc(153, 78, 5, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCase(): CaseModel {
  const group = new THREE.Group();
  const { width, height, depth } = CASE;
  const shell = new THREE.BoxGeometry(width, height, depth);

  // Vidrio oscuro: paneles laterales con más transparencia en el lado de la cámara (+X)
  const smoked = new THREE.MeshStandardMaterial({
    color: PALETTE.ink900, transparent: true, opacity: 0.32, roughness: 0.2, metalness: 0.4,
    side: THREE.BackSide, depthWrite: false,
  });
  const tempered = new THREE.MeshStandardMaterial({
    color: PALETTE.violet950, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.6, depthWrite: false,
  });
  const body = new THREE.Mesh(shell, smoked);
  body.renderOrder = 1;
  group.add(body);
  const sidePanel = new THREE.Mesh(new THREE.PlaneGeometry(depth * 0.96, height * 0.96), tempered);
  sidePanel.rotation.y = Math.PI / 2;
  sidePanel.position.set(width / 2 + 0.002, height / 2, 0);
  sidePanel.renderOrder = 3;
  group.add(sidePanel);
  body.position.y = height / 2;

  // Aristas en neón violeta (se dibujan de 0 a 100 % al entrar en pantalla)
  const edgeMaterial = new THREE.LineBasicMaterial({ color: PALETTE.violet500.clone().multiplyScalar(1.6), transparent: true, toneMapped: false });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(shell), edgeMaterial);
  edges.position.y = height / 2;
  edges.renderOrder = 4;
  group.add(edges);

  // Isotipo en el frente, con brillo leve
  const logoMaterial = new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true, toneMapped: false, opacity: 0.9 });
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), logoMaterial);
  logo.position.set(0, height - 0.75, depth / 2 + 0.003);
  group.add(logo);

  // LED de encendido
  const powerLed = new THREE.MeshStandardMaterial({ color: PALETTE.ink950, emissive: PALETTE.ok.clone(), emissiveIntensity: 0, toneMapped: false });
  const led = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), powerLed);
  led.position.set(0, height - 0.25, depth / 2 + 0.004);
  group.add(led);

  // Patas
  const footMaterial = new THREE.MeshStandardMaterial({ color: PALETTE.ink850, roughness: 0.9 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.4), footMaterial);
    foot.position.set(x * (width / 2 - 0.2), -0.03, z * (depth / 2 - 0.3));
    group.add(foot);
  }

  const edgeCount = edges.geometry.getAttribute('position').count;
  return {
    group,
    edges,
    edgeMaterial,
    glassMaterials: [smoked, tempered],
    logo,
    powerLed,
    edgeCount,
    dispose() {
      group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
      });
      [smoked, tempered, edgeMaterial, logoMaterial, powerLed, footMaterial].forEach((m) => m.dispose());
      logoMaterial.map?.dispose();
    },
  };
}
