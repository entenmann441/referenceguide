// Zustand der Szene, Verlauf und Abgleich zwischen Daten und 3D-Objekten.
import * as THREE from 'three';
import { Figure, DEFAULT_PARAMS } from './figure.js';
import { Prop, PROPS } from './props.js';
import { surfaceMaterial, outlineMaterial, uniforms } from './materials.js';
import { applyPreset } from './poses.js';
import { reach, holdRotation, worldPos } from './ik.js';

const D = Math.PI / 180, STORE = 'gliederpuppe.v1', POSES = 'gliederpuppe.posen';
const clone = (o) => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 9);

export const DEFAULT_SCENE = {
  bg: '#a3cfe3', env: 'room', grid: true, style: 'shade', contour: false, shadow: true,
  light: { az: -38, el: 48, int: 80, fill: 38, warm: 12, soft: 35 },
};
export const DEFAULT_VIEW = { format: 'free', focal: 50, curved: true, guide: 'none' };
const line = outlineMaterial(0x23262b, 1.4), accent = outlineMaterial(0xd6402b, 2.2);

export class App extends EventTarget {
  constructor(stage) {
    super();
    this.stage = stage;
    this.nodes = new Map();
    this.doc = { items: [], scene: clone(DEFAULT_SCENE), view: { ...DEFAULT_VIEW } };
    this.sel = { id: null, joint: null };
    this.tool = 'pose';
    this.limits = true; this.pinFeet = true;
    this.past = []; this.future = [];
    try { this.ownPoses = JSON.parse(localStorage.getItem(POSES)) || []; } catch { this.ownPoses = []; }
  }

  emit(type) { this.dispatchEvent(new Event(type)); }
  get node() { return this.nodes.get(this.sel.id); }
  get item() { return this.node?.item; }
  get figures() { return this.doc.items.filter((i) => i.type === 'figure'); }

  // ---- Auswahl und Werkzeug
  select(id, joint = null) {
    if (this.sel.id === id && this.sel.joint === joint) return;
    this.sel = { id, joint };
    if (this.tool === 'scale' && this.item?.type === 'figure') this.tool = 'pose';
    this.dressAll(); this.emit('select');
  }
  setTool(t) { this.tool = t; this.dressAll(); this.emit('tool'); }

