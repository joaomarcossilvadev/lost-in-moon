'use strict';
// Rochas em malha 3D facetada (projetadas na mesma câmera do jogo), cristais, sucata e destroços.

// Icosfera com 320 faces, base de todas as rochas
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2, n = (p) => { const l = Math.hypot(...p); return p.map((c) => c / l); };
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(n);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < 2; k++) {
    const mid = new Map(), m = (a, b) => { const key = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(key)) { mid.set(key, v.length); v.push(n([0, 1, 2].map((i) => v[a][i] + v[b][i]))); } return mid.get(key); };
    f = f.flatMap(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; });
  }
  return { v, f };
})();
const ROCK_L = (() => { const l = Math.hypot(0.82, 0.16, 0.56); return [-0.82 / l, -0.16 / l, 0.56 / l]; })();

function ramp3(cols, t) {
  t = clamp(t, 0, 1) * (cols.length - 1); const i = Math.min(cols.length - 2, t | 0), f = t - i, a = cols[i], b = cols[i + 1];
  return `rgb(${lerp(a[0], b[0], f) | 0},${lerp(a[1], b[1], f) | 0},${lerp(a[2], b[2], f) | 0})`;
}
const hex = (...h) => h.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
const PAL = {
  rock: hex('#14161f', '#3d3f4a', '#7f7d80', '#b9b3a8', '#e6dece'),
  dark: hex('#0f1119', '#2b2d39', '#565763', '#8b8b93', '#c0bdb8'),
  tan: hex('#1a171b', '#4d443f', '#8f8071', '#c6b397', '#efe0c4'),
  rust: hex('#1a1316', '#46302b', '#86594a', '#b98a72', '#e6c3aa'),
  ore: hex('#4d1c0c', '#a8401a', '#ee7430', '#ffa75e', '#ffe0ad'),
  frost: hex('#22405c', '#5d93b8', '#a4d3ea', '#def4ff', '#ffffff'),
};

// o: w, h (px), d (profundidade), rough, cuts, pal(cx,cy,cz) -> paleta
function rock3d(g, rng, o) {
  const sd = rng() * 500, cuts = [];
  for (let i = 0; i < (o.cuts ?? 10); i++) { const a = rng() * TAU, z = rng() * 1.1 - 0.15, r = Math.sqrt(Math.max(0, 1 - z * z)); cuts.push([Math.cos(a) * r, Math.sin(a) * r, z, 0.55 + rng() * 0.3]); }
  const V = ICO.v.map(([x, y, z]) => {
    let r = 1 + (fbm3(x * 1.2 + sd, y * 1.2 + 9, z * 1.2 + 3, 3) - 0.5) * 2 * (o.rough ?? 0.4);
    for (const c of cuts) { const k = x * c[0] + y * c[1] + z * c[2]; if (k > 0 && r * k > c[3]) r = c[3] / k; }
    return [x * r * o.w * 0.56, y * r * (o.d || o.w * 0.8) * 0.56, Math.max(0, z * r * o.h * 0.66 + o.h * 0.42)];
  });
  const px = (p) => [p[0] + (o.x || 0), p[1] * 0.5 - p[2] * 0.87 + (o.y || 0)], faces = [];
  for (const [i, j, k] of ICO.f) {
    const a = V[i], b = V[j], c = V[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n); if (l < 0.01) continue; n = n.map((q) => q / l);
    if (n[1] * 0.866 + n[2] * 0.5 <= 0.01) continue;
    const m = [0, 1, 2].map((q) => (a[q] + b[q] + c[q]) / 3); faces.push({ p: [px(a), px(b), px(c)], n, m, z: m[1] * 0.866 + m[2] * 0.5 });
  }
  faces.sort((a, b) => a.z - b.z);
  for (const f of faces) {
    const lit = Math.max(0, f.n[0] * ROCK_L[0] + f.n[1] * ROCK_L[1] + f.n[2] * ROCK_L[2]);
    const ao = smooth(0, o.h * 0.3, f.m[2]), t = 0.1 + lit * 0.82 + Math.max(0, f.n[2]) * 0.08 + (noise3(f.m[0] * 0.16 + sd, f.m[1] * 0.16, f.m[2] * 0.16) - 0.5) * 0.13;
    const c = ramp3(o.pal ? o.pal(f.m[0] / o.w, f.m[1] / o.w, f.m[2] / o.h, sd) : PAL.rock, t * (0.7 + ao * 0.3)); poly(g, f.p, c, c, 0.55);
  }
}

