// Ziehen an Körperteilen: Arme und Beine folgen der Maus.
import * as THREE from 'three';
import { sideOf, baseOf } from './figure.js';

const LIMB = {
  wrist: { up: 'shoulder', low: 'elbow', sign: -1 },
  ankle: { up: 'hip', low: 'knee', sign: 1 },
};
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion();

export const worldPos = (fig, id) => fig.joints[id].getWorldPosition(new THREE.Vector3());

/** Dreht Schulter/Hüfte und beugt Ellbogen/Knie so, dass Hand- bzw. Fußgelenk das Ziel erreicht. */
export function reach(fig, end, target) {
  const s = sideOf(end), L = LIMB[baseOf(end)], up = fig.joints[`${L.up}_${s}`], low = fig.joints[`${L.low}_${s}`], tip = fig.joints[end];
  up.parent.updateWorldMatrix(true, false);
  const t = up.parent.worldToLocal(v1.copy(target)).sub(up.position);
  const a = low.position.length(), b = tip.position.length();
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 0.03, t.length()));
  const flex = Math.PI - Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  low.rotation.set(L.sign * flex, low.rotation.y, 0);
  const cur = v2.copy(tip.position).applyQuaternion(low.quaternion).add(low.position).applyQuaternion(up.quaternion);
  up.quaternion.premultiply(q1.setFromUnitVectors(cur.normalize(), t.normalize()));
  fig.readJoint(`${L.up}_${s}`, false);
  fig.readJoint(`${L.low}_${s}`, false);
  up.updateWorldMatrix(false, true);
}

/** Dreht ein einzelnes Gelenk so, dass `end` in Richtung Ziel zeigt. */
export function aim(fig, id, end, target, amount = 1, clamp = true) {
  const j = fig.joints[id];
  j.parent.updateWorldMatrix(true, false);
  const t = j.parent.worldToLocal(v1.copy(target)).sub(j.position).normalize();
  const e = j.parent.worldToLocal(end.getWorldPosition(v2)).sub(j.position).normalize();
  q1.setFromUnitVectors(e, t);
  if (amount < 1) q1.slerp(new THREE.Quaternion(), 1 - amount);
  j.quaternion.premultiply(q1);
  fig.readJoint(id, clamp);
  j.updateWorldMatrix(false, true);
}

/** Biegt Rumpf und Hals gemeinsam zum Ziel. */
export function bend(fig, chain, end, target) {
  for (let n = 0; n < 4; n++) for (const id of chain) aim(fig, id, end, target, 0.45);
}

/** Setzt ein Gelenk auf eine feste Ausrichtung im Raum (hält z. B. den Fuß flach). */
export function holdRotation(fig, id, worldQuat) {
  const j = fig.joints[id];
  j.quaternion.copy(j.parent.getWorldQuaternion(q1).invert()).multiply(worldQuat);
  fig.readJoint(id, true);
}
