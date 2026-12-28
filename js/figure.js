// Die Gliederfigur: Skelett, Proportionen, Körperformen, Haltung.
import * as THREE from 'three';
import { loft } from './loft.js';

const D = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;

export const DEFAULT_PARAMS = {
  gender: 0.5, height: 175, fat: 0.3, muscle: 0.35, heads: 7.5,
  legs: 1, arms: 1, shoulders: 1, hips: 1, hands: 1, feet: 1,
};

export const BUILDS = {
  schlank: { name: 'Schlank', fat: 0.05, muscle: 0.15 },
  normal: { name: 'Normal', fat: 0.3, muscle: 0.35 },
  athletisch: { name: 'Athletisch', fat: 0.14, muscle: 0.65 },
  muskuloes: { name: 'Muskulös', fat: 0.25, muscle: 1 },
  kraeftig: { name: 'Kräftig', fat: 0.8, muscle: 0.4 },
};

// Gelenke. Winkel [x, y, z] in Grad, für die linke Körperseite notiert; rechts wird gespiegelt.
// axes: Beschriftung der Regler (null = nicht verstellbar), lim: Grenzen je Achse.
const J = (name, axes, lim, inv) => ({ name, axes, lim, inv }); // inv: erste Achse mit umgekehrtem Vorzeichen anzeigen
export const JOINTS = {
  pelvis: J('Becken', ['Vor / zurück kippen', 'Drehen', 'Seitlich kippen'], [[-180, 180], [-180, 180], [-180, 180]]),
  spine: J('Taille', ['Beugen', 'Drehen', 'Seitlich neigen'], [[-35, 60], [-40, 40], [-35, 35]]),
  chest: J('Brustkorb', ['Beugen', 'Drehen', 'Seitlich neigen'], [[-30, 40], [-35, 35], [-25, 25]]),
  neck: J('Hals', ['Beugen', 'Drehen', 'Seitlich neigen'], [[-40, 45], [-45, 45], [-35, 35]]),
  head: J('Kopf', ['Nicken', 'Drehen', 'Seitlich neigen'], [[-40, 40], [-50, 50], [-30, 30]]),
  clav: J('Schultergürtel', [null, 'Vor / zurück', 'Heben'], [[0, 0], [-30, 25], [-12, 40]]),
  shoulder: J('Schulter', ['Vor / zurück', 'Drehen', 'Abspreizen'], [[-190, 70], [-110, 110], [-50, 180]], true),
  elbow: J('Ellbogen', ['Beugen', 'Unterarm drehen', null], [[-150, 3], [-100, 100], [0, 0]], true),
  wrist: J('Handgelenk', ['Kippen', null, 'Beugen'], [[-35, 35], [0, 0], [-80, 80]]),
  hip: J('Hüfte', ['Vor / zurück', 'Drehen', 'Abspreizen'], [[-135, 45], [-60, 70], [-35, 95]], true),
  knee: J('Knie', ['Beugen', 'Drehen', null], [[-3, 158], [-25, 25], [0, 0]]),
  ankle: J('Fußgelenk', ['Strecken / anziehen', 'Drehen', 'Kippen'], [[-35, 65], [-30, 30], [-30, 30]]),
  toes: J('Zehen', ['Beugen', null, null], [[-70, 40], [0, 0], [0, 0]]),
};
const FINGERS = ['Daumen', 'Zeigefinger', 'Mittelfinger', 'Ringfinger', 'Kleiner Finger'];
const PHAL = ['Grundgelenk', 'Mittelgelenk', 'Endgelenk'];
FINGERS.forEach((n, f) => PHAL.forEach((p, i) => {
  JOINTS[`f${f}${i}`] = J(`${n}, ${p}`, [i ? null : 'Spreizen', f || i ? null : 'Drehen', 'Krümmen'], [i ? [0, 0] : [-40, 40], f || i ? [0, 0] : [-90, 90], f || i ? [-25, 100] : [-45, 60]]);
}));
export { FINGERS };

export const CENTER = ['pelvis', 'spine', 'chest', 'neck', 'head'];
export const PAIRED = ['clav', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'toes'];
export const FINGER_JOINTS = FINGERS.flatMap((_, f) => [0, 1, 2].map((i) => `f${f}${i}`));
export const baseOf = (id) => id.replace(/_[LR]$/, '');
export const sideOf = (id) => (id.endsWith('_L') ? 'L' : id.endsWith('_R') ? 'R' : '');
export const jointLabel = (id) => JOINTS[baseOf(id)].name + ({ L: ' links', R: ' rechts' }[sideOf(id)] || '');
export const allJoints = [...CENTER, ...['L', 'R'].flatMap((s) => [...PAIRED, ...FINGER_JOINTS].map((j) => `${j}_${s}`))];

