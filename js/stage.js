// Der Raum: Renderer, Kamera, Licht, Boden, Wände.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { gridMaterial, uniforms } from './materials.js';
import { Lens } from './lens.js';

const D = Math.PI / 180;
export const FORMATS = {
  free: { name: 'Frei', ratio: 0 }, a4p: { name: 'A4 hoch', ratio: 210 / 297 }, a4l: { name: 'A4 quer', ratio: 297 / 210 },
  square: { name: 'Quadrat', ratio: 1 }, p34: { name: '3:4', ratio: 3 / 4 }, w169: { name: '16:9', ratio: 16 / 9 }, s916: { name: '9:16', ratio: 9 / 16 },
};
const ROOM = { w: 6, h: 3, d: 6 };

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.world = new THREE.Group(); // alles, was gezeichnet und exportiert wird
    this.scene.add(this.world);
    this.camera = new THREE.PerspectiveCamera(27, 1, 0.1, 100);
    this.camera.position.set(2.1, 1.75, 5.4);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, zoomSpeed: 0.8, minDistance: 0.3, maxPolarAngle: Math.PI * 0.97 });
    this.controls.target.set(0, 0.9, 0);
    this.controls.addEventListener('change', () => this.invalidate());
    this.insets = { l: 0, r: 0, t: 0, b: 0 };
    this.frame = { x: 0, y: 0, w: 1, h: 1 };
    this.onRender = [];
    this.lens = new Lens(this.renderer);

    this.key = new THREE.DirectionalLight(0xffffff, 3);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.012;
    Object.assign(this.key.shadow.camera, { left: -3.6, right: 3.6, top: 3.6, bottom: -3.6, near: 1, far: 24 });
    this.fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    this.world.add(this.key, this.key.target, this.fill);

    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x0c2c3f, opacity: 0.34 }));
    this.floor.receiveShadow = true;
    this.floorGrid = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), gridMaterial(THREE.DoubleSide, 9));
    this.floorGrid.position.y = 0.0015;
    const room = new THREE.BoxGeometry(ROOM.w, ROOM.h, ROOM.d).translate(0, ROOM.h / 2, 0);
    this.wall = new THREE.MeshLambertMaterial({ side: THREE.BackSide });
    const open = new THREE.MeshBasicMaterial({ visible: false }); // keine Decke
    this.room = new THREE.Mesh(room, [this.wall, this.wall, open, this.wall, this.wall, this.wall]);
    this.room.receiveShadow = true;
    this.roomGrid = new THREE.Mesh(room, gridMaterial(THREE.BackSide, 0));
    this.roomGrid.scale.setScalar(0.9985); this.roomGrid.position.y = 0.0015;
    this.world.add(this.floor, this.floorGrid, this.room, this.roomGrid);
  }

  invalidate() { this.dirty = true; }

  apply(s) {
    this.settings = s;
    const { light } = s, flat = s.style === 'line' || s.style === 'silhouette';
    const az = light.az * D, el = light.el * D, dist = 9;
    this.key.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + 0.8, Math.cos(az) * Math.cos(el) * dist);
    this.key.target.position.set(0, 0.8, 0);
    const warm = light.warm / 100;
    this.key.color.setRGB(1, 1 - Math.max(0, warm) * 0.22 + Math.min(0, warm) * 0.12, 1 - Math.max(0, warm) * 0.5).multiplyScalar(1);
    if (warm < 0) this.key.color.setRGB(1 + warm * 0.38, 1 + warm * 0.14, 1);
    this.key.intensity = (light.int / 100) * 3.4;
    this.fill.intensity = (light.fill / 100) * 3;
    this.key.castShadow = s.shadow && !flat;
    this.key.shadow.radius = 0.6 + (light.soft / 100) * 9;
    const bg = new THREE.Color(s.bg), hsl = bg.getHSL({}), dark = hsl.l < 0.32;
    this.fill.groundColor.copy(bg).lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(0.75);
    const isRoom = s.env === 'room';
    this.bg = bg;
    this.floor.visible = !isRoom && s.shadow && !flat;
    this.room.visible = isRoom;
    // Wände sollen im Mittel die gewählte Farbe zeigen, unabhängig von der Lichtstärke
    this.wall.color.copy(bg);
    this.wall.emissive.copy(bg).multiplyScalar(0.42);
    this.wall.color.multiplyScalar(0.62);
    this.floorGrid.visible = s.grid && !isRoom; this.roomGrid.visible = s.grid && isRoom;
    for (const m of [this.floorGrid.material, this.roomGrid.material]) {
      m.uniforms.uColor.value.set(dark ? 0xffffff : 0x0d4a6b);
      m.uniforms.uAlpha.value = dark ? 0.28 : 0.36;
    }
    uniforms.uContour.value = s.contour ? 1 : 0;
    this.invalidate();
  }

  /** Verteilt den Platz: Bildausschnitt liegt mittig im freien Bereich zwischen den Bedienfeldern. */
  layout(ratio) {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight, i = this.insets;
    if (!W || !H) return;
    const fw = Math.max(120, W - i.l - i.r), fh = Math.max(120, H - i.t - i.b);
    let w = fw, h = fh;
    if (ratio) { w = Math.min(fw - 24, (fh - 24) * ratio); h = w / ratio; }
    this.frame = { x: i.l + (fw - w) / 2, y: i.t + (fh - h) / 2, w, h };
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.setSize(W, H, false);
    this.setView();
    this.invalidate();
  }

  setView() {
    const { x, y, w, h } = this.frame, c = this.camera;
    c.setViewOffset(w, h, -x, -y, this.canvas.clientWidth, this.canvas.clientHeight);
    c.aspect = w / h;
    c.updateProjectionMatrix();
  }

  /** Brennweite in mm (Kleinbild). Der Abstand wird angepasst, damit das Motiv gleich groß bleibt. */
  setFocal(mm, keepSize = true, curved = this.lens.curved) {
    this.lens.set(mm, curved);
    const c = this.camera, old = Math.tan((c.fov * D) / 2);
    c.fov = (2 * Math.atan(12 / mm)) / D;
    if (keepSize) {
      const off = c.position.clone().sub(this.controls.target);
      c.position.copy(this.controls.target).add(off.multiplyScalar(old / Math.tan((c.fov * D) / 2)));
    }
    c.updateProjectionMatrix();
    this.invalidate();
  }

  clip() {
    const d = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = Math.max(0.02, d > 12 ? d - 12 : d * 0.02);
    this.camera.far = d + 45;
    this.camera.updateProjectionMatrix();
  }

  /** Blickrichtung: Winkel um die Figur und Höhe in Grad. */
  look(az, el) {
    const t = this.controls.target, d = this.camera.position.distanceTo(t), a = az * D, e = el * D;
    this.camera.position.set(t.x + Math.sin(a) * Math.cos(e) * d, t.y + Math.sin(e) * d, t.z + Math.cos(a) * Math.cos(e) * d);
    this.controls.update();
    this.invalidate();
  }

  /** Rückt einen Bereich formatfüllend ins Bild. */
  fit(box) {
    if (box.isEmpty()) return;
    const mid = box.getCenter(new THREE.Vector3()), dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), v = new THREE.Vector3();
    const ty = 12 * 0.88, tx = ty * this.camera.aspect, corners = [];
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid);
      corners.push([v.dot(right), v.dot(up), v.dot(dir)]);
    }
    const front = Math.max(...corners.map((c) => c[2])), fits = (d) => corners.every(([x, y, z]) => { const p = this.lens.project(x, y, z - d); return p && Math.abs(p[0]) <= tx && Math.abs(p[1]) <= ty; });
    let near = front + 0.02, dist = near + 0.2;
    while (!fits(dist) && dist < 1e4) dist *= 1.5;
    for (let i = 0; i < 24; i++) { const m = (near + dist) / 2; if (fits(m)) dist = m; else near = m; }
    dist = Math.max(0.3, dist);
    this.controls.target.copy(mid);
    this.camera.position.copy(mid).addScaledVector(dir, dist);
    this.controls.update();
    this.invalidate();
  }

  cameraState() { return { pos: this.camera.position.toArray().map((v) => +v.toFixed(4)), target: this.controls.target.toArray().map((v) => +v.toFixed(4)) }; }
  setCamera(c) { this.camera.position.fromArray(c.pos); this.controls.target.fromArray(c.target); this.controls.update(); this.invalidate(); }

  tick() {
    this.controls.update();
    if (!this.dirty) return;
    this.dirty = false;
    this.clip();
    this.renderer.getDrawingBufferSize(uniforms.uRes.value);
    uniforms.uPx.value = this.renderer.getPixelRatio();
    this.scene.background = this.bg;
    this.draw(this.canvas.clientWidth, this.canvas.clientHeight, this.frame);
    for (const f of this.onRender) f();
  }

  /** Zeichnet die Szene, bei kurzen Brennweiten mit gewölbtem Bildfeld. */
  draw(w, h, frame) {
    if (this.lens.k === 1) this.renderer.render(this.scene, this.camera); else this.lens.render(this.scene, this.camera, w, h, frame);
  }

  /** Bildpunkt (CSS-Pixel auf der Zeichenfläche) eines Orts im Raum, null hinter der Kamera. */
  toScreen(p) {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse), q = this.lens.project(v.x, v.y, v.z), { x, y, w, h } = this.frame;
    return q && [x + w / 2 + (q[0] * h) / 24, y + h / 2 - (q[1] * h) / 24];
  }
  /** Sehstrahl durch einen Bildpunkt. */
  rayAt(px, py, ray) {
    const { x, y, w, h } = this.frame, c = this.camera, d = this.lens.unproject(((px - x - w / 2) * 24) / h, ((y + h / 2 - py) * 24) / h);
    c.updateMatrixWorld();
    ray.origin.setFromMatrixPosition(c.matrixWorld);
    ray.direction.set(...d).transformDirection(c.matrixWorld);
    return ray;
  }

  /** Rendert den Bildausschnitt in beliebiger Größe und gibt ihn als 2D-Canvas zurück. */
  capture(w, h, { transparent = false, grid = true, hide = [] } = {}) {
    const r = this.renderer, c = this.camera, pr = r.getPixelRatio();
    const vis = [this.floorGrid, this.roomGrid, this.room, ...hide].map((o) => [o, o.visible]);
    if (!grid) this.floorGrid.visible = this.roomGrid.visible = false;
    if (transparent) this.floorGrid.visible = this.roomGrid.visible = this.room.visible = false;
    hide.forEach((o) => (o.visible = false));
    const out = document.createElement('canvas');
    try {
      r.setPixelRatio(1); r.setSize(w, h, false);
      c.clearViewOffset(); c.aspect = w / h; this.clip();
      r.getDrawingBufferSize(uniforms.uRes.value);
      uniforms.uPx.value = Math.max(1, h / this.frame.h);
      this.scene.background = transparent ? null : this.bg;
      r.setClearColor(0, 0);
      this.draw(w, h, { x: 0, y: 0, w, h });
      out.width = w; out.height = h;
      out.getContext('2d').drawImage(this.canvas, 0, 0, w, h);
    } finally {
      vis.forEach(([o, v]) => (o.visible = v));
      r.setPixelRatio(pr); r.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
      this.setView(); this.invalidate(); this.tick();
    }
    return out;
  }
}
