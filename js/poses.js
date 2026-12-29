// Vorgefertigte Haltungen. Winkel in Grad, Bedeutung siehe JOINTS in figure.js.
// lr(): gleicher Wert für beide Seiten. reach: Hände nachträglich an eine Stelle führen
// (Versatz in Metern relativ zu einem Gelenk, x zeigt vom Körper weg), damit die Pose zu jedem Körperbau passt.
import * as THREE from 'three';
import { FINGER_JOINTS } from './figure.js';
import { reach } from './ik.js';

const lr = (o) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => [[`${k}_L`, v], [`${k}_R`, v]]));

// Handhaltungen: Krümmung je Finger [Grund-, Mittel-, Endgelenk], Spreizung der Finger
const hand = (t, i, m, r, p, spread = 0, thumbSpread = 0, thumbTwist = 0) => {
  const o = {};
  [t, i, m, r, p].forEach((c, f) => [0, 1, 2].forEach((k) => {
    o[`f${f}${k}`] = [k ? 0 : f ? [0, -1, -0.25, 0.45, 1][f] * spread : thumbSpread, f || k ? 0 : thumbTwist, c[k]];
  }));
  return o;
};
const all = (c) => [c, c, c, c];
export const HANDS = {
  relaxed: { name: 'Entspannt', fingers: hand([5, 12, 10], [14, 22, 12], [20, 26, 14], [25, 30, 16], [28, 32, 18], 3) },
  flat: { name: 'Flach', fingers: hand([0, 0, 0], ...all([0, 2, 2]), 0, 14) },
  open: { name: 'Gespreizt', fingers: hand([-20, 0, 0], ...all([-4, 4, 3]), 15, -10) },
  fist: { name: 'Faust', fingers: hand([20, 50, 36], ...all([84, 98, 62]), 0, 30, -80) },
  point: { name: 'Zeigen', fingers: hand([20, 50, 36], [2, 4, 3], ...[0, 0, 0].map(() => [82, 98, 62]), 0, 26, -80) },
  grip: { name: 'Greifen', fingers: hand([42, 26, 22], ...all([58, 66, 38]), 0, 14, -55) },
  peace: { name: 'Zwei Finger', fingers: hand([44, 40, 45], [0, 3, 2], [0, 3, 2], [82, 98, 62], [82, 98, 62], 13, 26, -80) },
  claw: { name: 'Krallen', fingers: hand([0, 30, 35], ...all([-8, 52, 42]), 12, -5) },
};
export const setHand = (pose, side, key) => {
  for (const j of FINGER_JOINTS) pose[`${j}_${side}`] = [...HANDS[key].fingers[j]];
};

const stand = { shoulder_L: [2, 5, 15], shoulder_R: [2, 5, 15], elbow_L: [-14, -25, 0], elbow_R: [-14, -25, 0], hip_L: [0, 8, 4], hip_R: [0, 8, 4] };

