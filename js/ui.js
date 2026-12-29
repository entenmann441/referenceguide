// Bedienoberfläche: Bibliothek links, Einstellungen rechts, Werkzeuge unten.
import { h, icon, button, segmented, slider, toggle, swatches, select, section } from './dom.js';
import { JOINTS, BUILDS, CENTER, PAIRED, FINGERS, FINGER_JOINTS, DEFAULT_PARAMS, baseOf, sideOf, jointLabel, mirrorPose } from './figure.js';
import { POSES, HANDS, applyPreset, setHand } from './poses.js';
import { PROPS } from './props.js';
import { STYLES } from './materials.js';
import { FORMATS } from './stage.js';
import { GUIDES, PAPERS, compose, png, pdf, saveFile, drawGuide } from './export.js';
import { DEFAULT_SCENE } from './app.js';
import { thumb, forget } from './thumbs.js';

const $ = (id) => document.getElementById(id);
const groupBy = (o) => Object.entries(o).reduce((m, [k, v]) => ((m[v.group] ||= []).push([k, v]), m), {});
const SKIN = { '#efe7da': 'Gips', '#e3b98f': 'Holz', '#f0c9ad': 'Hell', '#b97f58': 'Mittel', '#6f4630': 'Dunkel', '#9aa7b0': 'Grau', '#7fb0c9': 'Blau' };
const PAINT = { '#c96f5b': 'Ziegelrot', '#d9a566': 'Holz', '#e2873f': 'Orange', '#6f9a5f': 'Grün', '#5f7fa3': 'Blau', '#7a5c94': 'Violett', '#e9e4da': 'Gips', '#4d5964': 'Graphit' };
const BACK = { '#a3cfe3': 'Zeichenblau', '#ffffff': 'Weiß', '#c9ccce': 'Hellgrau', '#7d868c': 'Mittelgrau', '#e4cfae': 'Packpapier', '#b9cbb4': 'Salbei', '#2b3a45': 'Nacht' };

export class UI {
  constructor(app, interaction) {
    this.app = app; this.stage = app.stage; this.act = interaction;
    this.libTab = 'add'; this.insTab = 'scene'; this.sub = 'body'; this.handSide = 'L'; this.poseGroup = 'Alle';
    this.live = [];
    this.top(); this.tools(); this.library(); this.inspector(); this.exportDialog(); this.help(); this.keys();
    app.addEventListener('select', () => this.selected());
    app.addEventListener('change', () => { this.history(); this.tools(); this.inspector(); if (this.libTab === 'layers') this.library(); });
    app.addEventListener('live', () => this.live.forEach((c) => c.refresh?.()));
    app.addEventListener('tool', () => this.tools());
    app.addEventListener('view', () => { this.layout(); this.inspector(); });
    this.stage.onRender.push(() => this.guide());
    addEventListener('resize', () => this.layout());
    this.layout();
  }

