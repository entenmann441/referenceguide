// Direktes Arbeiten im Raum: Anklicken, Ziehen, Griffe, Gelenkpunkte.
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { Figure, JOINTS, allJoints, baseOf, sideOf, jointLabel, CENTER, PAIRED, FINGER_JOINTS } from './figure.js';
import { reach, aim, bend, holdRotation, worldPos } from './ik.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

// Der Kopfpunkt sitzt auf dem Scheitel, damit das Gesicht frei bleibt.
const dotPos = (n, id) => (id === 'head' ? n.joints.head.localToWorld(new THREE.Vector3(0, 0.215 * n.M.hs, 0)) : worldPos(n, id));
const NO_DOT = ['clav'];

export class Interaction {
  constructor(app, wrap) {
    this.app = app; this.stage = app.stage; this.wrap = wrap;
    this.ray = new THREE.Raycaster();
    const g = (this.gizmo = new TransformControls(this.stage.camera, this.stage.canvas));
    g.setColors(0xd6402b, 0x2f8f5b, 0x14688f, 0xf2b632);
    g.setSize(0.75);
    // Zeiger entzerren, damit die Griffe auch im gewölbten Bild getroffen werden
    const plain = g._getPointer;
    g._getPointer = (e) => (this.stage.canvas.ownerDocument.pointerLockElement ? plain(e) : { ...this.pointer(e), button: e.button });
    const helper = g.getHelper();
    this.stage.scene.add(helper);
    app.helpers = [helper];
    g.addEventListener('change', () => this.stage.invalidate());
    g.addEventListener('dragging-changed', (e) => {
      this.stage.controls.enabled = !e.value;
      if (!e.value) app.done();
    });
    g.addEventListener('objectChange', () => this.gizmoMoved());

    this.dots = new Map();
    this.layer = document.createElement('div');
    this.layer.className = 'dots';
    wrap.append(this.layer);
    for (const id of allJoints) {
      const d = document.createElement('i');
      d.dataset.joint = id; d.title = jointLabel(id); d.hidden = true;
      if (FINGER_JOINTS.includes(baseOf(id))) d.className = 'small';
      this.layer.append(d); this.dots.set(id, d);
    }
    this.stage.onRender.push(() => this.placeDots());

    // Vor der Kamerasteuerung lauschen, damit Körperteile Vorrang haben
    wrap.addEventListener('pointerdown', (e) => this.down(e), true);
    wrap.addEventListener('pointermove', (e) => this.move(e));
    addEventListener('pointerup', (e) => this.up(e));
    addEventListener('pointercancel', (e) => this.up(e));
    wrap.addEventListener('pointerleave', () => { if (!this.drag) app.setHot(null); });
    wrap.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const t of ['select', 'tool', 'change']) app.addEventListener(t, () => this.refresh());
  }

  refresh() {
    const { app, gizmo: g } = this, n = app.node, tool = app.tool;
    g.detach();
    if (!n || !n.item.visible) return this.stage.invalidate();
    g.showX = g.showY = g.showZ = true;
    if (tool === 'pose') {
      if (n.joints && app.sel.joint) {
        const ax = JOINTS[baseOf(app.sel.joint)].axes;
        g.setMode('rotate'); g.setSpace('local');
        [g.showX, g.showY, g.showZ] = ax.map(Boolean);
        g.attach(n.joints[app.sel.joint]);
      }
    } else {
      g.setMode({ move: 'translate', rotate: 'rotate', scale: 'scale' }[tool]);
      g.setSpace(tool === 'move' ? 'world' : 'local');
      g.attach(n.group);
    }
    this.stage.invalidate();
  }

  gizmoMoved() {
    const { app } = this, n = app.node;
    if (app.tool === 'pose') { n.readJoint(app.sel.joint, app.limits); n.update(); } else { app.readTransform(n); app.place(n); }
    app.syncAttached(); app.emit('live');
  }

  placeDots() {
    const { app } = this, n = app.node, show = n?.joints && app.tool === 'pose' && n.item.visible && !this.gizmo.dragging;
    const hand = show && /^(wrist|f\d\d)_/.test(app.sel.joint || '') ? sideOf(app.sel.joint) : '';
    if (show) { // auf kleinen Figuren kleinere Punkte
      const dist = worldPos(n, 'pelvis').distanceTo(this.stage.camera.position), px = (n.item.params.height / 100 / dist) * this.stage.frame.h / (2 * Math.tan((this.stage.camera.fov * Math.PI) / 360));
      this.layer.style.setProperty('--s', Math.min(1, Math.max(0.5, px / 330)).toFixed(2));
    }
    for (const [id, d] of this.dots) {
      const b = baseOf(id), vis = show && !NO_DOT.includes(b) && (CENTER.includes(id) || PAIRED.includes(b) || sideOf(id) === hand);
      d.hidden = !vis;
      if (!vis) continue;
      const at = this.stage.toScreen(dotPos(n, id));
      if (!at) { d.hidden = true; continue; }
      d.style.transform = `translate(${at[0]}px, ${at[1]}px)`;
      d.classList.toggle('on', id === app.sel.joint);
    }
  }

  pointer(e) {
    const { stage } = this, ray = this.aimRay(e), p = ray.direction.clone().add(ray.origin).project(stage.camera);
    return ray.direction.dot(stage.camera.getWorldDirection(new THREE.Vector3())) > 0.02 ? { x: p.x, y: p.y } : { x: 1e6, y: 1e6 };
  }
  aimRay(e) {
    const r = this.stage.canvas.getBoundingClientRect();
    return this.stage.rayAt(e.clientX - r.left, e.clientY - r.top, this.ray.ray);
  }
  pick(e) {
    this.aimRay(e);
    const meshes = [...this.app.nodes.values()].filter((n) => n.item.visible).flatMap((n) => n.meshes);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    let o = hit.object; while (!o.userData.id) o = o.parent;
    const node = this.app.nodes.get(o.userData.id);
    return { node, point: hit.point, joint: node.joints ? Figure.jointAt(hit) : null };
  }

  down(e) {
    if (e.button !== 0 || this.drag) { this.second = true; return; }
    const { app } = this;
    const dot = e.target.dataset?.joint;
    this.start = { x: e.clientX, y: e.clientY, empty: true };
    if (!dot && this.gizmo.object) { // liegt der Zeiger auf einem Griff, übernimmt TransformControls
      const p = this.pointer(e);
      this.gizmo.pointerHover({ x: p.x, y: p.y, button: 0 });
      if (this.gizmo.axis) { this.start.empty = false; return; }
    }
    const hit = dot ? { node: app.node, joint: dot, point: dotPos(app.node, dot), dot: true } : this.pick(e);
    if (!hit) return;
    this.start.empty = false;
    if (app.tool === 'rotate' || app.tool === 'scale') { this.start.pick = hit; return; } // Klick wählt aus, Ziehen dreht die Kamera
    e.stopPropagation(); e.preventDefault();
    this.stage.controls.enabled = false;
    const normal = this.stage.camera.getWorldDirection(new THREE.Vector3());
    const whole = app.tool === 'move' || !hit.node.joints;
    this.drag = {
      ...hit, whole, moved: false, id: e.pointerId,
      plane: whole && normal.y < -0.12 && !hit.node.item.attach ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y) : new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
    };
    wrapCapture(this.wrap, e.pointerId);
  }

  move(e) {
    const d = this.drag, { app } = this;
    if (!d) {
      if (e.pointerType === 'mouse' && !e.buttons) {
        const dot = e.target.dataset?.joint, hit = this.gizmo.axis && !dot ? null : dot ? { node: app.node, joint: dot } : this.pick(e);
        const key = hit ? hit.node.item.id + hit.joint : '';
        if (key !== this.hotKey) { this.hotKey = key; app.setHot(hit?.node, hit?.joint && app.tool === 'pose' ? allJoints.indexOf(hit.joint) : -1); }
        this.wrap.style.cursor = hit ? (app.tool === 'pose' || app.tool === 'move' ? 'grab' : 'pointer') : '';
      }
      return;
    }
    if (e.pointerId !== d.id) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) < 5) return;
      d.moved = true; this.begin(d); this.wrap.style.cursor = 'grabbing';
    }
    this.latest = { clientX: e.clientX, clientY: e.clientY };
    if (!this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; if (this.drag?.moved) this.pull(); }); }
  }

  begin(d) {
    const { app } = this, n = d.node;
    app.sel = { id: n.item.id, joint: d.whole ? null : this.target(d) };
    app.dressAll(); app.emit('select');
    this.gizmo.detach();
    if (d.whole) { d.from = n.group.position.clone(); return; }
    d.pose = clone(n.item.pose);
    d.end = app.sel.joint;
    d.offset = worldPos(n, d.end).sub(d.point);
    d.feet = ['ankle_L', 'ankle_R'].map((id) => ({ id, pos: worldPos(n, id), rot: n.joints[id].getWorldQuaternion(new THREE.Quaternion()) }));
    d.root = n.joints.pelvis.position.clone();
    const low = Math.min(...d.feet.map((f) => f.pos.y));
    d.planted = app.pinFeet && low - n.group.position.y < 0.2 * n.scale;
  }

  /** Welches Gelenk folgt, wenn an diesem Körperteil gezogen wird? */
  target({ joint, dot }) {
    const b = baseOf(joint), s = sideOf(joint);
    if (dot) return joint;
    if (/^f\d/.test(b) || b === 'elbow') return `wrist_${s}`;
    if (b === 'shoulder') return `elbow_${s}`;
    if (b === 'hip') return `knee_${s}`;
    if (b === 'knee' || b === 'toes') return `ankle_${s}`;
    if (b === 'spine') return 'pelvis';
    if (b === 'clav' || b === 'chest') return 'neck';
    return joint;
  }

  pull() {
    const { app, drag: d } = this, n = d.node;
    this.aimRay(this.latest);
    const p = this.ray.ray.intersectPlane(d.plane, new THREE.Vector3());
    if (!p || p.distanceTo(this.stage.controls.target) > 60) return;
    if (d.whole) {
      n.group.position.copy(d.from).add(p.sub(d.point));
      app.readTransform(n); app.place(n);
    } else {
      n.item.pose = clone(d.pose);
      for (const id of allJoints) n.setJoint(id);
      n.joints.pelvis.position.copy(d.root);
      n.group.updateMatrixWorld(true);
      this.solve(n, d, p.add(d.offset));
      n.update();
    }
    app.syncAttached(); app.emit('live');
  }

  solve(n, d, t) {
    const b = baseOf(d.end), s = sideOf(d.end), lim = this.app.limits, at = (id) => n.joints[id];
    if (b === 'wrist') return reach(n, d.end, t);
    if (b === 'ankle') { reach(n, d.end, t); return holdRotation(n, d.end, d.feet[s === 'L' ? 0 : 1].rot); }
    if (b === 'elbow') return aim(n, `shoulder_${s}`, at(d.end), t, 1, false);
    if (b === 'knee') return aim(n, `hip_${s}`, at(d.end), t, 1, lim);
    if (b === 'shoulder') return aim(n, `clav_${s}`, at(d.end), t, 1, lim);
    if (b === 'clav') return bend(n, ['spine', 'chest'], at(d.end), t);
    if (b === 'toes') return aim(n, `ankle_${s}`, at(d.end), t, 1, lim);
    if (/^f\d/.test(b)) {
      const i = +b[2], f = b[1];
      return i ? aim(n, `f${f}${i - 1}_${s}`, at(d.end), t, 1, lim) : reach(n, `wrist_${s}`, t.add(worldPos(n, `wrist_${s}`)).sub(worldPos(n, d.end)));
    }
    if (d.end === 'head') return bend(n, ['neck', 'chest', 'spine'], at('head'), t);
    if (d.end === 'neck' || d.end === 'chest') return bend(n, d.end === 'neck' ? ['chest', 'spine'] : ['spine'], at(d.end), t);
    // Becken (oder Hüfte): Körper verschieben, Füße bleiben stehen
    const delta = t.sub(worldPos(n, d.end)).applyQuaternion(n.group.quaternion.clone().invert()).divideScalar(n.scale);
    at('pelvis').position.add(delta);
    n.readRoot();
    n.group.updateMatrixWorld(true);
    if (d.planted) for (const f of d.feet) { reach(n, f.id, f.pos); holdRotation(n, f.id, f.rot); }
  }

  up(e) {
    const d = this.drag, s = this.start, { app } = this;
    this.start = null;
    if (this.second) this.second = false;
    if (d && e.pointerId === d.id) {
      this.drag = null; this.stage.controls.enabled = true; this.wrap.style.cursor = '';
      if (d.moved) { app.done(); this.refresh(); } else app.select(d.node.item.id, app.tool === 'pose' ? d.joint : null);
      return;
    }
    if (!s || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 4 || !this.wrap.contains(e.target)) return;
    if (s.pick) app.select(s.pick.node.item.id, null);
    else if (s.empty && e.type === 'pointerup') app.select(null);
  }
}
const wrapCapture = (el, id) => { try { el.setPointerCapture(id); } catch { /* Zeiger bereits losgelassen */ } };
