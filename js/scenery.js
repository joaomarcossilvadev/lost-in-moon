'use strict';
// Cenário próprio de cada região e o que cai do céu nela: neve, cinza, poeira dourada; nas cavernas, pó do teto.

// ---------- objetos ----------
// alto = bloqueia o caminho e esconde o jogador; n = quantos no mapa antigo (no grande são mais)
const SCENES = {
  geada: [['g_torre', 0.95, 9], ['g_lasca', 0.45, 12]],
  fumo: [['f_coluna', 0.95, 8], ['f_poca', 0.8, 8]],
  poeira: [['p_cogumelo', 0.85, 8], ['p_vela', 0.75, 7]],
};
const SCENE_VARS = { g_torre: 4, g_lasca: 4, f_coluna: 4, f_poca: 3, p_cogumelo: 4, p_vela: 3 }; // desenhos diferentes de cada um
// sempre por último na lista, com sorteio próprio, para não mudar os números das jazidas em partidas salvas
function addScenery(nodes, seed, T, vents) {
  const rng = makeRng(seed ^ 0x3d71), free = [...nodes, ...vents.map((v) => ({ x: v.x, y: v.y, r: 0.6 }))], spot = regionSpot(free, rng, T);
  for (const id in SCENES) for (const [type, r, n] of SCENES[id]) {
    const done = []; for (let k = 0; k < many(n); k++) { const o = spot(id, r, 0.95, done); if (!o) break; done.push(o); const n = { id: nodes.length + 1, type, ...o, v: (rng() * 28) | 0, r, decor: 1, tall: r > 0.8 && type !== 'f_poca' }; nodes.push(n); free.push(n); }
  }
}
function sceneGlow(ctx, at, seen, t, night) {
  if (inCave()) return; const W = G.SW, L = W.lava || (W.lava = W.nodes.filter((n) => n.type === 'f_poca'));
  for (const n of L) if (isUp(n)) { const [x, y] = at(n); if (seen([x, y], 90)) FX.glow(ctx, x, y - 2, 74, '#ff6a24', 0.24 + 0.3 * night + 0.06 * Math.sin(t * 1.7 + n.id), 0.55); }
}

