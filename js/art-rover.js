'use strict';
// Carro lunar: peças em 3D local (f = frente, s = lado, u = altura, em px) projetadas na tela,
// então ele pode apontar para qualquer ângulo e inclinar com o terreno.

const RV = {
  white: hex('#3a3e4a', '#858b9b', '#d5d7dc', '#ffffff'), dark: hex('#0f1118', '#2c303c', '#545a69', '#8a90a0'),
  orange: hex('#5c240b', '#b84d14', '#ff7a2f', '#ffb98a'), gold: hex('#3d240b', '#8a581d', '#d09238', '#ffe2a0'), grey: hex('#1c1f28', '#4b505f', '#8a90a0', '#c5cad4'),
};

/* o: a      direção (ângulo na tela, sem o achatamento)
      steer  esterço das rodas da frente; spin = giro das rodas
      pitch, tilt  inclinação do terreno; bounce = suspensão em px
      driver dados do astronauta ou null; t, brake, on */
function drawRover(g, o) {
  const up = o.up || {};
  const fx = Math.cos(o.a), fy = Math.sin(o.a), pi = o.pitch || 0, ti = o.tilt || 0, bo = o.bounce || 0, t = o.t || 0;
  const raw = (f, s, u) => [f * fx - s * fy, (f * fy + s * fx) * 0.5 - u * 0.92 - (f * pi + s * ti)], P = (f, s, u) => raw(f, s, u + bo), Z = (f, s) => f * fy + s * fx;
  const tone = (pal, nf, ns, nu) => ramp3(pal, 0.2 + Math.max(0, (nf * fx - ns * fy) * ROCK_L[0] + (nf * fy + ns * fx) * ROCK_L[1] + nu * ROCK_L[2]) * 0.86 + nu * 0.12);
  const parts = [], add = (z, fn) => parts.push([z, fn]);
  const bx = (f0, f1, s0, s1, u0, u1, pal) => {
    for (const [nf, ns, a, b] of [[1, 0, [f1, s0], [f1, s1]], [-1, 0, [f0, s0], [f0, s1]], [0, 1, [f0, s1], [f1, s1]], [0, -1, [f0, s0], [f1, s0]]]) {
      if (nf * fy + ns * fx <= 0.01) continue; const c = tone(pal, nf, ns, 0); poly(g, [P(...a, u0), P(...b, u0), P(...b, u1), P(...a, u1)], c, c, 0.5);
    }
    const c = tone(pal, 0, 0, 1); poly(g, [P(f0, s0, u1), P(f1, s0, u1), P(f1, s1, u1), P(f0, s1, u1)], c, c, 0.5);
  };

  // rodas de malha metálica com para-lamas
  for (const f of [-25, 25]) for (const s of [-22, 22]) {
    const d = f > 0 ? o.steer || 0 : 0, cd = Math.cos(d), sd = Math.sin(d), R = 11, near = -sd * fy + cd * fx >= 0 ? 1 : -1;
    const ring = (th, k, r, q) => (q || raw)(f + Math.cos(th) * r * cd - k * sd, s + Math.cos(th) * r * sd + k * cd, R + Math.sin(th) * r), disc = (k, r) => Array.from({ length: 22 }, (_, i) => ring(i / 22 * TAU, k, r));
    add(Z(f, s), () => {
      for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, b = (i + 1.1) / 22 * TAU; poly(g, [ring(a, -near * 5, R), ring(b, -near * 5, R), ring(b, near * 5, R), ring(a, near * 5, R)], i % 2 ? '#2c303c' : '#1f222c'); } // banda de rodagem: fecha o pneu visto de frente
      poly(g, disc(-near * 5, R), '#1a1c25');
      for (let i = 0; i < 16; i++) { const th = i / 16 * TAU - (o.spin || 0); line(g, [ring(th, -near * 4.6, R + 0.3), ring(th, near * 4.6, R + 0.3)], '#6b7180', 1.1); }
      poly(g, disc(near * 5, R), '#3a3e4a'); poly(g, disc(near * 5.1, R * 0.84), '#a9aebb'); poly(g, disc(near * 5.1, R * 0.62), '#5b6171');
      for (let i = 0; i < 6; i++) { const th = i / 6 * TAU - (o.spin || 0); line(g, [ring(th, near * 5.2, R * 0.2), ring(th, near * 5.2, R * 0.82)], '#dfe2e8', 1.3); } poly(g, disc(near * 5.6, R * 0.3), '#ff7a2f');
    });
    add(Z(f, s) + 0.5, () => { for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.349, b = a + 0.36, m = (a + b) / 2, c = tone(RV.orange, Math.cos(m) * cd, Math.cos(m) * sd, Math.sin(m)); poly(g, [ring(a, -6.4, R + 4, P), ring(b, -6.4, R + 4, P), ring(b, 6.4, R + 4, P), ring(a, 6.4, R + 4, P)], c, c, 0.5); } });
  }
  // chassi
  add(-8, () => {
    for (const f of [-25, 25]) line(g, [raw(f, -20, 11), raw(f, 20, 11)], '#3a3e4a', 3.4);
    bx(-36, 34, -12, 12, 10, 16, RV.dark); bx(-20, 23, -16, 16, 16, 18.5, RV.grey);
    for (const s of [-16, 16]) line(g, [P(-20, s, 18.5), P(23, s, 18.5)], '#ff7a2f', 1.4);
  });
  // melhorias: baterias laterais, broca na frente e baú grande atrás
  if (up.r_bateria) for (const s of [-1, 1]) add(Z(0, s * 17), () => { bx(-12, 13, s > 0 ? 15.5 : -21, s > 0 ? 21 : -15.5, 11, 21, RV.dark); if (s * fx > 0.02) for (let i = 0; i < 4; i++) { const f = -10 + i * 6, y = s * 21.2, c = tone(hex('#5c430b', '#b98a1f', '#f2c14e', '#ffe9a8'), 0, s, 0); poly(g, [P(f, y, 12.5), P(f + 4.4, y, 12.5), P(f + 4.4, y, 19.4), P(f, y, 19.4)], c); } });
  if (up.r_motor) for (const s of [-9, 9]) add(Z(-41, s) + (fx > 0 ? -1 : 1), () => { const a = P(-36, s, 18), b = P(-46, s, 18); line(g, [a, b], '#23262f', 9); line(g, [a, b], '#7a808e', 6); ell(g, b[0], b[1], 4.4 * Math.max(0.4, Math.abs(fy)), 4.4, '#ff7ac0'); ell(g, b[0], b[1], 2.4 * Math.max(0.4, Math.abs(fy)), 2.4, '#ffe3f2'); });
  if (up.r_broca) add(Z(46, 0), () => {
    const sp = o.drill || 0, tip = P(61, 0, 9), ring = (f, r) => Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return P(f, Math.cos(a) * r, 12 + Math.sin(a) * r); });
    bx(36, 43, -7, 7, 7, 18, RV.dark); for (const s of [-9, 9]) line(g, [P(32, s, 22), P(42, s * 0.7, 14)], '#8a90a0', 2.6);
    const c0 = ring(43, 8.4); poly(g, c0, '#ff7a2f'); for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU, v = -(Math.cos(a) * fx) * 0.5 + Math.sin(a) * 0.6; const q = ring(44, 7.4); poly(g, [q[i], q[(i + 1) % 14], tip], ramp3(RV.grey, clamp(0.5 + v * 0.5, 0, 1))); }
    for (let k = 0; k < 9; k++) { const u = k / 9, a = u * 9 + sp, r = 7.4 * (1 - u), f = 44 + u * 17; const b = u + 0.11, a2 = b * 9 + sp, r2 = 7.4 * (1 - b), f2 = 44 + b * 17; if (Math.cos(a) * fx + Math.sin(a) * 0.3 > -0.35) line(g, [P(f, Math.cos(a) * r, 12 + Math.sin(a) * r), P(f2, Math.cos(a2) * r2, 12 + Math.sin(a2) * r2)], '#23262f', 1.8); }
  });
  if (up.r_bau) add(Z(-30, 0) + 0.6, () => {
    bx(-42, -19, -18, 18, 31.5, 46, RV.gold); bx(-43, -18, -19, 19, 46, 49, RV.grey); for (const s of [-9, 9]) line(g, [P(-43, s, 49.3), P(-18, s, 49.3)], '#ff7a2f', 2);
    if (fy > 0) for (const s of [-9, 9]) line(g, [P(-18.8, s, 31.5), P(-18.8, s, 46)], '#4a4e5a', 1.8); if (fy < 0) for (const s of [-9, 9]) line(g, [P(-42.2, s, 31.5), P(-42.2, s, 46)], '#4a4e5a', 1.8);
  });
  // cabine: vidro atrás e na frente do piloto
  const dome = () => { const b = P(-6, 0, 19), w = 24, h = 64; g.beginPath(); g.moveTo(b[0] - w, b[1]); g.bezierCurveTo(b[0] - w - 2, b[1] - h * 1.12, b[0] + w + 2, b[1] - h * 1.12, b[0] + w, b[1]); g.ellipse(b[0], b[1], w, w * 0.5, 0, 0, Math.PI); g.closePath(); return [b, w, h]; };
  if (up.r_cabine) {
    add(Z(-19, 0) - 2.5, () => { dome(); g.fillStyle = 'rgba(20,34,54,.34)'; g.fill(); });
    add(Z(-8, 0) + 7, () => {
      const [b, w, h] = dome(); g.fillStyle = hgrad(g, b[0] - w, b[0] + w, 'rgba(214,240,255,.34)', 'rgba(150,210,240,.08)', 'rgba(70,120,170,.26)'); g.fill(); g.strokeStyle = 'rgba(226,244,255,.8)'; g.lineWidth = 1.3; g.stroke();
      line(g, [[b[0] - w * 0.72, b[1] - 10], [b[0] - w * 0.66, b[1] - h * 0.5], [b[0] - w * 0.42, b[1] - h * 0.7]], 'rgba(255,255,255,.75)', 2.6); line(g, [[b[0] + w * 0.7, b[1] - 8], [b[0] + w * 0.68, b[1] - h * 0.36]], 'rgba(255,255,255,.3)', 1.6);
      g.strokeStyle = '#ff7a2f'; g.lineWidth = 2.6; g.beginPath(); g.ellipse(b[0], b[1], w, w * 0.5, 0, 0, Math.PI); g.stroke();
    });
  }
  // baú traseiro com célula solar no topo
  add(Z(-30, 0), () => {
    bx(-39, -22, -15, 15, 16, 31, RV.gold); for (const s of [-7, 7]) { line(g, [P(-39, s, 31.4), P(-22, s, 31.4)], '#4a4e5a', 1.8); if (fy < 0) line(g, [P(-39.2, s, 16), P(-39.2, s, 31)], '#4a4e5a', 1.8); }
    const c = [P(-37.6, -13.4, 31.8), P(-37.6, 13.4, 31.8), P(-23.4, 13.4, 31.8), P(-23.4, -13.4, 31.8)]; solarFace(g, c, 4, 2, 0.15);
    if (fy < 0.1) for (const s of [-11, 11]) { const q = P(-39.4, s, 20); ell(g, q[0], q[1], 2.6 * Math.max(0.35, -fy), 2.2, o.brake ? '#ff6a4a' : '#8a2a1c'); }
  });
  add(Z(-30, 12) + (fx > 0 ? 8 : -2), () => { const a = P(-29, 12, 31), b = P(-29, 12, 58); line(g, [a, b], '#3a3e4a', 2.8); line(g, [[a[0] - 0.6, a[1]], [b[0] - 0.6, b[1]]], '#e4e6ea', 1.2); drawDish(g, b[0], b[1] - 4, 1 + Math.sin(t * 0.4) * 0.5, 9); });
  // banco
  add(Z(-19, 0) - 1, () => { bx(-20, -17, -10, 10, 18, 36, RV.white); });
  add(Z(-10, 0) - 3, () => { bx(-17, -4, -10, 10, 18.5, 24, RV.white); });
  if (o.driver) add(Z(-8, 0) + 1, () => { const q = P(-9, 0, 18.5); g.save(); g.translate(q[0], q[1]); drawAstroArt(g, { ...o.driver, fx, fy, t, a: { ...o.driver.a, sit: 1, walk: 0, air: 0, drill: 0, grab: 0, land: 0 } }); g.restore(); });
  // painel e manche
  add(Z(16, 0) + 2, () => {
    bx(14, 18, -9, 9, 18, 31, RV.grey); if (fy < -0.05) { const c = [P(13.8, -7, 22), P(13.8, 7, 22), P(13.8, 7, 29.5), P(13.8, -7, 29.5)]; poly(g, c, '#141722'); line(g, [P(13.6, -5, 25), P(13.6, -1, 28), P(13.6, 2, 24), P(13.6, 5, 27)], '#74f29a', 1.1); }
    const a = P(13, 0, 27), b = P(8.5, 0, 33); line(g, [a, b], '#23262f', 3); line(g, [P(8.5, -4.5, 33), P(8.5, 4.5, 33)], '#ff7a2f', 2.6);
  });
  // frente: caixa de instrumentos e faróis
  add(Z(29, 0), () => {
    bx(23, 37, -13, 13, 13, 24, RV.white); if (fy > 0.02) poly(g, [P(37.2, -13, 13.5), P(37.2, 13, 13.5), P(37.2, 13, 16.5), P(37.2, -13, 16.5)], tone(RV.orange, 1, 0, 0));
    if (fy > -0.12) for (const s of [-8, 8]) { const q = P(37.6, s, 20), w = Math.max(0.34, fy); ell(g, q[0], q[1], 4.4 * w, 4, '#3a3e4a'); ell(g, q[0], q[1], 3.3 * w, 3, o.on ? '#fffbe6' : '#c3c7d0'); }
    const m = P(33, 8, 24), n = P(33, 8, 33); line(g, [m, n], '#6b7180', 1.8); rrect(g, n[0] - 3, n[1] - 3.4, 6, 4.6, 1, '#d9dbe0'); ell(g, n[0] + fx * 2, n[1] - 1.1 + fy, 1.4, 1.4, '#141722');
  });
  parts.sort((p, q) => p[0] - q[0]).forEach((p) => p[1]());
}

