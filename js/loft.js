// Baut runde Körperformen aus Querschnitten entlang einer Achse.
import * as THREE from 'three';

const catmull = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * rows:  [y, halbe Breite x, Tiefe vorn (+z), Tiefe hinten (-z), Versatz z], y aufsteigend
 * caps:  [unten, oben] Höhe der runden Abschlüsse
 * bumps: [[x, y, z], [Radius x, y, z], Stärke, Richtung?] verschiebt die Oberfläche weich
 * ring:  Abstand der Querschnittslinien
 */
export function loft(rows, { caps = [0.03, 0.03], bumps = [], seg = 28, rings = 22, square = 0, ring = 0.055, capRings = 7, flip = false, axis = 'y' } = {}) {
  const at = (u) => {
    const f = u * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(f)), t = f - i;
    const p = (k) => rows[Math.max(0, Math.min(rows.length - 1, k))];
    return rows[0].map((_, c) => {
      const v = catmull(p(i - 1)[c], p(i)[c], p(i + 1)[c], p(i + 2)[c], t);
      return c >= 1 && c <= 3 ? Math.max(v, 0.0005) : v;
    });
  };
  const list = [], capN = capRings, first = rows[0], last = rows[rows.length - 1];
  for (let i = 0; i < capN; i++) {
    const a = (i / capN) * Math.PI / 2, s = Math.max(Math.sin(a), 0.002);
    list.push([first[0] - caps[0] * Math.cos(a), first[1] * s, first[2] * s, first[3] * s, first[4]]);
  }
  for (let i = 0; i <= rings; i++) list.push(at(i / rings));
  for (let i = 1; i <= capN; i++) {
    const a = (1 - i / capN) * Math.PI / 2, s = Math.max(Math.sin(a), 0.002);
    list.push([last[0] + caps[1] * Math.cos(a), last[1] * s, last[2] * s, last[3] * s, last[4]]);
  }
  const pos = [], line = [], idx = [];
  const exp = 2 / (2 + square * 2);
  for (const [y, w, f, b, cz] of list) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const e = (v) => Math.sign(v) * Math.abs(v) ** exp;
      let x = e(c) * w, z = e(s) * (s > 0 ? f : b) + cz, yy = y;
      for (const [p, r, amt, dir] of bumps) {
        const d = ((x - p[0]) / r[0]) ** 2 + ((y - p[1]) / r[1]) ** 2 + ((z - p[2]) / r[2]) ** 2;
        if (d > 9) continue;
        const q = amt * Math.exp(-d);
        if (dir) { x += dir[0] * q; yy += dir[1] * q; z += dir[2] * q; } else { x += c * q; z += s * q; }
      }
      pos.push(x, yy, z);
      line.push(y / ring, Math.sin(2 * a));
    }
  }
  for (let r = 0; r < list.length - 1; r++) for (let k = 0; k < seg; k++) {
    const a = r * seg + k, b = r * seg + (k + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 2));
  g.setIndex(idx);
  if (axis === 'z') g.rotateX(Math.PI / 2); // Länge zeigt nach vorn, "vorn" wird zu unten
  if (flip) mirror(g);
  g.computeVertexNormals();
  g.setAttribute('aSmooth', g.attributes.normal);
  return g;
}

function mirror(g) {
  const p = g.attributes.position, i = g.index.array;
  for (let k = 0; k < p.count; k++) p.setX(k, -p.getX(k));
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
}