export const POSES = {
  neutral: { name: 'Neutral', group: 'Stehen', pose: stand },
  tpose: { name: 'T-Pose', group: 'Stehen', hands: 'flat', pose: { ...lr({ shoulder: [0, 0, 90], hip: [0, 6, 5] }) } },
  contrapposto: {
    name: 'Kontrapost', group: 'Stehen',
    pose: { pelvis: [2, 6, 8], spine: [0, -4, -10], chest: [-3, -5, -8], neck: [6, 8, 4], head: [2, 14, 5], hip_R: [-2, 8, 11], knee_R: [2, 0, 0], ankle_R: [0, 0, -2], hip_L: [-19, 20, 2], knee_L: [30, 0, 0], ankle_L: [-6, 4, 0], shoulder_L: [6, 5, 10], elbow_L: [-20, -25, 0], shoulder_R: [6, -20, 16], elbow_R: [-46, -30, 0] },
  },
  hips: {
    name: 'Hände in den Hüften', group: 'Stehen', hands: 'relaxed',
    pose: { ...stand, chest: [-6, 0, 0], shoulder_L: [28, -62, 48], shoulder_R: [28, -62, 48], elbow_L: [-90, 0, 0], elbow_R: [-90, 0, 0], wrist_L: [20, 0, -40], wrist_R: [20, 0, -40], hip_L: [0, 12, 10], hip_R: [0, 12, 10] },
    reach: { wrist_L: ['pelvis', [0.185, 0.095, 0.02]], wrist_R: ['pelvis', [0.185, 0.095, 0.02]] },
  },
  crossed: {
    name: 'Arme verschränkt', group: 'Stehen', hands: 'relaxed',
    pose: { ...stand, chest: [3, 0, 0], neck: [4, 0, 0], shoulder_L: [-25, -45, 14], shoulder_R: [-32, -45, 14], elbow_L: [-105, 0, 0], elbow_R: [-105, 0, 0], hip_L: [0, 10, 9], hip_R: [0, 10, 9] },
    reach: { wrist_L: ['chest', [-0.04, 0.0, 0.185]], wrist_R: ['chest', [-0.05, 0.04, 0.235]] },
  },
  wave: {
    name: 'Winken', group: 'Stehen', hands: 'relaxed', handR: 'open',
    pose: { ...stand, spine: [0, 0, 4], head: [0, -8, 6], shoulder_R: [0, 90, 82], elbow_R: [-105, 0, 0], clav_R: [0, 0, 12], wrist_R: [8, 0, 0] },
  },
  lean: {
    name: 'Anlehnen', group: 'Stehen',
    pose: { ...stand, pelvis: [-9, 0, 0], neck: [10, 0, 0], head: [4, 16, 0], hip_L: [-8, 10, 5], hip_R: [-46, 8, 3], knee_R: [92, 0, 0], ankle_R: [18, 0, 0], ankle_L: [16, 0, 0], shoulder_L: [12, 5, 10], shoulder_R: [12, 5, 12] },
  },
  walk: {
    name: 'Gehen', group: 'Bewegung',
    pose: { spine: [3, -5, 0], chest: [2, -8, 0], pelvis: [2, 7, 2], hip_L: [16, 2, 1], knee_L: [22, 0, 0], ankle_L: [22, 0, 0], toes_L: [-32, 0, 0], hip_R: [-26, 2, 1], knee_R: [6, 0, 0], ankle_R: [-10, 0, 0], shoulder_L: [-26, 0, 6], elbow_L: [-28, -20, 0], shoulder_R: [24, 0, 8], elbow_R: [-16, -20, 0] },
  },
  run: {
    name: 'Rennen', group: 'Bewegung', hands: 'grip',
    pose: { pelvis: [14, 10, 0], spine: [6, -8, 0], chest: [4, -14, 0], neck: [-8, 6, 0], head: [-6, 5, 0], hip_L: [22, 0, 0], knee_L: [48, 0, 0], ankle_L: [42, 0, 0], toes_L: [-28, 0, 0], hip_R: [-88, 0, 0], knee_R: [96, 0, 0], ankle_R: [-4, 0, 0], shoulder_L: [-52, 0, 8], elbow_L: [-96, -20, 0], shoulder_R: [52, 10, 14], elbow_R: [-92, -10, 0] },
  },
  jump: {
    name: 'Sprung', group: 'Bewegung', lift: 0.45, hands: 'open',
    pose: { pelvis: [6, -10, 0], spine: [-10, 0, 0], chest: [-12, 6, 0], neck: [-8, 0, 0], hip_L: [-78, 5, 8], knee_L: [48, 0, 0], ankle_L: [36, 0, 0], hip_R: [34, 5, 8], knee_R: [62, 0, 0], ankle_R: [46, 0, 0], shoulder_L: [-25, 0, 118], elbow_L: [-24, 0, 0], shoulder_R: [10, 0, 100], elbow_R: [-20, 0, 0], clav_L: [0, 0, 18], clav_R: [0, 0, 14] },
  },
  dance: {
    name: 'Arabeske', group: 'Bewegung', hands: 'relaxed',
    pose: { pelvis: [34, 0, 0], spine: [-24, 0, 0], chest: [-22, 0, 0], neck: [-6, 0, 0], head: [-8, 0, 0], hip_L: [-34, 18, 0], knee_L: [0, 0, 0], ankle_L: [0, 0, 0], hip_R: [44, 25, 8], knee_R: [6, 0, 0], ankle_R: [60, 0, 0], shoulder_L: [-112, 0, 6], elbow_L: [-12, -20, 0], shoulder_R: [8, 0, 82], elbow_R: [-12, 0, 0], wrist_R: [0, 0, -14] },
  },
  throw: {
    name: 'Werfen', group: 'Bewegung', handR: 'grip', hands: 'open',
    pose: { pelvis: [-6, -38, 4], spine: [-6, -14, 0], chest: [-8, -14, -4], neck: [0, 26, 0], head: [2, 24, 0], hip_L: [-52, 14, 14], knee_L: [34, 0, 0], ankle_L: [8, 0, 0], hip_R: [10, 26, 16], knee_R: [30, 0, 0], ankle_R: [-14, 0, 0], shoulder_L: [-70, 0, 34], elbow_L: [-18, 0, 0], shoulder_R: [12, 78, 88], elbow_R: [-98, 0, 0], wrist_R: [0, 0, -24], clav_R: [0, 0, 12] },
  },
  sit: {
    name: 'Sitzen', group: 'Sitzen', seat: true,
    pose: { ...lr({ hip: [-88, 6, 7], knee: [86, 0, 0], ankle: [0, 0, 0], shoulder: [-26, 0, 7], elbow: [-52, -85, 0] }), spine: [2, 0, 0], neck: [2, 0, 0] },
  },
  sitCross: {
    name: 'Überschlagen', group: 'Sitzen', seat: true,
    pose: { pelvis: [-8, 0, 0], spine: [6, 6, 0], chest: [4, 4, 0], head: [2, 14, 0], hip_L: [-82, 0, 4], knee_L: [84, 0, 0], ankle_L: [2, 0, 0], hip_R: [-104, -6, -17], knee_R: [84, 0, 0], ankle_R: [30, 0, 0], shoulder_L: [-20, -10, 12], elbow_L: [-62, -60, 0], shoulder_R: [-26, -28, 6], elbow_R: [-54, -70, 0] },
  },
  thinker: {
    name: 'Denker', group: 'Sitzen', seat: true, handR: 'fist',
    pose: { pelvis: [14, 0, 0], spine: [26, 4, 0], chest: [22, 6, 0], neck: [6, 0, 0], head: [6, 0, 0], hip_L: [-94, 8, 9], knee_L: [78, 0, 0], ankle_L: [0, 0, 0], hip_R: [-104, 4, 4], knee_R: [92, 0, 0], ankle_R: [4, 0, 0], shoulder_L: [-38, -10, 6], elbow_L: [-48, -60, 0], shoulder_R: [-62, -26, -4], elbow_R: [-120, 0, 0], wrist_R: [0, 0, 24] },
    reach: { wrist_R: ['head', [-0.01, -0.1, 0.12]] },
  },
  sitFloor: {
    name: 'Schneidersitz', group: 'Sitzen',
    pose: { pelvis: [-6, 0, 0], spine: [8, 0, 0], chest: [4, 0, 0], ...lr({ hip: [-88, 48, 44], knee: [128, 0, 0], ankle: [34, 0, -10], shoulder: [-22, 0, 16], elbow: [-42, -85, 0] }) },
  },
  hug: {
    name: 'Knie umarmen', group: 'Sitzen',
    pose: { pelvis: [-14, 0, 0], spine: [32, 0, 0], chest: [20, 0, 0], neck: [12, 0, 0], head: [10, 0, 0], ...lr({ hip: [-116, 0, 3], knee: [122, 0, 0], ankle: [14, 0, 0], shoulder: [-58, -40, 4], elbow: [-50, 0, 0] }) },
    reach: { wrist_L: ['knee_L', [-0.07, -0.16, 0.1]], wrist_R: ['knee_R', [-0.05, -0.21, 0.11]] },
  },
  kneel: {
    name: 'Knien', group: 'Boden',
    pose: { ...lr({ hip: [-28, 4, 6], knee: [142, 0, 0], ankle: [52, 0, 0], toes: [0, 0, 0], shoulder: [-20, 0, 8], elbow: [-42, -85, 0] }), pelvis: [-10, 0, 0], neck: [6, 0, 0] },
  },
  knight: {
    name: 'Auf einem Knie', group: 'Boden',
    pose: { hip_L: [-86, 4, 5], knee_L: [84, 0, 0], ankle_L: [0, 0, 0], hip_R: [6, 4, 4], knee_R: [86, 0, 0], ankle_R: [-24, 0, 0], toes_R: [-62, 0, 0], neck: [8, 0, 0], shoulder_L: [-46, -16, 4], elbow_L: [-52, -70, 0], shoulder_R: [2, 0, 10], elbow_R: [-18, -20, 0] },
  },
  squat: {
    name: 'Hocken', group: 'Boden',
    pose: { pelvis: [22, 0, 0], spine: [12, 0, 0], chest: [6, 0, 0], neck: [-14, 0, 0], head: [-8, 0, 0], ...lr({ hip: [-122, 16, 18], knee: [132, 0, 0], ankle: [-30, 0, 0], shoulder: [-62, 0, 6], elbow: [-34, -30, 0] }) },
  },
  lie: {
    name: 'Auf dem Rücken', group: 'Boden',
    pose: { pelvis: [-90, 0, 0], hip_L: [-2, 14, 7], knee_L: [4, 0, 0], ankle_L: [26, 0, 0], hip_R: [-50, 6, 5], knee_R: [92, 0, 0], ankle_R: [40, 0, 0], shoulder_L: [2, 40, 30], elbow_L: [-20, -30, 0], shoulder_R: [-4, -60, 132], elbow_R: [-92, 0, 0], head: [6, 16, 0] },
  },
  lieSide: {
    name: 'Auf der Seite', group: 'Boden', handL: 'flat',
    pose: { pelvis: [-8, 0, -84], spine: [8, 0, 12], chest: [0, 0, 24], neck: [2, 0, 6], head: [0, 0, 4], hip_L: [-12, 0, 4], knee_L: [22, 0, 0], ankle_L: [26, 0, 0], hip_R: [-46, 0, -10], knee_R: [70, 0, 0], ankle_R: [24, 0, 0], shoulder_L: [-20, 0, 150], elbow_L: [-138, 0, 0], shoulder_R: [-44, -20, 6], elbow_R: [-50, -60, 0], clav_L: [0, 0, 20] },
    reach: { wrist_L: ['head', [0.1, 0.03, 0.0]] },
  },
  crawl: {
    name: 'Vierfüßlerstand', group: 'Boden', hands: 'flat',
    pose: { pelvis: [84, 0, 0], spine: [2, 0, 0], neck: [-22, 0, 0], head: [-24, 0, 0], ...lr({ hip: [-84, 0, 4], knee: [90, 0, 0], ankle: [56, 0, 0], shoulder: [-88, -80, 6], elbow: [-4, 0, 0], wrist: [0, 0, -78] }) },
  },
  guard: {
    name: 'Kampfstellung', group: 'Kampf', hands: 'fist',
    pose: { pelvis: [4, -32, 0], spine: [6, -4, 0], chest: [6, -4, 0], neck: [4, 18, 0], head: [2, 18, 0], hip_L: [-36, 8, 12], knee_L: [34, 0, 0], ankle_L: [-2, 0, 0], hip_R: [12, 24, 16], knee_R: [34, 0, 0], ankle_R: [-20, 0, -6], shoulder_L: [-58, -18, 8], elbow_L: [-98, 0, 0], shoulder_R: [-34, -20, 8], elbow_R: [-132, 0, 0] },
  },
  punch: {
    name: 'Faustschlag', group: 'Kampf', hands: 'fist',
    pose: { pelvis: [8, 34, 0], spine: [6, 12, 0], chest: [6, 16, 0], neck: [0, -28, 0], head: [0, -28, 0], hip_L: [-50, 24, 16], knee_L: [52, 0, 0], ankle_L: [-6, 0, 0], hip_R: [28, 0, 12], knee_R: [16, 0, 0], ankle_R: [10, 0, 0], toes_R: [-34, 0, 0], shoulder_R: [-84, -85, 28], elbow_R: [-4, 0, 0], clav_R: [0, -22, 6], shoulder_L: [-28, -20, 10], elbow_L: [-134, 0, 0] },
  },
  kick: {
    name: 'Seitentritt', group: 'Kampf', hands: 'fist',
    pose: { pelvis: [0, -20, 42], spine: [4, 0, -16], chest: [4, 0, -12], neck: [0, 10, -8], head: [0, 40, -6], hip_R: [0, 10, 42], knee_R: [6, 0, 0], ankle_R: [-14, 0, 0], hip_L: [-10, 30, 40], knee_L: [10, 0, 0], ankle_L: [0, 0, 0], shoulder_L: [-40, -20, 10], elbow_L: [-120, 0, 0], shoulder_R: [-30, -20, 26], elbow_R: [-104, 0, 0] },
  },
  hero: {
    name: 'Schwertkampf', group: 'Kampf', hands: 'fist', handR: 'grip',
    pose: { pelvis: [4, -24, 0], spine: [2, -8, 0], chest: [-4, -10, 0], neck: [0, 20, 0], head: [2, 18, 0], hip_L: [-54, 12, 18], knee_L: [56, 0, 0], ankle_L: [-4, 0, 0], hip_R: [16, 30, 22], knee_R: [20, 0, 0], ankle_R: [-14, 0, -8], shoulder_R: [-30, 60, 104], elbow_R: [-62, 0, 0], clav_R: [0, 0, 14], shoulder_L: [-48, 0, 30], elbow_L: [-60, 0, 0] },
  },
};

const v = new THREE.Vector3();

/** Überträgt eine vorgefertigte Haltung auf eine Figur und stellt sie auf den Boden. */
export function applyPreset(fig, key) {
  const p = POSES[key], pose = {};
  for (const [k, a] of Object.entries(p.pose)) pose[k] = [...a];
  setHand(pose, 'L', p.handL || p.hands || 'relaxed');
  setHand(pose, 'R', p.handR || p.hands || 'relaxed');
  fig.item.pose = pose;
  fig.applyPose();
  for (const [end, [to, off]] of Object.entries(p.reach || {})) {
    const k = fig.M.shX / 0.17, x = end.endsWith('_R') ? -off[0] : off[0];
    const ref = fig.joints[to];
    ref.getWorldPosition(v);
    v.add(new THREE.Vector3(x * k, off[1], off[2] * (1 + Math.max(0, fig.M.k) * 0.5)).multiplyScalar(fig.scale).applyQuaternion(fig.joints[/knee|hip/.test(to) ? 'pelvis' : to].getWorldQuaternion(new THREE.Quaternion())));
    reach(fig, end, v.clone());
  }
  fig.ground(p.lift || 0);
}
