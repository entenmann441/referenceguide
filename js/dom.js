// Kleine Bausteine für die Oberfläche.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') el.innerHTML = v; // nur für eigene Icons
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && k !== 'style') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((c) => c != null && c !== false));
  return el;
}

const P = {
  pose: '<circle cx="12" cy="4.5" r="2.2"/><path d="M12 8v6M12 9.5 7 12M12 9.5l4.5-2L19 5M12 14l-3.5 6.5M12 14l3 3-.5 4"/>',
  move: '<path d="M12 3v18M3 12h18M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.6-5.9M20 3.5V8h-4.5"/>',
  scale: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>', redo: '<path d="m16 5 4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="3.5"/><path d="M15.5 5.5A2.5 2.5 0 0 0 13 4H7a3 3 0 0 0-3 3v6a2.5 2.5 0 0 0 1.5 2.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M6.5 7l.8 11a2 2 0 0 0 2 2h5.4a2 2 0 0 0 2-2l.8-11M10.3 11v5M13.7 11v5"/>',
  eye: '<path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M4 4l16 16M9.5 6.2A9 9 0 0 1 12 5.8c6 0 9.2 6.2 9.2 6.2a16 16 0 0 1-2.9 3.6M6.3 7.8A15.5 15.5 0 0 0 2.8 12s3.2 6.2 9.2 6.200a9 9 0 0 0 4-.9"/>',
  mirror: '<path d="M12 3.500v17M8.5 7.5 3.5 17h5zM15.5 7.5 20.5 17h-5z"/>',
  ground: '<path d="M4 20h16M12 4v11M8 11.500l4 4 4-4"/>', focus: '<path d="M4 8.500V7a3 3 0 0 1 3-3h1.500M15.5 4H17a3 3 0 0 1 3 3v1.500M20 15.500V17a3 3 0 0 1-3 3h-1.500M8.5 20H7a3 3 0 0 1-3-3v-1.5"/><circle cx="12" cy="12" r="3"/>',
  file: '<path d="M4 8a3 3 0 0 1 3-3h2.500l2 2.500H17a3 3 0 0 1 3 3V16a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.500a2.4 2.4 0 1 1 3.5 2.100c-.8.4-1.2.900-1.2 1.900M12 16.600v.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', sliders: '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="14.5" cy="7" r="2.3"/><circle cx="9.5" cy="17" r="2.3"/>',
};
export const icon = (n) => h('span', { className: 'icon', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${P[n]}</svg>` });

export function button(label, onclick, { ico, cls = '', title } = {}) {
  const only = ico && !label;
  return h('button', { type: 'button', className: `btn ${only ? 'round' : ''} ${cls}`, onclick, title: title || null, 'aria-label': only ? title : null }, ico && icon(ico), label);
}

/** Auswahl aus wenigen Möglichkeiten. options: { Schlüssel: Beschriftung } */
export function segmented(options, get, set, label) {
  const el = h('div', { className: 'seg', role: 'group', 'aria-label': label || null });
  const btns = Object.entries(options).map(([k, t]) => h('button', { type: 'button', onclick: () => { set(k); el.refresh(); } }, t));
  el.append(...btns);
  el.refresh = () => { const v = String(get()); Object.keys(options).forEach((k, i) => btns[i].setAttribute('aria-pressed', k === v)); };
  el.refresh();
  return el;
}

let n = 0;
/** Schieberegler mit Zahlenfeld. */
export function slider(label, { min, max, step = 1, unit = '', log = false, get, set, done }) {
  const id = `r${++n}`, dec = step < 1 ? (String(step).split('.')[1] || '').length : 0;
  // log: gleiche Wege auf dem Regler bedeuten gleiche Verhältnisse, kleine Werte bekommen mehr Platz
  const to = (v) => (log ? (Math.log(v / min) / Math.log(max / min)) * 1000 : v), from = (v) => (log ? Math.round((min * (max / min) ** (v / 1000)) / step) * step : v);
  const lo = to(min), hi = to(max), range = h('input', { type: 'range', id, min: lo, max: hi, step: log ? 1 : step });
  const num = h('input', { type: 'text', inputMode: 'decimal', className: 'num', 'aria-label': `${label}, Wert` });
  const show = () => {
    const v = get() ?? 0;
    range.value = to(v); if (log) range.setAttribute('aria-valuetext', `${v}${unit}`);
    range.style.setProperty('--p', `${((to(Math.min(max, Math.max(min, v))) - lo) / (hi - lo)) * 100}%`);
    if (document.activeElement !== num) num.value = `${v.toFixed(dec).replace('.', ',')}${unit}`;
  };
  range.addEventListener('input', () => { set(from(+range.value)); show(); });
  range.addEventListener('change', () => done?.());
  num.addEventListener('focus', () => num.select());
  num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); e.stopPropagation(); });
  num.addEventListener('blur', () => { const v = parseFloat(num.value.replace(',', '.')); if (Number.isFinite(v)) { set(Math.min(max, Math.max(min, v))); done?.(); } setTimeout(show); });
  const el = h('div', { className: 'slider' }, h('label', { htmlFor: id }, label), num, range);
  el.refresh = show; show();
  return el;
}

export function toggle(label, get, set) {
  const i = h('input', { type: 'checkbox', role: 'switch', onchange: () => set(i.checked) });
  const el = h('label', { className: 'toggle' }, h('span', {}, label), i);
  el.refresh = () => { i.checked = !!get(); }; el.refresh();
  return el;
}

export function swatches(colors, get, set, done, label = 'Eigene Farbe') {
  const pick = h('input', { type: 'color', title: label, 'aria-label': label, oninput: () => { set(pick.value); el.refresh(); }, onchange: () => done() });
  const own = h('span', { className: 'own' }, icon('plus'), pick);
  const bs = Object.entries(colors).map(([c, name]) => h('button', { type: 'button', title: name, 'aria-label': name, style: `--c:${c}`, onclick: () => { set(c); done(); el.refresh(); } }));
  const el = h('div', { className: 'swatches' }, bs, own);
  el.refresh = () => {
    const v = get().toLowerCase(), keys = Object.keys(colors);
    keys.forEach((c, i) => bs[i].setAttribute('aria-pressed', c === v));
    pick.value = v; own.classList.toggle('on', !keys.includes(v)); own.style.setProperty('--c', v);
  };
  el.refresh();
  return el;
}

export function select(options, get, set, label) {
  const el = h('select', { 'aria-label': label, onchange: () => set(el.value) });
  const add = (parent, o) => { for (const [v, t] of Object.entries(o)) if (typeof t === 'object') { const g = h('optgroup', { label: v }); add(g, t); parent.append(g); } else parent.append(h('option', { value: v }, t)); };
  add(el, options);
  el.refresh = () => { el.value = get() ?? ''; }; el.refresh();
  return el;
}
export const section = (title, ...kids) => h('section', {}, title && h('h3', {}, title), ...kids);
