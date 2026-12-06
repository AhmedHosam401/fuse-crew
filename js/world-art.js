// world-art.js — little textures and helpers for the 3D world (everything is drawn here, nothing is downloaded).
import * as THREE from '../vendor/three.module.min.js';
import { BR } from './senses.js';

export const FONT = '"Cairo", "Segoe UI", system-ui, sans-serif';

// a canvas turned into a texture
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function labelTex(text, { fg = '#fff', bg = null, w = 128, h = 128, size = 80, weight = 800, radius = 18, stroke = null } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; rr(g, 0, 0, w, h, radius); g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 6; rr(g, 3, 3, w - 6, h - 6, radius); g.stroke(); }
    g.fillStyle = fg; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(text), w / 2, h / 2 + size * 0.06);
  });
}
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// braille: the number sign (dots 3-4-5-6) and one cell per digit. Dots: 1 2 3 down the left, 4 5 6 down the right.
const DOT = { 1: [0, 0], 2: [0, 1], 3: [0, 2], 4: [1, 0], 5: [1, 1], 6: [1, 2] };
export function brailleTex(n, { on = '#ffffff', off = 'rgba(255,255,255,.2)', bg = null } = {}) {
  const cells = [[3, 4, 5, 6], ...String(n).split('').map((d) => BR[d])];
  const cw = 56; const w = cells.length * cw + 20; const h = 110;
  return { w, h, tex: canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; rr(g, 0, 0, w, h, 16); g.fill(); }
    cells.forEach((cell, ci) => {
      for (let d = 1; d <= 6; d++) {
        const [cx, cy] = DOT[d]; const lit = cell.includes(d);
        g.fillStyle = lit ? on : off;
        g.beginPath(); g.arc(10 + ci * cw + 14 + cx * 24, 18 + cy * 37, lit ? 9 : 4, 0, Math.PI * 2); g.fill();
      }
    });
  }) };
}

// the eight symbols, drawn as shapes (no font needed)
export function drawSymbol(g, sym, cx, cy, r) {
  g.beginPath();
  const poly = (pts) => { pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * r, cy + y * r) : g.moveTo(cx + x * r, cy + y * r))); g.closePath(); };
  switch (sym) {
    case '★': poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const k = i % 2 ? 0.42 : 1; return [Math.cos(a) * k, Math.sin(a) * k]; })); break;
    case '◆': poly([[0, -1], [0.78, 0], [0, 1], [-0.78, 0]]); break;
    case '●': g.arc(cx, cy, r * 0.88, 0, Math.PI * 2); break;
    case '▲': poly([[0, -0.95], [0.95, 0.75], [-0.95, 0.75]]); break;
    case '■': poly([[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]); break;
    case '♥':
      g.moveTo(cx, cy + r * 0.9); g.bezierCurveTo(cx - r * 1.35, cy + r * 0.1, cx - r * 0.85, cy - r * 1.0, cx, cy - r * 0.35);
      g.bezierCurveTo(cx + r * 0.85, cy - r * 1.0, cx + r * 1.35, cy + r * 0.1, cx, cy + r * 0.9); break;
    case '✚': poly([[-0.3, -0.95], [0.3, -0.95], [0.3, -0.3], [0.95, -0.3], [0.95, 0.3], [0.3, 0.3], [0.3, 0.95], [-0.3, 0.95], [-0.3, 0.3], [-0.95, 0.3], [-0.95, -0.3], [-0.3, -0.3]]); break;
    case '☾':
      g.arc(cx, cy, r * 0.9, -Math.PI * 0.62, Math.PI * 0.62, false);
      g.arc(cx + r * 0.42, cy, r * 0.72, Math.PI * 0.55, -Math.PI * 0.55, true); break;
    default: g.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  }
  g.fill();
}
export function symbolTex(sym, { fg = '#1b1f2e', bg = '#e9e4d2', size = 192 } = {}) {
  return canvasTex(size, size, (g) => {
    g.fillStyle = bg; rr(g, 0, 0, size, size, 28); g.fill();
    g.fillStyle = fg; drawSymbol(g, sym, size / 2, size / 2, size * 0.32);
  });
}