/** Alle Maße in Metern für eine rund 1,75 m große Figur; danach wird auf die Körpergröße skaliert. */
function measure(p) {
  const g = 1 - p.gender, k = p.fat - 0.3, m = p.muscle - 0.35; // g: 1 = weiblich
  const hh = 1.75 / p.heads;
  return {
    g, k, m, hs: hh / 0.2333,
    thigh: 0.425 * p.legs, shin: 0.405 * p.legs, foot: p.feet * mix(1, 0.92, g), ankleH: 0.078,
    uarm: 0.275 * p.arms, farm: 0.243 * p.arms, hand: p.hands * mix(1.14, 1.03, g),
    hipX: mix(0.088, 0.094, g) * (1 + k * 0.25) * p.hips,
    shX: mix(0.182, 0.157, g) * (1 + k * 0.08 + m * 0.12) * p.shoulders,
  };
}

function bodyParts(p) {
  const M = measure(p), { g, k, m, hs } = M;
  const belly = Math.max(0, k), limb = 1 + k * 0.42 + m * 0.3, mu = Math.max(-0.3, m);
  const hipW = p.hips, shW = p.shoulders * mix(1, 0.92, g);
  const parts = {};

  // Rumpf: ein durchgehender Körper von Gesäß bis Hals, Höhe ab Becken
  const nw = mix(0.056, 0.045, g) * (1 + k * 0.35 + m * 0.32);
  const row = (y, wm, wf, f, b, c, fatW, fatD, muW = 0) => [y, mix(wm, wf, g) * (1 + k * fatW + m * muW), f * (1 + k * fatD + m * muW), b * (1 + k * fatD * 0.6 + m * muW), c];
  const hipR = (r) => { r[1] *= mix(1, hipW, 0.9); return r; }, shR = (r) => { r[1] *= p.shoulders; return r; };
  const cd = mix(1, 0.93, g);
  const nk = (y, s, c) => [y, nw * s, nw * s * 0.88, nw * s * 1.05, c];
  parts.torso = loft([
    hipR(row(-0.05, 0.136, 0.148, 0.08, 0.096, -0.005, 0.35, 0.55)),
    hipR(row(0, 0.155, 0.17, 0.093, 0.104, 0, 0.4, 0.7)), hipR(row(0.045, 0.151, 0.158, 0.095, 0.095, 0, 0.55, 0.75)),
    row(0.1, 0.14, 0.127, 0.093, 0.08, 0, 0.75, 0.85), row(0.15, 0.134, 0.114, 0.092, 0.074, 0, 0.8, 0.9), row(0.2, 0.137, 0.115, 0.097, 0.08, 0, 0.7, 0.8, 0.04),
    row(0.25, 0.146, 0.124, 0.106 * cd, 0.092 * cd, 0, 0.5, 0.6, 0.1), shR(row(0.3, 0.157, 0.136, 0.112 * cd, 0.102 * cd, 0, 0.35, 0.45, 0.15)),
    shR(row(0.345, 0.165, 0.144, 0.109 * cd, 0.106 * cd, -0.002, 0.25, 0.35, 0.17)), shR(row(0.385, 0.174, 0.153, 0.095 * cd, 0.102 * cd, -0.007, 0.2, 0.3, 0.17)),
    shR(row(0.418, 0.17, 0.148, 0.074, 0.086, -0.013, 0.15, 0.25, 0.15)), shR(row(0.444, 0.132, 0.113, 0.058, 0.072, -0.017, 0.15, 0.2, 0.2)),
    row(0.465, 0.086, 0.07, 0.051, 0.064, -0.017, 0.2, 0.2, 0.3),
    nk(0.485, 1.09, -0.014), nk(0.515, 0.99, -0.007), nk(0.545, 0.97, 0.001), nk(0.585, 0.97, 0.006),
  ], {
    caps: [0.068, 0.02], capRings: 14, rings: 92, seg: 56, square: 0.1, ring: 0.05, bumps: [
      ...[-1, 1].flatMap((s) => [
        [[s * 0.066 * shW, mix(0.33, 0.302, g), 0.11], [mix(0.064, 0.05, g), 0.05, 0.08], mix(0.009 + Math.max(0, m) * 0.024 + belly * 0.012, 0.038 + k * 0.03, g), [s * 0.12, -0.08, 1]],
        [[s * 0.085 * shW, 0.335, -0.1], [0.05, 0.075, 0.06], 0.008 + mu * 0.012, [0, 0, -1]], // Schulterblatt
        [[s * 0.155, 0.3, -0.03], [0.06, 0.09, 0.09], mu * 0.024, [s, 0, 0]], // Rückenmuskel
        [[s * 0.075 * hipW, -0.045, -0.1], [0.06, 0.062, 0.06], mix(0.022, 0.034, g) + k * 0.03 + mu * 0.012, [s * 0.1, -0.1, -1]],
        [[s * 0.06, 0.435, 0.07], [0.06, 0.009, 0.05], 0.004, [0, 0.4, 1]], // Schlüsselbein
        [[s * 0.026, 0.52, 0.045], [0.012, 0.05, 0.03], 0.003 + mu * 0.004, [0, 0, 1]],
      ]),
      [[0, 0.22, -0.1], [0.015, 0.2, 0.05], -0.009, [0, 0, -1]], // Rückgrat
      [[0, 0.33, 0.11], [0.014, 0.07, 0.05], -0.005 - Math.max(0, m) * 0.006, [0, 0, 1]],
      [[0, 0.16, 0.1], [0.013, 0.1, 0.06], -0.005 - Math.max(0, m) * 0.004 + belly * 0.006, [0, 0, 1]],
      ...[0.105, 0.155, 0.205].map((y) => [[0, y, 0.1], [0.08, 0.01, 0.05], -Math.max(0, m) * 0.008 * (1 - belly), [0, 0, 1]]),
      [[0, 0.113, 0.1], [0.007, 0.008, 0.06], -0.006, [0, 0, 1]], // Nabel
      [[0, -0.055, -0.11], [0.013, 0.05, 0.05], -0.016, [0, 0, -1]],
      [[0, 0.462, 0.05], [0.012, 0.01, 0.05], -0.006, [0, 0, 1]],
    ],
  });
  const jw = mix(1, 0.86, g) * (1 + k * 0.16);
  const H = (r) => r.map((v) => v * hs);
  const B = (pos, r, amt, dir) => [H(pos), H(r), amt * hs, dir];
  const eye = 0.083;
  const headGeo = loft([
    [-0.022, 0.037 * jw, 0.036, 0.055, 0.049], [-0.01, 0.048 * jw, 0.049, 0.07, 0.036], [0.004, 0.056 * jw, 0.063, 0.082, 0.024], [0.032, 0.0635 * mix(1, 0.94, g), 0.083, 0.09, 0.008],
    [0.062, 0.069, 0.09, 0.098, 0.002], [0.095, 0.074, 0.092, 0.104, 0], [0.128, 0.0755, 0.091, 0.105, -0.002],
  ].map(H), {
    caps: [0.015 * hs, 0.076 * hs], capRings: 16, rings: 64, seg: 72, ring: 0.042 * hs, bumps: [
      B([0, 0.052, 0.092], [0.0125, 0.014, 0.05], 0.021, [0, -0.15, 1]), B([0, 0.075, 0.092], [0.0095, 0.022, 0.05], 0.011, [0, 0, 1]),
      B([0.012, 0.047, 0.09], [0.008, 0.008, 0.04], 0.007, [0.4, 0, 1]), B([-0.012, 0.047, 0.09], [0.008, 0.008, 0.04], 0.007, [-0.4, 0, 1]),
      B([0.032, eye, 0.085], [0.019, 0.013, 0.04], -0.014, [0, 0, 1]), B([-0.032, eye, 0.085], [0.019, 0.013, 0.04], -0.014, [0, 0, 1]),
      B([0.03, 0.103, 0.085], [0.024, 0.009, 0.04], mix(0.0055, 0.002, g), [0, 0, 1]), B([-0.03, 0.103, 0.085], [0.024, 0.009, 0.04], mix(0.0055, 0.002, g), [0, 0, 1]),
      B([0.045, 0.057, 0.07], [0.02, 0.015, 0.04], 0.005, [0.5, 0, 1]), B([-0.045, 0.057, 0.07], [0.02, 0.015, 0.04], 0.005, [-0.5, 0, 1]),
      B([0, 0.0235, 0.088], [0.02, 0.0055, 0.04], mix(0.005, 0.008, g), [0, 0, 1]), B([0, 0.0115, 0.085], [0.017, 0.0055, 0.04], mix(0.005, 0.0085, g), [0, 0, 1]),
      B([0, 0.0175, 0.09], [0.024, 0.0022, 0.04], -0.0045, [0, 0, 1]), B([0, -0.002, 0.085], [0.024, 0.006, 0.04], -0.004, [0, 0, 1]),
      B([0, -0.02, 0.08], [0.02, 0.013, 0.05], mix(0.008, 0.005, g), [0, 0, 1]),
    ],
  });
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, rot) => {
    const e = new THREE.SphereGeometry(r, 24, 18);
    e.scale(sx, sy, sz); if (rot) e.rotateY(rot);
    e.translate(x, y, z);
    e.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(e.attributes.position.count * 2).fill(-99), 2));
    e.setAttribute('aSmooth', e.attributes.normal);
    return e;
  };
  parts.head = [headGeo];
  for (const s of [-1, 1]) {
    parts.head.push(ball(0.0135 * hs, s * 0.031 * hs, eye * hs, 0.0662 * hs, 1.2, 0.82, 1));
    parts.head.push(ball(0.03 * hs, s * 0.0735 * hs, 0.066 * hs, -0.01 * hs, 0.2, 1, 0.6, s * 0.45));
  }

  // Glieder, zuerst für die linke Seite, dann gespiegelt
  for (const side of ['L', 'R']) {
    const flip = side === 'R', add = (id, ...a) => { (parts[`${id}_${side}`] ||= []).push(...a); };
    // Ein Glied aus zwei Knochen: t zählt 0–1 am oberen, 1–2 am unteren Knochen
    const limbLoft = (rows, l1, l2, s1, s2, opt) => loft(rows.map(([t, w, f, b, c = 0]) => {
      const y = t <= 1 ? -t * l1 : -l1 - (t - 1) * l2, sc = mix(s1, s2, Math.min(1, Math.max(0, t - 0.5)));
      return [y, w * sc, f * sc, b * sc, c];
    }).reverse(), { flip, ...opt });
    const am = limb * mix(1, 0.85, g) * (1 + m * 0.18), U = M.uarm, F = M.farm;
    parts[`arm_${side}`] = limbLoft([
      [0, 0.05, 0.053, 0.054], [0.1, 0.0515, 0.0545, 0.055], [0.25, 0.052, 0.053, 0.053], [0.42, 0.045, 0.05, 0.048], [0.6, 0.041, 0.05, 0.047], [0.8, 0.038, 0.043, 0.041], [0.93, 0.037, 0.036, 0.037],
      [1.03, 0.037, 0.036, 0.036], [1.14, 0.041, 0.041, 0.038], [1.28, 0.041, 0.044, 0.038], [1.5, 0.034, 0.038, 0.034], [1.75, 0.0255, 0.031, 0.03], [2, 0.0195, 0.027, 0.026],
    ], U, F, am, am * 0.97, {
      caps: [0.018, 0.037 * am], rings: 56, bumps: [
        [[0, -0.55 * U, 0.05], [0.03, 0.055, 0.04], 0.002 + mu * 0.014, [0, 0, 1]], [[0.01, -0.45 * U, -0.05], [0.035, 0.06, 0.04], 0.002 + mu * 0.012, [0, 0, -1]],
        [[0.05, -0.12 * U, 0], [0.04, 0.05, 0.06], 0.003 + mu * 0.012, [1, 0, 0]], [[0, -U - 0.002, -0.035], [0.016, 0.018, 0.02], 0.006, [0, 0, -1]],
      ],
    });
    const th = (1 + k * 0.5 + m * 0.22) * mix(1, 1.04, g) * mix(1, hipW, 0.4), sm = (1 + k * 0.36 + m * 0.2) * mix(1, 0.95, g), TL = M.thigh, SL = M.shin;
    parts[`leg_${side}`] = limbLoft([
      [-0.02, 0.066, 0.07, 0.074], [0.08, 0.076, 0.08, 0.085], [0.22, 0.079, 0.084, 0.085], [0.42, 0.072, 0.08, 0.077], [0.62, 0.063, 0.071, 0.067], [0.82, 0.054, 0.058, 0.058], [0.95, 0.051, 0.052, 0.052],
      [1.06, 0.048, 0.049, 0.051], [1.18, 0.05, 0.046, 0.058], [1.32, 0.053, 0.044, 0.064], [1.48, 0.047, 0.04, 0.057], [1.66, 0.036, 0.035, 0.042], [1.84, 0.03, 0.031, 0.034], [2, 0.032, 0.032, 0.036],
    ], TL, SL, th, sm, {
      caps: [0.028, 0.045], rings: 72, seg: 34, ring: 0.06, bumps: [
        [[-0.04, -0.8 * TL, 0.045], [0.035, 0.05, 0.04], 0.002 + mu * 0.014, [-0.4, 0, 1]], [[0.035, -0.66 * TL, 0.05], [0.04, 0.09, 0.04], mu * 0.014, [0.5, 0, 1]], [[0, -0.5 * TL, -0.07], [0.05, 0.1, 0.04], mu * 0.012, [0, 0, -1]],
        [[0, -TL, 0.05], [0.024, 0.026, 0.03], 0.008, [0, 0, 1]], [[-0.026, -TL - 0.29 * SL, -0.055], [0.024, 0.05, 0.03], 0.003 + mu * 0.013, [-0.3, 0, -1]], [[0.028, -TL - 0.25 * SL, -0.055], [0.024, 0.045, 0.03], 0.002 + mu * 0.013, [0.3, 0, -1]],
      ],
    });

    // Hand: Handfläche zeigt nach innen, Daumen nach vorn
    const h = M.hand * (1 + k * 0.06);
    add('wrist', loft([[-0.09, 0.0125, 0.038, 0.038, 0], [-0.07, 0.0145, 0.041, 0.04, 0], [-0.04, 0.0165, 0.038, 0.036, 0], [-0.015, 0.018, 0.03, 0.029, 0], [0.005, 0.0182, 0.026, 0.0255, 0]].map((r) => r.map((v) => v * h)), {
      caps: [0.009 * h, 0.012 * h], square: 0.35, rings: 14, flip, ring: 0.03, bumps: [[[-0.012 * h, -0.035 * h, 0.022 * h], [0.02, 0.028, 0.018], 0.008 * h, [-1, 0, 0.3]], [[-0.012 * h, -0.04 * h, -0.024 * h], [0.02, 0.03, 0.014], 0.005 * h, [-1, 0, 0]]],
    }));
    for (let f = 0; f < 5; f++) for (let i = 0; i < 3; i++) {
      const len = FL[f][i] * h, r = (f ? [0.0098, 0.0086, 0.0076][i] * (f === 4 ? 0.86 : 1) : [0.0135, 0.0108, 0.0098][i]) * h * (1 + k * 0.15);
      add(`f${f}${i}`, loft([[-len, r * 0.88, r * 0.92, r * 0.92, 0], [-len * 0.5, r * 0.94, r * 0.98, r * 0.98, 0], [0, r, r * 1.02, r * 1.02, 0]], { caps: [i === 2 ? r * 1.1 : r * 0.8, r], rings: 6, seg: 14, flip, ring: 0.024 }));
    }

    // Fuß: [Länge, Breite, Oberkante, Unterkante, seitlicher Versatz]
    const ft = M.foot, fw = 1 + k * 0.12;
    const foot = loft([[-0.04, 0.028, 0.008, -0.074], [-0.015, 0.033, 0.03, -0.078], [0.02, 0.035, 0.028, -0.077], [0.055, 0.037, 0.002, -0.074], [0.09, 0.042, -0.024, -0.075], [0.12, 0.046, -0.041, -0.078], [0.142, 0.046, -0.051, -0.078]].map(([a, w, t, b]) => {
      const T2 = t > 0 ? t : -0.078 + (t + 0.078) * ft; const B2 = b;
      const half = (T2 - B2) / 2; return [a * ft, w * ft * fw, half, half, -(T2 + B2) / 2];
    }), { caps: [0.022 * ft, 0.01 * ft], axis: 'z', rings: 26, seg: 30, square: 0.22, flip, ring: 0.04, bumps: [[[-0.035, 0.05 * ft, 0.075], [0.03, 0.035, 0.02], -0.012, [0, 0, 1]], [[-0.035 * ft, 0.0, 0.0], [0.014, 0.014, 0.03], 0.006, [-1, 0, 0]], [[0.035 * ft, -0.004, 0.01], [0.014, 0.014, 0.03], 0.005, [1, 0, 0]]] });
    add('ankle', foot);
    const toe = [[-0.03, 0.0155, 0.052, 0.0145], [-0.0075, 0.0105, 0.05, 0.0115], [0.0095, 0.01, 0.044, 0.011], [0.0255, 0.0095, 0.036, 0.0105], [0.0395, 0.0095, 0.027, 0.0105]];
    for (const [x, w, l, hgt] of toe) {
      const t = loft([[-0.012, w * 0.95, hgt, hgt, 0], [l * 0.5, w * 0.86, hgt * 0.86, hgt * 0.9, 0.002], [l, w * 0.95, hgt * 0.85, hgt * 0.8, 0.003]].map((r) => r.map((v) => v * ft)), { caps: [0.006 * ft, 0.009 * ft], axis: 'z', rings: 8, seg: 14, ring: 0.03 });
      t.translate((flip ? -x : x) * ft, 0, 0);
      add('toes', t);
    }
  }
  return { parts, M };
}

