// Efectos: anillo de luz al encajar, partículas cortas, flujo de aire y arco de conflicto.
import * as THREE from 'three';
import { CASE } from './layout';
import { PALETTE } from './parts';
import { ease, type Tweener } from './tween';

const tmp = new THREE.Object3D();

export class Effects {
  readonly group = new THREE.Group();
  /** 1 = todas las partículas, 0.5 = la mitad, 0 = ninguna (calidad adaptativa / reduced-motion). */
  particleScale = 1;
  private sparks: THREE.InstancedMesh;
  private sparkData: { origin: THREE.Vector3; velocity: THREE.Vector3; life: number }[] = [];
  private airflow: THREE.InstancedMesh;
  private airflowOn = false;
  private airflowSeeds: { start: THREE.Vector3; end: THREE.Vector3; t: number; speed: number }[] = [];
  private arcs = new Map<string, { mesh: THREE.Mesh; material: THREE.ShaderMaterial }>();

  constructor(private tweener: Tweener) {
    const sparkMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.violet300, toneMapped: false, transparent: true });
    this.sparks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 6, 4), sparkMaterial, 48);
    this.sparks.count = 0;
    this.sparks.frustumCulled = false;
    const airMaterial = new THREE.MeshBasicMaterial({ color: PALETTE.violet400, toneMapped: false, transparent: true, opacity: 0.55 });
    this.airflow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), airMaterial, 90);
    this.airflow.count = 0;
    this.airflow.frustumCulled = false;
    this.group.add(this.sparks, this.airflow);
    for (let i = 0; i < 90; i += 1) {
      // Entra por el frente (+Z) y sale por atrás o por arriba
      const y = 0.4 + ((i * 37) % 100) / 100 * (CASE.height - 0.8);
      const x = -0.6 + ((i * 53) % 100) / 100 * 1.4;
      const exitTop = i % 3 === 0;
      this.airflowSeeds.push({
        start: new THREE.Vector3(x, y, CASE.depth / 2 + 0.2),
        end: exitTop ? new THREE.Vector3(x * 0.6, CASE.height + 0.3, -0.8) : new THREE.Vector3(x * 0.8, y + 0.4, -CASE.depth / 2 - 0.3),
        t: (i * 0.137) % 1,
        speed: 0.18 + ((i * 17) % 10) / 60,
      });
    }
  }

  /** Anillo violeta que se expande desde la ranura donde encajó la pieza. */
  ring(position: THREE.Vector3, normal = new THREE.Vector3(1, 0, 0)): Promise<void> {
    const material = new THREE.MeshBasicMaterial({ color: PALETTE.violet400, transparent: true, toneMapped: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.22, 40), material);
    ring.position.copy(position);
    ring.lookAt(position.clone().add(normal));
    this.group.add(ring);
    return this.tweener.to(650, (k) => {
      ring.scale.setScalar(1 + k * 4);
      material.opacity = 1 - k;
    }, ease.outCubic).then(() => {
      this.group.remove(ring);
      ring.geometry.dispose();
      material.dispose();
    });
  }

  burst(position: THREE.Vector3, count = 14): void {
    const n = Math.round(count * this.particleScale);
    for (let i = 0; i < n; i += 1) {
      const angle = (i / n) * Math.PI * 2;
      this.sparkData.push({
        origin: position.clone(),
        velocity: new THREE.Vector3(0.6 + Math.random() * 0.6, Math.sin(angle) * 1.1, Math.cos(angle) * 1.1),
        life: 0,
      });
    }
    if (this.sparkData.length > 48) this.sparkData.splice(0, this.sparkData.length - 48);
  }

  setAirflow(on: boolean): void {
    this.airflowOn = on;
  }

  /** Arco de conflicto: curva rosa/roja con guiones en movimiento entre dos piezas. */
  setArc(id: string, from: THREE.Vector3 | null, to: THREE.Vector3 | null): THREE.Vector3 | null {
    const existing = this.arcs.get(id);
    if (!from || !to) {
      if (existing) {
        this.group.remove(existing.mesh);
        existing.mesh.geometry.dispose();
        existing.material.dispose();
        this.arcs.delete(id);
      }
      return null;
    }
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(1.4, 0.6, 0));
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const geometry = new THREE.TubeGeometry(curve, 48, 0.018, 6, false);
    if (existing) {
      existing.mesh.geometry.dispose();
      existing.mesh.geometry = geometry;
      return curve.getPoint(0.5);
    }
    const material = new THREE.ShaderMaterial({
      transparent: true,
      toneMapped: false,
      depthTest: false,
      uniforms: { uTime: { value: 0 }, uA: { value: PALETTE.rose500.clone() }, uB: { value: PALETTE.danger.clone() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;
        void main(){
          float dash = step(0.5, fract(vUv.x * 14.0 - uTime * 1.6));
          gl_FragColor = vec4(mix(uA, uB, vUv.x) * 1.6, dash * 0.95);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 10;
    this.group.add(mesh);
    this.arcs.set(id, { mesh, material });
    return curve.getPoint(0.5);
  }

  arcIds(): string[] {
    return [...this.arcs.keys()];
  }

  update(dt: number, time: number): void {
    // Chispas
    let i = 0;
    this.sparkData = this.sparkData.filter((spark) => (spark.life += dt) < 0.55);
    for (const spark of this.sparkData) {
      const t = spark.life;
      tmp.position.copy(spark.origin).addScaledVector(spark.velocity, t);
      tmp.scale.setScalar(1 - t / 0.55);
      tmp.updateMatrix();
      this.sparks.setMatrixAt(i, tmp.matrix);
      i += 1;
    }
    this.sparks.count = i;
    this.sparks.instanceMatrix.needsUpdate = true;

    // Flujo de aire
    const visible = this.airflowOn ? Math.round(90 * this.particleScale) : 0;
    for (let a = 0; a < visible; a += 1) {
      const seed = this.airflowSeeds[a];
      seed.t = (seed.t + dt * seed.speed) % 1;
      tmp.position.copy(seed.start).lerp(seed.end, seed.t);
      tmp.lookAt(seed.end);
      tmp.scale.setScalar(Math.sin(seed.t * Math.PI));
      tmp.updateMatrix();
      this.airflow.setMatrixAt(a, tmp.matrix);
    }
    this.airflow.count = visible;
    this.airflow.instanceMatrix.needsUpdate = true;

    for (const { material } of this.arcs.values()) material.uniforms.uTime.value = time;
  }

  dispose(): void {
    for (const id of [...this.arcs.keys()]) this.setArc(id, null, null);
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.Material).dispose();
    this.airflow.geometry.dispose();
    (this.airflow.material as THREE.Material).dispose();
  }
}
