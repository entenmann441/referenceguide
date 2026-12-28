// Objekte. Ursprung liegt auf dem Boden in der Mitte, Vorderseite zeigt nach +z. Maße in Metern.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { prepareGeometry } from './materials.js';

// tone 0 = Hauptfarbe, 1 = dunklerer Ton
const M = (g, x = 0, y = 0, z = 0, tone = 0, rot) => {
  if (rot) g.rotateX(rot[0] || 0).rotateY(rot[1] || 0).rotateZ(rot[2] || 0);
  g.translate(x, y, z);
  const m = new THREE.Mesh(prepareGeometry(g));
  m.castShadow = m.receiveShadow = true; m.userData.tone = tone;
  return m;
};
const box = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const cyl = (r1, r2, h, seg = 40) => { // Zylinder mit abgerundeten Kanten
  const e = Math.min(0.012, h / 3, Math.max(r1, r2) / 3), p = [new THREE.Vector2(0, -h / 2)];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(0, r2 - e + Math.cos(a) * e), -h / 2 + e + Math.sin(a) * e)); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(0, r1 - e + Math.cos(a) * e), h / 2 - e + Math.sin(a) * e)); }
  p.push(new THREE.Vector2(0, h / 2));
  return new THREE.LatheGeometry(p, seg);
};
const lathe = (pts, seg = 48) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(60).map((p) => (p.x < 0 ? p.setX(0) : p)), seg);
const sph = (r, a = 48, b = 32) => new THREE.SphereGeometry(r, a, b);
const tube = (pts, r, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), 60, r, 14, closed);
const legs = (w, d, h, r, tone = 1) => [-1, 1].flatMap((x) => [-1, 1].map((z) => M(cyl(r, r * 0.75, h), x * w, h / 2, z * d, tone)));