// contato com o solo: oclusão + poeira acumulada
function skirt(g, w, y) {
  g.save(); g.translate(0, y || 0); g.scale(1, 0.42);
  const s = g.createRadialGradient(0, 0, w * 0.3, 0, 0, w * 0.68); s.addColorStop(0, 'rgba(8,10,18,.62)'); s.addColorStop(0.6, 'rgba(8,10,18,.3)'); s.addColorStop(1, 'rgba(8,10,18,0)');
  g.fillStyle = s; g.beginPath(); g.arc(0, 0, w * 0.68, 0, TAU); g.fill(); g.restore();
}
function pebbles(g, rng, w, n, pal) { for (let i = 0; i < n; i++) { const a = rng() * TAU, s = 3 + rng() * 5; rock3d(g, rng, { x: Math.cos(a) * w * (0.5 + rng() * 0.18), y: Math.sin(a) * w * 0.24 + 2, w: s * 1.5, h: s, cuts: 3, pal: () => pal || PAL.rock }); } }

// prisma hexagonal com ponta; pal = [borda, claro, médio, escuro, fundo]
function crystal(g, x, y, w, h, lean, pal) {
  const sh = 0.74, at = (dx, k) => [x + dx * w + lean * k, y - h * k];
  const b = [[-0.5, 0], [-0.16, 0.05], [0.24, 0.05], [0.5, 0]].map(([d, k]) => at(d, -k)), s = [at(-0.46, sh), at(-0.15, sh - 0.05), at(0.23, sh - 0.05), at(0.46, sh)], tip = [x + lean * 1.04 + w * 0.03, y - h];
  const gr = (top, bot) => { const l = g.createLinearGradient(0, y - h * 0.9, 0, y); l.addColorStop(0, top); l.addColorStop(1, bot); return l; };
  poly(g, [b[0], b[1], s[1], s[0]], gr(pal[1], pal[2])); poly(g, [b[1], b[2], s[2], s[1]], gr(pal[2], pal[3])); poly(g, [b[2], b[3], s[3], s[2]], gr(pal[3], pal[4]));
  poly(g, [s[0], s[1], tip], pal[0]); poly(g, [s[1], s[2], tip], pal[1]); poly(g, [s[2], s[3], tip], pal[2]);
  g.globalAlpha = 0.85; line(g, [b[1], s[1], tip], pal[0], 0.8); g.globalAlpha = 0.45; line(g, [b[2], s[2], tip], pal[0], 0.6);
  g.globalAlpha = 0.55; line(g, [at(-0.36, 0.12), at(-0.34, 0.6)], '#ffffff', Math.max(0.8, w * 0.09)); g.globalAlpha = 0.3; line(g, [at(0.02, 0.1), at(0.06, 0.42)], pal[0], w * 0.12); g.globalAlpha = 1;
}
const CRY = {
  titanio: ['#fbf8ff', '#cbbfff', '#9483ee', '#5e4bb4', '#2f2466'],
  silicio: ['#f0fff8', '#a8f5d3', '#4fd3a2', '#1f8f70', '#0d4639'],
  gelo: ['#ffffff', '#e6f8ff', '#a6def8', '#5fa9d6', '#2d6590'],
};
function cluster(g, rng, pal, list) { list.sort((a, b) => a[1] - b[1]); for (const [x, y, w, h, l] of list) crystal(g, x, y, w * (0.92 + rng() * 0.16), h * (0.88 + rng() * 0.26), l, pal); }

function box(g, x, y, w, d, h, left, right, top) {
  poly(g, [[x, y], [x - w, y - w / 2], [x - w, y - w / 2 - h], [x, y - h]], left);
  poly(g, [[x, y], [x + d, y - d / 2], [x + d, y - d / 2 - h], [x, y - h]], right);
  poly(g, [[x, y - h], [x - w, y - w / 2 - h], [x + d - w, y - (w + d) / 2 - h], [x + d, y - d / 2 - h]], top);
}
const rivets = (g, a, b, n, col) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; ell(g, lerp(a[0], b[0], t), lerp(a[1], b[1], t), 0.7, 0.7, col); } };

