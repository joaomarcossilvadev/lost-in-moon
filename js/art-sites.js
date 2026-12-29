'use strict';
// Locais da missão Aurora. Cada um é montado em 3D simples: x cresce para a direita-baixo da tela,
// y para a esquerda-baixo e z para cima; 32 unidades = 1 tile. O azul é a cor da Aurora.

const iso = (x, y, z) => [x - y, (x + y) * 0.5 - (z || 0)];
const AU = {
  white: hex('#2a2c37', '#6f727e', '#b9b7b2', '#f1ece0'), grey: hex('#181a23', '#434753', '#7f8490', '#bcc0c8'), dark: hex('#0c0e15', '#22252f', '#454a57', '#7a808e'),
  blue: hex('#0f2138', '#1f4f86', '#3f8fd0', '#a5d8ff'), gold: hex('#2c1a09', '#77501c', '#bd8a38', '#f0cf86'), rust: hex('#1f1210', '#5a3526', '#93604a', '#cfa084'),
};
const auTone = (pal, nx, ny, nz) => ramp3(pal, 0.14 + Math.max(0, ((nx - ny) * ROCK_L[0] + (nx + ny) * ROCK_L[1]) * Math.SQRT1_2 + nz * ROCK_L[2]) * 0.92 + Math.max(0, nz) * 0.16);
const face = (g, pts, col) => poly(g, pts.map((p) => iso(...p)), col, col, 0.5);

function prism(g, x0, x1, y0, y1, z0, z1, pal, top) {
  face(g, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], auTone(pal, 1, 0, 0));
  face(g, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], auTone(pal, 0, 1, 0));
  face(g, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], auTone(top || pal, 0, 0, 1));
  line(g, [iso(x0, y1, z1), iso(x1, y1, z1), iso(x1, y0, z1)], 'rgba(255,255,255,.28)', 0.8); line(g, [iso(x1, y1, z0), iso(x1, y1, z1)], 'rgba(255,255,255,.2)', 0.7);
}
// faixa pintada nas duas faces visíveis de um prisma
const band = (g, x0, x1, y0, y1, z0, z1, pal) => { face(g, [[x1 + 0.1, y0, z0], [x1 + 0.1, y1, z0], [x1 + 0.1, y1, z1], [x1 + 0.1, y0, z1]], auTone(pal, 1, 0, 0)); face(g, [[x0, y1 + 0.1, z0], [x1, y1 + 0.1, z0], [x1, y1 + 0.1, z1], [x0, y1 + 0.1, z1]], auTone(pal, 0, 1, 0)); };
function drum(g, x, y, R, z0, z1, cols, top) {
  const a = iso(x, y, z0), b = iso(x, y, z1); g.beginPath(); g.moveTo(b[0] - R, b[1]); g.lineTo(a[0] - R, a[1]); g.ellipse(a[0], a[1], R, R / 2, 0, Math.PI, 0, true); g.lineTo(b[0] + R, b[1]); g.closePath(); g.fillStyle = hgrad(g, a[0] - R, a[0] + R, ...cols); g.fill(); ell(g, b[0], b[1], R, R / 2, top);
}
const pole = (g, a, b, w, c) => { const p = iso(...a), q = iso(...b); line(g, [p, q], '#23262f', w); line(g, [[p[0] - w * 0.2, p[1]], [q[0] - w * 0.2, q[1]]], c || '#aeb3be', w * 0.45); };
const cable = (g, a, b, sag, col) => { const p = iso(...a), q = iso(...b); g.beginPath(); g.moveTo(...p); g.quadraticCurveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + sag, ...q); g.strokeStyle = col; g.lineWidth = 1.5; g.stroke(); };
const drift = (g, x, y, w, h) => { const p = iso(x, y, 0); mound(g, p[0], p[1], w, h); };
// torre treliçada de quatro pernas, do quadrado s0 no chão ao quadrado s1 na altura h
function lattice(g, x, y, s0, s1, z0, h, n, col) {
  const at = (sx, sy, k) => [x + sx * lerp(s0, s1, k), y + sy * lerp(s0, s1, k), lerp(z0, h, k)], legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const side = (a, b, c, w) => { for (let i = 0; i < n; i++) { pole(g, at(...a, i / n), at(...b, (i + 1) / n), w, c); pole(g, at(...b, i / n), at(...a, (i + 1) / n), w, c); pole(g, at(...a, (i + 1) / n), at(...b, (i + 1) / n), w, c); } };
  side(legs[0], legs[1], '#5a606d', 1.4); side(legs[0], legs[2], '#5a606d', 1.4); pole(g, at(...legs[0], 0), at(...legs[0], 1), 3, '#7a808e');
  side(legs[1], legs[3], '#7a808e', 1.8); side(legs[2], legs[3], col, 1.8); for (const l of [legs[1], legs[2], legs[3]]) pole(g, at(...l, 0), at(...l, 1), 3.6, col);
}

