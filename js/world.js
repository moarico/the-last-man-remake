// The world: one place that builds and advances sky, city and city life.
import { G, scene, camera, renderer, post, LAB, inLab } from './core.js';
import { updateLod } from './space.js';
import { buildCity, updateScenery, renderMirror, sea } from './city.js';
import { makeSky, updateSky, Day } from './sky.js';
import { buildLife, updateLife, onBlast } from './life.js';
import * as F from './fx.js';
import { updateWreck, depthMat } from './wreck.js';
import { facade } from './city.js';
export * from './space.js'; export * from './city.js'; export { Day, MODES } from './sky.js'; export { carShell } from './life.js';

export function buildWorld() { makeSky(); buildCity(); buildLife(); F.hooks.push(onBlast); scene.traverse(o => { if (o.material === facade && o.castShadow) o.customDepthMaterial = depthMat; }); }
export const inside = () => inLab(camera.position.x, camera.position.z) && camera.position.y < 58;
export function updateWorld(dt, t, focus, vel, grounded) {
  updateSky(dt, t, focus); G.uUnder.value = camera.position.y < 0 ? 1 : 0; sea.visible = camera.position.y < 0; const lab = inside(); if (lab) { scene.environmentIntensity = .45; for (const o of scene.children) if (o.isHemisphereLight) o.intensity = .9; if (post.u) post.u.uExp.value = 1.25; }
  updateLod(camera.position); updateScenery(dt, t); updateLife(dt, t, focus, vel, grounded, lab); updateWreck(dt, t);
  if (post.u) post.u.uRain.value = lab ? 0 : Day.storm * .5;
}
