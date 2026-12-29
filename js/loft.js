// Baut runde Körperformen aus Querschnitten entlang einer Achse.
import * as THREE from 'three';

const catmull = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * rows:  [y, halbe Breite x, Tiefe vorn (+z), Tiefe hinten (-z), Versatz z], y aufsteigend
 * caps:  [unten, oben] Höhe der runden Abschlüsse
 * bumps: [[x, y, z], [Radius x, y, z], Stärke, Richtung?] verschiebt die Oberfläche weich
 * muscles: [{ p: [[Winkel, y, Radius], ...], h }] Stränge auf der Oberfläche; 0° = +x, 90° = vorn.
 *          Nachbarn treffen sich in einer Kerbe; negatives h zeichnet eine Furche.
 * square: Kantigkeit des Querschnitts, als sechster Wert einer Zeile auch einzeln wählbar
 * ring:  Abstand der Querschnittslinien
 */
export function loft(rows, { caps = [0.03, 0.03], bumps = [], muscles = [], seg = 28, rings = 22, square = 0, ring = 0.055, capRings = 7, flip = false, axis = 'y' } = {}) {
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
    list.push([first[0] - caps[0] * Math.cos(a), first[1] * s, first[2] * s, first[3] * s, first[4], first[5]]);
  }
  for (let i = 0; i <= rings; i++) list.push(at(i / rings));
  for (let i = 1; i <= capN; i++) {
    const a = (1 - i / capN) * Math.PI / 2, s = Math.max(Math.sin(a), 0.002);
    list.push([last[0] + caps[1] * Math.cos(a), last[1] * s, last[2] * s, last[3] * s, last[4], last[5]]);
  }
  const pos = [], line = [], idx = [];
  const px = new Float32Array(seg), pz = new Float32Array(seg), arc = new Float32Array(seg + 1);
  for (const [y, w, f, b, cz, sq] of list) {
    const exp = 2 / (2 + (sq ?? square) * 2), e = (v) => Math.sign(v) * Math.abs(v) ** exp;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, s = Math.sin(a);
      px[k] = e(Math.cos(a)) * w; pz[k] = e(s) * (s > 0 ? f : b);
    }
    for (let k = 0; k < seg; k++) { const n = (k + 1) % seg; arc[k + 1] = arc[k] + Math.hypot(px[n] - px[k], pz[n] - pz[k]); }
    const onRing = strands(muscles, y, arc, seg), close = bumps.filter((q) => Math.abs(y - q[0][1]) < 3 * q[1][1]);
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = lift(onRing, y, arc[k], arc[seg]);
      let x = px[k], z = pz[k] + cz, yy = y;
      for (const [p, r, amt, dir] of close) {
        const d = ((x - p[0]) / r[0]) ** 2 + ((y - p[1]) / r[1]) ** 2 + ((z - p[2]) / r[2]) ** 2;
        if (d > 9) continue;
        const q = amt * Math.exp(-d);
        if (dir) { x += dir[0] * q; yy += dir[1] * q; z += dir[2] * q; } else { x += c * q; z += s * q; }
      }
      if (h) { const d = s > 0 ? f : b, nx = c * d, nz = s * w, l = Math.hypot(nx, nz) || 1; x += (nx / l) * h; z += (nz / l) * h; }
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
  g.userData.grid = { seg, rings: list.length };
  if (axis === 'z') g.rotateX(Math.PI / 2); // Länge zeigt nach vorn, "vorn" wird zu unten
  if (flip) mirror(g);
  g.computeVertexNormals();
  g.setAttribute('aSmooth', g.attributes.normal);
  return g;
}

/** Spiegelbild einer fertigen Form, Punkt für Punkt in gleicher Reihenfolge. */
export function mirrored(g) {
  const c = g.clone(), n = c.attributes.normal;
  mirror(c);
  for (let i = 0; i < n.count; i++) n.setX(i, -n.getX(i));
  c.setAttribute('aSmooth', n);
  const { seam, tone } = g.userData;
  c.userData = { tone, seam: seam && { w: seam.w, n: seam.n.map((v, i) => (i % 3 ? v : -v)) } };
  return c;
}

function mirror(g) {
  const p = g.attributes.position, i = g.index.array;
  for (let k = 0; k < p.count; k++) p.setX(k, -p.getX(k));
  for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; }
}

/** Muskelstränge, die einen Ring berühren, mit Winkeln umgerechnet in Bogenlänge auf diesem Ring. */
function strands(muscles, y, arc, seg) {
  const out = [];
  for (const m of muscles) {
    if (!m.h) continue;
    m.lo ??= Math.min(...m.p.map((q) => q[1] - q[2])); m.hi ??= Math.max(...m.p.map((q) => q[1] + q[2]));
    if (y < m.lo || y > m.hi) continue;
    let last;
    const pts = m.p.map(([a, py, r]) => {
      const f = ((((a % 360) + 360) % 360) / 360) * seg, i = Math.floor(f) % seg;
      let u = arc[i] + (arc[i + 1] - arc[i]) * (f - Math.floor(f));
      if (last !== undefined) u += arc[seg] * Math.round((last - u) / arc[seg]);
      last = u;
      return [u, py, r];
    });
    out.push({ h: m.h, pts, max: Math.max(...m.p.map((q) => q[2])) });
  }
  return out;
}

function lift(list, y, u, round) {
  let up = 0, down = 0;
  for (const { h, pts, max } of list) {
    let best = 0;
    const mid = pts[pts.length >> 1][0], last = pts.length - 1, v = u + round * Math.round((mid - u) / round);
    for (let i = 0; i < Math.max(1, last); i++) {
      const A = pts[i], B = pts[i + 1] || A, dx = B[0] - A[0], dy = B[1] - A[1], l = dx * dx + dy * dy;
      const t = l ? Math.min(1, Math.max(0, ((v - A[0]) * dx + (y - A[1]) * dy) / l)) : 0, r = A[2] + (B[2] - A[2]) * t;
      const q = ((v - A[0] - dx * t) ** 2 + (y - A[1] - dy * t) ** 2) / (r * r);
      if (q >= 1) continue;
      const end = last < 2 ? 1 : 0.25 + 0.75 * Math.min(1, 1.6 * Math.min(i + t, last - i - t)); // zu den Ansätzen hin auslaufen
      best = Math.max(best, (1 - q) ** 1.35 * (0.1 + 0.9 * r / max) * end);
    }
    if (h > 0) up += (h * best) ** 5; else down += h * best * best;
  }
  return (up ? up ** 0.2 : 0) + down;
}