const SITE_ART = {
  s_acampamento(g) {
    skirt(g, 128, 4); const r = 31, H = 40, N = 18, y0 = -40, y1 = 34, at = (i, y, k) => { const a = Math.PI * (1 - i / N); return [Math.cos(a) * r * (k || 1), y, Math.sin(a) * H * (k || 1)]; };
    pole(g, [-34, -34, 0], [-34, -34, 104], 3.4); for (const z of [70, 84, 96]) pole(g, [-41, -34, z], [-27, -34, z], 1.8);
    // painel solar tombado atrás
    solarFace(g, [iso(-62, 2, 34), iso(-36, 2, 40), iso(-36, 26, 4), iso(-62, 26, 0)], 4, 4, -0.05);
    for (let j = 0; j < 6; j++) for (let i = 0; i < N; i++) {
      const a = Math.PI * (1 - (i + 0.5) / N), b0 = lerp(y0, y1, j / 6), b1 = lerp(y0, y1, (j + 1) / 6), pal = j === 4 ? AU.blue : AU.white;
      face(g, [at(i, b0), at(i + 1, b0), at(i + 1, b1), at(i, b1)], auTone(pal, Math.cos(a), 0, Math.sin(a)));
    }
    for (let j = 0; j <= 6; j++) line(g, Array.from({ length: N + 1 }, (_, i) => iso(...at(i, lerp(y0, y1, j / 6), 1.02))), j === 6 ? '#e9e4d8' : 'rgba(30,33,44,.5)', j === 6 ? 2.6 : 1.3);
    // rasgo no teto, por onde o ar escapou
    poly(g, [at(8, -26), at(10, -31), at(13, -22), at(15, -16), at(13, -8), at(11, -14), at(9, -10), at(8.6, -19)].map((p) => iso(...p)), '#12141c', '#efe9dc', 1); pole(g, at(10, -20, 0.97), at(12, -14, 0.97), 1.6);
    const cap = Array.from({ length: N + 1 }, (_, i) => at(i, y1)); face(g, cap, auTone(AU.white, 0, 1, 0)); face(g, cap.map(([x, y, z]) => [x * 0.88, y, z * 0.88]), ramp3(AU.white, 0.5));
    const door = (w, h, y, c) => { const p = [[-w, y, 0], [-w, y, h * 0.6]]; for (let i = 0; i <= 8; i++) { const a = Math.PI * (1 - i / 8); p.push([Math.cos(a) * w, y, h * 0.6 + Math.sin(a) * h * 0.4]); } p.push([w, y, 0]); face(g, p, c); };
    door(13.5, 30, y1 + 0.2, '#2f6ea8'); door(10.5, 26, y1 + 0.4, '#0d0f17'); face(g, [[-10, y1 + 0.5, 0], [-2, y1 + 0.5, 0], [-2, y1 + 0.5, 19], [-10, y1 + 0.5, 18]], '#2b3040');
    { const w = iso(20, y1, 20); ell(g, w[0], w[1], 4, 4.6, '#d7d3c8'); ell(g, w[0], w[1], 2.8, 3.3, '#141824'); }
    prism(g, 40, 58, -6, 12, 0, 15, AU.white); band(g, 40, 58, -6, 12, 5, 8, AU.blue); prism(g, 44, 56, -3, 9, 15, 25, AU.gold); prism(g, 38, 50, 24, 36, 0, 10, AU.grey);
    { const p = iso(18, 56, 0); ell(g, p[0], p[1] - 2, 9, 4, '#4b505f'); ell(g, p[0], p[1] - 4, 9, 4, '#8a90a0'); ell(g, p[0], p[1] - 4, 5, 2, '#23262f'); }
    cable(g, [40, 6, 3], [30, 20, 2], 7, '#2f6ea8'); drift(g, 34, -30, 26, 8); drift(g, -22, 38, 20, 6); drift(g, 52, 18, 15, 4); drift(g, 30, 36, 16, 5);
  },

  s_perfuratriz(g) {
    skirt(g, 124, 4); prism(g, -40, 34, -40, 34, 0, 9, AU.dark, AU.grey); for (let i = -30; i < 34; i += 12) line(g, [iso(-40, i, 9), iso(34, i, 9)], 'rgba(12,14,21,.35)', 1);
    for (const [a, b] of [[-40, 34]]) for (let i = 0; i < 9; i++) if (i % 2 === 0) { const x = lerp(a, b, i / 9), w = (b - a) / 9; face(g, [[x, 34.1, 2], [x + w, 34.1, 2], [x + w, 34.1, 7], [x, 34.1, 7]], '#d6a53a'); }
    drum(g, -30, -24, 13, 9, 50, ['#f4efe2', '#c6c4be', '#7b7f8b', '#33363f'], '#dcd8cd'); drum(g, -30, -24, 13.1, 26, 33, ['#6db6ea', '#3f8fd0', '#1f4f86', '#0f2138'], 'rgba(0,0,0,0)');
    { const h = iso(-3, -3, 9); ell(g, h[0], h[1], 14, 7, '#08090e'); g.strokeStyle = '#aeb3be'; g.lineWidth = 2; g.beginPath(); g.ellipse(h[0], h[1], 14, 7, 0, 0, TAU); g.stroke(); }
    pole(g, [-3, -3, 0], [-3, -3, 128], 6, '#d9dbe0'); for (let z = 14; z < 62; z += 7) { const p = iso(-3, -3, z); line(g, [[p[0] - 5.5, p[1] + 2], [p[0] + 5.5, p[1] - 2]], '#6b7180', 2.4); }
    { const p = iso(-3, -3, 74); rrect(g, p[0] - 10, p[1] - 12, 20, 22, 3, hgrad(g, p[0] - 10, p[0] + 10, '#6db6ea', '#3f8fd0', '#173b66')); rrect(g, p[0] - 7, p[1] - 8, 14, 4, 1, '#e9e4d8'); }
    lattice(g, -3, -3, 27, 6, 9, 134, 4, '#c5cad4'); prism(g, -10, 4, -10, 4, 134, 139, AU.blue); { const p = iso(-3, -3, 139); line(g, [p, [p[0], p[1] - 14]], '#8a90a0', 1.8); }
    // testemunhos de gelo empilhados e painel de controle
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { const a = iso(44, 12 + j * 7 + i * 3.5, 3 + i * 5.5), b = iso(66, 12 + j * 7 + i * 3.5, 3 + i * 5.5); line(g, [a, b], '#3c6f92', 7); line(g, [[a[0], a[1] - 1], [b[0], b[1] - 1]], '#a4d3ea', 4); line(g, [[a[0], a[1] - 2], [b[0], b[1] - 2]], '#f0fbff', 1.4); }
    prism(g, 12, 26, 18, 28, 9, 29, AU.white); face(g, [[14, 28.2, 17], [24, 28.2, 17], [24, 28.2, 26], [14, 28.2, 26]], '#10202c'); line(g, [iso(15.5, 28.3, 20), iso(18, 28.3, 23), iso(20, 28.3, 19), iso(22.5, 28.3, 22)], '#74d2f2', 1);
    cable(g, [26, 22, 12], [44, 40, 0], 12, '#d2521f'); drift(g, 34, -34, 22, 7); drift(g, -40, 32, 20, 6); drift(g, 30, 38, 24, 6);
  },

  s_caminhao(g) {
    skirt(g, 138, 5); g.save(); g.rotate(-0.05);
    const wheel = (x, y, flat) => { const R = 14, z = flat ? 9 : 13, ring = (yy, q) => Array.from({ length: 24 }, (_, i) => iso(x + Math.cos(i / 24 * TAU) * q, yy, Math.max(0, z + Math.sin(i / 24 * TAU) * q))); for (let i = 0; i < 6; i++) poly(g, ring(y - 9 + i * 1.8, R), i % 2 ? '#2c303c' : '#191b24'); poly(g, ring(y, R), '#363a46'); poly(g, ring(y + 0.2, R * 0.66), '#8d8a86'); poly(g, ring(y + 0.3, R * 0.46), '#4b4f5b'); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; line(g, [iso(x, y + 0.4, z), iso(x + Math.cos(a) * R * 0.62, y + 0.4, z + Math.sin(a) * R * 0.62)], '#c9c5bb', 1.6); } poly(g, ring(y + 0.5, R * 0.2), '#3f8fd0'); };
    for (const x of [-42, -8, 40]) wheel(x, -19);
    prism(g, -62, 60, -17, 17, 13, 21, AU.dark);
    // caçamba com carga, cabine azul e branca
    prism(g, -62, 14, -22, 22, 21, 25, AU.grey); drum(g, -46, -8, 13, 25, 47, ['#f1ece0', '#b9b7b2', '#6f727e', '#2a2c37'], '#d8d4c9'); drum(g, -22, -8, 13, 25, 47, ['#f1ece0', '#b9b7b2', '#6f727e', '#2a2c37'], '#d8d4c9'); prism(g, -8, 10, -18, 14, 25, 41, AU.gold);
    face(g, [[-62, 22, 25], [14, 22, 25], [14, 22, 34], [-62, 22, 34]], auTone(AU.white, 0, 1, 0)); face(g, [[-62, 22.2, 28], [14, 22.2, 28], [14, 22.2, 31], [-62, 22.2, 31]], auTone(AU.blue, 0, 1, 0));
    prism(g, 18, 60, -21, 21, 21, 38, AU.white); band(g, 18, 60, -21, 21, 25, 29, AU.blue);
    face(g, [[54, -19, 38], [54, 19, 38], [46, 17, 60], [46, -17, 60]], '#131a28'); face(g, [[20, 19, 38], [54, 19, 38], [46, 17, 60], [22, 17, 60]], '#1c2a40'); face(g, [[22, 18.6, 40], [34, 18.6, 40], [33, 17.4, 58], [23, 17.4, 58]], '#54708f'); face(g, [[20, -17, 60], [47, -17, 60], [47, 18, 60], [20, 18, 60]], auTone(AU.white, 0, 0, 1));
    line(g, [iso(54, -1, 38), iso(46, 3, 60)], 'rgba(207,226,255,.5)', 0.9); line(g, [iso(52, 8, 44), iso(49, -2, 50), iso(50, -12, 46)], 'rgba(207,226,255,.6)', 0.8); line(g, [iso(37, 19.4, 38), iso(36, 17.4, 60)], '#d8d4c9', 2.2);
    solarFace(g, [iso(24, -13, 62), iso(43, -13, 62), iso(43, 13, 62), iso(24, 13, 62)], 3, 4, -0.1); for (const y of [-14, 12]) { const p = iso(60.4, y, 31); ell(g, p[0], p[1], 3, 4, '#8a90a0'); ell(g, p[0] + 0.5, p[1], 2, 3, '#23262f'); }
    for (const x of [-42, -8]) wheel(x, 21, 1); wheel(40, 21); pole(g, [16, -18, 38], [16, -18, 96], 2.2);
    // compartimento da bateria aberto
    face(g, [[-34, 22.4, 12], [-18, 22.4, 12], [-18, 22.4, 21], [-34, 22.4, 21]], '#0d0f17'); for (let i = 0; i < 3; i++) face(g, [[-32 + i * 5, 22.6, 13], [-29 + i * 5, 22.6, 13], [-29 + i * 5, 22.6, 19], [-32 + i * 5, 22.6, 19]], '#c9922c');
    g.restore(); drift(g, -46, 26, 34, 11); drift(g, -14, 28, 26, 8); drift(g, -64, 4, 20, 9); drift(g, 42, 28, 18, 5); { const p = iso(6, 50, 2); ell(g, p[0], p[1], 7, 3, '#5a606d'); rrect(g, p[0] - 7, p[1] - 6, 14, 6, 1.5, '#c9922c'); }
  },

  s_antena(g) {
    skirt(g, 112, 4); drum(g, 0, 0, 46, 0, 7, ['#b9b7b2', '#8b8b90', '#55575f', '#24262f'], '#9a9893'); drum(g, 0, 0, 34, 7, 12, ['#d6d2c7', '#9d9c9c', '#5a5c66', '#262832'], '#b5b2ab');
    prism(g, -52, -34, 6, 24, 0, 32, AU.white); band(g, -52, -34, 6, 24, 22, 26, AU.blue); face(g, [[-50, 24.2, 6], [-37, 24.2, 6], [-37, 24.2, 19], [-50, 24.2, 19]], '#10202c'); for (let i = 0; i < 3; i++) { const p = iso(-47 + i * 4, 24.4, 15); ell(g, p[0], p[1], 1.2, 1.2, ['#74f29a', '#f2c14e', '#ff6b4a'][i]); }
    lattice(g, 0, 0, 17, 8, 12, 78, 3, '#c5cad4'); prism(g, -10, 10, -10, 10, 78, 90, AU.grey); band(g, -10, 10, -10, 10, 82, 86, AU.blue);
    // prato grande, com gomos e uma placa faltando
    const c = iso(0, 0, 108), R = 50, tl = -0.42, rot = (x, y) => [c[0] + x * Math.cos(tl) - y * Math.sin(tl), c[1] + x * Math.sin(tl) + y * Math.cos(tl)], ry = 0.72;
    pole(g, [0, 0, 88], [6, -2, 106], 8, '#7a808e'); ell(g, c[0] + 5, c[1] + 6, R, R * ry, '#3a3e4a', tl); ell(g, c[0], c[1], R, R * ry, '#f3efe4', tl);
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = (i + 1) / 14 * TAU, k = 0.5 - 0.5 * Math.cos((a + b) / 2 - 0.5), P = (t, q) => rot(Math.cos(t) * R * q, Math.sin(t) * R * ry * q); if (i === 11) continue; poly(g, [P(a, 0.95), P((a + b) / 2, 0.96), P(b, 0.95), P(b, 0.14), P(a, 0.14)], ramp3(hex('#8b8f9b', '#c3c4c8', '#ece8dd'), k), 'rgba(60,64,78,.45)', 0.8); }
    { const P = (t, q) => rot(Math.cos(t) * R * q, Math.sin(t) * R * ry * q), a = 11 / 14 * TAU, b = 12 / 14 * TAU; poly(g, [P(a, 0.95), P(b, 0.95), P(b, 0.14), P(a, 0.14)], '#1a1d28'); line(g, [P(a, 0.6), P(b, 0.6)], '#6b7180', 1.4); }
    const f = [c[0] - 26, c[1] + 20]; for (const t of [0.3, 2.4, 4.3]) line(g, [rot(Math.cos(t) * R * 0.8, Math.sin(t) * R * ry * 0.8), f], '#4b505f', 2); ell(g, f[0], f[1], 6, 5, '#23262f'); ell(g, f[0] - 1, f[1] - 1, 4.4, 3.6, '#3f8fd0');
    cable(g, [-34, 16, 8], [-14, 8, 14], 10, '#2f6ea8'); cable(g, [-36, 24, 3], [10, 44, 2], 12, '#d2521f'); { const p = iso(48, 14, 0); poly(g, [[p[0] - 16, p[1]], [p[0] - 5, p[1] - 11], [p[0] + 15, p[1] - 5], [p[0] + 6, p[1] + 6]], '#cfccc4', '#6b7180', 1); }
    drift(g, 40, -20, 20, 7); drift(g, -22, 42, 22, 6); drift(g, 40, 20, 15, 5);
  },

  s_plataforma(g) {
    skirt(g, 140, 5); drum(g, 0, 0, 70, 0, 7, ['#a9a7a3', '#7c7d84', '#4b4e58', '#1e2029'], '#8e8d8c');
    { const c = iso(0, 0, 7), s = g.createRadialGradient(0, 0, 4, 0, 0, 52); s.addColorStop(0, 'rgba(8,8,12,.92)'); s.addColorStop(0.5, 'rgba(16,15,20,.6)'); s.addColorStop(1, 'rgba(16,15,20,0)'); g.save(); g.translate(...c); g.scale(1, 0.5); g.strokeStyle = '#3f8fd0'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 58, 0, TAU); g.stroke(); g.strokeStyle = '#e9e4d8'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke(); g.fillStyle = s; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fill(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; line(g, [[Math.cos(a) * 16, Math.sin(a) * 16], [Math.cos(a) * 56, Math.sin(a) * 56]], 'rgba(10,10,14,.3)', 5); } g.restore(); }
    lattice(g, -36, -30, 10, 8, 7, 112, 5, '#c5cad4'); prism(g, -46, -26, -40, -20, 112, 116, AU.blue); pole(g, [-28, -30, 96], [4, -24, 92], 4, '#c5cad4'); pole(g, [-28, -30, 86], [4, -24, 92], 2.4, '#8a90a0'); cable(g, [4, -24, 92], [-20, -18, 40], 30, '#23262f');
    for (const [x, y] of [[44, -18], [-18, 44]]) { pole(g, [x, y, 7], [x, y, 24], 3); const p = iso(x, y, 26); ell(g, p[0], p[1], 4, 4, '#4b505f'); ell(g, p[0], p[1], 2.8, 2.8, '#a5d8ff'); }
    // pé de pouso que ficou para trás e caixas de titânio
    for (const [x, y] of [[-10, 18], [20, -8], [16, 22]]) { const p = iso(x, y, 7); ell(g, p[0], p[1], 9, 4, '#4a4e5a'); ell(g, p[0], p[1] - 1.4, 8, 3.3, '#b28d47'); line(g, [[p[0], p[1] - 2], [p[0] - 2, p[1] - 9]], '#8a90a0', 3); }
    prism(g, 46, 76, 8, 28, 0, 20, AU.white); band(g, 46, 76, 8, 28, 7, 12, AU.blue); prism(g, 48, 72, 10, 26, 20, 36, AU.white); band(g, 48, 72, 10, 26, 26, 30, AU.blue); prism(g, 34, 52, 40, 56, 0, 13, AU.grey);
    { const p = iso(43, 48, 13); cluster(g, makeRng(4), CRY.titanio, [[p[0] - 5, p[1] - 1, 6, 15, -3], [p[0] + 4, p[1], 6, 13, 3], [p[0], p[1] + 2, 7, 18, 0]]); }
    { const p = iso(14, 66, 0); g.save(); g.translate(...p); line(g, [[0, 0], [0, -48]], '#6b7180', 2.4); line(g, [[-0.6, 0], [-0.6, -48]], '#f4f3ef', 1); poly(g, [[0, -47], [10, -48.5], [20, -46], [30, -48], [30, -29], [20, -27], [10, -29.5], [0, -28]], hgrad(g, 0, 30, '#5aa8e2', '#2f6ea8', '#4d9ad6', '#235a90')); poly(g, [[0, -40], [10, -41.5], [20, -39], [30, -41], [30, -36], [20, -34], [10, -36.5], [0, -35]], '#f4f1ea'); g.restore(); }
    drift(g, 66, 30, 24, 6); drift(g, -50, 8, 24, 7); drift(g, 34, 58, 18, 5);
  },
};
// onde fica a luz de sinalização de cada local, em px a partir da base
const SITE_LAMP = { s_acampamento: [0, -138], s_perfuratriz: [0, -156], s_caminhao: [35, -96], s_antena: [0, -160], s_plataforma: [-6, -152] };

