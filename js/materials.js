// Gemeinsame Materialien: Darstellungsstile, Querschnittslinien und Umrisse.
import * as THREE from 'three';

// Für alle Materialien gleiche Werte. px = Bildpunkte pro CSS-Pixel (steigt beim Export).
export const uniforms = {
  uPx: { value: 1 },
  uContour: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
};

const toonRamp = new THREE.DataTexture(new Uint8Array([95, 95, 175, 255]), 4, 1, THREE.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
toonRamp.needsUpdate = true;

// Zeichnet Querschnitts- und Mittellinien in den Fragment-Shader. aLine.x zählt die
// Ringe entlang des Körperteils, aLine.y ist an Vorder-, Rück- und Seitenmitte null.
function withContour(mat) {
  mat.userData.hot = { value: -2 }; // hervorgehobenes Gelenk, -1 = ganzes Objekt
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPx = uniforms.uPx;
    s.uniforms.uContour = uniforms.uContour;
    s.uniforms.uHot = mat.userData.hot;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLine; attribute float aJoint; varying vec2 vLine; flat varying float vJoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLine = aLine; vJoint = aJoint;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vLine; flat varying float vJoint; uniform float uPx, uContour, uHot;
        float refLine(float v, float slope, float w) {
          float d = abs(v) / max(slope, 1e-5);
          return 1.0 - smoothstep(w * uPx - .5, w * uPx + .7, d);
        }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if (abs(vJoint - uHot) < .5) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.72, .05, .03), .32);
        if (uContour > .5 && vLine.x > -50.) {
          float ring = refLine(fract(vLine.x + .5) - .5, fwidth(vLine.x), .55);
          float mid = refLine(vLine.y, fwidth(vLine.y), .55);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.03, .16, .3), max(ring, mid) * .75);
        }`);
  };
  mat.customProgramCacheKey = () => 'contour';
  return mat;
}

export const STYLES = {
  shade: 'Plastisch',
  toon: 'Zwei Töne',
  line: 'Linie',
  silhouette: 'Silhouette',
};

export function surfaceMaterial(style, color) {
  if (style === 'toon') return withContour(new THREE.MeshToonMaterial({ color, gradientMap: toonRamp }));
  if (style === 'line') return withContour(new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  if (style === 'silhouette') return withContour(new THREE.MeshBasicMaterial({ color: 0x23262b }));
  return withContour(new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0 }));
}

// Umriss durch eine nach außen geschobene Rückseite, Breite in Bildpunkten.
export function outlineMaterial(color, width) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uPx: uniforms.uPx, uRes: uniforms.uRes, uColor: { value: new THREE.Color(color) }, uW: { value: width } },
    vertexShader: `attribute vec3 aSmooth; uniform float uPx, uW; uniform vec2 uRes;
      void main() {
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec3 n = normalize(normalMatrix * aSmooth);
        vec2 d = (projectionMatrix * vec4(n, 0.)).xy;
        d = d / max(length(d), 1e-5);
        p.xy += d * uW * uPx * 2. / uRes * p.w;
        gl_Position = p;
      }`,
    fragmentShader: `uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.); 
      #include <colorspace_fragment>
    }`,
  });
}

// Ergänzt Attribute, die die Shader oben erwarten.
export function prepareGeometry(g) {
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  if (!g.attributes.aLine) g.setAttribute('aLine', new THREE.BufferAttribute(new Float32Array(n * 2).fill(-99), 2));
  if (!g.attributes.aJoint) g.setAttribute('aJoint', new THREE.BufferAttribute(new Float32Array(n).fill(-1), 1));
  if (!g.attributes.aSmooth) {
    const sum = new Map(), key = (i) => `${Math.round(pos.getX(i) * 5e3)},${Math.round(pos.getY(i) * 5e3)},${Math.round(pos.getZ(i) * 5e3)}`;
    for (let i = 0; i < n; i++) {
      const k = key(i), v = sum.get(k) || sum.set(k, [0, 0, 0]).get(k);
      v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i);
    }
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = sum.get(key(i)), l = Math.hypot(...v) || 1;
      a.set([v[0] / l, v[1] / l, v[2] / l], i * 3);
    }
    g.setAttribute('aSmooth', new THREE.BufferAttribute(a, 3));
  }
  return g;
}

// Raster auf dem Boden, Feldgröße 0,5 m, jede zweite Linie kräftiger.
export function gridMaterial(side, fade) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side,
    uniforms: { uPx: uniforms.uPx, uColor: { value: new THREE.Color() }, uFade: { value: fade }, uAlpha: { value: 0.5 } },
    vertexShader: `varying vec3 vW, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = abs(normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW, vN; uniform float uPx, uFade, uAlpha; uniform vec3 uColor;
      float lines(vec2 p, float w) { vec2 f = fwidth(p); vec2 d = abs(fract(p + .5) - .5) / max(f, 1e-6); vec2 l = (1. - smoothstep(w * uPx - .5, w * uPx + .5, d)) * (1. - smoothstep(.15, .5, f)); return max(l.x, l.y); }
      void main() {
        if (vN.y < .5 || vW.y > .5) discard;
        vec2 p = vW.xz;
        float a = max(lines(p * 2., .5) * .45, lines(p, .7));
        a *= uAlpha * (uFade > 0. ? 1. - smoothstep(uFade * .35, uFade, length(vW.xz)) : 1.);
        if (a < .004) discard;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }`,
  });
}