// Längen der Fingerglieder: Daumen, Zeige-, Mittel-, Ring-, kleiner Finger
const FL = [[0.042, 0.032, 0.022], [0.042, 0.025, 0.017], [0.046, 0.029, 0.018], [0.043, 0.027, 0.018], [0.034, 0.02, 0.016]];

// Achsreihenfolge: erst um die Knochenachse drehen, dann abspreizen, dann vor/zurück.
const ORDER = 'XZY';
const STEPS = 24;

export class Figure {
  constructor(item) {
    this.item = item;
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.joints = {};
    this.meshes = [];
    const add = (id, parent) => {
      const o = new THREE.Group();
      o.rotation.order = ORDER; o.userData.joint = id;
      (parent ? this.joints[parent] : this.body).add(o);
      this.joints[id] = o;
    };
    add('pelvis'); add('spine', 'pelvis'); add('chest', 'spine'); add('neck', 'chest'); add('head', 'neck');
    for (const s of ['L', 'R']) {
      add(`clav_${s}`, 'chest'); add(`shoulder_${s}`, `clav_${s}`); add(`elbow_${s}`, `shoulder_${s}`); add(`wrist_${s}`, `elbow_${s}`);
      for (let f = 0; f < 5; f++) for (let i = 0; i < 3; i++) add(`f${f}${i}_${s}`, i ? `f${f}${i - 1}_${s}` : `wrist_${s}`);
      add(`hip_${s}`, 'pelvis'); add(`knee_${s}`, `hip_${s}`); add(`ankle_${s}`, `knee_${s}`); add(`toes_${s}`, `ankle_${s}`);
    }
    this.rebuild();
  }

