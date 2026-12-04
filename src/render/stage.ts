/** The WebGL renderer, the scene and the soft sky light. */
import { HemisphereLight, PCFShadowMap, Scene, WebGLRenderer } from 'three';

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  ambient: HemisphereLight;
}

/** Throws when WebGL isn't available; the caller falls back to the text version. */
export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const ambient = new HemisphereLight(0xdfeaff, 0x8a7a5a, 1.5);
  scene.add(ambient);
  return { renderer, scene, ambient };
}