CRY.gelo2 = ['#ffffff', '#dff4ff', '#a9d8f2', '#6aa6cf', '#2f6590'];
PAL.areia = hex('#2e2013', '#7d5a30', '#c99a56', '#f3d79a');
Object.assign(NODE_ART, {
  // torres de gelo
  g_torre(g, r) {
    skirt(g, 88, 2); rock3d(g, r, { y: -4, w: 82, h: 22, d: 66, cuts: 12, pal: () => PAL.frost }); const s = r() < 0.5 ? -1 : 1;
    cluster(g, r, CRY.gelo2, [[-s * 20, -10, 24, 62 + r() * 20, -s * 5], [s * 6, -14, 32, 100 + r() * 30, s * 4], [s * 27, -6, 20, 50 + r() * 22, s * 9], [-s * 5, 0, 20, 40 + r() * 12, -s * 2], [s * 14, 3, 14, 26, s * 6], [-s * 32, 0, 13, 24 + r() * 10, -s * 8]]); pebbles(g, r, 86, 5, PAL.frost);
  },
  g_lasca(g, r) { skirt(g, 40, 1); const s = r() < 0.5 ? -1 : 1; cluster(g, r, CRY.gelo2, [[-s * 9, -4, 9, 22 + r() * 12, -s * 8], [s * 2, -6, 11, 34 + r() * 14, s * 5], [s * 11, -2, 8, 18 + r() * 8, s * 9], [-s * 2, 1, 7, 13, -s * 3]]); pebbles(g, r, 36, 4, PAL.frost); },
  // colunas de basalto: prismas de seis lados em alturas diferentes
  f_coluna(g, r) {
    skirt(g, 92, 2); const list = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = i * 15 + (j & 1) * 7.5, y = j * 6.4, d = Math.hypot(x / 34, y / 15); if (d < 1.05) list.push([x, y, Math.max(5, (1 - d * 0.75) * (62 + r() * 46))]); }
    list.sort((a, b) => a[1] - b[1]);
    for (const [x, y, h] of list) {
      const w = 8.6, q = 4.3, t = y - h, e = r() < 0.16; poly(g, [[x - w, y], [x - q, y + q], [x - q, t + q], [x - w, t]], '#6a5a58'); poly(g, [[x - q, y + q], [x + q, y + q], [x + q, t + q], [x - q, t + q]], '#413739'); poly(g, [[x + q, y + q], [x + w, y], [x + w, t], [x + q, t + q]], '#231d22');
      poly(g, [[x - w, t], [x - q, t - q], [x + q, t - q], [x + w, t], [x + q, t + q], [x - q, t + q]], '#8d7b75', '#a8958c', 0.8); if (e) line(g, [[x - q + 1, t + q + 3], [x - q + 1, y + q - 2]], '#ff7a2f', 1.6);
      for (let k = 12 + r() * 9; k < h - 4; k += 14 + r() * 12) line(g, [[x - w + 0.6, t + k], [x - q, t + k + q], [x + q, t + k + q]], 'rgba(15,10,14,.5)', 1);
    }
    pebbles(g, r, 88, 6, PAL.dark);
  },
  // poça de lava com crosta
  f_poca(g, r) {
    const ring = (R, k, y) => Array.from({ length: 18 }, (_, i) => { const a = i / 18 * TAU, q = R * (1 + (noise2(i * 0.7, R, k) - 0.5) * 0.34); return [Math.cos(a) * q, Math.sin(a) * q * 0.5 + y]; }), sd = r() * 90;
    poly(g, ring(48, sd, 1), '#1c1518'); poly(g, ring(43, sd, -2), '#4a3a38'); poly(g, ring(36, sd, 0), '#2a1712'); const l = g.createRadialGradient(0, 0, 2, 0, 0, 34); l.addColorStop(0, '#fff0b0'); l.addColorStop(0.35, '#ffb040'); l.addColorStop(0.8, '#ea4a12'); l.addColorStop(1, '#8a1f0a'); poly(g, ring(31, sd, 1.5), l);
    for (let k = 0; k < 5; k++) { const a = r() * TAU, d = 8 + r() * 14, x = Math.cos(a) * d, y = Math.sin(a) * d * 0.5 + 1.5, w = 4 + r() * 6; poly(g, [[x - w, y], [x - w * 0.3, y - w * 0.4], [x + w, y - w * 0.1], [x + w * 0.4, y + w * 0.4]], '#3a2320', '#5b352b', 0.8); } pebbles(g, r, 90, 6, PAL.dark);
  },
  // rocha gasta pelo vento: pé fino e chapéu largo
  p_cogumelo(g, r) {
    skirt(g, 70, 2); const h = 34 + r() * 22, w = 62 + r() * 24, s = r() < 0.5 ? -1 : 1; rock3d(g, r, { y: -1, w: 46, h: 14, d: 36, pal: () => PAL.areia });
    for (let k = 0; k <= 7; k++) { const u = k / 7, q = lerp(15, 10, Math.sin(u * Math.PI)) * (1 + (r() - 0.5) * 0.12), x = s * u * 4; g.fillStyle = hgrad(g, x - q, x + q, '#d9ad68', '#a1743a', '#4a3018'); g.beginPath(); g.ellipse(x, -4 - u * h, q, q * 0.42, 0, 0, TAU); g.fill(); g.fillRect(x - q, -4 - u * h, 2 * q, h / 7 + 1); }
    rock3d(g, r, { x: s * 4, y: -h - 2, w, h: 25 + r() * 9, d: w * 0.8, cuts: 14, rough: 0.5, pal: () => PAL.areia }); pebbles(g, r, 66, 5, PAL.areia);
  },
  // lâminas de arenito inclinadas pelo vento
  p_vela(g, r) {
    skirt(g, 78, 2); const s = r() < 0.5 ? -1 : 1;
    for (const [x, y, w, h] of [[-s * 20, -9, 26, 44 + r() * 16], [s * 6, -4, 34, 64 + r() * 22], [s * 27, 2, 20, 30 + r() * 12]]) {
      const k = s * h * 0.34, top = [x + k, y - h]; poly(g, [[x - w * 0.5, y], [x + w * 0.1, y + 5], top], '#e0b46c'); poly(g, [[x + w * 0.1, y + 5], [x + w * 0.5, y - 1], top], '#6d4a24');
      for (let i = 1; i < 5; i++) { const u = i / 5.6; line(g, [[lerp(x - w * 0.5, top[0], u), lerp(y, top[1], u)], [lerp(x + w * 0.1, top[0], u), lerp(y + 5, top[1], u)]], 'rgba(120,78,34,.55)', 1.3); }
    }
    pebbles(g, r, 74, 5, PAL.areia);
  },
});

