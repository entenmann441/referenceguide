// Bildausgabe: PNG, PDF, Ansichtenblatt, Bildraster.
import * as THREE from 'three';

export const GUIDES = { none: 'Keins', thirds: 'Drittel', cross: 'Mitte', diag: 'Diagonalen', squares: 'Quadrate' };
export const PAPERS = { a4: ['A4', 210, 297], a3: ['A3', 297, 420], a5: ['A5', 148, 210], letter: ['Letter', 215.9, 279.4] };

/** Zeichnet Hilfslinien über ein Bild; dient der Anzeige und dem Export. */
export function drawGuide(ctx, w, h, type, px = 1) {
  if (type === 'none') return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineWidth = 1.2 * px; ctx.strokeStyle = 'rgba(214,64,43,.75)';
  ctx.beginPath();
  const l = (a, b, c, d) => { ctx.moveTo(a, b); ctx.lineTo(c, d); };
  if (type === 'thirds') for (const t of [1 / 3, 2 / 3]) { l(w * t, 0, w * t, h); l(0, h * t, w, h * t); }
  if (type === 'cross') { l(w / 2, 0, w / 2, h); l(0, h / 2, w, h / 2); }
  if (type === 'diag') { l(0, 0, w, h); l(w, 0, 0, h); l(w / 2, 0, w / 2, h); l(0, h / 2, w, h / 2); }
  if (type === 'squares') { const s = Math.min(w, h) / 6; for (let x = s; x < w - 1; x += s) l(x, 0, x, h); for (let y = s; y < h - 1; y += s) l(0, y, w, y); }
  ctx.stroke(); ctx.restore();
}

/** Baut das fertige Bild. long: längere Seite in Pixeln. */
export function compose(app, o) {
  const st = app.stage, ratio = o.ratio || st.frame.w / st.frame.h;
  const max = Math.min(o.long, st.renderer.capabilities.maxTextureSize);
  const w = Math.round(ratio >= 1 ? max : max * ratio), h = Math.round(ratio >= 1 ? max / ratio : max);
  let out;
  if (o.sheet) {
    out = document.createElement('canvas'); out.width = w; out.height = h;
    const ctx = out.getContext('2d'), cols = ratio > 1.15 ? 4 : 2, rows = 4 / cols, cw = Math.floor(w / cols), ch = Math.floor(h / rows);
    const cam = st.cameraState(), box = app.bounds();
    if (!o.transparent) { ctx.fillStyle = app.doc.scene.bg; ctx.fillRect(0, 0, w, h); }
    try {
      [['Vorne', 0], ['Dreiviertel', 40], ['Seite', 90], ['Hinten', 180]].forEach(([name, az], i) => {
        const damp = st.controls.enableDamping; st.controls.enableDamping = false;
        st.look(az, 4); st.camera.aspect = cw / ch; st.fit(box);
        const x = (i % cols) * cw, y = Math.floor(i / cols) * ch, s = Math.max(w, h) / 1000;
        ctx.drawImage(app.capture(cw, ch, o), x, y);
        st.controls.enableDamping = damp;
        ctx.font = `500 ${15 * s}px "Rubik Variable", sans-serif`;
        const tw = ctx.measureText(name).width;
        ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect(x + 12 * s, y + 12 * s, tw + 22 * s, 27 * s, 14 * s); ctx.fill();
        ctx.fillStyle = '#23262b'; ctx.fillText(name, x + 23 * s, y + 31 * s);
        if (o.guide !== 'none') { ctx.save(); ctx.translate(x, y); drawGuide(ctx, cw, ch, o.guide, s); ctx.restore(); }
      });
    } finally { st.setCamera(cam); }
  } else {
    out = app.capture(w, h, o);
    drawGuide(out.getContext('2d'), w, h, o.guide, h / st.frame.h);
  }
  if (o.gray) {
    const ctx = out.getContext('2d'), rows = 256;
    for (let y = 0; y < h; y += rows) {
      const n = Math.min(rows, h - y), im = ctx.getImageData(0, y, w, n), a = im.data;
      for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
      ctx.putImageData(im, 0, y);
    }
  }
  return out;
}

const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild ist zu groß für diesen Browser'))), type, q));
export const png = (canvas) => toBlob(canvas, 'image/png');

/** Einseitiges PDF mit dem Bild, mittig auf dem Papier. */
export async function pdf(canvas, paper, margin) {
  const flat = document.createElement('canvas'); flat.width = canvas.width; flat.height = canvas.height;
  const c = flat.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, flat.width, flat.height); c.drawImage(canvas, 0, 0);
  const jpg = new Uint8Array(await (await toBlob(flat, 'image/jpeg', 0.94)).arrayBuffer());
  const mm = 72 / 25.4, wide = canvas.width > canvas.height;
  let [, pw, ph] = PAPERS[paper]; if (wide) [pw, ph] = [ph, pw];
  const W = pw * mm, H = ph * mm, m = margin ? 10 * mm : 0, k = Math.min((W - 2 * m) / canvas.width, (H - 2 * m) / canvas.height);
  const iw = canvas.width * k, ih = canvas.height * k, f = (n) => n.toFixed(2);
  const draw = `q ${f(iw)} 0 0 ${f(ih)} ${f((W - iw) / 2)} ${f((H - ih) / 2)} cm /Im0 Do Q`;
  const enc = new TextEncoder(), parts = [], at = [0]; let size = 0;
  const put = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (body, stream) => { at.push(size); put(`${at.length - 1} 0 obj\n${body}\n`); if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); } put('endobj\n'); };
  put('%PDF-1.4\n%'); put(new Uint8Array([226, 227, 207, 211, 10]));
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  obj(`<< /Length ${draw.length} >>`, draw);
  obj(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  const xref = size;
  put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

/** Speichert eine Datei. Auf claude.ai läuft das über die Download-Schnittstelle der Seite. */
export async function saveFile(blob, filename) {
  if (window.claude?.use) {
    const d = await window.claude.use('downloads');
    if (!d) throw new Error('Speichern ist in dieser Ansicht nicht möglich');
    try { await d.save({ filename, data: blob }); return true; } catch (e) { if (e?.code === 'declined') return false; throw new Error('Speichern ist in dieser Ansicht nicht möglich'); }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}