  // ---- Elemente
  freeSpot() {
    const taken = this.doc.items.filter((i) => !i.attach).map((i) => i.pos);
    for (const z of [0, 0.9, -1]) for (const x of [0, 0.95, -0.95, 1.9, -1.9]) if (taken.every((p) => Math.hypot(p[0] - x, p[2] - z) > 0.8)) return [x, 0, z];
    return [0, 0, 1.6];
  }
  uniqueName(base) {
    const names = new Set(this.doc.items.map((i) => i.name));
    if (!names.has(base)) return base;
    let n = 2; while (names.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }
  addFigure(params = {}, name = 'Figur', pose = 'neutral', at) {
    const item = { id: uid(), type: 'figure', name: this.uniqueName(name), color: '#efe7da', visible: true, pos: at || this.freeSpot(), rot: [0, 0, 0], params: { ...DEFAULT_PARAMS, ...params }, pose: {} };
    this.doc.items.push(item);
    this.sync();
    applyPreset(this.nodes.get(item.id), pose);
    this.sel = { id: item.id, joint: null };
    this.done();
    return item;
  }
  addProp(kind, at) {
    const p = PROPS[kind];
    const item = { id: uid(), type: 'prop', kind, name: this.uniqueName(p.name), color: p.color, visible: true, pos: at || this.freeSpot(), rot: [0, 0, 0], scale: [1, 1, 1], attach: null };
    this.doc.items.push(item);
    this.sel = { id: item.id, joint: null };
    this.sync(); this.done();
    return item;
  }
  remove(id = this.sel.id) {
    if (!this.nodes.has(id)) return;
    this.doc.items = this.doc.items.filter((i) => i.id !== id);
    for (const i of this.doc.items) if (i.attach?.fig === id) this.detach(i);
    if (this.sel.id === id) this.sel = { id: null, joint: null };
    this.sync(); this.done();
  }
  duplicate(id = this.sel.id) {
    const src = this.nodes.get(id)?.item;
    if (!src) return;
    const c = clone(src);
    c.id = uid(); c.name = this.uniqueName(src.name.replace(/ \d+$/, '')); c.attach = null;
    c.pos = [src.pos[0] + 0.7, src.pos[1], src.pos[2] + 0.2];
    this.doc.items.push(c);
    this.sel = { id: c.id, joint: null };
    this.sync(); this.done();
  }

  // ---- Festhalten und Hinsetzen
  attach(item, fig, side) {
    const f = this.nodes.get(fig), p = PROPS[item.kind], s = side === 'L' ? 1 : -1, k = f.scale * f.M.hand;
    const h = new THREE.Vector3(-s * (0.03 * k + (p.holdOut || 0) * item.scale[0]), -0.088 * k, -p.hold * item.scale[1]);
    item.attach = { fig, side, p: h.toArray(), q: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] };
    this.syncAttached(); this.done();
  }
  detach(item) {
    const g = this.nodes.get(item.id)?.group;
    item.attach = null;
    if (g) this.readTransform(this.nodes.get(item.id));
  }
  /** Übernimmt die Lage des 3D-Objekts in die Daten, bei gehaltenen Objekten relativ zur Hand. */
  readTransform(node) {
    const { item, group: g } = node, r = (v, n = 1e4) => Math.round(v * n) / n;
    if (item.type === 'prop') item.scale = g.scale.toArray().map((v) => r(Math.min(6, Math.max(0.1, v))));
    if (item.attach) {
      const w = this.nodes.get(item.attach.fig).joints[`wrist_${item.attach.side}`], q = w.getWorldQuaternion(new THREE.Quaternion()).invert();
      item.attach.p = g.position.clone().sub(w.getWorldPosition(new THREE.Vector3())).applyQuaternion(q).toArray();
      item.attach.q = q.multiply(g.quaternion).toArray();
      return;
    }
    item.pos = g.position.toArray().map((v) => r(v));
    item.rot = [g.rotation.x, g.rotation.y, g.rotation.z].map((v) => r(v / D, 10));
  }
  syncAttached() {
    const q = new THREE.Quaternion();
    for (const { item, group } of this.nodes.values()) {
      if (!item.attach) continue;
      const f = this.nodes.get(item.attach.fig);
      if (!f) { item.attach = null; continue; }
      const w = f.joints[`wrist_${item.attach.side}`];
      w.updateWorldMatrix(true, false); w.getWorldQuaternion(q);
      group.position.fromArray(item.attach.p).applyQuaternion(q).add(w.getWorldPosition(new THREE.Vector3()));
      group.quaternion.fromArray(item.attach.q).premultiply(q);
    }
    this.stage.invalidate();
  }
  sitOn(fig, prop) {
    const { seat } = PROPS[prop.item.kind], g = prop.group, it = fig.item;
    if (!((it.pose.hip_L?.[0] ?? 0) < -65 && (it.pose.knee_L?.[0] ?? 0) > 50)) applyPreset(fig, 'sit');
    g.updateMatrixWorld(true);
    const p = g.localToWorld(new THREE.Vector3(0, seat.y, seat.z - 0.06 / g.scale.z));
    it.rot = [0, new THREE.Euler().setFromQuaternion(g.quaternion, 'YXZ').y / D, 0]; it.pos = [p.x, 0, p.z];
    it.pose.root = [0, 0, 0];
    this.place(fig); fig.applyPose();
    const { torso } = fig, a = torso.geometry.attributes.position, v = new THREE.Vector3();
    let min = Infinity;
    for (let i = 0; i < a.count; i++) min = Math.min(min, v.fromBufferAttribute(a, i).applyMatrix4(torso.matrixWorld).y);
    it.pose.root[1] = (p.y - 0.015 - min) / fig.scale;
    fig.applyPose();
    for (const s of ['L', 'R']) { // Füße auf den Boden, sofern nicht überschlagen
      const id = `ankle_${s}`, t = worldPos(fig, id), y = fig.M.ankleH * fig.scale;
      if (t.y > y + 0.16) continue;
      t.y = y; reach(fig, id, t); holdRotation(fig, id, fig.group.quaternion);
    }
    fig.update(); this.syncAttached(); this.done();
  }