  // ---- Aufteilung
  get small() { return matchMedia('(max-width: 820px)').matches; }
  layout() {
    const s = this.stage, i = s.insets;
    if (this.small) {
      const sheet = document.body.dataset.sheet;
      Object.assign(i, { l: 0, r: 0, t: 72, b: sheet ? innerHeight * 0.46 + 80 : 72 });
    } else {
      const w = $('library').offsetWidth + 12;
      Object.assign(i, { l: w, r: w, t: 72, b: 76 });
    }
    s.layout(FORMATS[this.app.doc.view.format]?.ratio);
  }
  sheet(name) {
    const b = document.body;
    b.dataset.sheet = b.dataset.sheet === name ? '' : name;
    this.sheetBtns.forEach((x) => x.setAttribute('aria-pressed', b.dataset.sheet === x.dataset.for));
    this.layout();
  }
  guide() {
    const c = $('guide'), { view } = this.app.doc, f = this.stage.frame, on = view.guide !== 'none' || view.format !== 'free';
    c.hidden = !on;
    if (!on) return;
    const pr = Math.min(2, devicePixelRatio || 1), W = this.stage.canvas.clientWidth, H = this.stage.canvas.clientHeight;
    if (c.width !== Math.round(W * pr) || c.height !== Math.round(H * pr)) { c.width = Math.round(W * pr); c.height = Math.round(H * pr); }
    const x = c.getContext('2d');
    x.setTransform(pr, 0, 0, pr, 0, 0); x.clearRect(0, 0, W, H);
    if (view.format !== 'free') {
      x.fillStyle = 'rgba(18, 62, 86, .38)'; x.beginPath(); x.rect(0, 0, W, H); x.roundRect(f.x, f.y, f.w, f.h, 4); x.fill('evenodd');
    }
    x.translate(f.x, f.y); drawGuide(x, f.w, f.h, view.guide);
  }
  toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), 2600); }

  // ---- Kopfzeile
  top() {
    const { app } = this;
    this.bUndo = button('', () => app.undo(), { ico: 'undo', title: 'Rückgängig (Strg+Z)' });
    this.bRedo = button('', () => app.redo(), { ico: 'redo', title: 'Wiederholen (Strg+Umschalt+Z)' });
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      try { app.load(JSON.parse(await file.files[0].text())); app.done(); this.toast('Szene geöffnet'); } catch { this.toast('Diese Datei enthält keine Szene aus Gliederpuppe'); }
      file.value = '';
    } });
    const items = h('div', { hidden: true },
      h('button', { type: 'button', onclick: () => { app.doc.items = []; app.sel = { id: null, joint: null }; app.sync(); app.done(); this.toast('Raum geleert. Strg+Z holt alles zurück.'); } }, 'Raum leeren'),
      h('button', { type: 'button', onclick: () => file.click() }, 'Szene öffnen'),
      h('button', { type: 'button', onclick: () => this.trySave(new Blob([JSON.stringify(app.serialize())], { type: 'application/json' }), 'szene.json', 'Szene gespeichert') }, 'Szene als Datei speichern'));
    const mb = button('', (e) => { e.stopPropagation(); items.hidden = !items.hidden; mb.setAttribute('aria-expanded', !items.hidden); }, { ico: 'file', title: 'Datei' });
    addEventListener('click', () => { items.hidden = true; mb.setAttribute('aria-expanded', false); });
    this.sheetBtns = [['library', 'plus', 'Bibliothek'], ['inspector', 'sliders', 'Einstellungen']].map(([k, i, t]) => { const b = button('', () => this.sheet(k), { ico: i, title: t, cls: 'sheet only-small' }); b.dataset.for = k; return b; });
    $('top').append(...this.sheetBtns, this.bUndo, this.bRedo, h('div', { className: 'menu' }, mb, items, file),
      button('', () => $('help').showModal(), { ico: 'help', title: 'Hilfe', cls: 'hide-small' }), button('Exportieren', () => this.openExport(), { cls: 'main' }));
    this.history();
  }
  history() { this.bUndo.disabled = !this.app.past.length; this.bRedo.disabled = !this.app.future.length; }
  async trySave(blob, name, msg) { try { if (await saveFile(blob, name)) this.toast(msg); } catch (e) { this.toast(e.message); } }

  tools() {
    const { app } = this, n = $('tools');
    const T = { pose: ['Posieren', 'Körperteile ziehen, Gelenke anklicken (1)'], move: ['Bewegen', 'Ganze Figur oder Objekt verschieben (2)'], rotate: ['Drehen', 'Ganze Figur oder Objekt drehen (3)'], scale: ['Skalieren', 'Objekte vergrößern und verkleinern (4)'] };
    n.replaceChildren(...Object.entries(T).map(([k, [t, tip]]) => h('button', { type: 'button', title: tip, 'aria-label': t, 'aria-pressed': String(app.tool === k), disabled: k === 'scale' && app.item?.type === 'figure', onclick: () => app.setTool(k) }, icon(k), h('span', {}, t))),
      h('button', { type: 'button', title: 'Auswahl ins Bild rücken (F)', 'aria-label': 'Ins Bild rücken', onclick: () => this.stage.fit(app.bounds(app.node)) }, icon('focus')));
  }

  // ---- Bibliothek
  tile(label, type, key, onclick, data) {
    const img = h('img', { alt: '', draggable: false }); thumb(img, type, key, data);
    return h('button', { type: 'button', className: 'tile', onclick }, img, h('span', {}, label));
  }
  library() {
    const el = $('library'), old = el.querySelector('.scroll')?.scrollTop, same = this.lastLib === this.libTab; this.lastLib = this.libTab;
    const tabs = segmented({ add: 'Hinzufügen', poses: 'Posen', layers: 'Inhalt' }, () => this.libTab, (k) => { this.libTab = k; this.library(); }, 'Bibliothek');
    const body = h('div', { className: 'scroll' }, { add: () => this.libAdd(), poses: () => this.libPoses(), layers: () => this.libLayers() }[this.libTab]());
    el.replaceChildren(h('div', { className: 'head' }, tabs), body);
    if (same && old) body.scrollTop = old;
  }
  libAdd() {
    const { app } = this;
    const F = [['Frau', { gender: 0, height: 168 }], ['Mann', { gender: 1, height: 180 }], ['Neutral', { gender: 0.5, height: 174 }], ['Athletin', { gender: 0.12, height: 172, muscle: 0.75, fat: 0.12 }], ['Kräftig', { gender: 0.9, height: 178, fat: 0.8, muscle: 0.4 }], ['Comic', { gender: 0.4, height: 140, heads: 4.6, hands: 1.2, feet: 1.15, legs: 0.9, fat: 0.25 }]];
    return [
      section('Figuren', h('div', { className: 'grid' }, F.map(([n, p]) => { const t = this.tile(n, 'figure', n, () => { app.addFigure(p, n); this.added(); }, p); return t; }))),
      ...Object.entries(groupBy(PROPS)).map(([g, list]) => section(g, h('div', { className: 'grid' }, list.map(([k, p]) => this.tile(p.name, 'prop', k, () => { app.addProp(k); this.added(); }))))),
    ];
  }
  added() { this.insTab = 'item'; this.inspector(); }
  libPoses() {
    const { app } = this, groups = groupBy(POSES);
    const use = (fn) => () => {
      const n = app.node?.joints ? app.node : app.figures.length === 1 ? app.nodes.get(app.figures[0].id) : null;
      if (!n) return this.toast(app.figures.length ? 'Zuerst eine Figur anklicken' : 'Zuerst eine Figur hinzufügen');
      fn(n); app.syncAttached(); app.sel = { id: n.item.id, joint: null }; app.done(); app.emit('select');
    };
    const chips = h('div', { className: 'chips' }, ['Alle', ...Object.keys(groups)].map((g) => h('button', { type: 'button', 'aria-pressed': String(this.poseGroup === g), onclick: () => { this.poseGroup = g; this.library(); } }, g)));
    const list = Object.entries(POSES).filter(([, p]) => this.poseGroup === 'Alle' || p.group === this.poseGroup);
    return [
      section('', chips, h('div', { className: 'grid' }, list.map(([k, p]) => this.tile(p.name, 'pose', k, use((n) => applyPreset(n, k)))))),
      section('Eigene Posen',
        app.ownPoses.length ? h('div', { className: 'grid' }, app.ownPoses.map((p) => h('div', { className: 'tile-wrap' },
          this.tile(p.name, 'own', p.id, use((n) => { n.item.pose = structuredClone(p.pose); n.applyPose(); n.ground(); }), p.pose),
          button('', () => { app.ownPoses = app.ownPoses.filter((q) => q !== p); forget('own', p.id); app.storePoses(); this.library(); }, { ico: 'close', title: `${p.name} löschen` })))) : h('p', { className: 'note' }, 'Hier liegen Haltungen, die du selbst speicherst.'),
        button('Aktuelle Pose speichern', () => {
          const n = app.node?.joints ? app.node : app.nodes.get(app.figures[0]?.id);
          if (!n) return this.toast('Zuerst eine Figur hinzufügen');
          const nums = app.ownPoses.map((p) => +p.name.match(/^Pose (\d+)$/)?.[1] || 0);
          app.ownPoses.push({ id: Date.now().toString(36), name: `Pose ${Math.max(0, ...nums) + 1}`, pose: structuredClone(n.item.pose) }); app.storePoses(); this.library(); this.toast('Pose gespeichert');
        }, { ico: 'plus' })),
    ];
  }
  libLayers() {
    const { app } = this;
    if (!app.doc.items.length) return h('p', { className: 'note', style: 'padding-top:14px' }, 'Der Raum ist leer. Unter „Hinzufügen“ findest du Figuren und Objekte.');
    return h('div', { className: 'layers' }, app.doc.items.map((i) => h('div', { className: `layer ${i.id === app.sel.id ? 'on' : ''} ${i.visible ? '' : 'off'}` },
      h('button', { type: 'button', onclick: () => app.select(i.id) }, i.name),
      button('', () => { i.visible = !i.visible; app.place(app.nodes.get(i.id)); app.done(); app.emit('tool'); }, { ico: i.visible ? 'eye' : 'eyeoff', title: i.visible ? 'Ausblenden' : 'Einblenden' }),
      button('', () => app.duplicate(i.id), { ico: 'copy', title: 'Duplizieren' }),
      button('', () => app.remove(i.id), { ico: 'trash', title: 'Löschen' }))));
  }

  // ---- Einstellungen
  selected() {
    const { app } = this, { joint } = app.sel;
    this.tools();
    if (app.item) {
      this.insTab = 'item';
      if (joint) { this.sub = /^(f\d|wrist)/.test(joint) ? 'hands' : 'joints'; if (sideOf(joint)) this.handSide = sideOf(joint); }
    }
    this.inspector();
    if (this.libTab === 'layers') this.library();
  }
  inspector() {
    const el = $('inspector'), key = `${this.insTab}|${this.sub}|${this.app.sel.id}`, old = el.querySelector('.scroll')?.scrollTop, same = this.lastIns === key;
    if (el.contains(document.activeElement) && same && /range|text|color/.test(document.activeElement.type) && this.lastJoint === this.app.sel.joint) { this.live.forEach((c) => c.refresh?.()); return; }
    const open = [...el.querySelectorAll('details[open]')].map((d) => d.dataset.k);
    this.lastIns = key; this.lastJoint = this.app.sel.joint; this.live = [];
    const tabs = segmented({ item: 'Auswahl', scene: 'Szene', camera: 'Kamera' }, () => this.insTab, (k) => { this.insTab = k; this.inspector(); }, 'Einstellungen');
    const body = { item: () => this.insItem(), scene: () => this.insScene(), camera: () => this.insCamera() }[this.insTab]();
    const scroll = h('div', { className: 'scroll' }, body);
    el.replaceChildren(h('div', { className: 'head' }, tabs, this.insTab === 'item' && this.app.item && this.itemHead()), scroll);
    el.querySelectorAll('details').forEach((d) => { if (open.includes(d.dataset.k)) d.open = true; });
    if (same && old) scroll.scrollTop = old;
  }
  /** Merkt sich Bedienelemente, die beim Ziehen im Raum mitlaufen. */
  t(c) { this.live.push(c); return c; }

  itemHead() {
    const { app } = this, it = app.item;
    const name = h('input', { type: 'text', className: 'text title', value: it.name, 'aria-label': 'Name', maxLength: 60, onchange: () => { it.name = name.value.trim() || it.name; app.done(); } });
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') name.blur(); });
    return h('div', { style: 'display:grid;gap:8px' },
      h('div', { className: 'titlebar' }, name, button('', () => app.duplicate(), { ico: 'copy', title: 'Duplizieren (Strg+D)' }), button('', () => app.remove(), { ico: 'trash', title: 'Löschen (Entf)' })),
      it.type === 'figure' && Object.assign(segmented({ body: 'Körper', joints: 'Gelenke', hands: 'Hände', place: 'Lage' }, () => this.sub, (k) => { this.sub = k; this.inspector(); }, 'Bereich'), { className: 'seg sub' }));
  }
  insItem() {
    const it = this.app.item;
    if (!it) return section('', h('p', { className: 'note' }, 'Nichts ausgewählt. Klicke im Raum eine Figur oder ein Objekt an.'));
    if (it.type === 'prop') return this.propPanel(it);
    return { body: () => this.bodyPanel(it), joints: () => this.jointPanel(it), hands: () => this.handPanel(it), place: () => this.placePanel(it) }[this.sub]();
  }

  bodyPanel(it) {
    const { app } = this, p = it.params, node = app.node;
    const later = () => { if (!this.rq) this.rq = requestAnimationFrame(() => { this.rq = 0; if (app.nodes.get(it.id) === node) app.reshape(node); this.live.forEach((c) => c.refresh?.()); }); };
    const done = () => { cancelAnimationFrame(this.rq); this.rq = 0; app.reshape(node); app.done(); };
    const S = (label, k, o) => this.t(slider(label, { ...o, get: () => (o.pct ? p[k] * 100 : p[k]), set: (v) => { p[k] = o.pct ? v / 100 : v; later(); }, done }));
    const pct = { min: 0, max: 100, unit: ' %', pct: true }, rel = { min: 75, max: 130, unit: ' %', pct: true };
    const near = () => Object.entries(BUILDS).find(([, b]) => Math.abs(b.fat - p.fat) < 0.01 && Math.abs(b.muscle - p.muscle) < 0.01)?.[0];
    const builds = this.t(h('div', { className: 'chips', role: 'group', 'aria-label': 'Körperbau' }, Object.entries(BUILDS).map(([k, b]) => h('button', { type: 'button', 'data-k': k, onclick: () => { p.fat = b.fat; p.muscle = b.muscle; done(); } }, b.name))));
    builds.refresh = () => { const n = near(); for (const b of builds.children) b.setAttribute('aria-pressed', b.dataset.k === n); }; builds.refresh();
    return [
      section('Geschlecht', this.t(segmented({ w: 'Weiblich', n: 'Neutral', m: 'Männlich' }, () => ({ 0: 'w', 0.5: 'n', 1: 'm' })[p.gender], (v) => { p.gender = { w: 0, n: 0.5, m: 1 }[v]; done(); }, 'Geschlecht'))),
      section('Körperbau', builds, S('Muskeln', 'muscle', pct), S('Körperfett', 'fat', pct), S('Muskelzeichnung', 'detail', pct)),
      section('Körpergröße', S('Größe', 'height', { min: 100, max: 220, unit: ' cm' })),
      h('details', { 'data-k': 'prop' }, h('summary', {}, 'Proportionen'), h('div', {},
        S('Weiblich bis männlich', 'gender', pct), S('Höhe in Kopflängen', 'heads', { min: 3.5, max: 9.5, step: 0.1 }), S('Schulterbreite', 'shoulders', rel), S('Hüftbreite', 'hips', rel),
        S('Beinlänge', 'legs', rel), S('Armlänge', 'arms', rel), S('Hände', 'hands', { ...rel, max: 160 }), S('Füße', 'feet', { ...rel, max: 160 }),
        button('Zurücksetzen', () => { for (const k of ['heads', 'shoulders', 'hips', 'legs', 'arms', 'hands', 'feet']) p[k] = DEFAULT_PARAMS[k]; done(); }, { cls: 'plain' }))),
      section('Farbe', this.t(swatches(SKIN, () => it.color, (c) => { it.color = c; app.dress(node); this.stage.invalidate(); }, () => app.done()))),
    ];
  }

  jointPanel(it) {
    const { app } = this, node = app.node, j = app.sel.joint && !/^f\d/.test(app.sel.joint) ? app.sel.joint : null;
    const opts = { '': 'Gelenk wählen', Mitte: Object.fromEntries(CENTER.map((c) => [c, JOINTS[c].name])), Links: Object.fromEntries(PAIRED.map((c) => [`${c}_L`, `${JOINTS[c].name} links`])), Rechts: Object.fromEntries(PAIRED.map((c) => [`${c}_R`, `${JOINTS[c].name} rechts`])) };
    const pick = select(opts, () => j, (v) => app.select(it.id, v || null), 'Gelenk');
    const upd = () => { node.update(); app.syncAttached(); };
    const b = j && JOINTS[baseOf(j)];
    const other = j && sideOf(j) ? j.slice(0, -1) + (sideOf(j) === 'L' ? 'R' : 'L') : null;
    return [
      section('', pick, j ? b.axes.map((label, a) => {
        const k = b.inv && !a ? -1 : 1, lim = app.limits ? b.lim[a] : [-190, 190];
        return label && this.t(slider(label, {
        min: Math.min(k * lim[0], k * lim[1]), max: Math.max(k * lim[0], k * lim[1]), unit: '°', get: () => k * Math.round(it.pose[j]?.[a] ?? 0) + 0,
        set: (v) => { (it.pose[j] ||= [0, 0, 0])[a] = k * v; node.setJoint(j); upd(); }, done: () => app.done(),
        }));
      }) : h('p', { className: 'note' }, 'Klicke auf einen roten Punkt oder ein Körperteil. Zum schnellen Posieren einfach an Hand, Fuß oder Kopf ziehen.'),
      j && h('div', { className: 'row' }, button('Zurücksetzen', () => { it.pose[j] = [0, 0, 0]; node.setJoint(j); upd(); app.done(); }), other && button(sideOf(j) === 'L' ? 'Auch rechts' : 'Auch links', () => { it.pose[other] = [...(it.pose[j] || [0, 0, 0])]; node.setJoint(other); upd(); app.done(); this.toast(`${jointLabel(other)} angeglichen`); }))),
      section('Ganze Haltung',
        h('div', { className: 'row' }, button('Spiegeln', () => { it.pose = mirrorPose(it.pose); node.applyPose(); app.syncAttached(); app.done(); }), button('Auf den Boden', () => this.ground())),
        h('div', { className: 'row' }, button('Rechts wie links', () => this.copySide('L')), button('Links wie rechts', () => this.copySide('R')))),
      section('Beim Ziehen', toggle('Gelenkgrenzen beachten', () => app.limits, (v) => { app.limits = v; this.inspector(); }), toggle('Füße am Boden halten', () => app.pinFeet, (v) => (app.pinFeet = v))),
    ];
  }
  copySide(from) {
    const { app } = this, to = from === 'L' ? 'R' : 'L', pose = app.item.pose;
    for (const b of [...PAIRED, ...FINGER_JOINTS]) pose[`${b}_${to}`] = [...(pose[`${b}_${from}`] || [0, 0, 0])];
    app.node.applyPose(); app.syncAttached(); app.done();
  }
  ground() { const { app } = this, n = app.node; if (!n?.joints) return; app.item.pos[1] = 0; app.place(n); n.ground(); app.syncAttached(); app.done(); }

  handPanel(it) {
    const { app } = this, node = app.node, s = this.handSide, id = (f, i) => `f${f}${i}_${s}`, upd = () => { FINGER_JOINTS.forEach((b) => node.setJoint(`${b}_${s}`)); node.update(); app.syncAttached(); };
    const wrist = `wrist_${s}`, W = JOINTS.wrist;
    return [
      section('', segmented({ L: 'Linke Hand', R: 'Rechte Hand' }, () => s, (k) => { this.handSide = k; app.select(it.id, `wrist_${k}`); this.inspector(); }, 'Seite'),
        h('div', { className: 'grid' }, Object.entries(HANDS).map(([k, v]) => this.tile(v.name, 'hand', k, () => { setHand(it.pose, s, k); upd(); app.done(); })))),
      section('Finger krümmen', FINGERS.map((name, f) => this.t(slider(name, {
        min: 0, max: 100, unit: ' %', get: () => { const m = f ? 270 : 150, v = [0, 1, 2].reduce((a, i) => a + (it.pose[id(f, i)]?.[2] || 0), 0); return Math.max(0, Math.min(100, Math.round((v / m) * 100))); },
        set: (v) => { const c = f ? [92, 108, 70] : [50, 45, 55]; for (let i = 0; i < 3; i++) (it.pose[id(f, i)] ||= [0, 0, 0])[2] = Math.round(c[i] * v) / 100; upd(); }, done: () => app.done(),
      }))),
      this.t(slider('Finger spreizen', { min: -5, max: 20, unit: '°', get: () => -(it.pose[id(1, 0)]?.[0] || 0), set: (v) => { [0, -1, -0.25, 0.45, 1].forEach((k, f) => { if (f) (it.pose[id(f, 0)] ||= [0, 0, 0])[0] = k * v; }); upd(); }, done: () => app.done() })),
      this.t(slider('Daumen anlegen', { min: -40, max: 40, unit: '°', get: () => it.pose[id(0, 0)]?.[0] || 0, set: (v) => { (it.pose[id(0, 0)] ||= [0, 0, 0])[0] = v; upd(); }, done: () => app.done() }))),
      section('Handgelenk', W.axes.map((label, a) => label && this.t(slider(label, { min: W.lim[a][0], max: W.lim[a][1], unit: '°', get: () => Math.round(it.pose[wrist]?.[a] ?? 0), set: (v) => { (it.pose[wrist] ||= [0, 0, 0])[a] = v; node.setJoint(wrist); upd(); }, done: () => app.done() })))),
    ];
  }

  posSliders(it) {
    const { app } = this, n = app.node, upd = () => { app.place(n); app.syncAttached(); };
    return [
      section('Position', ['Links / rechts', 'Höhe', 'Hinten / vorne'].map((l, a) => this.t(slider(l, { min: a === 1 ? -0.5 : -3, max: 3, step: 0.01, unit: ' m', get: () => it.pos[a], set: (v) => { it.pos[a] = v; upd(); }, done: () => app.done() })))),
      section('Drehung', this.t(slider('Um die eigene Achse', { min: -180, max: 180, unit: '°', get: () => Math.round(it.rot[1]), set: (v) => { it.rot[1] = v; upd(); }, done: () => app.done() }))),
    ];
  }
  placePanel(it) {
    const { app } = this, seats = app.doc.items.filter((i) => i.type === 'prop' && PROPS[i.kind].seat && !i.attach);
    return [
      section('Hinsetzen', seats.length ? h('div', { className: 'chips' }, seats.map((s) => h('button', { type: 'button', onclick: () => app.sitOn(app.node, app.nodes.get(s.id)) }, s.name))) : h('p', { className: 'note' }, 'Stelle einen Sessel, Stuhl oder eine Kiste in den Raum, dann kann die Figur hier darauf Platz nehmen.')),
      ...this.posSliders(it),
      section('', button('Auf den Boden stellen', () => this.ground(), { ico: 'ground' })),
    ];
  }

  propPanel(it) {
    const { app } = this, n = app.node, P = PROPS[it.kind], upd = () => { app.place(n); app.syncAttached(); };
    const hands = { '': 'Nicht gehalten' };
    for (const f of app.figures) { hands[`${f.id}|R`] = `${f.name}, rechte Hand`; hands[`${f.id}|L`] = `${f.name}, linke Hand`; }
    return [
      P.hold && app.figures.length > 0 && section('In die Hand geben', select(hands, () => (it.attach ? `${it.attach.fig}|${it.attach.side}` : ''), (v) => {
        if (!v) { app.detach(it); it.pos[1] = 0; it.rot = [0, it.rot[1], 0]; app.place(n); app.done(); return; }
        const [f, s] = v.split('|'), fig = app.nodes.get(f);
        setHand(fig.item.pose, s, it.kind === 'ball' ? 'claw' : 'grip'); fig.applyPose(); app.attach(it, f, s);
      }, 'Gehalten von'), it.attach && h('p', { className: 'note' }, 'Mit „Bewegen“ und „Drehen“ passt du den Griff an.')),
      section('Größe', this.t(slider('Gesamt', { min: 20, max: 300, unit: ' %', get: () => Math.cbrt(it.scale[0] * it.scale[1] * it.scale[2]) * 100, set: (v) => { const k = v / 100 / Math.cbrt(it.scale[0] * it.scale[1] * it.scale[2]); it.scale = it.scale.map((s) => s * k); upd(); }, done: () => app.done() })),
        h('details', { 'data-k': 'dim' }, h('summary', {}, 'Einzelne Maße'), h('div', {}, ['Breite', 'Höhe', 'Tiefe'].map((l, a) => this.t(slider(l, { min: 20, max: 300, unit: ' %', get: () => it.scale[a] * 100, set: (v) => { it.scale[a] = v / 100; upd(); }, done: () => app.done() })))))),
      section('Farbe', this.t(swatches(PAINT, () => it.color, (c) => { it.color = c; app.dress(n); this.stage.invalidate(); }, () => app.done()))),
      ...(it.attach ? [] : this.posSliders(it)),
      !it.attach && section('', button('Auf den Boden stellen', () => { it.rot[0] = it.rot[2] = 0; it.pos[1] = 0; upd(); app.done(); }, { ico: 'ground' })),
    ];
  }

  insScene() {
    const { app, stage } = this, s = app.doc.scene, L = s.light, upd = () => stage.apply(s), fin = () => { upd(); app.done(); };
    const S = (label, k, min, max, unit) => this.t(slider(label, { min, max, unit, get: () => L[k], set: (v) => { L[k] = v; upd(); }, done: () => app.done() }));
    const presets = { Atelier: { az: -38, el: 48, int: 80, fill: 38, warm: 12, soft: 35 }, Seitenlicht: { az: -88, el: 22, int: 100, fill: 14, warm: 0, soft: 15 }, Gegenlicht: { az: 155, el: 34, int: 115, fill: 22, warm: 25, soft: 25 }, Mittagssonne: { az: 25, el: 78, int: 110, fill: 26, warm: 30, soft: 0 }, 'Von unten': { az: 20, el: -28, int: 95, fill: 12, warm: 15, soft: 20 }, Diffus: { az: -20, el: 60, int: 28, fill: 82, warm: 0, soft: 100 } };
    return [
      section('Darstellung', this.t(Object.assign(select(STYLES, () => s.style, (v) => { s.style = v; app.dressAll(); fin(); }, 'Darstellung'))), toggle('Querschnittslinien', () => s.contour, (v) => { s.contour = v; fin(); })),
      section('Licht', h('div', { className: 'chips' }, Object.entries(presets).map(([n, p]) => h('button', { type: 'button', 'aria-pressed': String(Object.keys(p).every((k) => p[k] === L[k])), onclick: () => { Object.assign(L, p); fin(); } }, n))),
        S('Richtung', 'az', -180, 180, '°'), S('Höhe', 'el', -40, 90, '°'), S('Stärke', 'int', 0, 150, ' %'), S('Aufhellung', 'fill', 0, 120, ' %'),
        h('details', { 'data-k': 'light' }, h('summary', {}, 'Farbe und Schatten'), h('div', {}, S('Kühl bis warm', 'warm', -100, 100, ''), S('Weiche Schatten', 'soft', 0, 100, ' %'), toggle('Schatten', () => s.shadow, (v) => { s.shadow = v; fin(); })))),
      section('Raum', segmented({ room: 'Zimmer', open: 'Offen' }, () => s.env, (v) => { s.env = v; fin(); }, 'Raum'), toggle('Bodenraster (50 cm)', () => s.grid, (v) => { s.grid = v; fin(); }), swatches(BACK, () => s.bg, (c) => { s.bg = c; upd(); }, () => app.done())),
      section('', button('Szene zurücksetzen', () => { app.doc.scene = structuredClone(DEFAULT_SCENE); app.dressAll(); stage.apply(app.doc.scene); app.done(); })),
    ];
  }

  insCamera() {
    const { app, stage } = this, v = app.doc.view, box = () => app.bounds(app.node);
    const V = { Vorne: [0, 3], Dreiviertel: [38, 10], Seite: [90, 3], Hinten: [180, 3], 'Von oben': [15, 62], Frosch: [28, -11] };
    return [
      section('Blickwinkel', h('div', { className: 'chips' }, Object.entries(V).map(([n, [a, e]]) => h('button', { type: 'button', onclick: () => { stage.look(a, e); app.save(); } }, n))), button('Alles ins Bild rücken', () => { stage.fit(app.bounds()); app.save(); }, { ico: 'focus' }),
        app.item && button('Auswahl ins Bild rücken', () => { stage.fit(box()); app.save(); })),
      section('Perspektive', this.t(slider('Brennweite', { min: 6, max: 200, log: true, unit: ' mm', get: () => Math.min(200, v.focal), set: (f) => { v.focal = f; stage.setFocal(f); }, done: () => app.save() })), toggle('Fischauge unter 20 mm', () => v.curved, (on) => { v.curved = on; stage.setFocal(v.focal, false, on); app.save(); }), toggle('Ohne Perspektive', () => v.focal > 500, (on) => { v.focal = on ? 1400 : 50; stage.setFocal(v.focal); app.save(); this.inspector(); }),
        h('p', { className: 'note' }, 'Kurze Brennweiten verzerren stärker, lange wirken flacher. Unter 20 mm wölbt sich das Bild wie bei einem Fischauge; ausgeschaltet bleiben gerade Linien gerade.')),
      section('Bildformat', h('div', { className: 'chips' }, Object.entries(FORMATS).map(([k, f]) => h('button', { type: 'button', 'aria-pressed': String(v.format === k), onclick: () => { v.format = k; this.layout(); app.save(); this.inspector(); } }, f.name)))),
      section('Hilfslinien im Bild', h('div', { className: 'chips' }, Object.entries(GUIDES).map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(v.guide === k), onclick: () => { v.guide = k; stage.invalidate(); app.save(); this.inspector(); } }, n)))),
    ];
  }

  // ---- Export
  exportDialog() {
    const o = (this.o = { type: 'png', sheet: false, format: 'free', long: 2400, transparent: false, grid: true, guide: false, gray: false, paper: 'a4', margin: true, name: 'referenz' });
    this.dlg = h('dialog', { id: 'export', 'aria-label': 'Exportieren' });
    this.dlg.addEventListener('click', (e) => { if (e.target === this.dlg) this.dlg.close(); });
    document.body.append(this.dlg);
    this.optsFor = (long) => ({ long, sheet: o.sheet, ratio: o.format === 'free' ? 0 : FORMATS[o.format].ratio, transparent: o.type === 'png' && o.transparent, grid: o.grid, guide: o.guide ? (this.app.doc.view.guide === 'none' ? 'thirds' : this.app.doc.view.guide) : 'none', gray: o.gray });
  }
  openExport() {
    this.o.format = this.app.doc.view.format; this.o.guide = this.app.doc.view.guide !== 'none';
    this.drawExport(); this.dlg.showModal();
  }
  drawExport() {
    const { o, app } = this, again = () => this.drawExport(), focus = this.dlg.contains(document.activeElement) && document.activeElement.dataset?.k;
    const field = (t, c) => h('div', { className: 'field' }, h('span', {}, t), c);
    const small = compose(app, this.optsFor(900));
    const ratio = small.width / small.height, dims = ratio >= 1 ? [o.long, Math.round(o.long / ratio)] : [Math.round(o.long * ratio), o.long];
    const go = h('button', { type: 'button', className: 'btn main', onclick: () => this.runExport(go) }, o.type === 'png' ? 'PNG speichern' : 'PDF speichern');
    const name = h('input', { type: 'text', className: 'text', value: o.name, 'aria-label': 'Dateiname', oninput: () => (o.name = name.value) });
    this.dlg.replaceChildren(
      h('div', { className: 'dlg-head' }, h('h2', {}, 'Exportieren'), button('', () => this.dlg.close(), { ico: 'close', title: 'Schließen' })),
      h('div', { className: 'export' },
        h('div', { className: `preview ${o.type === 'png' && o.transparent ? 'alpha' : ''}` }, small, h('p', {}, `${dims[0]} × ${dims[1]} Pixel${o.type === 'pdf' ? ` auf ${PAPERS[o.paper][0]} ${ratio > 1 ? 'quer' : 'hoch'}` : ''}`)),
        h('div', { className: 'opts' },
          segmented({ png: 'PNG', pdf: 'PDF' }, () => o.type, (v) => { o.type = v; again(); }, 'Dateityp'),
          field('Inhalt', segmented({ false: 'Aktuelle Ansicht', true: 'Vier Ansichten' }, () => o.sheet, (v) => { o.sheet = v === 'true'; again(); }, 'Inhalt')),
          field('Bildformat', select(Object.fromEntries(Object.entries(FORMATS).map(([k, f]) => [k, k === 'free' ? 'Wie im Raum zu sehen' : f.name])), () => o.format, (v) => { o.format = v; again(); }, 'Bildformat')),
          field('Auflösung', segmented({ 1600: 'Klein', 2400: 'Mittel', 3508: 'Druck', 5000: 'Groß' }, () => o.long, (v) => { o.long = +v; again(); }, 'Auflösung')),
          o.type === 'pdf' && field('Papier', segmented(Object.fromEntries(Object.entries(PAPERS).map(([k, p]) => [k, p[0]])), () => o.paper, (v) => { o.paper = v; again(); }, 'Papier')),
          h('div', {}, o.type === 'pdf' ? toggle('Rand von 1 cm', () => o.margin, (v) => (o.margin = v)) : toggle('Transparenter Hintergrund', () => o.transparent, (v) => { o.transparent = v; again(); }),
            !o.transparent || o.type === 'pdf' ? toggle('Raster im Raum', () => o.grid, (v) => { o.grid = v; again(); }) : null,
            toggle('Hilfslinien im Bild', () => o.guide, (v) => { o.guide = v; again(); }), toggle('Graustufen', () => o.gray, (v) => { o.gray = v; again(); })),
          field('Dateiname', name), go)));
    if (focus) this.dlg.querySelector(`[data-k="${focus}"]`)?.focus();
  }
  async runExport(btn) {
    const { o } = this;
    btn.disabled = true; btn.textContent = 'Wird gerendert';
    await new Promise((r) => setTimeout(r, 30));
    try {
      const c = compose(this.app, this.optsFor(o.long)), blob = o.type === 'png' ? await png(c) : await pdf(c, o.paper, o.margin);
      const name = `${o.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'referenz'}.${o.type}`;
      if (await saveFile(blob, name)) { this.dlg.close(); this.toast(`${name} gespeichert`); }
    } catch (e) { this.dlg.close(); this.toast(e.message || 'Export fehlgeschlagen. Versuche eine kleinere Auflösung.'); }
    btn.disabled = false; btn.textContent = o.type === 'png' ? 'PNG speichern' : 'PDF speichern';
  }

  help() {
    const rows = [['Hand, Fuß, Kopf ziehen', 'Arm, Bein oder Oberkörper folgt'], ['Becken ziehen', 'Körper bewegt sich, die Füße bleiben stehen'], ['Gelenkpunkt anklicken', 'Drehringe erscheinen, genaue Werte stehen rechts'], ['Leeren Raum ziehen', 'Kamera kreist um das Motiv'], ['Rechte Maustaste ziehen', 'Kamera verschieben (Touch: zwei Finger)'], ['Mausrad', 'Näher heran oder weiter weg'], ['1 bis 4', 'Posieren, Bewegen, Drehen, Skalieren'], ['F', 'Auswahl ins Bild rücken'], ['G', 'Figur auf den Boden stellen'], ['M', 'Haltung spiegeln'], ['Strg+D, Entf', 'Duplizieren, löschen'], ['Strg+Z', 'Rückgängig']];
    const d = h('dialog', { id: 'help', 'aria-label': 'Hilfe' }, h('div', { className: 'dlg-head' }, h('h2', {}, 'So geht’s'), button('', () => d.close(), { ico: 'close', title: 'Schließen' })), h('div', { className: 'body' }, h('dl', {}, rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])), h('p', { className: 'note' }, 'Die Szene wird automatisch in diesem Browser gespeichert.')));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
  }
  keys() {
    addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]') || /^(text|color)$/.test(e.target.type) || e.target.tagName === 'SELECT') return;
      const { app } = this, k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod) {
        if (k === 'z') { e.preventDefault(); e.shiftKey ? app.redo() : app.undo(); } else if (k === 'y') { e.preventDefault(); app.redo(); } else if (k === 'd') { e.preventDefault(); app.duplicate(); }
        return;
      }
      const tool = { 1: 'pose', 2: 'move', 3: 'rotate', 4: 'scale' }[k];
      if (tool) { if (tool !== 'scale' || app.item?.type !== 'figure') app.setTool(tool); } else if (k === 'delete' || k === 'backspace') app.remove();
      else if (k === 'escape') app.select(null);
      else if (k === 'f') this.stage.fit(app.bounds(app.node));
      else if (k === 'g') this.ground();
      else if (k === 'm' && app.node?.joints) { app.item.pose = mirrorPose(app.item.pose); app.node.applyPose(); app.syncAttached(); app.done(); }
    });
  }
}
