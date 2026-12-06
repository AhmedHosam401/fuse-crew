// world-room.js — the workshop the crew sits in (3D world). Only scenery: nothing here knows about the game.
//
// A closed room: wooden floor and a round rug under the crew, four walls (painted plaster over wooden boards), a ceiling with
// beams, and one lamp hanging over the bomb. That lamp is the main light and casts the shadows, so the room reads as a real place.
// Around the walls: a blueprint, a clock that really ticks, a pegboard with tools, crates, a window at night, a door, a fuse box.
// Everything sits along the walls, so it never stands between the players' eyes and the bomb or the other characters (they sit round
// a table in the middle of the room, under the lamp: world3d.js puts the table and the crew there).
// Everything is drawn with code (world-art.js), nothing is downloaded.
import * as THREE from '../vendor/three.module.min.js';
import { planksTex, plasterTex, boardsTex, rugTex, crateTex, blueprintTex, clockTex, signTex, canvasTex } from './world-art.js';

export const ROOM = { x0: -3.7, x1: 3.7, z0: -4.6, z1: 4.2, h: 4.4 };
export const CENTER = new THREE.Vector3(0, 0, (ROOM.z0 + ROOM.z1) / 2);   // the middle of the floor (the table stands there)
export const LAMP_AT = new THREE.Vector3(CENTER.x, 3.05, CENTER.z);  // the bulb of the hanging lamp, right over it
const LAMP_I = 16;                                                  // how strong it is (candela: three.js lights are physical)

// a soft "studio" around the scene, turned into reflections and fill light for shiny things (metal, the characters' glossy skin)
export function makeEnvMap(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const made = [];
  const box = (w, h, d, color, k, x, y, z, side) => {
    const geo = new THREE.BoxGeometry(w, h, d); const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: side || THREE.FrontSide });
    made.push(geo, mat); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); s.add(m);
  };
  box(12, 8, 12, 0x2a2f40, 1, 0, 2, 0, THREE.BackSide);              // the room around
  box(12, 0.1, 12, 0x3a2a1e, 1, 0, -1.9, 0);                          // a warm wooden floor below
  box(2.6, 0.1, 2.6, 0xffe1b0, 9, 0, 5.6, 0);                         // the lamp overhead
  box(0.1, 2.4, 3.4, 0x8fb0ff, 2.2, -5.9, 2.4, 0.5);                  // the window (cool night light)
  box(0.1, 1.6, 2.0, 0xffb878, 1.6, 5.9, 1.5, -2.5);                  // the desk lamp's warm corner
  const tex = pm.fromScene(s, 0.035).texture;
  pm.dispose(); made.forEach((o) => o.dispose());
  return tex;
}

