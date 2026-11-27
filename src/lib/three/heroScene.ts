/** The home page scene: a telecom tower, signal rings, and three businesses joined by lines of light. */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { buildModel, createStage } from "./core";
import { PALETTE, type Part, type Vec3 } from "./models";

/** While nothing is happening the scene draws at this rate, to leave the phone alone. */
const IDLE_FRAME_MS = 1000 / 30;
const TOP: Vec3 = [0, 2.1, 0];

/** One straight bar from a to b. */
function strut(from: Vec3, to: Vec3, thickness: number, color: number): Mesh {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const mesh = new Mesh(new BoxGeometry(thickness, thickness, a.distanceTo(b)), new MeshLambertMaterial({ color }));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.lookAt(b);
  return mesh;
}

function tower(): Group {
  const group = new Group();
  const legs = [0, 1, 2, 3].map((i) => {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    return (y: number): Vec3 => {
      const spread = 0.85 * (1 - (y + 1.6) / 3.9) + 0.06;
      return [Math.cos(angle) * spread, y, Math.sin(angle) * spread];
    };
  });
  const levels = [-1.6, -0.7, 0.1, 0.8, 1.45, 2.05];
  legs.forEach((leg, i) => {
    const next = legs[(i + 1) % 4];
    group.add(strut(leg(levels[0]), leg(levels[5]), 0.09, PALETTE.dark));
    for (let l = 1; l < levels.length; l++) {
      group.add(strut(leg(levels[l]), next(levels[l]), 0.045, PALETTE.dark));
      group.add(strut(leg(levels[l - 1]), next(levels[l]), 0.035, PALETTE.metal));
    }
  });
  const beacon = new Mesh(new SphereGeometry(0.17, 20, 14), new MeshBasicMaterial({ color: PALETTE.brand }));
  beacon.position.set(...TOP);
  group.add(beacon);
  return group;
}

const SHOP: Part[] = [
  { s: "box", d: [0.9, 0.6, 0.7], p: [0, 0.3, 0], c: "light" },
  { s: "box", d: [1, 0.18, 0.8], p: [0, 0.7, 0], c: "brand" },
  { s: "box", d: [0.24, 0.36, 0.04], p: [0, 0.18, 0.37], c: "dark" },
];
const CLINIC: Part[] = [
  { s: "box", d: [0.8, 0.9, 0.7], p: [0, 0.45, 0], c: "light" },
  { s: "box", d: [0.12, 0.38, 0.04], p: [0, 0.6, 0.37], c: "brand" },
  { s: "box", d: [0.38, 0.12, 0.04], p: [0, 0.6, 0.37], c: "brand" },
];
const FACTORY: Part[] = [
  { s: "box", d: [1.1, 0.5, 0.7], p: [0, 0.25, 0], c: "light" },
  ...[-0.35, 0, 0.35].map((x): Part => ({ s: "box", d: [0.26, 0.26, 0.68], p: [x, 0.52, 0], r: [0, 0, Math.PI / 4], c: "metal" })),
  { s: "cyl", d: [0.09, 0.11, 0.8], p: [0.4, 0.75, -0.2], c: "dark" },
];

export interface HeroHandle {
  dispose(): void;
}

export function mountHero(canvas: HTMLCanvasElement, options: { still?: boolean } = {}): HeroHandle {
  const stage = createStage(canvas, options);
  const { scene, camera } = stage;
  camera.position.set(0, 2.6, 10.6);
  camera.lookAt(0, 0.35, 0);

  const world = new Group();
  scene.add(world);
  world.add(tower());

  const rings = [0, 1, 2].map(() => {
    const ring = new Mesh(new TorusGeometry(1, 0.025, 8, 64), new MeshBasicMaterial({ color: PALETTE.brand, transparent: true }));
    ring.position.set(...TOP);
    ring.rotation.x = Math.PI / 2;
    world.add(ring);
    return ring;
  });

  const businesses = [SHOP, CLINIC, FACTORY].map((parts, i) => {
    const angle = Math.PI / 2 + (i * Math.PI * 2) / 3 + 0.5;
    const model = buildModel(parts);
    model.position.set(Math.cos(angle) * 2.7, -1.6, Math.sin(angle) * 2.7);
    model.scale.setScalar(1.05);
    world.add(model);
    const end: Vec3 = [model.position.x, -0.65, model.position.z];
    world.add(strut(TOP, end, 0.02, PALETTE.brand));
    const pulse = new Mesh(new SphereGeometry(0.09, 12, 8), new MeshBasicMaterial({ color: PALETTE.brand }));
    world.add(pulse);
    return { model, pulse, end: new Vector3(...end), y: model.position.y, phase: i / 3 };
  });
  const top = new Vector3(...TOP);

  const pointer = { x: 0, y: 0 };
  let lastActive = 0;
  const draw = (seconds: number) => {
    world.rotation.y = seconds * 0.16 + pointer.x * 0.35;
    world.rotation.x = pointer.y * 0.08;
    rings.forEach((ring, i) => {
      const p = (seconds * 0.35 + i / 3) % 1;
      ring.scale.setScalar(0.35 + p * 1.9);
      ring.material.opacity = 0.75 * (1 - p);
    });
    for (const b of businesses) {
      b.pulse.position.lerpVectors(top, b.end, (seconds * 0.45 + b.phase) % 1);
      b.model.position.y = b.y + Math.sin(seconds * 1.4 + b.phase * 6) * 0.06;
      b.model.rotation.y = -world.rotation.y;
    }
    stage.render();
  };

  if (options.still) {
    draw(1.2);
    return { dispose: () => stage.dispose() };
  }

  const onPointer = (event: PointerEvent) => {
    pointer.x = event.clientX / window.innerWidth - 0.5;
    pointer.y = event.clientY / window.innerHeight - 0.5;
    lastActive = performance.now();
  };
  const onScroll = () => {
    pointer.y = Math.min(0.5, window.scrollY / 1200);
    lastActive = performance.now();
  };

  let frame = 0;
  let drawnAt = 0;
  let onScreen = true;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    // Full rate for a second after the visitor moves, then the idle rate.
    if (now - lastActive > 1000 && now - drawnAt < IDLE_FRAME_MS) return;
    drawnAt = now;
    draw(now / 1000);
  };
  const setRunning = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    if (onScreen && !document.hidden) frame = requestAnimationFrame(loop);
  };
  // Nothing is drawn while the scene is off screen or the tab is hidden.
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    setRunning();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", setRunning);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  draw(performance.now() / 1000);
  setRunning();

  return {
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", setRunning);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      stage.dispose();
    },
  };
}