  /** Formen und Knochenlängen neu berechnen (nach Änderung der Körperdaten). */
  rebuild() {
    const { parts, M } = bodyParts(this.item.params), j = this.joints;
    for (const m of this.meshes) { m.geometry.dispose(); m.removeFromParent(); }
    this.meshes = []; this.skins = [];
    const mesh = (geo, parent) => {
      const m = new THREE.Mesh(geo);
      m.castShadow = m.receiveShadow = true;
      parent.add(m); this.meshes.push(m);
      return m;
    };
    for (const [id, list] of Object.entries(parts)) {
      if (Array.isArray(list)) for (const geo of list) {
        geo.setAttribute('aJoint', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(allJoints.indexOf(id)), 1));
        mesh(geo, j[id]);
      }
    }
    this.M = M;
    const hipDrop = 0.045;
    this.hipHeight = M.ankleH + M.shin + M.thigh + hipDrop;
    j.spine.position.set(0, 0.1, 0); j.chest.position.set(0, 0.13, 0);
    j.neck.position.set(0, 0.25, -0.012); j.head.position.set(0, 0.07, 0.012);
    for (const s of ['L', 'R']) {
      const x = s === 'L' ? 1 : -1, h = M.hand;
      j[`clav_${s}`].position.set(x * 0.02, 0.185, -0.012);
      j[`shoulder_${s}`].position.set(x * (M.shX - 0.02), -0.02, 0);
      j[`elbow_${s}`].position.set(0, -M.uarm, 0);
      j[`wrist_${s}`].position.set(0, -M.farm - 0.008, 0);
      const base = [[-0.006, -0.022, 0.026], [0, -0.092, 0.0295], [0.001, -0.095, 0.0095], [0, -0.092, -0.0105], [-0.001, -0.084, -0.029]];
      for (let f = 0; f < 5; f++) {
        j[`f${f}0_${s}`].position.set(x * base[f][0] * h, base[f][1] * h, base[f][2] * h);
        for (let i = 1; i < 3; i++) j[`f${f}${i}_${s}`].position.set(0, -FL[f][i - 1] * h, 0);
      }
      j[`hip_${s}`].position.set(x * M.hipX, -hipDrop, 0);
      j[`knee_${s}`].position.set(0, -M.thigh, 0);
      j[`ankle_${s}`].position.set(0, -M.shin, 0);
      j[`toes_${s}`].position.set(0, -0.078 + 0.0135 * M.foot, 0.146 * M.foot);
    }
    // 0.2: Scheitel über dem Kopfgelenk
    const total = this.hipHeight + 0.1 + 0.13 + 0.25 + 0.07 + 0.204 * M.hs;
    this.skin(parts.torso, [['spine', 0.1, 0.07], ['chest', 0.23, 0.07], ['neck', 0.48, 0.03], ['head', 0.55, 0.03]], 'pelvis', mesh);
    for (const s of ['L', 'R']) {
      this.skin(parts[`arm_${s}`], [[`elbow_${s}`, -M.uarm, 0.045]], `shoulder_${s}`, mesh);
      this.skin(parts[`leg_${s}`], [[`knee_${s}`, -M.thigh, 0.065]], `hip_${s}`, mesh);
    }
    this.scale = this.item.params.height / 100 / total;
    this.body.scale.setScalar(this.scale);
    this.applyPose();
    this.onMeshes?.();
  }

  /**
   * Bereitet eine Form vor, die über mehrere Gelenke läuft. Jeder Punkt gehört zu genau einem
   * Drehpunkt; seine Drehung wird zwischen den beiden angrenzenden Knochen überblendet.
   * bend: [Gelenk, Höhe, halbe Übergangslänge]
   */
  skin(geo, bend, root, mesh) {
    const p = geo.attributes.position, n = p.count, rest = new Float32Array(n * 3), piv = new Uint8Array(n), step = new Uint8Array(n);
    const jid = new Float32Array(n), clav = root === 'pelvis' ? new Float32Array(n) : null, ease = (t) => t * t * (3 - 2 * t);
    const up = bend[0][1] > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let b = 0;
      while (b < bend.length - 1 && y > bend[b][1] + bend[b][2] && y > bend[b + 1][1] - bend[b + 1][2]) b++;
      const w = ease(Math.min(1, Math.max(0, (up * (y - bend[b][1]) + bend[b][2]) / (2 * bend[b][2]))));
      piv[i] = b; step[i] = Math.round(w * STEPS);
      let id = w > 0.5 ? bend[b][0] : b ? bend[b - 1][0] : root;
      rest[i * 3] = x; rest[i * 3 + 1] = y - bend[b][1]; rest[i * 3 + 2] = z;
      if (clav) {
        const c = ease(Math.min(1, Math.max(0, (Math.abs(x) / this.M.shX - 0.25) / 0.6))) * ease(Math.min(1, Math.max(0, (y - 0.31) / 0.09)));
        clav[i] = y < 0.47 ? c : 0;
        if (clav[i] > 0.6) id = x > 0 ? 'clav_L' : 'clav_R';
        if (b === 2) rest[i * 3 + 2] += 0.012;
      }
      jid[i] = allJoints.indexOf(id);
    }
    geo.setAttribute('aJoint', new THREE.BufferAttribute(jid, 1));
    this.skins.push({ geo, rest, piv, step, clav, root, bend, mesh: mesh(geo, this.body) });
  }

  /** Biegt die durchgehenden Formen in die aktuelle Haltung. */
  deform() {
    const J = this.joints, qp = {}, inBody = (id) => {
      if (qp[id]) return qp[id];
      const o = J[id], par = o.parent.userData.joint;
      const r = par ? inBody(par) : { q: new THREE.Quaternion(), p: new THREE.Vector3() };
      return (qp[id] = { q: r.q.clone().multiply(o.quaternion), p: o.position.clone().applyQuaternion(r.q).add(r.p) });
    };
    const q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3();
    for (const s of this.skins) {
      const mats = s.bend.map(([id], b) => {
        const A = inBody(b ? s.bend[b - 1][0] : s.root), B = inBody(id), list = [];
        for (let i = 0; i <= STEPS; i++) list.push(m4.makeRotationFromQuaternion(q.slerpQuaternions(A.q, B.q, i / STEPS)).elements.slice());
        return { p: B.p, list };
      });
      const out = s.geo.attributes.position.array;
      for (let i = 0, k = 0; i < s.piv.length; i++, k += 3) {
        let x = s.rest[k], y = s.rest[k + 1], z = s.rest[k + 2];
        if (s.clav && s.clav[i] > 0) { // Schulter hebt den oberen Brustkorb mit an
          const c = J[x > 0 ? 'clav_L' : 'clav_R'], top = s.piv[i] === 2 ? 0.25 : 0, oz = s.piv[i] === 2 ? 0.012 : 0;
          w.set(x, y + top, z - oz).sub(c.position); v.copy(w).applyQuaternion(c.quaternion).sub(w).multiplyScalar(s.clav[i]);
          x += v.x; y += v.y; z += v.z;
        }
        const { p, list } = mats[s.piv[i]], e = list[s.step[i]];
        out[k] = p.x + e[0] * x + e[4] * y + e[8] * z;
        out[k + 1] = p.y + e[1] * x + e[5] * y + e[9] * z;
        out[k + 2] = p.z + e[2] * x + e[6] * y + e[10] * z;
      }
      s.geo.attributes.position.needsUpdate = true;
      s.geo.computeVertexNormals();
      s.geo.setAttribute('aSmooth', s.geo.attributes.normal);
      s.geo.computeBoundingSphere();
    }
  }

  /** Welches Gelenk gehört zum getroffenen Dreieck? */
  static jointAt(hit) { return allJoints[Math.round(hit.object.geometry.attributes.aJoint.getX(hit.face.a))]; }

  update() { this.deform(); this.group.updateMatrixWorld(true); }

  setJoint(id) {
    const [x, y, z] = this.item.pose[id] || [0, 0, 0], r = sideOf(id) === 'R' ? -1 : 1, b = baseOf(id);
    const curl = /^f\d/.test(b) ? -1 : 1; // Krümmung läuft zur Handfläche
    let ox = 0, oz = 0;
    if (b === 'f00') { ox = -38; oz = -18; } // Grundstellung des Daumens
    this.joints[id].rotation.set((x + ox) * D, r * y * D, r * (z * curl + oz) * D, ORDER);
  }

  applyPose() {
    for (const id of allJoints) this.setJoint(id);
    const [x, y, z] = this.item.pose.root || [0, 0, 0];
    this.joints.pelvis.position.set(x, this.hipHeight + y, z);
    this.update();
  }

  /** Liest die Drehung eines Gelenks zurück in die Haltung; wählt die Winkel nahe den bisherigen. */
  readJoint(id, clamp = true) {
    const b = baseOf(id), r = sideOf(id) === 'R' ? -1 : 1, o = this.joints[id].rotation, prev = this.item.pose[id] || [0, 0, 0];
    const curl = /^f\d/.test(b) ? -1 : 1, off = b === 'f00' ? [-38, -18] : [0, 0];
    const near = (a, ref) => a + 360 * Math.round((ref - a) / 360);
    const conv = (x, y, z) => [x / D - off[0], (r * y) / D, ((r * z) / D - off[1]) * curl].map((v, i) => near(v, prev[i]));
    const A = conv(o.x, o.y, o.z), B = conv(o.x + Math.PI, o.y + Math.PI, Math.PI - o.z);
    const dist = (v) => v.reduce((s, q, i) => s + (q - prev[i]) ** 2, 0);
    let v = dist(A) <= dist(B) ? A : B;
    if (clamp) v = v.map((q, i) => Math.min(JOINTS[b].lim[i][1], Math.max(JOINTS[b].lim[i][0], q)));
    this.item.pose[id] = v.map((q) => Math.round(q * 10) / 10);
    this.setJoint(id);
  }

  readRoot() {
    const p = this.joints.pelvis.position;
    this.item.pose.root = [p.x, p.y - this.hipHeight, p.z].map((v) => Math.round(v * 1e4) / 1e4);
  }

  /** Stellt die Figur so, dass ihr tiefster Punkt auf Höhe ihres Ursprungs liegt. */
  ground(lift = 0) {
    this.update();
    const v = new THREE.Vector3(); let min = Infinity;
    for (const m of this.meshes) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y < min) min = v.y; }
    }
    this.joints.pelvis.position.y -= (min - this.group.getWorldPosition(v).y - lift) / this.scale;
    this.readRoot();
    this.update();
  }
}

/** Tauscht linke und rechte Körperhälfte. */
export function mirrorPose(pose) {
  const out = {};
  for (const [id, v] of Object.entries(pose)) {
    if (id === 'root') out.root = [-v[0], v[1], v[2]];
    else if (id.endsWith('_L')) out[id.slice(0, -1) + 'R'] = [...v];
    else if (id.endsWith('_R')) out[id.slice(0, -1) + 'L'] = [...v];
    else out[id] = [v[0], -v[1], -v[2]];
  }
  return out;
}