const NODE_ART = {
  pedra(g, r) { const w = 24 + r() * 32, h = w * (0.55 + r() * 0.5), pal = [PAL.rock, PAL.rock, PAL.dark, PAL.tan][(r() * 4) | 0]; skirt(g, w); pebbles(g, r, w, 2, pal); rock3d(g, r, { w, h, d: w * 0.85, pal: () => pal }); },
  rochedo(g, r) {
    const w = 84 + r() * 34, h = w * (0.56 + r() * 0.34), pal = r() < 0.3 ? PAL.dark : PAL.rock; skirt(g, w * 1.05, 3); const s = r() < 0.5 ? -1 : 1;
    rock3d(g, r, { x: -s * w * 0.3, y: -10, w: w * 0.6, h: h * 0.55, cuts: 8, pal: () => pal });
    rock3d(g, r, { w, h, d: w * 0.8, cuts: 17, rough: 0.6, pal: () => pal });
    rock3d(g, r, { x: s * w * 0.44, y: 9, w: w * 0.34, h: h * 0.26, cuts: 6, pal: () => pal }); pebbles(g, r, w * 1.05, 7, pal);
  },
  ferro(g, r) { skirt(g, 46); pebbles(g, r, 44, 4, PAL.rust); rock3d(g, r, { w: 46, h: 33, d: 38, pal: (x, y, z, s) => (Math.abs(noise3(x * 4.2 + s, y * 4.2, z * 3.4) - 0.5) < 0.042 ? PAL.ore : PAL.rust) }); },
  meteorito(g, r) { skirt(g, 42); pebbles(g, r, 40, 3, PAL.dark); rock3d(g, r, { w: 40, h: 30, d: 34, cuts: 14, rough: 0.6, pal: (x, y, z, s) => (Math.abs(noise3(x * 3.4 + s, y * 3.4, z * 3.4) - 0.5) < 0.028 ? PAL.ore : PAL.dark) }); },
  titanio(g, r) {
    skirt(g, 46); rock3d(g, r, { y: -3, w: 42, h: 19, d: 34, pal: () => PAL.dark });
    cluster(g, r, CRY.titanio, [[9, -6, 11, 33, 6], [-9, -7, 12, 38, -5], [1, -10, 11, 45, 1], [-15, -1, 8, 19, -7], [15, -1, 8, 17, 7], [0, 1, 9, 21, 0]]); pebbles(g, r, 42, 3, PAL.dark);
  },
  silicio(g, r) {
    skirt(g, 44); rock3d(g, r, { y: -2, w: 40, h: 14, d: 32, pal: () => PAL.dark });
    cluster(g, r, CRY.silicio, [[-13, -3, 7, 21, -7], [-7, -6, 8, 31, -4], [0, -8, 9, 38, 0], [8, -6, 8, 29, 5], [14, -3, 7, 19, 8], [-4, 0, 7, 19, -2], [5, 1, 7, 16, 3]]); pebbles(g, r, 40, 3, PAL.dark);
  },
  gelo(g, r) {
    g.save(); g.scale(1, 0.42); const s = g.createRadialGradient(0, 0, 6, 0, 0, 33); s.addColorStop(0, 'rgba(220,245,255,.85)'); s.addColorStop(0.55, 'rgba(150,215,245,.4)'); s.addColorStop(1, 'rgba(120,200,240,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, 33, 0, TAU); g.fill(); g.restore();
    rock3d(g, r, { y: -1, w: 38, h: 11, d: 32, pal: () => PAL.frost });
    cluster(g, r, CRY.gelo, [[-12, -4, 11, 25, -7], [11, -4, 11, 23, 7], [0, -8, 14, 38, 1], [-5, 0, 10, 19, -3], [7, 1, 9, 15, 4]]); pebbles(g, r, 38, 4, PAL.frost);
  },
  sucata(g, r) {
    skirt(g, 46); const j = r() * 5;
    poly(g, [[-23, -3], [-9, -17], [7, -11], [-4, 3]], hgrad(g, -23, 7, '#c9ced8', '#868d9c')); poly(g, [[-23, -3], [-4, 3], [-4, 6.5], [-23, 0.5]], '#2f323e');
    line(g, [[-15, -6], [0, -11.5]], '#5a606d', 0.8); line(g, [[-9, -1], [3, -13]], '#5a606d', 0.8); rivets(g, [-20, -4], [-6, -16], 5, '#4b505f'); rivets(g, [-3, 1], [6, -10], 5, '#4b505f');
    line(g, [[-7, -7], [-13, -22 - j], [-7, -28 - j]], '#5a606d', 3.4); line(g, [[-7.6, -7], [-13.6, -22 - j], [-7.6, -28 - j]], '#d9dbe0', 1.5);
    line(g, [[-12, -20 - j], [0, -9]], '#8b92a0', 1.6);
    poly(g, [[3, 2], [8, -24 - j], [19, -19], [16, 4]], hgrad(g, 3, 19, '#f4f3ef', '#a9aebb')); poly(g, [[16, 4], [19, -19], [22.5, -16.5], [20, 2.4]], '#3a3e4a');
    poly(g, [[5, -8], [17.4, -5.6], [17, -1.6], [4.2, -4]], '#ff7a2f'); rivets(g, [9, -20 - j], [17, -16], 4, '#6b7180'); poly(g, [[12, -23 - j * 0.6], [19, -19], [15, -15]], '#1b1d26');
    g.beginPath(); g.moveTo(-3, 2); g.bezierCurveTo(-10, 12, 5, 13, 4, 5); g.strokeStyle = '#d2521f'; g.lineWidth = 1.7; g.stroke(); g.beginPath(); g.moveTo(1, 3); g.bezierCurveTo(6, 13, 16, 9, 21, 7); g.strokeStyle = '#3aa57e'; g.lineWidth = 1.5; g.stroke();
    ell(g, -13, 4, 5.4, 2.8, '#676d7a'); ell(g, -13.4, 3.2, 4.8, 2.3, '#b9bec9'); ell(g, -13.4, 3.2, 2.2, 1.1, '#1b1d26');
  },
  caixa(g) {
    skirt(g, 44, 0); box(g, 0, 7, 19, 19, 19, '#e3e4e4', '#767b88', '#faf8f2');
    poly(g, [[0, 7], [-19, -2.5], [-19, -6.5], [0, 3]], '#ff7a2f'); poly(g, [[0, 7], [19, -2.5], [19, -6.5], [0, 3]], '#9c4317');
    poly(g, [[-3, -1], [-16, -7.5], [-16, -15], [-3, -8.5]], '#cfd2d6'); poly(g, [[-7.6, -4], [-10.6, -5.5], [-10.6, -14], [-7.6, -12.5]], '#e8452a'); poly(g, [[-13.4, -8.6], [-4.8, -4.3], [-4.8, -7.3], [-13.4, -11.6]], '#e8452a');
    poly(g, [[4, -4], [15, -9.5], [15, -14.5], [4, -9]], '#5f6472'); line(g, [[0, -12], [-19, -21.5]], '#9aa0ae', 1); line(g, [[0, -12], [19, -21.5]], '#5a606d', 1); line(g, [[0, 7], [0, -12]], '#ffffff', 0.8);
    for (const [x, y] of [[-19, -2.5], [0, 7], [19, -2.5]]) { poly(g, [[x - 2.6, y + 0.4], [x + 2.6, y + 0.4], [x + 2.6, y - 4], [x - 2.6, y - 4]], '#4b505f'); }
    line(g, [[-8, -20.5], [-4, -24], [5, -19.5], [1, -16]], '#4b505f', 1.8);
  },
  filtro(g) {
    skirt(g, 42); g.save(); g.translate(0, -1); g.rotate(-0.3);
    rrect(g, -19, -19, 38, 19, 6, (() => { const l = g.createLinearGradient(0, -19, 0, 0); l.addColorStop(0, '#ffffff'); l.addColorStop(0.4, '#dfe2e8'); l.addColorStop(1, '#5a6070'); return l; })());
    for (const x of [-11, 4]) { rrect(g, x, -19, 6, 19, 1, '#3f8fd0'); rrect(g, x, -19, 6, 5, 1, '#8cc6f2'); }
    ell(g, 19, -9.5, 4.5, 9, '#9aa0ae'); ell(g, 19.6, -9.5, 3, 6.6, '#2f323e'); rrect(g, 20, -12.5, 7, 6, 2, '#ff7a2f'); ell(g, -19, -9.5, 3, 8, '#c5cad4'); rrect(g, -4, -13, 6, 8, 1, '#f2c14e'); line(g, [[-15, -16], [14, -16]], 'rgba(255,255,255,.9)', 1.4); g.restore();
  },
  modnav(g) {
    skirt(g, 46); const r = makeRng(3); box(g, 0, 6, 22, 17, 19, '#d39a3c', '#6d4319', '#f7d78a');
    foil(g, [[-22, -24], [0, -13], [0, 6], [-22, -5]], 4, 3, r, FOIL.left); foil(g, [[0, -13], [17, -21.5], [17, -2.5], [0, 6]], 3, 3, r, FOIL.right);
    poly(g, [[-17, -13], [-5, -7], [-5, 0], [-17, -6]], '#1d202b'); for (let i = 0; i < 3; i++) ell(g, -14.5 + i * 3.6, -7.2 + i * 1.8, 1, 1, ['#74f29a', '#f2c14e', '#ff6b4a'][i]);
    line(g, [[-3, -24], [-5, -37]], '#6b7180', 3); line(g, [[-3.6, -24], [-5.6, -37]], '#e4e6ea', 1.3); drawDish(g, -6, -41, 2.3, 13);
  },
  bico(g) {
    skirt(g, 56); g.save(); g.rotate(0.2); poly(g, [[-10, -29], [6, -29], [26, 1], [-28, 1]], hgrad(g, -28, 26, '#f1f2f4', '#b9bec9', '#6b7180', '#1f212c'));
    for (let i = 0; i < 6; i++) { const k = i / 6; line(g, [[lerp(-10.5, -27, k), -28 + k * 28], [lerp(6.5, 25, k), -28 + k * 28]], i % 2 ? 'rgba(20,22,32,.4)' : 'rgba(255,255,255,.3)', 1); }
    g.globalAlpha = 0.35; poly(g, [[-20, -11], [18, -11], [26, 1], [-28, 1]], hgrad(g, -28, 26, '#7a5cff', '#e07a45', '#3a1f1a')); g.globalAlpha = 1;
    ell(g, -1, 1, 27, 7.6, '#8a90a0'); ell(g, -1, 1, 24.5, 6.3, '#2b2d39'); ell(g, 1, 1.8, 19, 4.4, '#0a0b11'); rrect(g, -9, -37, 14, 9, 2, hgrad(g, -9, 5, '#ff9a55', '#b84d14')); rrect(g, -13, -31, 22, 4, 1.5, '#4b505f'); line(g, [[8, -30], [17, -34], [20, -27]], '#c5cad4', 2.4); g.restore();
  },

  // ---- destroços e relíquias (só cenário) ----
  d_painel(g) {
    skirt(g, 66); const p = [[-34, 2], [-22, -33], [31, -20], [28, 9]]; poly(g, p.map(([x, y]) => [x + 2.5, y + 3]), '#1a1c26'); solarFace(g, p, 6, 3, 0.2);
    poly(g, [[4, -26.5], [12, -13], [7, -5], [17, 6.8], [28, 9], [31, -20]], 'rgba(10,11,18,.72)'); line(g, [[4, -26.5], [12, -13], [7, -5], [17, 6.8]], '#cfe2ff', 1); line(g, [[12, -13], [22, -16]], '#cfe2ff', 0.7); mound(g, 0, 7, 40, 6);
  },
  d_perna(g) { skirt(g, 46); line(g, [[-22, 0], [15, -31]], '#4a4e5a', 7); line(g, [[-22.8, -1], [14.2, -32]], '#c5cad4', 3); line(g, [[-6, -14], [16, -9]], '#6b7180', 3.4); ell(g, 17, -33, 6.5, 12, '#5f6472', 0.8); ell(g, 18.4, -34, 5.4, 11, '#c9a35a', 0.8); mound(g, -20, 1, 17, 5); },
  d_placa(g) { skirt(g, 52); poly(g, [[-24, 3], [-19, -24], [2, -34], [22, -20], [20, 2], [4, 8]], hgrad(g, -24, 22, '#e7e6e2', '#9a9eab', '#3a3d4b')); poly(g, [[-22.5, -6], [21, -9], [21, -3], [-23.5, 0]], '#d2521f'); poly(g, [[2, -34], [22, -20], [21, -9], [9, -12], [6, -22]], 'rgba(12,10,14,.8)'); rivets(g, [-17, -21], [0, -30], 5, '#4b505f'); mound(g, 0, 7, 27, 5); },
  d_bandeira(g) { skirt(g, 14); line(g, [[0, 0], [0, -58]], '#6b7180', 2.6); line(g, [[-0.6, 0], [-0.6, -58]], '#f4f3ef', 1.1); poly(g, [[0, -57], [11, -58.5], [22, -56], [34, -58], [34, -38], [22, -36], [11, -38.5], [0, -37]], hgrad(g, 0, 34, '#ffffff', '#c3c7d0', '#f4f3ef', '#a9aebb')); poly(g, [[0, -50.5], [11, -52], [22, -49.5], [34, -51.5], [34, -44], [22, -42], [11, -44.5], [0, -43]], '#ff7a2f'); line(g, [[0, -57.6], [34, -58.4]], '#8a90a0', 1.2); },
  d_rover(g) {
    skirt(g, 96); const wheel = (x, y) => { ell(g, x, y - 9, 8, 10.5, '#23252f'); ell(g, x - 1.6, y - 9.4, 6.4, 9, '#8a90a0'); ell(g, x - 1.6, y - 9.4, 4, 6, '#3a3e4a'); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; line(g, [[x - 1.6, y - 9.4], [x - 1.6 + Math.cos(a) * 5.6, y - 9.4 + Math.sin(a) * 8]], '#c5cad4', 0.8); } };
    wheel(36, -14); wheel(4, -29); poly(g, [[-38, -12], [-2, -31], [42, -17], [6, 3]], '#7d8290'); poly(g, [[-38, -12], [6, 3], [6, 8], [-38, -7]], '#c9a35a'); poly(g, [[6, 3], [42, -17], [42, -12], [6, 8]], '#5a3c17');
    poly(g, [[-22, -16], [-8, -23], [-8, -42], [-22, -35]], '#e4e6ea'); poly(g, [[-22, -16], [-10, -11], [4, -18], [-8, -23]], '#b9bec9'); poly(g, [[4, -15], [17, -22], [17, -40], [4, -33]], '#cfd3da'); poly(g, [[4, -15], [15, -10], [28, -17], [17, -22]], '#9aa0ae');
    line(g, [[25, -14], [27, -52]], '#6b7180', 2.6); line(g, [[24.4, -14], [26.4, -52]], '#e4e6ea', 1); drawDish(g, 26, -55, 0.7, 12); box(g, -20, -10, 11, 9, 9, '#e0a445', '#6d4319', '#f7d78a'); wheel(-30, 0); wheel(8, 14); mound(g, -28, 1, 13, 4); mound(g, 10, 15, 13, 4);
  },
  d_estagio(g) {
    skirt(g, 120, 2); const r = makeRng(11), leg = (x0, y0, x1, y1, c) => { line(g, [[x0, y0], [x1, y1]], '#3a3d4a', 5.5); line(g, [[x0 - 0.8, y0 - 0.8], [x1 - 0.8, y1 - 0.8]], c, 2.4); ell(g, x1, y1 + 1, 11, 4.4, '#4a4e5a'); ell(g, x1 - 0.6, y1 - 0.4, 10, 3.6, '#a88a4d'); };
    leg(-34, -34, -56, -14, '#a9aebb'); leg(34, -34, 56, -14, '#6b7180'); poly(g, [[-46, -14], [-22, -3], [22, -3], [46, -14], [46, -46], [22, -56], [-22, -56], [-46, -46]], '#5a3c17');
    foil(g, [[-46, -46], [-22, -35], [-22, -3], [-46, -14]], 4, 5, r, FOIL.left); foil(g, [[-22, -35], [22, -35], [22, -3], [-22, -3]], 7, 5, r, FOIL.mid); foil(g, [[22, -35], [46, -46], [46, -14], [22, -3]], 4, 5, r, FOIL.right);
    poly(g, [[-46, -46], [-22, -35], [22, -35], [46, -46], [22, -57], [-22, -57]], '#5f6472'); ell(g, 0, -46, 21, 7.5, '#2b2d39'); ell(g, 0, -45.4, 15, 5, '#101119'); poly(g, [[-9, -30], [9, -30], [9, -10], [-9, -10]], '#23252f');
    leg(-40, -26, -68, 8, '#d9dbe0'); leg(40, -26, 68, 8, '#8a90a0'); mound(g, -67, 11, 15, 4); mound(g, 67, 11, 15, 4);
  },
};
// monte de poeira que "enterra" a base de um objeto
function mound(g, x, y, w, h) { g.save(); g.translate(x, y); g.scale(w, h); const s = g.createRadialGradient(-0.3, -0.35, 0, 0, 0, 1); s.addColorStop(0, '#a9a5a0'); s.addColorStop(0.6, '#74727a'); s.addColorStop(1, 'rgba(70,70,80,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
