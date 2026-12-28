import { Stage } from './stage.js';
import { App } from './app.js';
import { Interaction } from './interact.js';
import { UI } from './ui.js';
import { setHand } from './poses.js';

const $ = (id) => document.getElementById(id);

function starter(app) {
  const chair = app.addProp('armchair', [0.55, 0, -0.35]);
  chair.rot = [0, -24, 0];
  app.sync();
  const a = app.addFigure({ gender: 0, height: 170 }, 'Frau', 'sitCross', [0, 0, 0]);
  app.sitOn(app.nodes.get(a.id), app.nodes.get(chair.id));
  const b = app.addFigure({ gender: 1, height: 182, muscle: 0.55, fat: 0.2 }, 'Mann', 'contrapposto', [-0.75, 0, 0.05]);
  b.rot = [0, 22, 0];
  app.sync();
  const ball = app.addProp('ball', [-1.35, 0, 0.75]);
  const n = app.nodes.get(b.id);
  setHand(b.pose, 'R', 'relaxed'); n.applyPose();
  app.sel = { id: b.id, joint: null };
  app.done();
  return ball;
}

try {
  const stage = new Stage($('view')), app = new App(stage), act = new Interaction(app, $('stage'));
  const ui = new UI(app, act), saved = App.stored();
  let ok = false;
  if (saved) { try { app.load(saved); ok = true; } catch { /* unlesbarer Stand, Startszene zeigen */ } }
  if (!ok) { app.sync(); starter(app); stage.setFocal(50, false); }
  app.past = []; app.current = null; app.done();
  app.emit('select');
  if (!ok) { stage.controls.target.set(-0.15, 0.9, 0); stage.fit(app.bounds()); }
  stage.controls.addEventListener('end', () => app.save());
  $('loading').remove();
  document.fonts?.ready.then(() => ui.layout());
  const loop = () => { stage.tick(); requestAnimationFrame(loop); };
  loop();
  app.interaction = act;
  window.gliederpuppe = app; // für die Konsole
} catch (e) {
  console.error(e);
  $('loading').textContent = 'Der 3D-Raum lässt sich nicht starten. Aktiviere die Hardwarebeschleunigung (WebGL) im Browser und lade die Seite neu.';
}