Object.assign(ART, {
  rover: null,
  initRover() {
    this.rover = { c: makeCanvas(180 * 2.2, 160 * 2.2), w: 180, h: 160, ax: 90, ay: 112 }; this.rover.sh = makeCanvas(198, 176);
    this.struct.rover = makeSprite(180, 160, 90, 112, (g) => drawRover(g, { a: 0.6, t: 1 })); FX.initTrack();
    const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 42); g.scale(0.62, 0.62); g.lineJoin = g.lineCap = 'round'; drawRover(g, { a: 0.62, t: 1 }); this.icon.rover = c.toDataURL();
  },
  roverSprite(o) {
    const s = this.rover, g = s.c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s.c.width, s.c.height);
    g.scale(2.2, 2.2); g.translate(s.ax, s.ay); g.lineJoin = g.lineCap = 'round'; drawRover(g, o); silhouette(s.c, s.sh); return s;
  },
});

// marca de pneu, um segmento apontando para +x
FX.initTrack = function () {
  const c = this.track = makeCanvas(48, 28), g = c.getContext('2d'); g.scale(3, 3); g.fillStyle = 'rgba(232,225,210,.2)'; g.fillRect(0, 1, 16, 7); g.fillStyle = 'rgba(10,12,20,.4)'; g.fillRect(0, 2, 16, 5.4);
  g.strokeStyle = 'rgba(196,190,178,.42)'; g.lineWidth = 0.9; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * 2.7, 2.2); g.lineTo(i * 2.7 + 1.8, 4.7); g.lineTo(i * 2.7, 7.2); g.stroke(); }
};
