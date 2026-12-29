// Die Gliederfigur: Skelett, Proportionen, Körperformen, Haltung.
import * as THREE from 'three';
import { loft, mirrored } from './loft.js';
import { strandsFor } from './anatomy.js';
import { field, fuse, reflect, ease } from './skin.js';

const D = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;

export const DEFAULT_PARAMS = {
  gender: 0.5, height: 175, fat: 0.3, muscle: 0.35, heads: 7.5, detail: 0.5,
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
  const lean = 1 - Math.min(1, Math.max(0, p.fat - 0.1) / 0.7) * 0.8; // Fett verdeckt die Muskeln
  const muscle = p.detail * 2 * (0.66 + 0.95 * Math.max(0, m) + 0.5 * Math.min(0, m)) * lean * mix(1, 0.6, g);
  const relief = { muscle, bone: p.detail * 2 * (0.3 + 0.7 * lean), pec: muscle * mix(1, 0.25, g) };

  // Rumpf: ein durchgehender Körper von Gesäß bis Hals, Höhe ab Becken
  const nw = mix(0.056, 0.045, g) * (1 + k * 0.35 + m * 0.32);
  const row = (y, wm, wf, f, b, c, fatW, fatD, muW = 0) => [y, mix(wm, wf, g) * (1 + k * fatW + m * muW), f * (1 + k * fatD + m * muW), b * (1 + k * fatD * 0.6 + m * muW), c];
  const hipR = (r) => { r[1] *= mix(1, hipW, 0.9); return r; }, shR = (r) => { r[1] *= p.shoulders; return r; };
  const cd = mix(1, 0.93, g);
  const nk = (y, s, c) => [y, nw * s, nw * s * 0.88, nw * s * 1.05, c];
  parts.torso = loft([
    hipR(row(-0.05, 0.124, 0.136, 0.078, 0.095, -0.005, 0.3, 0.5)),
    hipR(row(-0.003, 0.153, 0.168, 0.093, 0.104, 0, 0.4, 0.7)), hipR(row(0.045, 0.151, 0.158, 0.095, 0.095, 0, 0.55, 0.75)),
    row(0.1, 0.14, 0.127, 0.093, 0.08, 0, 0.75, 0.85), row(0.15, 0.134, 0.114, 0.092, 0.074, 0, 0.8, 0.9), row(0.2, 0.137, 0.115, 0.097, 0.08, 0, 0.7, 0.8, 0.04),
    row(0.25, 0.146, 0.124, 0.106 * cd, 0.092 * cd, 0, 0.5, 0.6, 0.1), shR(row(0.3, 0.157, 0.136, 0.112 * cd, 0.102 * cd, 0, 0.35, 0.45, 0.22)),
    shR(row(0.345, 0.165, 0.144, 0.109 * cd, 0.106 * cd, -0.002, 0.25, 0.35, 0.27)), shR(row(0.385, 0.174, 0.153, 0.095 * cd, 0.102 * cd, -0.007, 0.2, 0.3, 0.27)),
    shR(row(0.418, 0.17, 0.148, 0.074, 0.086, -0.013, 0.15, 0.25, 0.15)), shR(row(0.444, 0.136, 0.116, 0.058, 0.072, -0.017, 0.15, 0.2, 0.2)),
    row(0.467, 0.095, 0.077, 0.052, 0.066, -0.018, 0.2, 0.2, 0.3),
    nk(0.49, 1.16, -0.015), nk(0.515, 0.99, -0.007), nk(0.545, 0.97, 0.001), nk(0.585, 0.97, 0.006),
  ], {
    caps: [0.066, 0.02], capRings: 20, rings: 150, seg: 108, square: 0.1, ring: 0.05, muscles: strandsFor('TORSO', relief, undefined, true), bumps: [
      ...[-1, 1].flatMap((s) => [
        [[s * 0.066 * shW, mix(0.33, 0.302, g), 0.11], [mix(0.064, 0.05, g), 0.05, 0.08], mix(0.006 + Math.max(0, m) * 0.022 + belly * 0.012, 0.038 + k * 0.03, g), [s * 0.12, -0.08, 1]],
        [[s * 0.085 * shW, 0.335, -0.1], [0.05, 0.075, 0.06], 0.008 + mu * 0.012, [0, 0, -1]], // Schulterblatt
        [[s * 0.155, 0.3, -0.03], [0.06, 0.09, 0.09], mu * 0.024, [s, 0, 0]], // Rückenmuskel
        [[s * 0.075 * hipW, -0.045, -0.1], [0.06, 0.062, 0.06], mix(0.022, 0.034, g) + k * 0.03 + mu * 0.012, [s * 0.1, -0.1, -1]],
      ]),
      [[0, 0.22, -0.1], [0.015, 0.2, 0.05], -0.009, [0, 0, -1]], // Rückgrat
      [[0, 0.33, 0.11], [0.014, 0.07, 0.05], -0.005 - Math.max(0, m) * 0.006, [0, 0, 1]],
      [[0, 0.16, 0.1], [0.013, 0.1, 0.06], -0.005 - Math.max(0, m) * 0.004 + belly * 0.006, [0, 0, 1]],
      [[0, 0.522, 0.05], [0.011, 0.013, 0.03], mix(0.006, 0.0015, g), [0, 0, 1]], // Kehlkopf
      [[0, 0.113, 0.1], [0.007, 0.008, 0.06], -0.006, [0, 0, 1]], // Nabel
      [[0, -0.055, -0.11], [0.013, 0.05, 0.05], -0.016, [0, 0, -1]],
      [[0, 0.462, 0.05], [0.012, 0.01, 0.05], -0.006, [0, 0, 1]],
    ],
  });
  parts.head = headParts(M);

  // Glieder nur für die linke Seite; die rechte entsteht durch Spiegeln
  const add = (id, ...a) => { (parts[`${id}_L`] ||= []).push(...a); };
  // Zeilen eines Glieds aus zwei Knochen: t zählt 0–1 am oberen, 1–2 am unteren Knochen
  const height = (l1, l2) => (t) => (t <= 1 ? -t * l1 : -l1 - (t - 1) * l2);
  const limbRows = (rows, l1, l2, s1, s2) => rows.map(([t, w, f, b, c = 0]) => {
    const sc = mix(s1, s2, Math.min(1, Math.max(0, t - 0.5)));
    return [height(l1, l2)(t), w * sc, f * sc, b * sc, c, 0];
  }).reverse();
  const am = limb * mix(1, 0.85, g) * (1 + m * 0.18), U = M.uarm, F = M.farm;
  // Hand: Handfläche zeigt nach innen, Daumen nach vorn
  const h = M.hand * (1 + k * 0.06), wy = -U - F - 0.008, bone = p.detail * 2 * h;
  const palm = [[-0.09, 0.0125, 0.038, 0.038], [-0.07, 0.0142, 0.041, 0.04], [-0.045, 0.016, 0.0385, 0.0365], [-0.022, 0.0178, 0.032, 0.031]].map(([y, ...r]) => [wy + y * h, ...r.map((v) => v * h), 0, 0.3]);
  parts.arm_L = loft([...palm, ...limbRows([
    [-0.02, 0.04, 0.046, 0.048], [0.08, 0.047, 0.052, 0.053], [0.25, 0.051, 0.052, 0.052], [0.42, 0.043, 0.048, 0.047], [0.6, 0.039, 0.047, 0.045], [0.8, 0.036, 0.041, 0.04], [0.93, 0.036, 0.035, 0.036],
    [1.03, 0.037, 0.035, 0.035], [1.14, 0.039, 0.038, 0.036], [1.28, 0.037, 0.039, 0.035], [1.5, 0.031, 0.034, 0.031], [1.75, 0.0235, 0.029, 0.028], [1.94, 0.019, 0.0265, 0.0255],
  ], U, F, am, am * 0.97)], {
    caps: [0.009 * h, 0.024 * am], rings: 128, seg: 60, muscles: strandsFor('ARM', relief, height(U, F)), bumps: [
      [[0, -0.55 * U, 0.05], [0.03, 0.055, 0.04], mu * 0.012, [0, 0, 1]], [[0.01, -0.45 * U, -0.05], [0.035, 0.06, 0.04], mu * 0.01, [0, 0, -1]],
      [[0.05, -0.12 * U, 0], [0.04, 0.05, 0.06], 0.002 + mu * 0.01, [1, 0, 0]],
      [[-0.012 * h, wy - 0.036 * h, 0.024 * h], [0.018, 0.026, 0.016], 0.011 * h, [-1, 0, 0.3]], [[-0.012 * h, wy - 0.045 * h, -0.025 * h], [0.018, 0.03, 0.013], 0.007 * h, [-1, 0, 0]], // Handballen
      [[-0.014 * h, wy - 0.055 * h, 0], [0.018, 0.024, 0.012], -0.003 * h, [-1, 0, 0]],
      ...[0.0295, 0.0095, -0.0105, -0.029].flatMap((z, i) => [
        [[0.012 * h, wy - (i === 3 ? 0.08 : 0.088) * h, z * h], [0.012, 0.0085, 0.007], 0.0042 * bone, [1, 0, 0]], // Fingerknöchel
        [[0.014 * h, wy - 0.05 * h, z * 0.8 * h], [0.012, 0.028, 0.0032], 0.0016 * bone, [1, 0, 0]], // Strecksehnen
      ]),
    ],
  });
  const th = (1 + k * 0.5 + m * 0.22) * mix(1, 1.04, g) * mix(1, hipW, 0.4), sm = (1 + k * 0.36 + m * 0.2) * mix(1, 0.95, g), TL = M.thigh, SL = M.shin;
  parts.leg_L = loft(limbRows([
    [-0.02, 0.066, 0.07, 0.074], [0.08, 0.076, 0.08, 0.085, 0.002], [0.22, 0.078, 0.083, 0.083, 0.005], [0.42, 0.07, 0.077, 0.073, 0.008], [0.62, 0.06, 0.067, 0.063, 0.007], [0.82, 0.051, 0.055, 0.054, 0.003], [0.95, 0.049, 0.049, 0.05],
    [1.06, 0.046, 0.047, 0.049, -0.002], [1.18, 0.047, 0.044, 0.053, -0.004], [1.32, 0.048, 0.042, 0.057, -0.005], [1.48, 0.043, 0.038, 0.052, -0.004], [1.66, 0.034, 0.033, 0.04, -0.002], [1.84, 0.0275, 0.03, 0.033], [2, 0.029, 0.031, 0.035],
  ], TL, SL, th, sm), {
    caps: [0.045, 0.028], rings: 130, seg: 64, ring: 0.06, muscles: strandsFor('LEG', relief, height(TL, SL)), bumps: [
      [[-0.04, -0.8 * TL, 0.045], [0.035, 0.05, 0.04], mu * 0.012, [-0.4, 0, 1]], [[0.035, -0.6 * TL, 0.05], [0.04, 0.1, 0.04], mu * 0.012, [0.5, 0, 1]], [[0, -0.5 * TL, -0.07], [0.05, 0.1, 0.04], mu * 0.01, [0, 0, -1]],
      [[-0.026, -TL - 0.29 * SL, -0.055], [0.024, 0.05, 0.03], mu * 0.011, [-0.3, 0, -1]], [[0.028, -TL - 0.25 * SL, -0.055], [0.024, 0.045, 0.03], mu * 0.011, [0.3, 0, -1]],
    ],
  });

  for (let f = 0; f < 5; f++) for (let i = 0; i < 3; i++) {
    const len = FL[f][i] * h, r = (f ? [0.0098, 0.0086, 0.0078][i] * (f === 4 ? 0.86 : 1) : [0.0135, 0.0108, 0.0102][i]) * h * (1 + k * 0.15), end = i === 2;
    add(`f${f}${i}`, loft([
      [-len, r * (end ? 0.78 : 0.92), r * (end ? 0.86 : 0.97), r * (end ? 0.86 : 0.97), 0], [-len * 0.75, r * 0.9, r * 0.93, r * 0.93, 0], [-len * 0.5, r * 0.88, r * 0.9, r * 0.9, 0], [-len * 0.25, r * 0.94, r * 0.95, r * 0.95, 0], [0, r, r * 1.02, r * 1.02, 0],
    ], {
      caps: [end ? r * 1.05 : r * 0.8, r], rings: 14, seg: 22, ring: 0.024, bumps: [
        [[-r, -len * (end ? 0.75 : 0.5), 0], [r, len * 0.38, r], r * 0.2, [-1, 0, 0]], // Polster innen
        i < 2 && [[r, -len, 0], [r * 0.9, r * 0.6, r], 0.0011 * bone, [1, 0, 0]], // Knöchel außen
      ].filter(Boolean),
    }));
    if (end) add(`f${f}${i}`, ellipsoid([r * 0.56, -len - r * 0.05, 0], [r * 0.3, r * 0.92, r * 0.66], -0.16)); // Nagel
  }

  // Fuß: [Länge, Breite, Oberkante, Unterkante, seitlicher Versatz]
  const ft = M.foot, fw = 1 + k * 0.12, rel = p.detail * 2;
  parts.foot_L = loft([[-0.04, 0.026, 0.004, -0.074], [-0.015, 0.031, 0.028, -0.078], [0.02, 0.033, 0.028, -0.077], [0.055, 0.036, 0.003, -0.074], [0.09, 0.0415, -0.022, -0.075], [0.12, 0.046, -0.04, -0.078], [0.142, 0.046, -0.051, -0.078]].map(([a, w, t, b]) => {
    const T2 = t > 0 ? t : -0.078 + (t + 0.078) * ft;
    const half = (T2 - b) / 2; return [a * ft, w * ft * fw, half, half, -(T2 + b) / 2];
  }), { caps: [0.022 * ft, 0.01 * ft], rings: 48, seg: 48, square: 0.22, ring: 0.04, bumps: [
    [[-0.035, 0.05 * ft, 0.075], [0.026, 0.035, 0.022], -0.015, [0, 0, 1]], // Fußgewölbe
    [[-0.04 * ft, 0.125 * ft, 0.062], [0.014, 0.018, 0.02], 0.004, [-1, 0, 0]], [[0.042 * ft, 0.075 * ft, 0.065], [0.012, 0.014, 0.018], 0.003, [1, 0, 0]], // Ballen
    ...[-0.022, -0.006, 0.009, 0.023].map((x) => [[x * ft, 0.095 * ft, 0.02], [0.0035, 0.04 * ft, 0.03], 0.0018 * rel, [0, 0, -1]]), // Strecksehnen
  ] });
  const toe = [[-0.03, 0.0155, 0.052, 0.0145], [-0.0075, 0.0105, 0.05, 0.0115], [0.0095, 0.01, 0.044, 0.011], [0.0255, 0.0095, 0.036, 0.0105], [0.0395, 0.0095, 0.027, 0.0105]];
  for (const [n, [x, w, l, hgt]] of toe.entries()) {
    const t = loft([[-0.012, w * 0.95, hgt, hgt, 0], [l * 0.35, w * 0.84, hgt * 0.84, hgt * 0.8, 0.002], [l * 0.65, w * 0.88, hgt * (n ? 0.95 : 0.84), hgt * 0.84, 0.002], [l, w * 0.95, hgt * 0.72, hgt * 0.84, 0.003]].map((r) => r.map((v) => v * ft)), { caps: [0.006 * ft, 0.009 * ft], axis: 'z', rings: 14, seg: 20, ring: 0.03 });
    const nail = ellipsoid([0, hgt * 0.52 * ft, (l - 0.0005) * ft], [w * 0.68 * ft, hgt * 0.24 * ft, w * 0.72 * ft], 0, 0.3);
    for (const e of [t, nail]) { e.translate(x * ft, 0, 0); add('toes', e); }
  }
  return { parts, M };
}