export function buildRoom(kit, { hi = false } = {}) {
  const g = new THREE.Group();
  const lights = [];
  const ticks = [];
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const m = new THREE.Mesh(kit.geo(geo), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const rep = (t, x, y) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; };
  const W = ROOM.x1 - ROOM.x0; const D = ROOM.z1 - ROOM.z0; const CZ = (ROOM.z0 + ROOM.z1) / 2; const H = ROOM.h;

  // ---------------------------------------------------------------- floor, rug, ceiling
  const floor = add(new THREE.BoxGeometry(W, 0.3, D), kit.std(0xffffff, { map: rep(kit.tex(planksTex()), 2.2, 2.6), roughness: 0.74 }), 0, -0.15, CZ);
  floor.userData.noCast = true;
  const rug = add(new THREE.CircleGeometry(2.95, 72), kit.std(0xffffff, { map: kit.tex(rugTex()), roughness: 0.97 }), CENTER.x, 0.006, CENTER.z);
  rug.rotation.x = -Math.PI / 2; rug.userData.noCast = true;
  const ceilG = new THREE.Group(); g.add(ceilG);
  const ceil = add(new THREE.PlaneGeometry(W, D), kit.std(0x241c16, { map: rep(kit.tex(boardsTex(5, [60, 44, 32])), 4, 1), roughness: 1 }), 0, H, CZ, ceilG);
  ceil.rotation.x = Math.PI / 2; ceil.userData.noCast = true;
  const beamM = kit.std(0x3a2a1d, { roughness: 0.85 });
  [-2.4, 0, 2.4].forEach((x) => { add(new THREE.BoxGeometry(0.22, 0.24, D), beamM, x, H - 0.12, CZ, ceilG).userData.noCast = true; });

  // ---------------------------------------------------------------- the four walls (each in its own frame: x along the wall, z out of it)
  const wallM = kit.std(0xffffff, { map: rep(kit.tex(plasterTex('#3d4659')), 3, 2), roughness: 0.96 });
  const wainM = kit.std(0xffffff, { map: rep(kit.tex(boardsTex()), 5, 1), roughness: 0.82 });
  const trimM = kit.std(0x2b1d13, { roughness: 0.65 });
  function wall(len, x, z, ry) {
    const w = new THREE.Group(); w.position.set(x, 0, z); w.rotation.y = ry; g.add(w);
    add(new THREE.PlaneGeometry(len, H - 1.1), wallM, 0, 1.1 + (H - 1.1) / 2, 0, w);
    add(new THREE.PlaneGeometry(len, 1.1), wainM, 0, 0.55, 0.01, w);
    add(new THREE.BoxGeometry(len, 0.07, 0.07), trimM, 0, 1.12, 0.035, w);        // the rail on top of the boards
    add(new THREE.BoxGeometry(len, 0.16, 0.05), trimM, 0, 0.08, 0.03, w);         // the skirting board
    add(new THREE.BoxGeometry(len, 0.14, 0.12), trimM, 0, H - 0.07, 0.06, w);     // the cornice
    w.traverse((m) => { if (m.isMesh) m.userData.noCast = true; });
    return w;
  }
  const back = wall(W, 0, ROOM.z0, 0);                 // x = world x
  const front = wall(W, 0, ROOM.z1, Math.PI);          // x = world -x
  const left = wall(D, ROOM.x0, CZ, Math.PI / 2);      // x = world -z
  const right = wall(D, ROOM.x1, CZ, -Math.PI / 2);    // x = world z
  const zl = (z) => -(z - CZ); const zr = (z) => z - CZ;

  // ---------------------------------------------------------------- back wall: blueprint, clock, pegboard with tools, a shelf
  const flat = (w, h, map, parent, x, y, z = 0.02) => add(new THREE.PlaneGeometry(w, h), kit.std(0xffffff, { map: kit.tex(map), roughness: 0.9 }), x, y, z, parent);
  flat(1.36, 1.02, blueprintTex(), back, -2.35, 2.45);
  [[-2.97, 2.9], [-1.73, 2.9], [-2.97, 2.0], [-1.73, 2.0]].forEach(([x, y]) => add(new THREE.SphereGeometry(0.025, 8, 6), kit.std(0xc0392b), x, y, 0.04, back));
  // the clock: its hands follow the real time (a second hand that ticks makes the room feel alive)
  const clock = new THREE.Group(); clock.position.set(-0.8, 3.25, 0.04); back.add(clock);
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 40), kit.std(0x2b2f3a, { metalness: 0.6, roughness: 0.35 }), 0, 0, 0, clock).rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(0.35, 40), kit.std(0xffffff, { map: kit.tex(clockTex()), roughness: 0.6 }), 0, 0, 0.04, clock);
  const hand = (len, w, color, z) => { const p = new THREE.Group(); p.position.z = z; clock.add(p); add(new THREE.BoxGeometry(w, len, 0.01), kit.std(color), 0, len / 2 - 0.04, 0, p); return p; };
  const hH = hand(0.2, 0.035, 0x1d1a16, 0.05); const hM = hand(0.29, 0.024, 0x1d1a16, 0.055); const hS = hand(0.31, 0.01, 0xc62828, 0.06);
  ticks.push(() => {
    const d = new Date(); const s = d.getSeconds(); const m = d.getMinutes() + s / 60; const h = (d.getHours() % 12) + m / 60;
    hS.rotation.z = -(s / 60) * Math.PI * 2; hM.rotation.z = -(m / 60) * Math.PI * 2; hH.rotation.z = -(h / 12) * Math.PI * 2;
  });
  // the pegboard
  const peg = canvasTex(256, 160, (c, w, h) => {
    c.fillStyle = '#b59a6c'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(40,28,14,.55)';
    for (let x = 8; x < w; x += 14) for (let y = 8; y < h; y += 14) { c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2); c.fill(); }
  });
  flat(2.1, 1.3, peg, back, 1.95, 2.3, 0.03);
  const metal = kit.std(0x9aa1b5, { metalness: 0.85, roughness: 0.3 }); const grip = kit.std(0xb3261e, { roughness: 0.5 }); const gripY = kit.std(0xe0a526, { roughness: 0.5 });
  const tool = (x, y) => { const t = new THREE.Group(); t.position.set(x, y, 0.09); back.add(t); return t; };
  { const t = tool(1.15, 2.35); add(new THREE.BoxGeometry(0.06, 0.62, 0.025), metal, 0, -0.05, 0, t); add(new THREE.TorusGeometry(0.08, 0.03, 8, 16, Math.PI * 1.5), metal, 0, 0.3, 0, t).rotation.z = Math.PI * 0.75; }   // a wrench
  { const t = tool(1.55, 2.3); add(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 10), grip, 0, -0.2, 0, t); add(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), metal, 0, 0.14, 0, t); }   // a screwdriver
  { const t = tool(1.85, 2.3); add(new THREE.CylinderGeometry(0.045, 0.05, 0.26, 10), gripY, 0, -0.2, 0, t); add(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 8), metal, 0, 0.11, 0, t); }
  { const t = tool(2.3, 2.3); add(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 10), kit.std(0x6b4a2b, { roughness: 0.7 }), 0, -0.05, 0, t); add(new THREE.BoxGeometry(0.34, 0.1, 0.09), metal, 0, 0.28, 0, t); }   // a hammer
  { const t = tool(2.75, 2.35); [-1, 1].forEach((s) => { const a = add(new THREE.BoxGeometry(0.05, 0.5, 0.025), grip, s * 0.05, -0.05, 0, t); a.rotation.z = s * 0.18; }); add(new THREE.BoxGeometry(0.07, 0.16, 0.03), metal, 0, 0.26, 0, t); }   // pliers
  { const t = tool(1.95, 1.85); add(new THREE.TorusGeometry(0.17, 0.05, 10, 26), kit.std(0x2f7d4a, { roughness: 0.5 }), 0, 0, 0, t); add(new THREE.TorusGeometry(0.17, 0.05, 10, 26), kit.std(0xc0392b, { roughness: 0.5 }), 0.42, 0, 0, t); }   // coils of wire
  // a shelf under the blueprint, with tins and a little radio
  add(new THREE.BoxGeometry(1.5, 0.05, 0.34), trimM, -2.35, 1.55, 0.17, back);
  [[-2.95, 0x7f8c8d, 0.22], [-2.75, 0xc0392b, 0.18], [-2.58, 0x2980b9, 0.2]].forEach(([x, c, h]) => add(new THREE.CylinderGeometry(0.08, 0.08, h, 16), kit.std(c, { metalness: 0.5, roughness: 0.4 }), x, 1.575 + h / 2, 0.17, back));
  { const r = new THREE.Group(); r.position.set(-1.95, 1.72, 0.17); back.add(r);
    add(new THREE.BoxGeometry(0.62, 0.3, 0.22), kit.std(0x5a3d2a, { roughness: 0.6 }), 0, 0, 0, r);
    add(new THREE.CircleGeometry(0.1, 20), kit.std(0x1b1b1b), -0.15, 0, 0.111, r);
    add(new THREE.PlaneGeometry(0.24, 0.12), kit.basic(0xffc46b), 0.13, 0.04, 0.111, r);
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), metal, 0.24, 0.38, -0.05, r).rotation.z = -0.35; }

  // ---------------------------------------------------------------- crates and a barrel in the corners (on the floor, against the walls)
  const crate = (word, s, x, z, ry) => { const m = add(new THREE.BoxGeometry(s, s, s), kit.std(0xffffff, { map: kit.tex(crateTex(word)), roughness: 0.85 }), x, s / 2, z); m.rotation.y = ry; return m; };
  crate('TNT', 1.0, -3.05, -3.95, 0.12); crate('', 0.7, -3.15, -2.85, -0.2); crate('TNT', 0.62, -2.98, -3.92, 0.5).position.y = 1.31;
  crate('', 0.9, 3.1, -3.95, -0.15);
  { const b = add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 24), kit.std(0x2e6b3f, { metalness: 0.4, roughness: 0.55 }), 3.15, 0.55, 3.55);
    [0.2, 0.9].forEach((y) => add(new THREE.TorusGeometry(0.425, 0.025, 6, 28), kit.std(0x1e4a2b, { metalness: 0.5 }), 0, y - 0.55, 0, b).rotation.x = Math.PI / 2); }

  // ---------------------------------------------------------------- left wall: a window at night (with its cool light) and a radiator
  { const w = new THREE.Group(); w.position.set(zl(0.4), 2.35, 0); left.add(w);
    const night = canvasTex(128, 128, (c, ww, hh) => {
      const gr = c.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#0b1636'); gr.addColorStop(1, '#2a3f78'); c.fillStyle = gr; c.fillRect(0, 0, ww, hh);
      c.fillStyle = 'rgba(255,255,255,.85)'; [[20, 18], [70, 30], [104, 12], [40, 52], [96, 60]].forEach(([x, y]) => c.fillRect(x, y, 2, 2));
      c.fillStyle = '#0a0f1f'; c.beginPath(); c.moveTo(0, 128); c.lineTo(0, 96); c.lineTo(30, 84); c.lineTo(52, 100); c.lineTo(84, 80); c.lineTo(128, 98); c.lineTo(128, 128); c.fill();
      c.fillStyle = '#f5e6a8'; c.beginPath(); c.arc(92, 30, 10, 0, Math.PI * 2); c.fill();
    });
    add(new THREE.PlaneGeometry(1.7, 1.3), kit.basic(0xffffff, { map: kit.tex(night) }), 0, 0, 0.01, w);
    const fr = kit.std(0xe8e2d4, { roughness: 0.6 });
    [[0, 0.68, 1.86, 0.08], [0, -0.68, 1.86, 0.08], [0.9, 0, 0.08, 1.44], [-0.9, 0, 0.08, 1.44], [0, 0, 0.05, 1.3], [0, 0, 1.7, 0.05]].forEach(([x, y, ww, hh]) => add(new THREE.BoxGeometry(ww, hh, 0.08), fr, x, y, 0.05, w));
    add(new THREE.BoxGeometry(2.0, 0.06, 0.22), fr, 0, -0.74, 0.1, w);                   // the sill
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(1.74, 0.035, 0.02), kit.std(0xd9d2c0, { roughness: 0.7 }), 0, 0.62 - i * 0.05, 0.1, w);   // blinds, half up
    const rad = new THREE.Group(); rad.position.set(zl(0.4), 0.62, 0.1); left.add(rad);
    for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.11, 0.74, 0.12), kit.std(0xcfd3da, { metalness: 0.4, roughness: 0.4 }), -0.6 + i * 0.15, 0, 0, rad);
    const moon = new THREE.PointLight(0x8fa8ff, 2.2, 6, 2); moon.position.set(ROOM.x0 + 0.6, 2.4, 0.4); g.add(moon); lights.push(moon);
  }

  // ---------------------------------------------------------------- right wall: a metal cabinet, a fuse box with a warning sign and cables
  { const cab = new THREE.Group(); cab.position.set(zr(-2.0), 0, 0.3); right.add(cab);
    const cm = kit.std(0x4d5b6e, { metalness: 0.55, roughness: 0.45 });
    add(new THREE.BoxGeometry(1.2, 1.9, 0.55), cm, 0, 0.95, 0, cab);
    add(new THREE.BoxGeometry(0.02, 1.8, 0.01), kit.std(0x2a323e), 0, 0.95, 0.28, cab);
    [-0.08, 0.08].forEach((x) => add(new THREE.BoxGeometry(0.04, 0.22, 0.04), metal, x, 1.05, 0.3, cab));
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.36, 0.02, 0.01), kit.std(0x2a323e), -0.32, 1.65 - i * 0.05, 0.281, cab);
    const box = new THREE.Group(); box.position.set(zr(1.0), 2.05, 0.1); right.add(box);
    add(new THREE.BoxGeometry(0.8, 1.0, 0.2), kit.std(0x8a9099, { metalness: 0.6, roughness: 0.4 }), 0, 0, 0, box);
    add(new THREE.PlaneGeometry(0.62, 0.39), kit.std(0xffffff, { map: kit.tex(signTex('خطر')), roughness: 0.7 }), 0, 0.12, 0.101, box);
    add(new THREE.BoxGeometry(0.12, 0.2, 0.08), kit.std(0x1b1b1b), 0.25, -0.3, 0.12, box);
    [-0.2, -0.05, 0.1].forEach((x, i) => {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.5, 0), new THREE.Vector3(x + 0.05, 1.2, 0.05), new THREE.Vector3(x - 0.02, 2.4, 0)]);
      add(new THREE.TubeGeometry(curve, 16, 0.025, 6, false), kit.std([0x1b1b1b, 0xb3261e, 0x2b6cb0][i], { roughness: 0.6 }), 0, 0, 0, box);
    });
  }

  // ---------------------------------------------------------------- front wall: the door, the exit light, a framed photo
  { const door = new THREE.Group(); door.position.set(-2.3, 0, 0.02); front.add(door);        // world x ≈ 2.3
    add(new THREE.PlaneGeometry(1.15, 2.3), kit.std(0xffffff, { map: kit.tex(boardsTex(23, [110, 70, 42])), roughness: 0.7 }), 0, 1.15, 0.03, door);
    const fr = kit.std(0x2b1d13, { roughness: 0.6 });
    [[0, 2.34, 1.31, 0.1], [-0.62, 1.17, 0.08, 2.34], [0.62, 1.17, 0.08, 2.34]].forEach(([x, y, w, h]) => add(new THREE.BoxGeometry(w, h, 0.1), fr, x, y, 0.05, door));
    add(new THREE.SphereGeometry(0.05, 12, 8), kit.std(0xd4a63a, { metalness: 0.9, roughness: 0.25 }), 0.42, 1.1, 0.1, door);
    add(new THREE.BoxGeometry(0.4, 0.16, 0.05), kit.basic(0x2bd46b), 0, 2.62, 0.05, door);
    const ph = canvasTex(160, 128, (c, w, h) => {
      c.fillStyle = '#d9c9a3'; c.fillRect(0, 0, w, h); c.fillStyle = '#6d8fb0'; c.fillRect(10, 10, w - 20, h * 0.55);
      c.fillStyle = '#4a6b3a'; c.fillRect(10, 10 + h * 0.55, w - 20, h * 0.3); [['#fb9250', 50], ['#4fd1c1', 80], ['#a99cf7', 110]].forEach(([col, x]) => { c.fillStyle = col; c.beginPath(); c.arc(x, 76, 14, 0, Math.PI * 2); c.fill(); });
    });
    add(new THREE.BoxGeometry(0.74, 0.6, 0.04), kit.std(0x2b1d13), 1.6, 2.2, 0.02, front);
    flat(0.62, 0.48, ph, front, 1.6, 2.2, 0.045);
    add(new THREE.BoxGeometry(1.4, 0.05, 0.3), trimM, 1.6, 1.55, 0.15, front);
    add(new THREE.CylinderGeometry(0.12, 0.1, 0.22, 16), kit.std(0xb5552f, { roughness: 0.8 }), 1.2, 1.685, 0.15, front);
    add(new THREE.SphereGeometry(0.2, 14, 10), kit.std(0x3f7d3a, { roughness: 0.9 }), 1.2, 1.9, 0.15, front).scale.set(1, 0.8, 1);
  }

  // ---------------------------------------------------------------- the old props near the crew: a mug, papers, the desk lamp in the back corner
  add(new THREE.CylinderGeometry(0.16, 0.14, 0.26, 20), kit.std(0xd8d4c8, { roughness: 0.4 }), -3.3, 0.13, 0.3);
  add(new THREE.BoxGeometry(0.7, 0.05, 0.9), kit.std(0xece6d2), 3.0, 0.025, 2.6).rotation.y = 0.3;
  add(new THREE.BoxGeometry(0.66, 0.05, 0.86), kit.std(0xe2dcc6), 3.02, 0.075, 2.58).rotation.y = 0.2;
  const lampG = new THREE.Group(); lampG.position.set(3.2, 0, -2.6); g.add(lampG);
  add(new THREE.CylinderGeometry(0.28, 0.32, 0.08, 20), kit.std(0x2b3046, { metalness: 0.6 }), 0, 0.04, 0, lampG);
  add(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 8), kit.std(0x2b3046, { metalness: 0.6 }), 0, 0.8, 0, lampG);
  add(new THREE.ConeGeometry(0.34, 0.36, 24, 1, true), kit.std(0xfacc6b, { side: THREE.DoubleSide, emissive: 0x7a5a10, emissiveIntensity: 0.5 }), 0, 1.6, 0.05, lampG);
  add(new THREE.SphereGeometry(0.11, 12, 8), kit.basic(0xfff0b0), 0, 1.5, 0.05, lampG);
  const corner = new THREE.PointLight(0xffb766, 9, 7, 1.6); corner.position.set(3.0, 1.9, -2.4); g.add(corner); lights.push(corner);

  // ---------------------------------------------------------------- the lamp hanging over the bomb: the main light and the shadows
  const hang = new THREE.Group(); hang.position.set(LAMP_AT.x, H, LAMP_AT.z); g.add(hang);
  const cordLen = H - LAMP_AT.y - 0.18;
  add(new THREE.CylinderGeometry(0.012, 0.012, cordLen, 6), kit.std(0x111111), 0, -cordLen / 2, 0, hang).userData.noCast = true;
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), kit.std(0x1c1c1c, { metalness: 0.5 }), 0, -0.02, 0, hang).userData.noCast = true;
  const shade = new THREE.Group(); shade.position.y = -cordLen; hang.add(shade);
  const enamel = kit.std(0x2f5e4e, { metalness: 0.35, roughness: 0.4, side: THREE.DoubleSide });
  const lathe = new THREE.LatheGeometry([new THREE.Vector2(0.05, 0.06), new THREE.Vector2(0.09, 0.04), new THREE.Vector2(0.16, -0.06), new THREE.Vector2(0.36, -0.22), new THREE.Vector2(0.42, -0.27)], 32);
  const sh = add(lathe, enamel, 0, 0, 0, shade); sh.userData.noCast = true;
  const inner = add(new THREE.LatheGeometry([new THREE.Vector2(0.088, 0.035), new THREE.Vector2(0.158, -0.062), new THREE.Vector2(0.355, -0.218), new THREE.Vector2(0.413, -0.262)], 32), kit.basic(0xfff1cf, { side: THREE.BackSide }), 0, 0, 0, shade);
  inner.userData.noCast = true;
  const bulb = add(new THREE.SphereGeometry(0.085, 16, 12), kit.basic(0xfff6dc), 0, -0.13, 0, shade); bulb.userData.noCast = true;
  const glowTex = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,236,190,.9)'); gr.addColorStop(0.35, 'rgba(255,214,150,.25)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  const glow = new THREE.Sprite(kit.own(new THREE.SpriteMaterial({ map: kit.tex(glowTex), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  glow.scale.setScalar(1.1); glow.position.y = -0.18; shade.add(glow);
  const spot = new THREE.SpotLight(0xffe3b8, LAMP_I, 9, 0.92, 0.55, 1.6);
  spot.position.set(0, -0.16, 0); shade.add(spot);
  const target = new THREE.Object3D(); target.position.set(0, -LAMP_AT.y, 0); shade.add(target); spot.target = target;
  spot.castShadow = true;
  spot.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
  spot.shadow.camera.near = 0.3; spot.shadow.camera.far = 8;
  spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.025; spot.shadow.radius = 3;
  lights.push(spot);

  // ---------------------------------------------------------------- dust drifting in the light of the lamp
  const N = hi ? 90 : 50;
  const dg = new THREE.BufferGeometry(); const dp = new Float32Array(N * 3); const seeds = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { seeds[i * 3] = Math.random(); seeds[i * 3 + 1] = Math.random(); seeds[i * 3 + 2] = Math.random(); }
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); kit.own(dg);
  const dust = new THREE.Points(dg, kit.own(new THREE.PointsMaterial({ color: 0xffe2b0, size: 0.022, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })));
  dust.frustumCulled = false; g.add(dust);

  let flicker = 0;
  return {
    group: g, lights, spot, bulb, glow, dust,
    // a mistake makes the lamp shake and flicker for a moment
    jolt(k = 1) { flicker = Math.max(flicker, k); },
    // cam: where the camera is. A wall (or the ceiling) between the camera and the room is hidden: the Mute reads his book from
    // a camera far behind the back wall, and must see through it
    tick(t, dt, cam) {
      if (cam) {
        back.visible = cam.z > ROOM.z0; front.visible = cam.z < ROOM.z1; left.visible = cam.x > ROOM.x0; right.visible = cam.x < ROOM.x1;
        ceilG.visible = cam.y < H;
      }
      ticks.forEach((f) => f());
      flicker = Math.max(0, flicker - dt * 1.6);
      hang.rotation.z = Math.sin(t * 0.7) * 0.025 + Math.sin(t * 13) * 0.06 * flicker;
      hang.rotation.x = Math.cos(t * 0.53) * 0.02 + Math.cos(t * 11) * 0.05 * flicker;
      const fl = flicker > 0.05 && Math.random() < flicker * 0.5 ? 0.25 : 1;
      spot.intensity = LAMP_I * fl; bulb.visible = fl > 0.5; glow.material.opacity = fl;
      for (let i = 0; i < N; i++) {
        const a = seeds[i * 3]; const b = seeds[i * 3 + 1]; const c = seeds[i * 3 + 2];
        const y = 0.3 + ((b * 2.6 + t * (0.03 + c * 0.04)) % 2.6);
        const r = (0.3 + a * 1.6) * (y / 3.0 + 0.25); const ang = a * 40 + t * 0.05 * (c - 0.5);
        dp[i * 3] = LAMP_AT.x + Math.cos(ang) * r + Math.sin(t * 0.3 + a * 9) * 0.08; dp[i * 3 + 1] = y; dp[i * 3 + 2] = LAMP_AT.z + Math.sin(ang) * r;
      }
      dg.attributes.position.needsUpdate = true;
    },
  };
}