// ---------- o que cai ----------
// Cada partícula sai só do relógio e do número dela: não ocupa memória nem entra na conta da simulação.
// n = quantas na tela, v = [para o lado, para baixo] em px/s, sway = balanço, len = rastro
const FALLS = {
  geada: { n: 210, v: [-26, 62], sway: 16, r: [1.4, 3.3], col: '#f2faff', a: 0.9 },
  fumo: { n: 130, v: [12, 34], sway: 11, r: [1.4, 3.2], col: '#a39a97', a: 0.8 },
  poeira: { n: 150, v: [-150, 46], sway: 6, r: [1.2, 2.4], col: '#ffe9bd', a: 0.75, len: 0.09 },
  cave: { n: 46, v: [3, 40], sway: 5, r: [0.8, 1.7], col: '#cfc6d6', a: 0.5 },
  plain: { n: 26, v: [-7, 15], sway: 9, r: [0.7, 1.3], col: '#ded6c6', a: 0.42 },
};
const TONES = { geada: [0.86, 0.95, 1], fumo: [1, 0.85, 0.76], poeira: [1, 0.92, 0.74] };
const Weather = {
  w: { geada: 0, fumo: 0, poeira: 0, cave: 0, plain: 0 }, calm: matchMedia('(prefers-reduced-motion: reduce)'),
  // peso de cada região onde o jogador está, com passagem suave de uma para outra
  step(dt) {
    const p = G.S.p, W = this.w, to = { geada: 0, fumo: 0, poeira: 0, cave: inCave() ? 1 : 0, plain: 0 };
    if (!to.cave) { const F = G.SW.terrain.reg, k = clamp(Math.round(p.y * 2), 0, TN - 1) * TN + clamp(Math.round(p.x * 2), 0, TN - 1), v = F.W[k]; if (F.id[k]) to[REG_IDS[F.id[k] - 1]] = v; to.plain = 1 - v; }
    const q = 1 - Math.exp(-dt * 1.3); for (const k in W) W[k] += (to[k] - W[k]) * q;
  },
  tone(c) { if (!Lite.on) for (const k in TONES) { const v = this.w[k]; if (v > 0.01) c = c.map((x, i) => x * lerp(1, TONES[k][i], v)); } return c; },
  fall(ctx, w, h, Z) {
    if (G.mode === 'launch') return; const t = G.t, few = (Lite.on ? 0.45 : 1) * (this.calm.matches ? 0.4 : 1), cx = G.cam.x * Z, cy = G.cam.y * Z, B = 24, S = clamp(h / 760, 0.62, 1.4);
    for (const k in FALLS) {
      const f = FALLS[k], v = this.w[k]; if (v < 0.03) continue; const n = Math.round(f.n * few * clamp(w * h / 1e6, 0.4, 1.5)); ctx.fillStyle = f.col;
      for (let L = 0; L < 3; L++) { // três distâncias: as de perto são maiores e andam mais depressa
        const z = 0.7 + L * 0.35; ctx.globalAlpha = f.a * v * (0.5 + L * 0.25); ctx.beginPath();
        for (let i = L; i < n; i += 3) {
          const a = (i * 0.618034 + 0.13) % 1, b = (i * 0.754877 + 0.41) % 1, e = (i * 0.569840 + 0.77) % 1, W = w + B * 2, H = h + B * 2;
          let x = (a * W + f.v[0] * S * z * t * (0.8 + e * 0.4) + Math.sin(t * (0.6 + e) + i) * f.sway - cx * z) % W, y = (b * H + f.v[1] * S * z * t * (0.75 + e * 0.5) - cy * z) % H; if (x < 0) x += W; if (y < 0) y += H; x -= B; y -= B;
          const r = lerp(f.r[0], f.r[1], e) * z * S; if (f.len) { const X = f.v[0] * S * z * f.len, Y = f.v[1] * S * z * f.len; ctx.moveTo(x, y); ctx.lineTo(x - X, y - Y); ctx.lineTo(x - X + r, y - Y + r); ctx.lineTo(x + r, y + r); } else if (r < 1.3) ctx.rect(x, y, r * 1.6, r * 1.6); else { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); }
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  },
  // fagulhas do Campo de Fumarolas: sobem devagar e se apagam
  embers(ctx, w, h, Z) {
    const v = this.w.fumo; if (v < 0.03 || G.mode === 'launch') return; const t = G.t, n = Lite.on || this.calm.matches ? 9 : 24, cx = G.cam.x * Z, cy = G.cam.y * Z; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const u = (t * (0.13 + (i % 5) * 0.02) + i * 0.618034) % 1, a = (i * 0.754877 + 0.2) % 1, W = w + 60; let x = (a * W + Math.sin(t * 1.4 + i * 2) * 22 - cx) % W, y = ((i * 0.56984 % 1) * h - u * h * 0.5 - cy) % (h + 40); if (x < 0) x += W; if (y < 0) y += h + 40;
      const k = Math.sin(u * Math.PI) * v; ctx.globalAlpha = k * 0.9; ctx.fillStyle = i % 3 ? '#ff8a3a' : '#ffd08a'; ctx.beginPath(); ctx.arc(x - 30, y - 20, 1.3 + (i % 3) * 0.5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  },
};
