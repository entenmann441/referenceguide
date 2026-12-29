// Verschmilzt einzeln geformte Körperteile zu einer Haut ohne sichtbare Nähte.
import * as THREE from 'three';

const BINS = 96, TAU = Math.PI * 2;
export const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Abstandsfeld eines Körperteils: negativ innen, positiv außen. Entsteht aus den Ringen der Form.
 * inv: Matrix aus dem Körperraum in den Raum der Form (Längsachse y).
 */
export function field(geo, inv) {
  const { seg } = geo.userData.grid, all = geo.userData.grid.rings, p = geo.attributes.position.array;
  // Jeder zweite Ring genügt für den Abstand
  const pick = []; for (let r = 0; r < all; r++) if (r % 2 === 0 || r === all - 1) pick.push(r);
  const rings = pick.length; let wide = 0;
  const ys = new Float32Array(rings), cs = new Float32Array(rings * 2), rad = new Float32Array(rings * BINS);
  for (let r = 0; r < rings; r++) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < seg; k++) { const i = (pick[r] * seg + k) * 3; x += p[i]; y += p[i + 1]; z += p[i + 2]; }
    cs[r * 2] = x /= seg; ys[r] = y / seg; cs[r * 2 + 1] = z /= seg;
    // Kanten des Rings in gleichmäßige Winkelschritte umrechnen
    for (let k = 0; k < seg; k++) {
      const i = (pick[r] * seg + k) * 3, j = (pick[r] * seg + (k + 1) % seg) * 3;
      let ax = p[i] - x, az = p[i + 2] - z, bx = p[j] - x, bz = p[j + 2] - z;
      if (ax * bz - az * bx < 0) [ax, az, bx, bz] = [bx, bz, ax, az];
      let a = Math.atan2(az, ax), b = Math.atan2(bz, bx); if (b < a) b += TAU;
      if (b - a > 3) continue;
      for (let q = Math.ceil((a / TAU) * BINS); q <= (b / TAU) * BINS; q++) {
        const t = (q / BINS) * TAU, dx = Math.cos(t), dz = Math.sin(t), den = dx * (bz - az) - dz * (bx - ax);
        rad[r * BINS + ((q % BINS) + BINS) % BINS] = Math.abs(den) < 1e-12 ? Math.hypot(ax, az) : (ax * (bz - az) - az * (bx - ax)) / den;
      }
    }
  }
  for (let r = 1; r < rings; r++) ys[r] = Math.max(ys[r], ys[r - 1] + 1e-6);
  for (const v of rad) wide = Math.max(wide, v);
  const m = inv.elements, reach = 0.055;
  return (X, Y, Z) => {
    const x = m[0] * X + m[4] * Y + m[8] * Z + m[12], y = m[1] * X + m[5] * Y + m[9] * Z + m[13], z = m[2] * X + m[6] * Y + m[10] * Z + m[14];
    if (y < ys[0] - reach || y > ys[rings - 1] + reach) return reach;
    let lo = 0, hi = rings - 1; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (ys[c] <= y) lo = c; else hi = c; }
    const t = Math.min(1, Math.max(0, (y - ys[lo]) / (ys[hi] - ys[lo]))), dx = x - cs[lo * 2] * (1 - t) - cs[hi * 2] * t, dz = z - cs[lo * 2 + 1] * (1 - t) - cs[hi * 2 + 1] * t, rho = Math.sqrt(dx * dx + dz * dz);
    if (rho > wide + reach) return reach;
    const q = ((Math.atan2(dz, dx) / TAU + 1) % 1) * BINS, i = Math.floor(q) % BINS, j = (i + 1) % BINS, u = q - Math.floor(q);
    const R = (r) => rad[r * BINS + i] * (1 - u) + rad[r * BINS + j] * u, here = R(lo) * (1 - t) + R(hi) * t;
    const inside = rho < here && y > ys[0] && y < ys[rings - 1];
    // kürzester Abstand zum Längsprofil in dieser Richtung, von der Höhe des Punktes aus nach oben und unten gesucht
    let best = Math.min(reach * reach, (rho - here) ** 2 + (t > 0 && t < 1 ? 0 : 1));
    for (const dir of [1, -1]) {
      let r = dir > 0 ? lo : hi, r0 = R(r), y0 = ys[r];
      for (;;) {
        r += dir; if (r < 0 || r >= rings) break;
        const r1 = R(r), y1 = ys[r], a = r1 - r0, b = y1 - y0, l = a * a + b * b, w = l ? Math.min(1, Math.max(0, ((rho - r0) * a + (y - y0) * b) / l)) : 0;
        const d = (rho - r0 - a * w) ** 2 + (y - y0 - b * w) ** 2;
        if (d < best) best = d;
        if ((y1 - y) * dir > 0 && (y1 - y) ** 2 > best) break;
        r0 = r1; y0 = y1;
      }
    }
    return inside ? -Math.sqrt(best) : Math.sqrt(best);
  };
}