// seat: Sitzfläche (Höhe, Tiefe). hold: Punkt entlang y, an dem eine Hand greift.
export const PROPS = {
  armchair: { name: 'Sessel', group: 'Möbel', color: '#c96f5b', seat: { y: 0.43, z: 0.06 }, make: () => [
    M(box(0.84, 0.2, 0.8, 0.07), 0, 0.23, 0), M(box(0.58, 0.16, 0.66, 0.065), 0, 0.36, 0.06),
    M(box(0.62, 0.66, 0.2, 0.09), 0, 0.68, -0.31, 0, [-0.16]), M(box(0.17, 0.42, 0.76, 0.08), -0.37, 0.42, 0.01), M(box(0.17, 0.42, 0.76, 0.08), 0.37, 0.42, 0.01), ...legs(0.33, 0.3, 0.15, 0.025)] },
  chair: { name: 'Stuhl', group: 'Möbel', color: '#d9a566', seat: { y: 0.455, z: 0.02 }, make: () => [
    M(box(0.44, 0.045, 0.43, 0.022), 0, 0.433, 0), ...legs(0.18, 0.17, 0.42, 0.019, 0),
    M(tube([[-0.18, 0.43, -0.18], [-0.185, 0.7, -0.215], [-0.17, 0.9, -0.25], [0, 0.94, -0.265], [0.17, 0.9, -0.25], [0.185, 0.7, -0.215], [0.18, 0.43, -0.18]], 0.017)),
    M(box(0.34, 0.13, 0.022, 0.01), 0, 0.8, -0.235, 0, [-0.13]), M(box(0.35, 0.05, 0.02, 0.01), 0, 0.62, -0.207, 0, [-0.13])] },
  stool: { name: 'Hocker', group: 'Möbel', color: '#d9a566', seat: { y: 0.46, z: 0 }, make: () => [
    M(cyl(0.19, 0.185, 0.05), 0, 0.435, 0), ...[0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; const c = Math.cos(a), s = Math.sin(a); return M(tube([[c * 0.13, 0.42, s * 0.13], [c * 0.16, 0.2, s * 0.16], [c * 0.185, 0.012, s * 0.185]], 0.015), 0, 0, 0, 1); }), M(new THREE.TorusGeometry(0.163, 0.009, 12, 48), 0, 0.17, 0, 1, [Math.PI / 2])] },
  sofa: { name: 'Sofa', group: 'Möbel', color: '#5f7fa3', seat: { y: 0.43, z: 0.06 }, make: () => [
    M(box(1.96, 0.2, 0.84, 0.07), 0, 0.22, 0), ...[-0.42, 0.42].map((x) => M(box(0.83, 0.17, 0.68, 0.065), x, 0.355, 0.06)), ...[-0.42, 0.42].map((x) => M(box(0.83, 0.5, 0.2, 0.09), x, 0.62, -0.28, 0, [-0.17])),
    M(box(0.18, 0.46, 0.84, 0.085), -0.93, 0.38, 0), M(box(0.18, 0.46, 0.84, 0.085), 0.93, 0.38, 0), ...legs(0.86, 0.32, 0.13, 0.025)] },
  table: { name: 'Tisch', group: 'Möbel', color: '#d9a566', make: () => [M(box(1.3, 0.045, 0.75, 0.022), 0, 0.725, 0), ...legs(0.55, 0.29, 0.71, 0.03, 0)] },
  bed: { name: 'Bett', group: 'Möbel', color: '#8aa39b', seat: { y: 0.5, z: 0.7 }, make: () => [
    M(box(1.46, 0.2, 2.06, 0.06), 0, 0.22, 0, 1), M(box(1.4, 0.2, 2, 0.09), 0, 0.4, 0), M(box(1.5, 0.85, 0.09, 0.045), 0, 0.47, -1.04, 1), ...[-0.34, 0.34].map((x) => M(box(0.6, 0.14, 0.4, 0.068), x, 0.55, -0.75, 0, [0.12])), ...legs(0.64, 0.92, 0.14, 0.03)] },

  ball: { name: 'Ball', group: 'Gegenstände', color: '#e2873f', hold: 0.11, holdOut: 0.11, make: () => [M(sph(0.11), 0, 0.11, 0), ...[[0, 0, 0], [0, Math.PI / 2, 0], [Math.PI / 2, 0, 0]].map((r) => M(new THREE.TorusGeometry(0.1095, 0.0018, 8, 80), 0, 0.11, 0, 1, r))] },
  book: { name: 'Buch', group: 'Gegenstände', color: '#7a5c94', hold: 0.105, make: () => [M(box(0.15, 0.21, 0.006, 0.003), 0, 0.105, 0.0135), M(box(0.15, 0.21, 0.006, 0.003), 0, 0.105, -0.0135), M(box(0.008, 0.21, 0.032, 0.004), -0.073, 0.105, 0), M(box(0.138, 0.198, 0.022, 0.003), 0, 0.105, 0, 1)] },
  cup: { name: 'Tasse', group: 'Gegenstände', color: '#e9e4da', hold: 0.05, make: () => [M(lathe([[0, 0.002], [0.028, 0.002], [0.036, 0.012], [0.04, 0.05], [0.041, 0.094], [0.038, 0.095], [0.036, 0.05], [0.03, 0.012], [0, 0.009]])), M(tube([[0.037, 0.075, 0], [0.062, 0.073, 0], [0.066, 0.048, 0], [0.056, 0.026, 0], [0.036, 0.024, 0]], 0.0052))] },
  bottle: { name: 'Flasche', group: 'Gegenstände', color: '#5c8f78', hold: 0.1, make: () => [M(lathe([[0, 0.002], [0.032, 0.002], [0.037, 0.012], [0.037, 0.1], [0.037, 0.18], [0.026, 0.215], [0.0145, 0.24], [0.0135, 0.285], [0.0155, 0.29], [0.0155, 0.3], [0, 0.302]]))] },
  sword: { name: 'Schwert', group: 'Gegenstände', color: '#b9c0c7', hold: 0.11, make: () => {
    const s = new THREE.Shape(); s.moveTo(-0.022, 0); s.lineTo(-0.017, 0.72); s.quadraticCurveTo(-0.012, 0.79, 0, 0.82); s.quadraticCurveTo(0.012, 0.79, 0.017, 0.72); s.lineTo(0.022, 0); s.closePath();
    return [M(new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.004, bevelSegments: 2, curveSegments: 16 }), 0, 0.21, -0.001), M(box(0.2, 0.024, 0.03, 0.012), 0, 0.205, 0, 1), M(cyl(0.0135, 0.0125, 0.17), 0, 0.115, 0, 1), M(sph(0.022, 24, 18), 0, 0.022, 0, 1)]; } },
  staff: { name: 'Stab', group: 'Gegenstände', color: '#b98a55', hold: 1.05, make: () => [M(cyl(0.015, 0.015, 1.75), 0, 0.875, 0)] },
  umbrella: { name: 'Regenschirm', group: 'Gegenstände', color: '#d6574a', hold: 0.1, make: () => {
    const g = new THREE.SphereGeometry(0.56, 64, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)) / 0.56, k = 1 - 0.07 * r * r * (1 - Math.abs(Math.cos(a * 4))); p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.62 + 0.03 * r * r * (1 - Math.abs(Math.cos(a * 4))), p.getZ(i) * k); }
    g.computeVertexNormals(); const inner = g.clone(); inner.scale(0.985, 0.985, 0.985); const ix = inner.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } inner.computeVertexNormals();
    return [M(g, 0, 0.62, 0), M(inner, 0, 0.62, 0, 1), M(cyl(0.007, 0.007, 0.86), 0, 0.57, 0, 1), M(tube([[0, 0.16, 0], [0, 0.05, 0], [0.012, 0.012, 0], [0.04, 0.008, 0], [0.056, 0.035, 0]], 0.0115), 0, 0, 0, 1)]; } },
  phone: { name: 'Smartphone', group: 'Gegenstände', color: '#4a525c', hold: 0.07, make: () => [M(box(0.072, 0.15, 0.009, 0.0044), 0, 0.075, 0), M(box(0.064, 0.14, 0.002, 0.001), 0, 0.075, 0.0045, 1)] },
  guitar: { name: 'Gitarre', group: 'Gegenstände', color: '#c98645', make: () => {
    const s = new THREE.Shape(), pts = [[0, 0], [0.15, 0.02], [0.19, 0.13], [0.13, 0.24], [0.12, 0.29], [0.145, 0.38], [0.09, 0.465], [0, 0.475]];
    s.setFromPoints(new THREE.SplineCurve([...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y]), pts[0]].map((p) => new THREE.Vector2(...p))).getPoints(120));
    return [M(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3 }), 0, 0.01, -0.035), M(cyl(0.045, 0.045, 0.004), 0, 0.31, 0.044, 1, [Math.PI / 2]), M(box(0.05, 0.62, 0.022, 0.01), 0, 0.68, 0.048, 1), M(box(0.07, 0.15, 0.02, 0.01), 0, 1.04, 0.036, 1, [-0.2]), M(box(0.13, 0.02, 0.012, 0.006), 0, 0.15, 0.047, 1)]; } },
  crate: { name: 'Kiste', group: 'Gegenstände', color: '#c49a63', seat: { y: 0.45, z: 0 }, make: () => [M(box(0.52, 0.42, 0.52, 0.015), 0, 0.225, 0), ...[-1, 1].flatMap((s) => [M(box(0.55, 0.07, 0.55, 0.015), 0, 0.225 + s * 0.19, 0), ...[-1, 1].map((t) => M(box(0.07, 0.42, 0.07, 0.015), s * 0.24, 0.225, t * 0.24))])] },
  plant: { name: 'Topfpflanze', group: 'Gegenstände', color: '#5d9160', make: () => [M(lathe([[0, 0.002], [0.09, 0.004], [0.105, 0.03], [0.135, 0.21], [0.145, 0.225], [0.14, 0.245], [0.125, 0.235], [0.12, 0.21], [0, 0.205]]), 0, 0, 0, 1),
    ...Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, t = 0.25 + (i % 4) * 0.2, h = 0.5 - t * 0.22; const g = sph(0.5, 20, 16); g.scale(0.11, 0.5, 0.02); g.translate(0, 0.25, 0); g.scale(1, h / 0.5 * 1.35, 1); return M(g, 0, 0.2, 0, 0, [t, a]); })] },

  stairs: { name: 'Treppe', group: 'Umgebung', color: '#cfd6d8', seat: { y: 0.36, z: 0.14 }, make: () => [0, 1, 2, 3, 4].map((i) => M(box(1.2, 0.18 * (i + 1), 0.3, 0.012), 0, 0.09 * (i + 1), 0.6 - i * 0.29)) },
  podium: { name: 'Podest', group: 'Umgebung', color: '#cfd6d8', seat: { y: 0.4, z: 0.3 }, make: () => [M(box(1.2, 0.4, 1.2, 0.03), 0, 0.2, 0)] },
  wall: { name: 'Wand', group: 'Umgebung', color: '#e3ddd2', make: () => [M(box(2.4, 2.5, 0.12, 0.012), 0, 1.25, 0)] },
  door: { name: 'Tür', group: 'Umgebung', color: '#b9835a', make: () => [M(box(0.86, 2.02, 0.045, 0.01), 0, 1.02, 0), M(box(0.07, 2.12, 0.12, 0.012), -0.47, 1.06, 0, 1), M(box(0.07, 2.12, 0.12, 0.012), 0.47, 1.06, 0, 1), M(box(1.01, 0.07, 0.12, 0.012), 0, 2.1, 0, 1), M(box(0.6, 0.75, 0.055, 0.02), 0, 1.5, 0), M(box(0.6, 0.7, 0.055, 0.02), 0, 0.56, 0), M(sph(0.028, 24, 18), 0.36, 1.02, 0.055, 1), M(sph(0.028, 24, 18), 0.36, 1.02, -0.055, 1)] },
  tree: { name: 'Baum', group: 'Umgebung', color: '#6f9a5f', make: () => [M(lathe([[0.2, 0], [0.13, 0.12], [0.1, 0.6], [0.09, 1.3], [0.06, 2]]), 0, 0, 0, 1), ...[[0, 2.45, 0, 0.72], [0.52, 2.15, 0.1, 0.48], [-0.5, 2.2, 0.12, 0.5], [0.08, 2.12, 0.5, 0.45], [-0.1, 2.2, -0.5, 0.5], [0.2, 2.95, 0.05, 0.45]].map(([x, y, z, r]) => M(sph(r, 32, 24), x, y, z))] },
  lamp: { name: 'Laterne', group: 'Umgebung', color: '#4d5964', make: () => [M(lathe([[0, 0.002], [0.17, 0.004], [0.16, 0.06], [0.08, 0.14], [0.045, 0.3], [0.035, 1.4], [0.03, 2.5], [0.05, 2.56], [0, 2.57]])), M(sph(0.17, 32, 24), 0, 2.73, 0, 1), M(lathe([[0, 2.93], [0.05, 2.92], [0.15, 2.85], [0.14, 2.84], [0, 2.84]]))] },

  sphere: { name: 'Kugel', group: 'Grundkörper', color: '#e9e4da', make: () => [M(sph(0.25, 64, 48), 0, 0.25, 0)] },
  cube: { name: 'Würfel', group: 'Grundkörper', color: '#e9e4da', seat: { y: 0.45, z: 0 }, make: () => [M(box(0.45, 0.45, 0.45, 0.006), 0, 0.225, 0)] },
  cylinder: { name: 'Zylinder', group: 'Grundkörper', color: '#e9e4da', seat: { y: 0.5, z: 0 }, make: () => [M(cyl(0.2, 0.2, 0.5, 64), 0, 0.25, 0)] },
  cone: { name: 'Kegel', group: 'Grundkörper', color: '#e9e4da', make: () => [M(cyl(0.004, 0.24, 0.55, 64), 0, 0.275, 0)] },
  pyramid: { name: 'Pyramide', group: 'Grundkörper', color: '#e9e4da', make: () => { const g = new THREE.ConeGeometry(0.34, 0.5, 4).toNonIndexed(); g.computeVertexNormals(); return [M(g, 0, 0.25, 0, 0, [0, Math.PI / 4])]; } },
  ring: { name: 'Ring', group: 'Grundkörper', color: '#e9e4da', make: () => [M(new THREE.TorusGeometry(0.2, 0.07, 32, 80), 0, 0.07, 0, 0, [Math.PI / 2])] },
};

export class Prop {
  constructor(item) {
    this.item = item;
    this.group = new THREE.Group();
    this.meshes = PROPS[item.kind].make();
    this.group.add(...this.meshes);
  }
}
