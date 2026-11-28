// Renderer, cámara, luces, piso con retícula y sombra de contacto; brillo (bloom) solo en escritorio.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CAMERA, CASE } from './layout';
import { PALETTE } from './parts';

export interface SceneBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer | null;
  bloom: UnrealBloomPass | null;
  floor: THREE.Mesh;
  resize(width: number, height: number): void;
  render(): void;
  setBloom(enabled: boolean): void;
  setPixelRatio(ratio: number): void;
  dispose(): void;
}

export const IS_MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 760px), (pointer: coarse)').matches;

function gridFloor(): THREE.Mesh {
  // Retícula violeta tenue que se desvanece hacia los bordes (shader propio, sin texturas)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: PALETTE.violet500.clone() },
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vPos;
      void main() {
        vec2 cell = abs(fract(vPos * 2.0 - 0.5) - 0.5) / fwidth(vPos * 2.0);
        float line = 1.0 - min(min(cell.x, cell.y), 1.0);
        vec2 major = abs(fract(vPos * 0.5 - 0.5) - 0.5) / fwidth(vPos * 0.5);
        float majorLine = 1.0 - min(min(major.x, major.y), 1.0);
        float fade = 1.0 - smoothstep(2.5, 9.0, length(vPos));
        float alpha = (line * 0.22 + majorLine * 0.35) * fade * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }`,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), material);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.061;
  return floor;
}

function contactShadow(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.75)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(CASE.width * 2.2, CASE.depth * 1.6),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.058;
  return shadow;
}

export function createScene(canvasHost: HTMLElement): SceneBundle {
  const renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.domElement.className = 'builder-viewer__webgl';
  canvasHost.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(...CAMERA.far);
  camera.lookAt(...CAMERA.target);

  // Luz: ambiente baja, principal fría y de borde violeta
  scene.add(new THREE.AmbientLight(PALETTE.ink200, 0.55));
  scene.add(new THREE.HemisphereLight(PALETTE.violet300, PALETTE.ink950, 0.6));
  const key = new THREE.DirectionalLight(PALETTE.violet300.clone().lerp(new THREE.Color(1, 1, 1), 0.75), 3.2);
  key.position.set(6, 9, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(PALETTE.violet500, 3.2);
  rim.position.set(-7, 5, -6);
  scene.add(rim);
  const fill = new THREE.PointLight(PALETTE.rose500, 2.4, 9, 2);
  fill.position.set(2.5, 1.2, 3);
  scene.add(fill);

  const floor = gridFloor();
  scene.add(floor, contactShadow());

  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!IS_MOBILE) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    // Umbral alto: solo brillan las aristas y las luces emisivas (toneMapped: false)
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  let bloomEnabled = composer !== null;

  return {
    renderer,
    scene,
    camera,
    composer,
    bloom,
    floor,
    resize(width, height) {
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      composer?.setSize(width, height);
    },
    render() {
      if (bloomEnabled && composer) composer.render();
      else renderer.render(scene, camera);
    },
    setBloom(enabled) {
      bloomEnabled = enabled && composer !== null;
    },
    setPixelRatio(ratio) {
      renderer.setPixelRatio(ratio);
      composer?.setPixelRatio(ratio);
    },
    dispose() {
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(material) ? material : material ? [material] : []).forEach((m) => {
          (m as THREE.MeshBasicMaterial).map?.dispose();
          m.dispose();
        });
      });
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