ART.initSites = function () {
  for (const k in SITE_ART) this.node[k] = [makeSprite(300, 290, 150, 205, SITE_ART[k])];
  const ic = (id, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; fn(g); this.icon[id] = c.toDataURL(); };
  ic('r_bau', (g) => { rrect(g, -23, -13, 46, 31, 4, hgrad(g, -23, 23, '#ffe2a0', '#d09238', '#7a4a16')); rrect(g, -23, -20, 46, 11, 4, hgrad(g, -23, 23, '#fff0b8', '#b87c2a')); for (const x of [-15, 9]) rrect(g, x, -20, 6, 38, 1, '#4a4e5a'); rrect(g, -5, -12, 10, 9, 2, '#f4f1ea'); });
  ic('r_broca', (g) => { rrect(g, -25, -12, 18, 24, 4, '#4b505f'); rrect(g, -9, -15, 8, 30, 2, '#ff7a2f'); poly(g, [[0, -13], [0, 13], [27, 0]], hgrad(g, 0, 27, '#d9dbe0', '#7a808e', '#f4f3ef')); for (const x of [5, 12, 18]) line(g, [[x, -12 + x * 0.45], [x + 4, 11 - x * 0.45]], '#343846', 2.2); });
  ic('r_bateria', (g) => { rrect(g, -25, -14, 50, 32, 5, hgrad(g, -25, 25, '#5d6373', '#2a2d3a')); for (const x of [-15, 9]) rrect(g, x, -20, 8, 7, 2, '#c5cad4'); for (let i = 0; i < 4; i++) rrect(g, -20 + i * 10.5, -7, 8, 18, 2, '#f2c14e'); });
  ic('r_cabine', (g) => { g.beginPath(); g.moveTo(-22, 16); g.bezierCurveTo(-26, -34, 26, -34, 22, 16); g.closePath(); g.fillStyle = hgrad(g, -22, 22, 'rgba(225,245,255,.95)', 'rgba(127,212,232,.55)', 'rgba(63,143,208,.8)'); g.fill(); g.strokeStyle = '#e9f7ff'; g.lineWidth = 2; g.stroke(); line(g, [[-12, 6], [-9, -13]], '#ffffff', 3.5); rrect(g, -26, 14, 52, 9, 3, '#ff7a2f'); });
};
