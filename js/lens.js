// Objektiv: rechnet zwischen Blickrichtung und Bildpunkt um und zeichnet gewölbte Bilder.
// Der Abstand zur Bildmitte ist r = f · tan(kθ) / k. k = 1 ist die gewohnte Perspektive mit geraden
// Linien, k = 0 ein Fischauge (r = f · θ). Alle Längen in mm, das Bild ist 24 mm hoch.
import * as THREE from 'three';
import { uniforms } from './materials.js';

const FLAT = 20, ROUND = 10; // ab hier beginnt die Wölbung, ab hier ist sie voll
// Blickrichtungen der sechs Teilbilder: [vorwärts, rechts, oben]
const FACES = [
  [[0, 0, -1], [1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [-1, 0, 0], [0, 1, 0]],
].map((f) => f.map((v) => new THREE.Vector3(...v)));

export class Lens {
  constructor(renderer) { this.renderer = renderer; this.set(50, true); }

  set(f, curved) {
    this.f = f; this.curved = curved;
    this.k = curved ? Math.min(1, Math.max(0, (f - ROUND) / (FLAT - ROUND))) : 1;
  }
  radius(a) { return this.k < 1e-3 ? this.f * a : (this.f * Math.tan(this.k * a)) / this.k; }
  angle(r) { return this.k < 1e-3 ? r / this.f : Math.atan((r * this.k) / this.f) / this.k; }

  /** Kameraraum (Blick entlang -z) → Bildpunkt in mm ab Bildmitte. */
  project(x, y, z) {
    const s = Math.hypot(x, y), a = Math.atan2(s, -z);
    if (a * this.k > Math.PI / 2 - 0.02 || a > Math.PI - 0.02) return null;
    const m = s < 1e-9 ? 0 : this.radius(a) / s;
    return [x * m, y * m];
  }
  unproject(x, y) {
    const r = Math.hypot(x, y), a = Math.min(Math.PI, this.angle(r)), m = r < 1e-9 ? 0 : Math.sin(a) / r;
    return [x * m, y * m, -Math.cos(a)];
  }

  setup() {
    this.cam = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uMap: { value: null }, uFace: { value: new THREE.Matrix3() }, uHalf: { value: new THREE.Vector2() }, uMid: { value: new THREE.Vector2() }, uF: { value: 1 }, uK: { value: 0 }, uTan: { value: 1 } },
      vertexShader: 'varying vec2 vP; uniform vec2 uHalf, uMid; void main() { vP = position.xy * uHalf - uMid; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vP; uniform sampler2D uMap; uniform mat3 uFace; uniform float uF, uK, uTan;
        void main() {
          float r = length(vP), a = min(uK < 1e-3 ? r / uF : atan(r * uK / uF) / uK, 3.14159);
          vec3 d = uFace * vec3(r > 1e-6 ? vP / r * sin(a) : vec2(0.), -cos(a));
          vec3 m = abs(d); // d: vorwärts, rechts, oben; jeder Bildpunkt gehört zu genau einem Teilbild
          if (d.x <= 0. || d.x < max(m.y, m.z) - 1e-6) discard;
          gl_FragColor = texture2D(uMap, d.yz / d.x / uTan * .5 + .5);
        }`,
    }));
    this.quad.frustumCulled = false;
    this.flatCam = new THREE.Camera();
  }

  target(n) {
    if (this.rt?.width === n) return this.rt;
    this.rt?.dispose();
    this.rt = new THREE.WebGLRenderTarget(n, n, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.renderer.initRenderTarget(this.rt); // Speicher anlegen, bevor die Kennung unten das Farbformat verändert
    this.rt.isXRRenderTarget = true; // Farben wie auf der Zeichenfläche ausgeben, sonst wirken Schatten und Raster anders
    return this.rt;
  }

  /** Zeichnet bis zu sechs Teilbilder rund um die Kamera und setzt sie gewölbt zusammen. */
  render(scene, camera, w, h, frame) {
    if (!this.quad) this.setup();
    const r = this.renderer, u = this.quad.material.uniforms, mm = 24 / frame.h, px = r.getPixelRatio() * frame.h / 24;
    const mid = [((frame.x + frame.w / 2) - w / 2) * mm, (h / 2 - (frame.y + frame.h / 2)) * mm];
    u.uHalf.value.set((w * mm) / 2, (h * mm) / 2); u.uMid.value.set(...mid); u.uF.value = this.f; u.uK.value = this.k;
    const far = this.angle(Math.hypot((w * mm) / 2 + Math.abs(mid[0]), (h * mm) / 2 + Math.abs(mid[1])));
    // Auflösung so, dass die Bildmitte scharf bleibt (Bildpunkte je Bogenmaß)
    const dense = this.f * px, n = Math.min(3072, r.capabilities.maxTextureSize, Math.max(256, Math.ceil((dense * 2 * 1.15) / 64) * 64));
    const rt = this.target(n), tan = 1 + 4 / n, c = this.cam, auto = r.autoClear, shadows = r.shadowMap.autoUpdate, res = uniforms.uRes.value.clone(), upx = uniforms.uPx.value;
    camera.updateMatrixWorld();
    c.position.setFromMatrixPosition(camera.matrixWorld); c.near = camera.near * 0.6; c.far = camera.far; c.fov = (2 * Math.atan(tan) * 180) / Math.PI; c.updateProjectionMatrix();
    const turn = new THREE.Matrix4(), rot = camera.getWorldQuaternion(new THREE.Quaternion());
    uniforms.uRes.value.set(n, n); uniforms.uPx.value = (upx * n) / 2 / dense; u.uMap.value = rt.texture; u.uTan.value = tan;
    try {
      r.setRenderTarget(null); r.clear();
      FACES.forEach(([f, right, up], i) => {
        if ((i && far < Math.PI / 4) || (i === 5 && far < 2.18)) return;
        turn.makeBasis(right, up, f.clone().negate());
        c.quaternion.copy(rot).multiply(new THREE.Quaternion().setFromRotationMatrix(turn));
        r.autoClear = true; r.setRenderTarget(rt); r.render(scene, c);
        r.shadowMap.autoUpdate = false; // Schatten sind für alle Teilbilder gleich
        u.uFace.value.set(f.x, f.y, f.z, right.x, right.y, right.z, up.x, up.y, up.z);
        r.autoClear = false; r.setRenderTarget(null); r.render(this.quad, this.flatCam);
      });
    } finally {
      r.setRenderTarget(null); r.autoClear = auto; r.shadowMap.autoUpdate = shadows;
      uniforms.uRes.value.copy(res); uniforms.uPx.value = upx;
    }
  }
}