/** Zieht die Punkte eines Teils nahe am anderen auf die gemeinsame, weich verrundete Oberfläche. */
export function fuse(geo, own, other, radius) {
  const p = geo.attributes.position.array, E = 0.0015, seam = (geo.userData.seam ||= { n: new Float32Array(p.length), w: new Float32Array(p.length / 3) });
  const both = (x, y, z, k) => {
    const a = own(x, y, z), b = other(x, y, z), h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - (h * h * k) / 4;
  };
  for (let i = 0; i < p.length; i += 3) {
    const x0 = p[i], y0 = p[i + 1], z0 = p[i + 2], k = radius(x0, y0, z0);
    if (k < 0.002) continue;
    const b = other(x0, y0, z0);
    if (b > k || b < -0.03) continue;
    let x = x0, y = y0, z = z0;
    const goal = b < 0 ? -b * b * 10 : 0; // hinter der Naht knapp unter die andere Oberfläche tauchen
    for (let n = 0; n < 2; n++) {
      const f = both(x, y, z, k);
      if (Math.abs(f - goal) < 2e-5) break;
      const a = (both(x + E, y, z, k) - f) / E, c = (both(x, y + E, z, k) - f) / E, d = (both(x, y, z + E, k) - f) / E;
      const g = a * a + c * c + d * d, s = Math.max(-0.008, Math.min(0.008, (f - goal) / Math.max(g, 0.3)));
      x -= a * s; y -= c * s; z -= d * s;
    }
    // Beide Teile bekommen an der Naht dieselbe Normale, dadurch bleibt sie auch im Licht unsichtbar
    const f = both(x, y, z, k), nx = both(x + E, y, z, k) - f, ny = both(x, y + E, z, k) - f, nz = both(x, y, z + E, k) - f, nl = Math.hypot(nx, ny, nz) || 1;
    const share = ease(0.02, 0.008, Math.abs(b)) * ease(0.002, 0.015, k);
    if (share > seam.w[i / 3]) { seam.w[i / 3] = share; seam.n[i] = nx / nl; seam.n[i + 1] = ny / nl; seam.n[i + 2] = nz / nl; }
    const w = ease(-0.03, -0.012, b);
    p[i] += (x - x0) * w; p[i + 1] += (y - y0) * w; p[i + 2] += (z - z0) * w;
  }
}

/** Überträgt eine Verschmelzung der linken Seite auf die rechte. before: Punkte vor dem Verschmelzen */
export function reflect(geo, before) {
  const { seg, rings } = geo.userData.grid, { seam } = geo.userData, p = geo.attributes.position.array, d = p.map((v, i) => v - before[i]), w = seam.w.slice(), n = seam.n.slice();
  for (let r = 0; r < rings; r++) for (let k = 0; k < seg; k++) {
    const a = r * seg + k, b = r * seg + ((seg / 2 - k + seg) % seg);
    p[a * 3] -= d[b * 3]; p[a * 3 + 1] += d[b * 3 + 1]; p[a * 3 + 2] += d[b * 3 + 2];
    if (w[b] > seam.w[a]) { seam.w[a] = w[b]; seam.n[a * 3] = -n[b * 3]; seam.n[a * 3 + 1] = n[b * 3 + 1]; seam.n[a * 3 + 2] = n[b * 3 + 2]; }
  }
}