  // ---- Abgleich
  place({ item, group }) {
    if (!item.attach) { group.position.fromArray(item.pos); group.rotation.set(...item.rot.map((v) => v * D)); }
    if (item.scale) group.scale.fromArray(item.scale);
    group.visible = item.visible;
    group.updateMatrixWorld(true);
  }
  sync() {
    const ids = new Set(this.doc.items.map((i) => i.id));
    for (const [id, n] of this.nodes) if (!ids.has(id)) {
      n.group.removeFromParent(); n.meshes.forEach((m) => m.geometry.dispose()); this.nodes.delete(id);
    }
    for (const item of this.doc.items) {
      let n = this.nodes.get(item.id);
      if (!n) {
        n = item.type === 'figure' ? new Figure(item) : new Prop(item);
        n.key = JSON.stringify(item.params);
        this.nodes.set(item.id, n); this.stage.world.add(n.group);
        n.group.userData.id = item.id;
      } else {
        n.item = item;
        if (item.type === 'figure') { const k = JSON.stringify(item.params); if (k !== n.key) { n.key = k; n.rebuild(); } else n.applyPose(); }
      }
      this.place(n);
      if (item.type === 'figure') n.group.updateMatrixWorld(true);
    }
    this.syncAttached();
    this.stage.apply(this.doc.scene);
    this.dressAll();
  }
  /** Körperdaten geändert: Figur neu formen, Bodenkontakt behalten. */
  reshape(node) {
    const pelvisLow = node.item.pose.root?.[1] ?? 0;
    node.key = JSON.stringify(node.item.params);
    node.rebuild();
    if (Math.abs(pelvisLow) < 2) node.ground(node.lift || 0);
    this.dress(node); this.syncAttached();
  }
  dressAll() { for (const n of this.nodes.values()) this.dress(n); this.stage.invalidate(); }
  dress(n) {
    const { style } = this.doc.scene, { item } = n, key = `${style}|${item.color}`;
    if (n.matKey !== key) {
      n.matKey = key; n.mats?.forEach((m) => m.dispose());
      n.mats = [surfaceMaterial(style, item.color), surfaceMaterial(style, `#${new THREE.Color(item.color).multiplyScalar(0.55).getHexString()}`)];
    }
    const chosen = this.sel.id === item.id && !(item.type === 'figure' && this.tool === 'pose');
    const hull = this.clean ? (style === 'line' ? line : null) : chosen ? accent : style === 'line' ? line : null;
    for (const m of n.meshes) {
      m.material = n.mats[m.userData.tone || 0];
      if (hull && !m.userData.hull) {
        const h = new THREE.Mesh(m.geometry); h.raycast = () => {}; m.add(h); m.userData.hull = h;
      }
      if (m.userData.hull) { m.userData.hull.visible = !!hull; if (hull) m.userData.hull.material = hull; }
    }
  }
  setHot(node, joint = -1) {
    for (const n of this.nodes.values()) for (const m of n.mats) m.userData.hot.value = n === node ? joint : -2;
    this.stage.invalidate();
  }