const bare = (g) => {
  g.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(-99), 2));
  g.setAttribute('aSmooth', g.attributes.normal);
  return g;
};
function ellipsoid(pos, r, tiltZ = 0, tiltX = 0) {
  const g = new THREE.SphereGeometry(1, 16, 10); g.scale(...r);
  if (tiltZ) g.rotateZ(tiltZ); if (tiltX) g.rotateX(tiltX);
  return bare(g.translate(...pos));
}

/** Kopf: zuerst die Hauptform, danach Augen, Lider und Ohren. */
function headParts({ g, k, hs }) {
  const jw = mix(1, 0.88, g) * (1 + k * 0.16);
  const H = (r) => r.map((v) => v * hs);
  const B = (pos, r, amt, dir) => [H(pos), H(r), amt * hs, dir];
  const both = (pos, r, amt, dir) => [B(pos, r, amt, dir), B([-pos[0], pos[1], pos[2]], r, amt, [-dir[0], dir[1], dir[2]])];
  const eye = 0.083, F = [0, 0, 1];
  const main = loft([
    [-0.024, 0.033 * jw, 0.033, 0.05, 0.05], [-0.01, 0.047 * jw, 0.05, 0.07, 0.036], [0.006, 0.0565 * jw, 0.064, 0.085, 0.023], [0.032, 0.0625 * mix(1, 0.95, g), 0.08, 0.093, 0.008],
    [0.062, 0.0682, 0.088, 0.099, 0.002], [0.075, 0.0711, 0.0895, 0.1015, 0.001], [0.088, 0.0733, 0.0904, 0.1035, 0], [0.101, 0.0748, 0.0908, 0.1049, 0], [0.114, 0.0755, 0.0906, 0.1055, -0.001], [0.127, 0.0753, 0.0897, 0.1052, -0.001],
  ].map(H), {
    caps: [0.013 * hs, 0.077 * hs], capRings: 26, rings: 104, seg: 132, ring: 0.042 * hs, bumps: [
      // Nase
      B([0, 0.053, 0.094], [0.0105, 0.0115, 0.05], 0.0205, [0, -0.12, 1]), B([0, 0.074, 0.092], [0.0078, 0.02, 0.05], 0.0125, F), B([0, 0.0905, 0.09], [0.011, 0.007, 0.05], -0.002, F),
      ...both([0.0125, 0.049, 0.09], [0.0065, 0.007, 0.04], 0.0085, [0.35, 0, 1]), ...both([0.0195, 0.05, 0.088], [0.004, 0.009, 0.04], -0.0025, F),
      ...both([0.0062, 0.0405, 0.104], [0.0036, 0.0032, 0.012], -0.006, [0, -0.6, 1]),
      // Augenhöhlen, Brauen, Schläfen, Wangen
      ...both([0.031, eye, 0.085], [0.0185, 0.0125, 0.04], -0.0115, F), ...both([0.016, eye + 0.002, 0.085], [0.007, 0.01, 0.04], -0.005, F),
      ...both([0.02, 0.0985, 0.085], [0.014, 0.0065, 0.04], mix(0.005, 0.002, g), F), ...both([0.04, 0.1015, 0.08], [0.015, 0.007, 0.04], mix(0.005, 0.0025, g), F), ...both([0.066, 0.1, 0.045], [0.02, 0.022, 0.025], -0.003, [1, 0, 0.3]),
      ...both([0.046, 0.06, 0.068], [0.018, 0.012, 0.035], 0.0055, [0.6, 0, 0.8]), ...both([0.045, 0.03, 0.06], [0.014, 0.018, 0.03], mix(-0.0035, -0.002, g) + k * 0.006, [0.6, 0, 0.8]),
      ...both([0.05, eye, 0.062], [0.012, 0.016, 0.03], 0.0055, [0.5, 0, 1]),
      ...both([0.026, 0.036, 0.085], [0.0045, 0.013, 0.03], -0.002, F),
      // Mund und Kinn
      ...both([0.0065, 0.0252, 0.088], [0.0085, 0.0042, 0.04], mix(0.0042, 0.0062, g), F), B([0, 0.0262, 0.088], [0.0035, 0.004, 0.04], -0.0012, F), B([0, 0.0135, 0.086], [0.0145, 0.0052, 0.04], mix(0.0058, 0.0082, g), F),
      B([0, 0.0196, 0.09], [0.021, 0.0017, 0.04], -0.005, F), ...both([0.0255, 0.0195, 0.08], [0.005, 0.005, 0.04], -0.003, F),
      B([0, 0.0345, 0.092], [0.0032, 0.007, 0.04], -0.0025, F), B([0, 0.0025, 0.085], [0.018, 0.005, 0.04], -0.0045, F),
      B([0, -0.013, 0.082], [0.017, 0.011, 0.05], mix(0.0085, 0.006, g), F), ...both([0.053, 0.002, 0.012], [0.012, 0.014, 0.025], mix(0.005, 0.0015, g), [1, 0, 0]),
      B([0, 0.06, -0.1], [0.03, 0.02, 0.04], 0.003, [0, 0, -1]), // Hinterhaupt
    ],
  });
  const list = [main], face = field(main, new THREE.Matrix4()), E = [0.0305, eye - 0.0005, 0.0605].map((v) => v * hs);
  for (const s of [-1, 1]) {
    const ball = (geo, tone) => { geo.scale(1.08 * hs, hs, hs); geo.translate(s * E[0], E[1], E[2]); geo.userData.tone = tone; list.push(bare(geo)); };
    list.push(lids(s, hs, E, face));
    ball(new THREE.SphereGeometry(0.0122, 28, 20), 0);
    ball(new THREE.SphereGeometry(0.0125, 28, 6, 0, Math.PI * 2, 0, 0.46).rotateX(Math.PI / 2), 1); // Iris
    list.push(ear(s, hs));
  }
  // Hinter den Lidern tritt die Gesichtsfläche zurück, damit der Augapfel frei liegt
  const p = main.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) {
    const d = ((Math.abs(p.getX(i)) - E[0]) / (0.0125 * hs)) ** 2 + ((p.getY(i) - E[1]) / (0.0085 * hs)) ** 2;
    if (d < 6) p.setZ(i, p.getZ(i) - 0.026 * hs * Math.exp(-(d ** 1.5)));
  }
  main.computeVertexNormals(); main.setAttribute('aSmooth', main.attributes.normal);
  return list;
}

