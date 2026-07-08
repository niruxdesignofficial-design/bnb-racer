import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

// Renderer + scene + camera + lighting + bloom. Kept generic; the race
// controller drives the camera and swaps in a track world.

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private permanent: THREE.Object3D[] = [];
  private composer: EffectComposer;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05060d);
    this.scene.fog = new THREE.FogExp2(0x05060d, 0.00055);

    this.camera = new THREE.PerspectiveCamera(52, 1, 1, 6000);
    this.camera.position.set(0, 320, 200);
    this.camera.lookAt(0, 0, 0);

    this.hemi = new THREE.HemisphereLight(0x8fbfff, 0x0a0a16, 0.55);
    this.scene.add(this.hemi);

    const ambient = new THREE.AmbientLight(0xffffff, 0.25);
    this.scene.add(ambient);

    this.sun = new THREE.DirectionalLight(0xfff2e0, 2.1);
    this.sun.position.set(220, 400, 160);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 50;
    this.sun.shadow.camera.far = 1400;
    const s = 520;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.permanent = [this.hemi, ambient, this.sun, this.sun.target];

    // bloom pipeline (makes neon curbs / gold coins / boost glow)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.5, 0.85);
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
  }

  setEnvironment(bgColor: number) {
    (this.scene.background as THREE.Color).setHex(bgColor);
    (this.scene.fog as THREE.FogExp2).color.setHex(bgColor);
  }

  // keep the shadow frustum centred on the action (the player)
  focusSun(x: number, z: number) {
    this.sun.position.set(x + 220, 400, z + 160);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
  }

  render() {
    this.composer.render();
  }

  // world point -> screen pixels (for floating HUD popups)
  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      visible: v.z < 1,
    };
  }

  // Remove everything except the permanent lights (used between races).
  clearScene() {
    const keepSet = new Set(this.permanent);
    for (const child of [...this.scene.children]) {
      if (keepSet.has(child)) continue;
      this.scene.remove(child);
      disposeObject(child);
    }
  }
}

function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) mat.dispose();
    }
  });
}
