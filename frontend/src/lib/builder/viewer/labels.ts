// Etiquetas HTML sobre la escena (CSS2DRenderer), en IBM Plex Mono y mayúsculas: «CPU // RYZEN 5 5600».
import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

export class Labels {
  readonly renderer = new CSS2DRenderer();

  constructor(host: HTMLElement) {
    this.renderer.domElement.className = 'builder-viewer__labels';
    host.append(this.renderer.domElement);
  }

  create(text: string, tone: 'default' | 'danger' | 'warn' = 'default'): CSS2DObject {
    const element = document.createElement('div');
    element.className = `viewer-label viewer-label--${tone}`;
    element.textContent = text;
    element.setAttribute('aria-hidden', 'true');
    const label = new CSS2DObject(element);
    label.visible = false;
    return label;
  }

  static setText(label: CSS2DObject, text: string): void {
    label.element.textContent = text;
  }

  static show(label: CSS2DObject, visible: boolean): void {
    label.visible = visible;
    label.element.classList.toggle('is-visible', visible);
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  dispose(): void {
    this.renderer.domElement.remove();
  }
}

/** «CPU // RYZEN 5 5600»: código de la categoría y nombre corto sin la marca. */
export function partLabel(code: string, name: string, brand = ''): string {
  let short = name;
  if (brand && short.toLowerCase().startsWith(brand.toLowerCase())) short = short.slice(brand.length).trim();
  short = short.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  if (short.length > 30) short = `${short.slice(0, 29)}…`;
  return `${code} // ${short}`.toUpperCase();
}
