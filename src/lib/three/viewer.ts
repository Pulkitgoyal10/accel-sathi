/** The product viewer: drag to turn, pinch or scroll to zoom, reset. */
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildModel, createStage } from "./core";
import { MODELS, type ModelKind } from "./models";

export interface ViewerHandle {
  reset(): void;
  dispose(): void;
}

export function mountViewer(canvas: HTMLCanvasElement, kind: ModelKind, options: { still?: boolean } = {}): ViewerHandle {
  const stage = createStage(canvas, options);
  stage.camera.position.set(3.6, 2.6, 6.2);
  stage.camera.lookAt(0, 0, 0);
  stage.scene.add(buildModel(MODELS[kind]));

  if (options.still) {
    stage.render();
    return { reset: () => stage.render(), dispose: () => stage.dispose() };
  }

  const controls = new OrbitControls(stage.camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 4.5;
  controls.maxDistance = 11;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 2.2;
  controls.saveState();

  let frame = 0;
  const loop = () => {
    frame = requestAnimationFrame(loop);
    if (document.hidden) return;
    controls.update();
    stage.render();
  };
  frame = requestAnimationFrame(loop);

  return {
    reset: () => controls.reset(),
    dispose() {
      cancelAnimationFrame(frame);
      controls.dispose();
      stage.dispose();
    },
  };
}