  // ---- Verlauf und Speicherung
  snapshot() { return JSON.stringify({ items: this.doc.items, scene: this.doc.scene }); }
  /** Schließt eine Änderung ab: Verlauf ergänzen, speichern, Oberfläche auffrischen. */
  done() {
    const s = this.snapshot();
    if (s !== this.current) {
      if (this.current) { this.past.push(this.current); if (this.past.length > 80) this.past.shift(); }
      this.current = s; this.future = [];
    }
    this.save(); this.dressAll(); this.emit('change');
  }
  restore(s) {
    this.current = s;
    Object.assign(this.doc, JSON.parse(s));
    if (!this.doc.items.some((i) => i.id === this.sel.id)) this.sel = { id: null, joint: null };
    this.sync(); this.save(); this.emit('change');
  }
  undo() { if (this.past.length) { this.future.push(this.current); this.restore(this.past.pop()); } }
  redo() { if (this.future.length) { this.past.push(this.current); this.restore(this.future.pop()); } }

  serialize() { return { app: 'gliederpuppe', version: 1, ...clone(this.doc), camera: this.stage.cameraState() }; }
  save() {
    clearTimeout(this.saver);
    this.saver = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(this.serialize())); } catch { /* Speicher gesperrt */ } }, 300);
  }
  static stored() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
  /** Prüft und lädt eine gespeicherte Szene. */
  load(d) {
    if (d?.app !== 'gliederpuppe' || !Array.isArray(d.items)) throw new Error('Keine Szenendatei');
    const nums = (a, n, def) => (Array.isArray(a) && a.length === n && a.every(Number.isFinite) ? a : def);
    const color = (c, def) => (/^#[0-9a-f]{6}$/i.test(c) ? c : def);
    const items = d.items.filter((i) => i && (i.type === 'figure' || (i.type === 'prop' && Object.hasOwn(PROPS, i.kind)))).map((i) => {
      const base = { id: String(i.id), type: i.type, name: String(i.name).slice(0, 60), visible: i.visible !== false, pos: nums(i.pos, 3, [0, 0, 0]), rot: nums(i.rot, 3, [0, 0, 0]) };
      if (i.type === 'prop') {
        const a = i.attach;
        return { ...base, kind: i.kind, color: color(i.color, PROPS[i.kind].color), scale: nums(i.scale, 3, [1, 1, 1]), attach: a && nums(a.p, 3) && nums(a.q, 4) && (a.side === 'L' || a.side === 'R') ? a : null };
      }
      const params = { ...DEFAULT_PARAMS };
      for (const k in params) if (Number.isFinite(i.params?.[k])) params[k] = i.params[k];
      const pose = {};
      for (const [k, v] of Object.entries(i.pose || {})) if (nums(v, 3)) pose[k] = v;
      return { ...base, color: color(i.color, '#efe7da'), params, pose };
    });
    const sc = d.scene || {};
    this.doc = {
      items,
      scene: { ...clone(DEFAULT_SCENE), ...sc, bg: color(sc.bg, DEFAULT_SCENE.bg), light: { ...DEFAULT_SCENE.light, ...sc.light } },
      view: { ...DEFAULT_VIEW, ...d.view },
    };
    this.sel = { id: null, joint: null };
    this.sync();
    this.stage.setFocal(this.doc.view.focal, false, this.doc.view.curved);
    if (nums(d.camera?.pos, 3) && nums(d.camera?.target, 3)) this.stage.setCamera(d.camera);
    this.emit('view');
  }
  storePoses() { try { localStorage.setItem(POSES, JSON.stringify(this.ownPoses)); } catch { /* Speicher gesperrt */ } }

  /** Bild ohne Auswahlmarkierungen. */
  capture(w, h, opt) {
    this.clean = true; this.setHot(null); this.dressAll();
    try { return this.stage.capture(w, h, { ...opt, hide: this.helpers || [] }); } finally { this.clean = false; this.dressAll(); }
  }
  bounds(node) {
    const b = new THREE.Box3();
    for (const n of node ? [node] : this.nodes.values()) if (n.item.visible) b.expandByObject(n.group);
    return b;
  }
}
export { uniforms };
