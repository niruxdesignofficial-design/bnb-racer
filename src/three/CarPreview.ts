import * as THREE from "three";
import { buildCarMesh } from "./buildCarMesh";
import { attachCharacter, type DriverId } from "./buildCharacter";

// A self-contained spinning 3D car preview for the menu / garage, rendered
// into its own small canvas.

export class CarPreview {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private car: THREE.Group | null = null;
  private raf = 0;
  private running = false;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 1, 500);
    this.camera.position.set(0, 34, 62);
    this.camera.lookAt(0, 6, 0);

    this.scene.add(new THREE.HemisphereLight(0x9fc4ff, 0x101018, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(40, 60, 40);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x36c9ff, 1.2);
    rim.position.set(-40, 20, -30);
    this.scene.add(rim);
  }

  setCar(bodyColor: number, accentColor: number, driver?: DriverId) {
    if (this.car) {
      this.scene.remove(this.car);
      this.car.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    this.car = buildCarMesh(bodyColor, accentColor);
    if (driver) attachCharacter(this.car, driver);
    this.car.rotation.y = -0.6;
    this.scene.add(this.car);
  }

  private resize() {
    const w = this.canvas.clientWidth || 260;
    const h = this.canvas.clientHeight || 160;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.resize();
      if (this.car) this.car.rotation.y += 0.01;
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  dispose() {
    this.stop();
    this.renderer.dispose();
  }
}
