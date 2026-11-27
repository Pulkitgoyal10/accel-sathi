/**
 * The shared 3D plumbing: renderer, lights and part builder. Only ever loaded with a dynamic import.
 * Named imports from three on purpose: React Three Fiber imports the whole library, which alone
 * would break the 150 KB budget (npm.cmd run check:3d).
 */
import {
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { PALETTE, type Part } from "./models";

/** check:3d finds the lazy chunks by this string. */
export const CHUNK_MARKER = "accel-sathi-3d-chunk";

export const MAX_DPR = 1.5;

function geometry(part: Part): BufferGeometry {
  const [a, b, c] = part.d;
  switch (part.s) {
    case "box":
      return new BoxGeometry(a, b, c);
    case "cyl":
      return new CylinderGeometry(a, b, c, 24);
    case "sphere":
      // A second number cuts the ball to a dome.
      return new SphereGeometry(a, 24, 16, 0, Math.PI * 2, 0, b ?? Math.PI);
    case "torus":
      return new TorusGeometry(a, b, 10, 40, c ?? Math.PI * 2);
  }
}

export function buildModel(parts: readonly Part[]): Group {
  const group = new Group();
  for (const part of parts) {
    const mesh = new Mesh(geometry(part), new MeshLambertMaterial({ color: PALETTE[part.c] }));
    mesh.position.set(...part.p);
    if (part.r) mesh.rotation.set(...part.r);
    group.add(mesh);
  }
  return group;
}

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  render(): void;
  dispose(): void;
}

/** Throws when WebGL cannot start; callers then keep the still picture. */
export function createStage(canvas: HTMLCanvasElement, options: { still?: boolean } = {}): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: options.still });
  renderer.setPixelRatio(options.still ? 1 : Math.min(window.devicePixelRatio || 1, MAX_DPR));
  canvas.dataset.engine = CHUNK_MARKER;

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 4 / 3, 0.1, 100);
  // The same lighting for every model, so the studio pictures match each other.
  scene.add(new HemisphereLight(0xffffff, 0x8a93a6, 2.1));
  const key = new DirectionalLight(0xffffff, 1.7);
  key.position.set(4, 6, 5);
  scene.add(key);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(canvas);
  resize();

  return {
    renderer,
    scene,
    camera,
    render: () => renderer.render(scene, camera),
    dispose() {
      observer?.disconnect();
      scene.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        mesh.geometry?.dispose();
        (mesh.material as Material | undefined)?.dispose();
      });
      renderer.dispose();
    },
  };
}