// a dark green LCD with a glowing number (the Deaf's code screens)
export function lcdTex(digit, name, frame) {
  return canvasTex(192, 256, (g, w, h) => {
    g.fillStyle = '#06130c'; g.fillRect(0, 0, w, h);
    g.fillStyle = frame; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
    g.shadowColor = '#6fffa8'; g.shadowBlur = 26; g.fillStyle = '#e8fff0';
    g.font = `900 150px ui-monospace, Menlo, Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(digit), w / 2, h / 2 - 8);
    g.shadowBlur = 0; g.fillStyle = '#cfd4ea'; g.font = `800 30px ${FONT}`;
    g.fillText(name, w / 2, h - 40);
  });
}

// the bomb's red 7-segment-ish time display; call draw(text) whenever the text changes
export function ledScreen(w = 256, h = 96) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  let last = null;
  return {
    tex,
    draw(text, color = '#ff5a4d') {
      if (last === text + color) return; last = text + color;
      g.fillStyle = '#0b130d'; g.fillRect(0, 0, w, h);
      if (text) { g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.font = `800 ${h * 0.72}px ui-monospace, Menlo, Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); g.shadowBlur = 0; }
      tex.needsUpdate = true;
    },
  };
}

export function hazardTex() {
  return canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#facc15'; g.fillRect(0, 0, w, h); g.fillStyle = '#12141c';
    for (let x = -h; x < w + h; x += 40) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 20, h); g.lineTo(x + 20 + h, 0); g.lineTo(x + h, 0); g.fill(); }
  });
}

// ---------------------------------------------------------------- the room's surfaces (all drawn here, tileable where it matters)
// a tiny repeatable random, so a texture looks the same on every phone
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// wooden floor boards: planks of slightly different shades, seams, grain, a few knots
export function planksTex(seed = 7) {
  const r = rng(seed);
  return canvasTex(512, 512, (g, w, h) => {
    const rows = 8; const ph = h / rows;
    for (let i = 0; i < rows; i++) {
      let x = -r() * 200;
      while (x < w) {
        const len = 160 + r() * 220; const tone = 0.82 + r() * 0.3;
        g.fillStyle = `rgb(${Math.round(118 * tone)},${Math.round(82 * tone)},${Math.round(56 * tone)})`; g.fillRect(x, i * ph, len, ph);
        for (let k = 0; k < 14; k++) {                                   // grain lines along the plank
          g.strokeStyle = `rgba(${r() < 0.5 ? '40,24,12' : '255,220,170'},${0.05 + r() * 0.08})`; g.lineWidth = 1 + r() * 1.5;
          const y = i * ph + 3 + r() * (ph - 6); g.beginPath(); g.moveTo(x, y);
          g.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 6, x + len * 0.7, y + (r() - 0.5) * 6, x + len, y + (r() - 0.5) * 3); g.stroke();
        }
        if (r() < 0.35) { const kx = x + 20 + r() * (len - 40); const ky = i * ph + ph / 2 + (r() - 0.5) * ph * 0.4; g.fillStyle = 'rgba(50,28,14,.45)'; g.beginPath(); g.ellipse(kx, ky, 6 + r() * 5, 3 + r() * 2, 0, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = 'rgba(25,14,6,.75)'; g.fillRect(x, i * ph, 2, ph);   // the joint between two planks
        x += len;
      }
      g.fillStyle = 'rgba(20,12,6,.8)'; g.fillRect(0, i * ph, w, 2);      // the seam between two rows
    }
  });
}

// a painted plaster wall: soft blotches and a fine speckle, so a big flat wall does not look like plastic
export function plasterTex(base = '#3a4152', seed = 3) {
  const r = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.015 + r() * 0.03})`; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 40, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 1, 1); }
  });
}

// vertical wooden wall boards (the lower part of the walls, the door)
export function boardsTex(seed = 11, tint = [92, 64, 44]) {
  const r = rng(seed);
  return canvasTex(256, 256, (g, w, h) => {
    const n = 6; const bw = w / n;
    for (let i = 0; i < n; i++) {
      const k = 0.85 + r() * 0.25; g.fillStyle = `rgb(${Math.round(tint[0] * k)},${Math.round(tint[1] * k)},${Math.round(tint[2] * k)})`; g.fillRect(i * bw, 0, bw, h);
      for (let j = 0; j < 8; j++) { g.strokeStyle = `rgba(30,18,8,${0.06 + r() * 0.08})`; g.lineWidth = 1; const x = i * bw + 4 + r() * (bw - 8); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 6, h); g.stroke(); }
      g.fillStyle = 'rgba(15,8,4,.7)'; g.fillRect(i * bw, 0, 2, h);
    }
  });
}

// a round woven rug: rings of colour with a soft fringe
export function rugTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2; const cy = h / 2;
    const rings = ['#6b2f2a', '#8a3b2f', '#c9a15a', '#7a3329', '#2f4a5c', '#8a3b2f', '#c9a15a', '#5a2622'];
    rings.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, w / 2 - 8 - i * 28, 0, Math.PI * 2); g.fill(); });
    for (let a = 0; a < 360; a += 6) {                                   // a pattern of little diamonds on one ring
      const rr = w / 2 - 8 - 2.5 * 28; const x = cx + Math.cos((a * Math.PI) / 180) * rr; const y = cy + Math.sin((a * Math.PI) / 180) * rr;
      g.fillStyle = '#e8d3a0'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.fill();
    }
    const r = rng(5);
    for (let i = 0; i < 9000; i++) { const a = r() * Math.PI * 2; const d = r() * (w / 2 - 8); g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,210'},${0.05 + r() * 0.07})`; g.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2, 1); }
  });
}