/** Augenlider: ein feines Hautstück, das sich um den Augapfel legt und in das Gesicht übergeht. */
function lids(s, hs, [ex, ey, ez], face) {
  const N = 20, S = 60, pos = [], idx = [], bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
  const skinZ = (x, y) => { let a = 0.03 * hs, b = 0.125 * hs; for (let i = 0; i < 13; i++) { const m = (a + b) / 2; if (face(x, y, m) < 0) a = m; else b = m; } return a; };
  for (let i = -1; i <= N; i++) for (let j = 0; j < S; j++) {
    const q = Math.max(0, i) / N, a = (j / S) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), up = Math.max(0, n); // c > 0: zur Schläfe
    const ix = 0.0136 * c, iy = (n > 0 ? 0.0054 : 0.0043) * Math.sign(n) * Math.abs(n) ** 0.85 + 0.0008 * c, ox = (c > 0 ? 0.025 : 0.0195) * c, oy = 0.001 + 0.0205 * n;
    const x = ix + (ox - ix) * q, y = iy + (oy - iy) * q, r = 0.0141 ** 2 - (x / 1.08) ** 2 - y * y;
    const zf = skinZ(s * (ex + x * hs), ey + y * hs) / hs, zl = ez / hs + (r > 0 ? Math.sqrt(r) : -0.02), k = 0.005, h = Math.max(0, k - Math.abs(zf - zl)) / k;
    let z = Math.max(zf, zl) + (h * h * k) / 4 - 0.0014 * bell(q, 0.4, 0.09) * ease(0.1, 0.6, up) - 0.001 * ease(0.86, 1, q);
    if (q < 0.12) z += 0.0006 * (1 - q / 0.12); // Lidkante
    if (i < 0) z -= 0.006;
    pos.push(s * (ex + x * hs), ey + y * hs, z * hs);
  }
  for (let i = 0; i <= N; i++) for (let j = 0; j < S; j++) {
    const a = i * S + j, b = i * S + (j + 1) % S, c = a + S, d = b + S;
    if (s > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Zum Rand hin die Normalen des Gesichts übernehmen, damit kein Saum sichtbar ist
  const nor = g.attributes.normal, e = 0.002;
  for (let i = N >> 1; i <= N; i++) for (let j = 0; j < S; j++) {
    const v = (i + 1) * S + j, w = ease(0.55, 0.92, i / N), [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    const n = new THREE.Vector3(face(x + e, y, z) - face(x - e, y, z), face(x, y + e, z) - face(x, y - e, z), face(x, y, z + e) - face(x, y, z - e)).normalize();
    n.lerp(new THREE.Vector3().fromBufferAttribute(nor, v), 1 - w).normalize(); nor.setXYZ(v, n.x, n.y, n.z);
  }
  return bare(g);
}

/** Ohrmuschel mit Rand, innerer Falte, Mulde und Läppchen. */
function ear(s, hs) {
  const N = 20, S = 56, pos = [], idx = [], bell = (v, c, w) => Math.exp(-(((v - c) / w) ** 2));
  for (const back of [0, 1]) for (let i = 0; i <= N; i++) for (let j = 0; j < S; j++) {
    const q = i / N, a = (j / S) * Math.PI * 2, up = Math.cos(a), rear = Math.sin(a);
    const v = q * up * 0.032, narrow = 1 - 0.2 * ease(0.1, -1, up), u = q * rear * 0.0185 * narrow - v * 0.18;
    const rim = ease(-1.02, -0.6, up + Math.max(0, rear) * 0.5), fore = ease(-0.1, 0.5, rear);
    let z = 0.006 * q * q + 0.008 * u / 0.0185;
    if (back) z -= 0.0045 * (1 - q ** 4);
    else {
      z += 0.0034 * bell(q, 0.9, 0.09) * rim - 0.0025 * bell(q, 0.73, 0.08) * rim + 0.0032 * bell(q, 0.56, 0.11) * fore * ease(-0.95, -0.4, up);
      z -= 0.0065 * (1 - ease(0, 0.5, Math.hypot(u + 0.002, v + 0.003) / 0.02));
      z += 0.0045 * bell(u, -0.0125, 0.0035) * bell(v, -0.004, 0.006);
    }
    pos.push(s * z, v, -u);
  }
  for (const back of [0, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
    const o = back * (N + 1) * S, a = o + i * S + j, b = o + i * S + (j + 1) % S, c = a + S, d = b + S;
    if (back === (s > 0 ? 0 : 1)) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.translate(s * 0.0715, 0.064, -0.004); g.scale(hs, hs, hs);
  g.computeVertexNormals();
  return bare(g);
}

// Längen der Fingerglieder: Daumen, Zeige-, Mittel-, Ring-, kleiner Finger
const FL = [[0.042, 0.032, 0.022], [0.042, 0.025, 0.017], [0.046, 0.029, 0.018], [0.043, 0.027, 0.018], [0.034, 0.02, 0.016]];

// Achsreihenfolge: erst um die Knochenachse drehen, dann abspreizen, dann vor/zurück.
const ORDER = 'XZY';
const STEPS = 60;
const REST_ARM = 45, REST_LEG = 6, THUMB = [-38, -18]; // Grundstellung der Haut in Grad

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
    this.M = M;
    const hipDrop = 0.045;
    this.hipHeight = M.ankleH + M.shin + M.thigh + hipDrop;
    j.spine.position.set(0, 0.1, 0); j.chest.position.set(0, 0.13, 0);
    j.neck.position.set(0, 0.25, -0.012); j.head.position.set(0, 0.07, 0.012);
    for (const s of ['L', 'R']) {
      const x = s === 'L' ? 1 : -1, h = M.hand;
      j[`clav_${s}`].position.set(x * 0.02, 0.185, -0.012);
      j[`shoulder_${s}`].position.set(x * (M.shX - 0.02), -0.025, 0);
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
    this.buildSkin(parts);
    for (const [id, list] of Object.entries(parts)) {
      if (Array.isArray(list)) for (const geo of list) {
        geo.setAttribute('aJoint', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(allJoints.indexOf(id)), 1));
        this.addMesh(geo, j[id]);
        if (!id.endsWith('_L')) continue;
        const twin = mirrored(geo), other = id.replace('_L', '_R');
        twin.setAttribute('aJoint', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(allJoints.indexOf(other)), 1));
        this.addMesh(twin, j[other]);
      }
    }
    // 0.204: Scheitel über dem Kopfgelenk
    const total = this.hipHeight + 0.1 + 0.13 + 0.25 + 0.07 + 0.204 * M.hs;
    this.scale = this.item.params.height / 100 / total;
    this.body.scale.setScalar(this.scale);
    this.applyPose();
  }

  addMesh(geo, parent) {
    const m = new THREE.Mesh(geo);
    m.castShadow = m.receiveShadow = true;
    if (geo.userData.tone) m.userData.tone = geo.userData.tone;
    parent.add(m); this.meshes.push(m);
    return m;
  }

  /**
   * Setzt Rumpf, Kopf, Arme, Beine und Füße in einer Grundstellung (Arme und Beine leicht
   * abgespreizt) zusammen, verschmilzt die Übergänge und legt fest, welcher Knochen wo zieht.
   * An den Nähten hängt das Gewicht nur vom Ort ab, deshalb bleiben sie in jeder Haltung zu.
   */
  buildSkin(parts) {
    const { M, joints: J } = this, rest = (this.rest = {}), Q = (z) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), z * D);
    const setup = (id) => {
      if (rest[id]) return rest[id];
      const o = J[id], par = o.parent.userData.joint, s = sideOf(id) === 'R' ? -1 : 1, b = baseOf(id);
      const own = Q(b === 'shoulder' ? s * REST_ARM : b === 'hip' ? s * REST_LEG : 0);
      if (b === 'f00') own.setFromEuler(new THREE.Euler(THUMB[0] * D, 0, s * THUMB[1] * D, ORDER));
      const P = par ? setup(par) : { q: new THREE.Quaternion(), p: new THREE.Vector3() };
      return (rest[id] = { own: own.clone().invert(), up: P.q, q: P.q.clone().multiply(own), p: id === 'pelvis' ? new THREE.Vector3() : o.position.clone().applyQuaternion(P.q).add(P.p) });
    };
    for (const id of [...CENTER, ...[...PAIRED, 'f00', 'f10', 'f20', 'f30', 'f40'].flatMap((b) => [`${b}_L`, `${b}_R`])]) setup(id);
    const one = new THREE.Vector3(1, 1, 1);
    const place = (id, geo, turn) => { // Form in die Grundstellung bringen und ihr Abstandsfeld anlegen
      const { q, p } = setup(id), m = new THREE.Matrix4().compose(p, q, one);
      if (turn) m.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      const f = field(geo, m.clone().invert());
      geo.applyMatrix4(m);
      return f;
    };
    // Lage zu einem Gelenk: u entlang des Glieds, v quer dazu nach außen
    const along = (id) => {
      const { p } = setup(id), deg = (baseOf(id) === 'hip' ? REST_LEG : REST_ARM) * D, c = Math.cos(deg), n = Math.sin(deg);
      return (x, y) => { const dx = x - p.x, dy = y - p.y; return [dx * n - dy * c, dx * c + dy * n]; };
    };
    const torso = parts.torso, fT = place('pelvis', torso), head = parts.head.shift(), fH = place('head', head);
    const nape = (x, y, z) => mix(0.034, 0.018, ease(-0.03, 0.03, z));
    fuse(head, fH, fT, nape); fuse(torso, fT, fH, nape);
    const spine = [['chest', (x, y) => ease(0.16, 0.3, y)], ['spine', (x, y) => ease(0.03, 0.17, y)]], full = () => 1, top = [], sides = [];
    const neck = (x, y) => ease(0.45, 0.51, y), skull = (x, y) => ease(0.52, 0.58, y);
    const before = torso.attributes.position.array.slice(), right = (id) => id.replace(/_L$/, '_R'), pending = [];
    // Linke Seite aufbauen; rechts dieselben Gewichte am gespiegelten Ort
    const pair = (geo, stages) => pending.push([geo, this.skin(geo, stages)]);
    const [aS, aE, aW, aC, lH, lK, lA] = ['shoulder', 'elbow', 'wrist', 'clav', 'hip', 'knee', 'ankle'].map((b) => `${b}_L`);
    const arm = parts.arm_L, leg = parts.leg_L, foot = parts.foot_L;
    const fA = place(aS, arm), fL = place(lH, leg), fF = place(lA, foot, true), A = along(aS), L = along(lH);
    const kA = (x, y) => { const [u, v] = A(x, y); return 0.045 * ease(-0.1, -0.05, v) * ease(0.14, 0.09, u); };
    const kL = (x, y, z) => mix(0.02, 0.05, ease(-0.05, 0.02, z)) * ease(0.15, 0.1, L(x, y)[0]);
    const kF = () => 0.03;
    fuse(arm, fA, fT, kA); fuse(torso, fT, fA, kA); fuse(leg, fL, fT, kL); fuse(torso, fT, fL, kL); fuse(leg, fL, fF, kF); fuse(foot, fF, fL, kF);

    const wa = (x, y) => { const [u, v] = A(x, y); return ease(-0.045, 0.06, u) * ease(-0.09, -0.045, v); };
    const wA = (x, y) => Math.max(wa(x, y), ease(0.05, 0.1, A(x, y)[0]));
    const cl = (x, y) => (y < 0.47 && x > 0 ? ease(0.25, 0.85, x / M.shX) * ease(0.31, 0.4, y) : 0);
    const wl = (x, y) => { const [u] = L(x, y); return Math.max(ease(-0.055, 0.075, u) * ease(0, 0.045, x), ease(0.06, 0.12, u) * ease(-0.005, 0.018, x)); };
    const wL = (x, y) => Math.max(wl(x, y), ease(0.1, 0.15, L(x, y)[0]));
    const wc = (x, y) => Math.max(cl(x, y), wa(x, y)), flip = (fn) => (x, y, z) => fn(-x, y, z);
    top.push([lH, wl], [right(lH), flip(wl)], [aS, wa], [right(aS), flip(wa)]); sides.push([aC, wc], [right(aC), flip(wc)]);
    const E = M.uarm, W = E + M.farm + 0.008, K = M.thigh, An = K + M.shin;
    const roots = [];
    for (let f = 0; f < 5; f++) { // Grundglieder der Finger wachsen aus der Handfläche
      const id = `f${f}0_L`, geo = parts[id][0], fF0 = place(id, geo), { p, q } = rest[id], ax = new THREE.Vector3(0, -1, 0).applyQuaternion(q), r = (f ? 0.0098 : 0.0135) * M.hand;
      const at = (x, y, z) => { const dx = x - p.x, dy = y - p.y, dz = z - p.z, u = dx * ax.x + dy * ax.y + dz * ax.z; return [u, Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - u * u))]; };
      const near = (x, y, z) => { const [u, v] = at(x, y, z); return ease(-r, r, u) * ease(2.2 * r, 1.4 * r, v); };
      const kf = (x, y, z) => { const [u, v] = at(x, y, z); return (f ? 0.007 : 0.016) * ease(4 * r, 2.5 * r, Math.max(u, v)); };
      roots.push({ id, geo, near, kf, fF0, own: (x, y, z) => Math.max(near(x, y, z), ease(r, 2 * r, at(x, y, z)[0])) });
    }
    for (const o of roots) { fuse(o.geo, o.fF0, fA, o.kf); fuse(arm, fA, o.fF0, o.kf); }
    const chain = [[aS, wA], [aC, (x, y) => Math.max(cl(x, y), wA(x, y))], ['chest', full], ['spine', full]];
    pair(arm, [...roots.map((o) => [o.id, o.near]), [aW, (x, y) => ease(W - 0.022, W + 0.02, A(x, y)[0])], [aE, (x, y) => ease(E - 0.045, E + 0.045, A(x, y)[0])], ...chain]);
    for (const o of roots) { pair(o.geo, [[o.id, o.own], [aW, full], [aE, full], [aS, full], [aC, full], ['chest', full], ['spine', full]]); parts[o.id].shift(); }
    const ank = [lA, (x, y) => ease(An - 0.06, An - 0.012, L(x, y)[0])], kn = [lK, (x, y) => ease(K - 0.065, K + 0.065, L(x, y)[0])];
    pair(leg, [ank, kn, [lH, wL]]); pair(foot, [ank, [lK, full], [lH, full]]);
    reflect(torso, before);
    for (const [geo, sk] of pending) this.skinRight(mirrored(geo), sk, right);
    this.torso = this.skin(torso, [...top, ...sides, ['head', skull], ['neck', neck], ...spine]).mesh;
    this.skin(head, [['head', (x, y, z) => Math.max(skull(x, y), ease(-0.03, 0.02, z))], ['neck', full], ['chest', full], ['spine', full]]);
    for (const k of Object.keys(parts)) if (!Array.isArray(parts[k])) delete parts[k];
  }

  /** stages: [Gelenk, Gewicht(x, y, z)], vom Ende zur Wurzel. Jede Stufe dreht um ihr Gelenk. */
  skin(geo, stages) {
    const p = geo.attributes.position, n = p.count, step = stages.map(() => new Uint8Array(n)), jid = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let id = 'pelvis';
      for (let k = stages.length - 1; k >= 0; k--) {
        const w = stages[k][1](x, y, z);
        step[k][i] = Math.round(w * STEPS);
        if (w > 0.5) id = stages[k][0];
      }
      jid[i] = allJoints.indexOf(id);
    }
    geo.setAttribute('aJoint', new THREE.BufferAttribute(jid, 1));
    const { seam } = geo.userData, at = seam ? [...seam.w.keys()].filter((i) => seam.w[i] > 0) : [];
    const sk = { geo, seam, at, mesh: this.addMesh(geo, this.body), rest: p.array.slice(), stages: stages.map(([id], k) => ({ id, step: step[k] })) };
    this.skins.push(sk);
    return sk;
  }
  /** Rechtes Gegenstück einer linken Haut. */
  skinRight(geo, sk, right) {
    const map = allJoints.map((id) => allJoints.indexOf(right(id)));
    geo.setAttribute('aJoint', new THREE.BufferAttribute(sk.geo.attributes.aJoint.array.map((i) => map[i]), 1));
    this.skins.push({ geo, seam: geo.userData.seam, at: sk.at, mesh: this.addMesh(geo, this.body), rest: geo.attributes.position.array.slice(), stages: sk.stages.map(({ id, step }) => ({ id: right(id), step })) });
  }

  /** Biegt die Haut in die aktuelle Haltung. */
  deform() {
    const J = this.joints, turns = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), I = new THREE.Quaternion(), v = new THREE.Vector3();
    // Drehung eines Gelenks gegenüber der Grundstellung, in Zwischenschritten, als 3×4-Matrizen
    const turn = (id) => (turns[id] ||= (() => {
      const { own, up, p } = this.rest[id], full = up.clone().multiply(J[id].quaternion).multiply(own).multiply(up.clone().invert()), out = new Float32Array((STEPS + 1) * 12);
      for (let i = 0; i <= STEPS; i++) {
        const e = m4.makeRotationFromQuaternion(q.slerpQuaternions(I, full, i / STEPS)).elements;
        v.copy(p).applyMatrix4(m4).sub(p).negate();
        out.set([e[0], e[4], e[8], v.x, e[1], e[5], e[9], v.y, e[2], e[6], e[10], v.z], i * 12);
      }
      return out;
    })());
    const base = m4.clone().makeRotationFromQuaternion(J.pelvis.quaternion).setPosition(J.pelvis.position).elements;
    const mark = (o) => o.quaternion.toArray().join(), root = `${mark(J.pelvis)}|${J.pelvis.position.toArray().join()}`;
    for (const s of this.skins) {
      const key = root + s.stages.map((a) => mark(J[a.id])).join('|');
      if (key === s.key) continue; // dieser Körperteil hat sich nicht bewegt
      s.key = key;
      const out = s.geo.attributes.position.array, st = s.stages.map((a) => a.step), mt = s.stages.map((a) => turn(a.id));
      for (let i = 0, k = 0; k < out.length; i++, k += 3) {
        let x = s.rest[k], y = s.rest[k + 1], z = s.rest[k + 2];
        for (let a = 0; a < st.length; a++) {
          const o = st[a][i] * 12;
          if (!o) continue;
          const e = mt[a], X = e[o] * x + e[o + 1] * y + e[o + 2] * z + e[o + 3], Y = e[o + 4] * x + e[o + 5] * y + e[o + 6] * z + e[o + 7];
          z = e[o + 8] * x + e[o + 9] * y + e[o + 10] * z + e[o + 11]; x = X; y = Y;
        }
        out[k] = base[0] * x + base[4] * y + base[8] * z + base[12];
        out[k + 1] = base[1] * x + base[5] * y + base[9] * z + base[13];
        out[k + 2] = base[2] * x + base[6] * y + base[10] * z + base[14];
      }
      s.geo.attributes.position.needsUpdate = true;
      s.geo.computeVertexNormals();
      const nor = s.geo.attributes.normal.array;
      for (const i of s.at) {
        const k = i * 3, w = s.seam.w[i]; let x = s.seam.n[k], y = s.seam.n[k + 1], z = s.seam.n[k + 2];
        for (let a = 0; a < st.length; a++) {
          const o = st[a][i] * 12, e = mt[a], X = e[o] * x + e[o + 1] * y + e[o + 2] * z, Y = e[o + 4] * x + e[o + 5] * y + e[o + 6] * z;
          z = e[o + 8] * x + e[o + 9] * y + e[o + 10] * z; x = X; y = Y;
        }
        const X = nor[k] * (1 - w) + w * (base[0] * x + base[4] * y + base[8] * z), Y = nor[k + 1] * (1 - w) + w * (base[1] * x + base[5] * y + base[9] * z), Z = nor[k + 2] * (1 - w) + w * (base[2] * x + base[6] * y + base[10] * z), l = Math.hypot(X, Y, Z) || 1;
        nor[k] = X / l; nor[k + 1] = Y / l; nor[k + 2] = Z / l;
      }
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
    if (b === 'f00') [ox, oz] = THUMB;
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
    const curl = /^f\d/.test(b) ? -1 : 1, off = b === 'f00' ? THUMB : [0, 0];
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
