// Kleine Vorschaubilder für Posen, Hände und Objekte, nach und nach im Leerlauf gerendert.
import * as THREE from 'three';
import { Figure, DEFAULT_PARAMS } from './figure.js';
import { Prop, PROPS } from './props.js';
import { surfaceMaterial } from './materials.js';
import { applyPreset, setHand } from './poses.js';

const S = 176;
let r, scene, cam, fig, done = Promise.resolve();
const cache = new Map();

function setup() {
  r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setSize(S, S, false);
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(22, 1, 0.05, 60);
  const l = new THREE.DirectionalLight(0xffffff, 2.7); l.position.set(-3, 4, 4);
  scene.add(l, new THREE.HemisphereLight(0xffffff, 0x9fc4d6, 1.3));
}
const paint = (meshes, color) => {
  const a = surfaceMaterial('shade', color), b = surfaceMaterial('shade', `#${new THREE.Color(color).multiplyScalar(0.55).getHexString()}`);
  meshes.forEach((m) => (m.material = m.userData.tone ? b : a));
};
function shoot(group, box, dir, fill = 0.98) {
  scene.add(group);
  const s = box.getBoundingSphere(new THREE.Sphere());
  cam.position.copy(s.center).addScaledVector(new THREE.Vector3(...dir).normalize(), (s.radius * fill) / Math.sin((11 * Math.PI) / 180));
  cam.lookAt(s.center); r.render(scene, cam);
  const url = r.domElement.toDataURL('image/png');
  scene.remove(group);
  return url;
}

function make(type, key, data) {
  if (!r) setup();
  if (type === 'prop') {
    const p = new Prop({ kind: key }); paint(p.meshes, PROPS[key].color);
    const url = shoot(p.group, new THREE.Box3().setFromObject(p.group), [0.55, 0.42, 1]);
    p.meshes.forEach((m) => m.geometry.dispose());
    return url;
  }
  const params = { ...DEFAULT_PARAMS, ...(type === 'figure' ? data : {}) };
  fig ||= new Figure({ params, pose: {} });
  if (JSON.stringify(fig.item.params) !== JSON.stringify(params)) { fig.item.params = params; fig.rebuild(); }
  if (type === 'hand') {
    applyPreset(fig, 'tpose'); setHand(fig.item.pose, 'L', key);
    fig.item.pose.shoulder_L = [0, 0, 180]; fig.applyPose();
  } else if (type === 'own') { fig.item.pose = structuredClone(data); fig.applyPose(); fig.ground(); } else applyPreset(fig, type === 'figure' ? 'neutral' : key);
  paint(fig.meshes, '#efe7da');
  fig.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  if (type === 'hand') { box.expandByObject(fig.joints.wrist_L, true); box.expandByPoint(fig.joints.wrist_L.getWorldPosition(new THREE.Vector3())); return shoot(fig.group, box, [-1, 0.05, 0.45], 0.95); }
  fig.meshes.forEach((m) => box.expandByObject(m, true));
  return shoot(fig.group, box, [0.5, 0.12, 1], 0.92);
}

/** Setzt das Vorschaubild, sobald es fertig ist. */
export function thumb(img, type, key, data) {
  const id = `${type}:${key}`;
  if (cache.has(id)) { img.src = cache.get(id); return; }
  done = done.then(() => new Promise((next) => setTimeout(() => {
    try { if (!cache.has(id)) cache.set(id, make(type, key, data)); img.src = cache.get(id); } catch (e) { console.warn(e); }
    next();
  }, 0)));
}
export const forget = (type, key) => cache.delete(`${type}:${key}`);