// a wooden crate side with a stencilled word
export function crateTex(word = 'TNT') {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a6a43'; g.fillRect(0, 0, w, h);
    const r = rng(word.length * 31);
    for (let i = 0; i < 5; i++) { const k = 0.85 + r() * 0.25; g.fillStyle = `rgb(${Math.round(138 * k)},${Math.round(106 * k)},${Math.round(67 * k)})`; g.fillRect(0, i * 51, w, 49); g.fillStyle = 'rgba(30,18,8,.55)'; g.fillRect(0, i * 51 + 49, w, 2); }
    g.fillStyle = '#5c4329'; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22); g.fillRect(0, 0, 22, h); g.fillRect(w - 22, 0, 22, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.08);
    g.fillStyle = 'rgba(25,20,15,.78)'; g.font = `900 72px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 0, 4); g.restore();
  });
}

// a blueprint pinned to the wall: a grid and a drawing of a bomb with its wires
export function blueprintTex() {
  return canvasTex(384, 288, (g, w, h) => {
    g.fillStyle = '#1d4f86'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#e8f1ff'; g.lineWidth = 3;
    g.strokeRect(70, 90, 170, 120); g.strokeRect(90, 110, 130, 50);
    g.beginPath(); g.arc(155, 185, 12, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(240, 110); g.bezierCurveTo(290, 80, 300, 40, 330, 50); g.stroke();
    g.lineWidth = 2; [120, 140, 160, 180].forEach((x) => { g.beginPath(); g.moveTo(x, 160); g.lineTo(x, 210); g.stroke(); });
    g.setLineDash([6, 5]); g.beginPath(); g.moveTo(40, 230); g.lineTo(270, 230); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e8f1ff'; g.font = `800 20px ${FONT}`; g.fillText('MK-3', 260, 250); g.font = `600 13px ${FONT}`; g.fillText('FUSE · 3 WIRES · LCD', 40, 40);
  });
}

// brushed metal: fine horizontal streaks (the bomb's case and panel)
export function brushedTex(base = '#5b6175') {
  const r = rng(17);
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.025 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 20 + r() * 120, 1); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`; g.lineWidth = 1; const x = r() * w; const y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 8); g.stroke(); }
  });
}

// a clock face (the hands are separate objects, so they can move)
export function clockTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f3ecdc'; g.beginPath(); g.arc(w / 2, h / 2, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#26211a';
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2; const big = i % 5 === 0; const r1 = big ? 96 : 104;
      g.save(); g.translate(w / 2, h / 2); g.rotate(a); g.fillRect(-(big ? 3 : 1), -116, big ? 6 : 2, 116 - r1); g.restore();
    }
    g.font = `800 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    [12, 3, 6, 9].forEach((n, i) => { const a = (i / 4) * Math.PI * 2 - Math.PI / 2; g.fillText(String(n), w / 2 + Math.cos(a) * 76, h / 2 + Math.sin(a) * 76); });
  });
}

// a red warning sign
export function signTex(text = 'DANGER') {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c62828'; g.fillRect(8, 8, w - 16, 58);
    g.fillStyle = '#fff'; g.font = `900 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 39);
    g.fillStyle = '#1b1b1b'; g.font = `800 24px ${FONT}`; g.fillText('HIGH VOLTAGE', w / 2, 100);
    g.beginPath(); g.moveTo(w / 2 - 10, 118); g.lineTo(w / 2 + 6, 118); g.lineTo(w / 2 - 2, 134); g.lineTo(w / 2 + 10, 134); g.lineTo(w / 2 - 12, 156); g.lineTo(w / 2 - 4, 138); g.lineTo(w / 2 - 14, 138); g.closePath(); g.fill();
  });
}

// everything made for one module / one scene, freed together
// (flat "basic" materials are screens, labels and glows: they keep their exact colours, the camera's tone mapping does not touch them)
export function makeKit() {
  const items = [];
  const own = (o) => { items.push(o); return o; };
  return {
    own,
    std: (color, o = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, ...o })),
    phys: (color, o = {}) => own(new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0, ...o })),
    basic: (color, o = {}) => own(new THREE.MeshBasicMaterial({ color, toneMapped: false, ...o })),
    geo: (g) => own(g),
    tex: (t) => own(t),
    dispose() { items.forEach((o) => { try { o.dispose && o.dispose(); } catch (e) { /* ignore */ } }); items.length = 0; },
  };
}
