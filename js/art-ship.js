'use strict';
// Nave e estruturas. As partes que se mexem são desenhadas ao vivo por cima do sprite.

const FOIL = {
  left: hex('#7a4a16', '#c98a2e', '#f3bd58', '#fff0b8'), mid: hex('#4e2d0e', '#96601f', '#d09238', '#ffd98a'), right: hex('#1d1008', '#3f2610', '#6b431b', '#a87430'),
};
// Manta térmica amassada: grade irregular de triângulos dentro de um quadrilátero [tl, tr, br, bl]
function foil(g, q, nx, ny, rng, pal) {
  const at = (u, v) => [0, 1].map((k) => lerp(lerp(q[0][k], q[1][k], u), lerp(q[3][k], q[2][k], u), v)), pt = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const e = i > 0 && i < nx, f = j > 0 && j < ny; pt.push(at((i + (e ? (rng() - 0.5) * 0.75 : 0)) / nx, (j + (f ? (rng() - 0.5) * 0.75 : 0)) / ny)); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i, a = pt[k], b = pt[k + 1], c = pt[k + nx + 2], d = pt[k + nx + 1], s = 1 - (j / ny) * 0.28;
    for (const f of [[a, b, c], [a, c, d]]) { const col = ramp3(pal, (0.12 + rng() * 0.78) * s); poly(g, f, col, col, 0.5); }
  }
}
// Células solares num quadrilátero [p0, p1, p2, p3] (p0->p1 é a largura)
function solarFace(g, q, nx, ny, tone) {
  poly(g, q, '#dfe2e8', '#dfe2e8', 2.4); const at = (u, v) => [0, 1].map((k) => lerp(lerp(q[0][k], q[1][k], u), lerp(q[3][k], q[2][k], u), v)), r = makeRng(nx * 31 + ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const m = 0.05, a = at((i + m) / nx, (j + m) / ny), b = at((i + 1 - m) / nx, (j + m) / ny), c = at((i + 1 - m) / nx, (j + 1 - m) / ny), d = at((i + m) / nx, (j + 1 - m) / ny), k = clamp(0.35 + tone + (r() - 0.5) * 0.16 - (i / nx + j / ny) * 0.12, 0, 1);
    poly(g, [a, b, c, d], ramp3(hex('#0c1a3c', '#1b3f86', '#3f7cd6', '#a8d0ff'), k)); g.globalAlpha = 0.35; line(g, [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2]], '#bcd8ff', 0.6); g.globalAlpha = 1;
  }
}
// Antena parabólica apontando para o ângulo th no plano do chão
function drawDish(g, x, y, th, R) {
  const nx = Math.cos(th), ny = Math.sin(th), front = ny > 0, rx = R * (0.34 + 0.62 * Math.abs(ny)), tilt = nx * 0.42, back = () => { ell(g, x - nx * 2.4, y + 1.6, rx, R * 0.82, '#5f6472', tilt); };
  if (front) {
    back(); ell(g, x, y, rx, R * 0.8, '#fdfcf8', tilt); ell(g, x + nx * 1 + 0.8, y + 0.9, rx * 0.82, R * 0.64, '#c5c9d2', tilt); ell(g, x + nx * 1.6 + 1.2, y + 1.4, rx * 0.5, R * 0.38, '#a2a7b3', tilt);
    const h = [x + nx * R * 0.8, y + ny * R * 0.22 - 3]; line(g, [[x - rx * 0.6, y], h, [x + rx * 0.6, y]], '#8a90a0', 0.9); ell(g, h[0], h[1], 2, 2, '#ff7a2f');
  } else { const h = [x + nx * R * 0.8, y + ny * R * 0.22 - 3]; ell(g, h[0], h[1], 2, 2, '#ff7a2f'); ell(g, x, y, rx, R * 0.8, '#d9dbe0', tilt); ell(g, x - 1.4, y - 1, rx * 0.72, R * 0.58, '#f4f3ef', tilt); ell(g, x, y + 1, rx * 0.26, R * 0.22, '#6b7180', tilt); }
}
const sphere = (g, x, y, r, a, b, c) => { const s = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.08, x, y, r * 1.05); s.addColorStop(0, a); s.addColorStop(0.5, b); s.addColorStop(1, c); return s; };

function shipXf(g, sys) { g.scale(1.06, 1.06); if (!sys.motor) { g.translate(-6, 6); g.rotate(-0.085); } }

function drawShipArt(g, sys) {
  const rng = makeRng(5);
  const strut = (x0, y0, x1, y1, lit) => {
    line(g, [[x0 * 0.72, y0 + 10], [x1 * 0.95, y1 - 8]], '#23252f', 3.6); line(g, [[x0 * 0.72 - 0.6, y0 + 9.4], [x1 * 0.95 - 0.6, y1 - 8.6]], lit ? '#c5cad4' : '#6b7180', 1.5);
    line(g, [[x0, y0], [x1, y1 - 3]], '#23252f', 7); line(g, [[x0 - 0.8, y0 - 0.6], [x1 - 0.8, y1 - 3.6]], lit ? '#a9aebb' : '#565b69', 5); line(g, [[x0 - 1.8, y0 - 1.2], [x1 - 1.8, y1 - 4.2]], lit ? '#ffffff' : '#8a90a0', 1.7);
    for (const k of [0.42, 0.62]) { const x = lerp(x0, x1, k), y = lerp(y0, y1, k); line(g, [[x - 3.6, y - 1], [x + 3.6, y + 1]], '#ff7a2f', 2.6); }
    ell(g, x1, y1 + 1.6, 15, 6, '#23252f'); ell(g, x1 - 0.6, y1, 14.4, 5.3, lit ? '#d9b061' : '#7a5525'); ell(g, x1 - 1.4, y1 - 1, 9.5, 3.2, lit ? '#ffe2a0' : '#a87430'); ell(g, x1, y1 - 2.4, 4, 2, '#4a4e5a');
  };
  strut(-40, -72, -66, -24, false); strut(40, -72, 66, -24, false);

  const wing = (s, ok) => {
    if (!ok && s > 0) { line(g, [[44, -128], [58, -133], [62, -124]], '#4a4e5a', 4.4); line(g, [[44, -129], [58, -134], [62, -125]], '#a9aebb', 1.6); line(g, [[58, -133], [66, -139]], '#e2622c', 1.4); line(g, [[60, -128], [69, -128]], '#5fd9ae', 1.4); return; }
    g.save(); g.translate(s * 46, -128); if (!ok) g.rotate(-0.55);
    line(g, [[0, -3], [s * 15, -14]], '#6b7180', 2.4); line(g, [[0, 3], [s * 15, 6]], '#6b7180', 2.4); line(g, [[0, 0], [s * 16, -4]], '#c5cad4', 4);
    solarFace(g, s < 0 ? [[-80, -38], [-14, -21], [-14, 14], [-80, -3]] : [[14, -21], [80, -38], [80, -3], [14, 14]], 6, 3, s < 0 ? 0.24 : -0.08);
    if (s < 0) { g.globalAlpha = 0.25; poly(g, [[-66, -34], [-50, -30], [-62, 2], [-76, -1]], '#ffffff'); g.globalAlpha = 1; }
    if (!ok) { line(g, [[-30, -24], [-42, -10], [-36, 2], [-44, 9]], '#0d1424', 2.4); line(g, [[-42, -10], [-56, -14]], '#0d1424', 1.6); poly(g, [[-62, -33], [-82, -39], [-82, -18], [-72, -22]], '#0b0d15'); }
    g.restore();
  };
  wing(-1, sys.energia); wing(1, sys.energia);

  if (sys.motor) {
    poly(g, [[-13, -52], [13, -52], [27, -15], [-27, -15]], hgrad(g, -27, 27, '#f1f2f4', '#b9bec9', '#6b7180', '#1f212c'));
    for (let i = 1; i < 6; i++) { const k = i / 6; line(g, [[lerp(-13, -27, k), lerp(-52, -15, k)], [lerp(13, 27, k), lerp(-52, -15, k)]], i % 2 ? 'rgba(20,22,32,.4)' : 'rgba(255,255,255,.28)', 1); }
    g.globalAlpha = 0.3; poly(g, [[-21, -31], [21, -31], [27, -15], [-27, -15]], hgrad(g, -27, 27, '#7a5cff', '#e07a45', '#3a1f1a')); g.globalAlpha = 1; ell(g, 0, -15, 27, 7.6, '#8a90a0'); ell(g, 0, -15, 24, 6, '#2b2d39'); ell(g, 1, -14.4, 18, 4, '#0a0b11');
  } else { poly(g, [[-15, -52], [15, -52], [11, -36], [4, -40], [-2, -33], [-10, -35]], '#11121a', '#4a4e5a', 1.4); for (const [a, b, c, k] of [[-6, -10, -4, '#e2622c'], [4, 8, 3, '#5fd9ae'], [0, -1, 2, '#f2c14e']]) { g.beginPath(); g.moveTo(a, -38); g.quadraticCurveTo(b, -28, c, -19); g.strokeStyle = k; g.lineWidth = 1.7; g.stroke(); } }

  for (const s of [-1, 1]) {
    const x = s * 64, f = sys.comb; line(g, [[s * 50, -92], [s * 60, -96]], '#6b7180', 3); line(g, [[s * 50, -62], [s * 60, -62]], '#6b7180', 3);
    ell(g, x, -78, 17, 20, s < 0 ? sphere(g, x, -78, 19, '#ffffff', f ? '#d5effb' : '#aeb3c0', f ? '#5d93b8' : '#4a4e5a') : sphere(g, x, -78, 19, f ? '#cfe9f5' : '#a4a9b6', f ? '#5b7f95' : '#4a4e5a', '#1a1c26'));
    for (const k of [-84, -71]) { g.beginPath(); g.ellipse(x, k, 16.6, 4, 0, 0, Math.PI); g.strokeStyle = f ? '#7fd4e8' : '#3a3d4a'; g.lineWidth = 2; g.stroke(); }
    ell(g, x, -98, 3.4, 2.4, '#ff7a2f'); if (f) for (let i = 0; i < 14; i++) ell(g, x + (rng() - 0.5) * 26, -92 + rng() * 14, 1.6, 1, 'rgba(255,255,255,.75)');
  }

  // estágio de descida
  poly(g, [[-62, -54], [-30, -41], [30, -41], [62, -54], [62, -101], [30, -114], [-30, -114], [-62, -101]], '#5a3c17');
  foil(g, [[-62, -101], [-30, -88], [-30, -41], [-62, -54]], 5, 7, rng, FOIL.left); foil(g, [[-30, -88], [30, -88], [30, -41], [-30, -41]], 9, 7, rng, FOIL.mid); foil(g, [[30, -88], [62, -101], [62, -54], [30, -41]], 5, 7, rng, FOIL.right);
  line(g, [[-30, -88], [-30, -41]], '#ffe9b0', 1.3); line(g, [[30, -88], [30, -41]], '#2a1808', 1.4); line(g, [[-62, -54], [-30, -41], [30, -41], [62, -54]], '#2a1808', 2.2);
  poly(g, [[-57, -88], [-38, -80], [-38, -62], [-57, -70]], '#3a3e4a', '#e4c27a', 1.2); poly(g, [[-54, -84], [-41, -78.5], [-41, -73], [-54, -78.5]], sys.energia ? '#1d5a3c' : '#14161f'); if (sys.energia) line(g, [[-52, -80], [-48, -80], [-46, -76], [-43, -77]], '#74f29a', 1); rivets(g, [-55, -73.5], [-40, -67], 3, '#ff9a4d');
  rrect(g, 14, -80, 13, 17, 1.5, '#4a4e5a'); rrect(g, 15.4, -78.6, 10.2, 7, 1, '#23252f'); for (let i = 0; i < 3; i++) line(g, [[16, -69 + i * 1.9], [25, -69 + i * 1.9]], '#8a90a0', 0.8);
  rrect(g, -27, -58, 12, 12, 1.5, '#dfe2e8'); rrect(g, -25.4, -56.4, 8.8, 4, 0.8, '#ff7a2f');
  poly(g, [[-62, -101], [-30, -88], [30, -88], [62, -101], [30, -114], [-30, -114]], hgrad(g, -62, 62, '#c3c7d0', '#8a8f9c', '#4a4e5a')); line(g, [[-62, -101], [-30, -88], [30, -88]], '#ffffff', 2); line(g, [[30, -88], [62, -101]], '#8a90a0', 2);
  g.globalAlpha = 0.5; ell(g, 3, -100, 50, 11, '#0c0e16'); g.globalAlpha = 1; for (const [x, y] of [[-52, -101], [-36, -94], [36, -94], [52, -101]]) ell(g, x, y, 1.6, 1.1, '#3a3e4a');
  strut(-50, -62, -86, 0, true); strut(50, -62, 86, 0, false);
  for (const s of [-1, 1]) { line(g, [[s * 6.4, -92], [s * 7, -42], [s * 8.4, 6]], '#3a3e4a', 3.4); line(g, [[s * 6.4 - 0.6, -92], [s * 7 - 0.6, -42], [s * 8.4 - 0.6, 6]], s < 0 ? '#f4f3ef' : '#a9aebb', 1.7); }
  for (let i = -8; i < 7; i++) { line(g, [[-7.6, -36 + i * 6.6], [7.6, -36 + i * 6.6]], '#3a3e4a', 2.8); line(g, [[-7.6, -36.7 + i * 6.6], [7.6, -36.7 + i * 6.6]], '#dfe2e8', 1.4); }

  // cápsula
  const cap = () => { g.beginPath(); g.moveTo(-43, -104); g.bezierCurveTo(-52, -140, -40, -164, -22, -174); g.lineTo(22, -174); g.bezierCurveTo(40, -164, 52, -140, 43, -104); g.quadraticCurveTo(0, -90, -43, -104); g.closePath(); };
  cap(); g.fillStyle = hgrad(g, -48, 48, '#ffffff', '#f4f2ec', '#d5d6da', '#8b90a0', '#2f3240'); g.fill();
  g.save(); cap(); g.clip();
  const bow = (y, k, col, w) => { g.beginPath(); g.moveTo(-54, y); g.quadraticCurveTo(0, y + k, 54, y); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  g.beginPath(); g.moveTo(-54, -117); g.quadraticCurveTo(0, -102, 54, -117); g.lineTo(54, -108); g.quadraticCurveTo(0, -93, -54, -108); g.closePath(); g.fillStyle = hgrad(g, -48, 48, '#ffa565', '#ff7a2f', '#d6591a', '#5c240b'); g.fill(); bow(-119.6, 15, '#ff7a2f', 1.3);
  bow(-148, 12, 'rgba(40,44,58,.35)', 1); bow(-147, 12, 'rgba(255,255,255,.6)', 0.7); bow(-164, 8, 'rgba(40,44,58,.3)', 0.9); bow(-104, 14, 'rgba(10,12,20,.45)', 4);
  for (const x of [-38, -14, 16, 36]) { g.beginPath(); g.moveTo(x, -98); g.quadraticCurveTo(x * 1.16, -140, x * 0.6, -174); g.strokeStyle = 'rgba(40,44,58,.22)'; g.lineWidth = 0.9; g.stroke(); }
  for (let i = 0; i < 17; i++) { const x = -44 + i * 5.5; ell(g, x, -145.2 + 6 * (1 - (x / 54) ** 2), 0.6, 0.6, 'rgba(50,55,70,.55)'); }
  g.save(); g.translate(-40, -121.5); g.transform(1, 0.16, 0, 1, 0, 0); g.font = '700 6px Bahnschrift, "Segoe UI", sans-serif'; g.fillStyle = '#3a3e4a'; g.fillText('LM-07', 0, 0); g.restore();
  if (!sys.casco) {
    g.globalAlpha = 0.55; ell(g, 24, -143, 27, 25, (() => { const s = g.createRadialGradient(24, -143, 8, 24, -143, 27); s.addColorStop(0, '#0c0a0c'); s.addColorStop(1, 'rgba(12,10,12,0)'); return s; })()); g.globalAlpha = 1;
    const hole = [[12, -160], [24, -166], [30, -152], [42, -146], [33, -134], [36, -122], [22, -127], [10, -121], [14, -136], [6, -146]]; poly(g, hole, '#090a10', '#b58a68', 1.8);
    g.save(); g.beginPath(); hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.clip(); ell(g, 20, -140, 14, 12, sphere(g, 20, -138, 12, 'rgba(255,130,50,.5)', 'rgba(160,60,20,.28)', 'rgba(0,0,0,0)'));
    line(g, [[4, -150], [44, -138]], '#4a4e5a', 2.4); line(g, [[4, -132], [44, -126]], '#4a4e5a', 2.4); line(g, [[25, -168], [23, -118]], '#5f6472', 2.4); g.restore();
    for (const [p, q, c, k] of [[16, 27, -128, '#e2622c'], [24, 16, -124, '#5fd9ae'], [30, 34, -131, '#f2c14e']]) { g.beginPath(); g.moveTo(p, -148); g.quadraticCurveTo(q, -142, (p + q) / 2 + 2, c); g.strokeStyle = k; g.lineWidth = 1.5; g.stroke(); }
    ell(g, -24, -121, 14, 5, 'rgba(20,16,14,.3)', 0.4); ell(g, 2, -166, 16, 5, 'rgba(20,16,14,.35)', -0.2); line(g, [[-30, -160], [-22, -150], [-25, -143]], 'rgba(20,16,14,.4)', 1);
  } else {
    for (const [q, c] of [[[[8, -163], [28, -166], [31, -143], [7, -141]], '#b4b9c5'], [[[24, -157], [42, -154], [45, -126], [26, -127]], '#8a90a0'], [[[7, -143], [29, -145], [30, -121], [10, -119]], '#a2a7b3']]) { poly(g, q, c, '#4c505d', 1.3); q.forEach(([x, y], i) => { const n = q[(i + 2) % 4]; ell(g, lerp(x, n[0], 0.12), lerp(y, n[1], 0.12), 1.1, 1.1, '#e4e6ea'); }); line(g, [q[0], q[1]], 'rgba(255,255,255,.55)', 0.8); }
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-42.6, -108); g.bezierCurveTo(-50.6, -140, -39.4, -163, -22, -173); g.stroke();
  // propulsores de atitude
  for (const s of [-1, 1]) { const x = s * 47, c = s < 0 ? '#d9dbe0' : '#565b69'; rrect(g, x - 4, -141, 8, 9, 2, s < 0 ? '#8a90a0' : '#3a3e4a'); poly(g, [[x - 2, -141], [x + 2, -141], [x + 4, -147], [x - 4, -147]], c); poly(g, [[x - 2, -132], [x + 2, -132], [x + 4, -126], [x - 4, -126]], c); poly(g, [[x + s * 4, -138.5], [x + s * 4, -134.5], [x + s * 10, -132.5], [x + s * 10, -140.5]], c); }
  // janela, escotilha, corrimão
  poly(g, [[-36, -153], [-16, -147.5], [-19, -128.6], [-37, -135.4]], '#3a3e4a', '#e4e6ea', 1.6);
  poly(g, [[-33.4, -149.4], [-18.6, -145], [-21.2, -131.8], [-34.4, -136.8]], sys.energia ? (() => { const l = g.createLinearGradient(-34, -150, -20, -132); l.addColorStop(0, '#fff3cf'); l.addColorStop(1, '#ffae4a'); return l; })() : '#10141f'); poly(g, [[-32, -148.6], [-27, -147.2], [-31, -136], [-33.6, -137]], 'rgba(255,255,255,.35)');
  rrect(g, -14, -143.5, 26, 43, 9, '#3a3e4a'); rrect(g, -12, -141.5, 22, 39, 7.5, '#17131a'); hatchLeaf(g, sys);
  line(g, [[14.5, -134], [16, -120], [14.5, -106]], '#6b7180', 2.2); ell(g, -16.5, -122.6, 2.6, 2.6, '#23252f'); ell(g, -16.5, -122.6, 1.9, 1.9, sys.vida ? '#74f29a' : '#7a2620');
  // topo
  poly(g, [[-24, -173], [24, -173], [17, -182], [-17, -182]], hgrad(g, -24, 24, '#ffffff', '#a9aebb', '#3a3d4b')); ell(g, 0, -182, 17, 4.6, '#6b7180'); ell(g, 0, -182.6, 13, 3.3, '#23252f'); line(g, [[-24, -173], [24, -173]], '#ff7a2f', 1.6);
  if (sys.nav) { line(g, [[4, -183], [5, -200]], '#4a4e5a', 4); line(g, [[3.4, -183], [4.4, -200]], '#e4e6ea', 1.8); } else { line(g, [[4, -183], [6, -195], [15, -199], [20, -191]], '#3a3e4a', 4); line(g, [[3.4, -183.6], [5.4, -195.6], [15, -199.8], [19.6, -191.6]], '#b4b9c5', 1.7); }
}

function hatchLeaf(g, sys) {
  rrect(g, -12, -141.5, 22, 39, 7.5, hgrad(g, -12, 10, '#f4f3ef', '#b4b9c5')); ell(g, -1, -130, 5, 5.4, '#4a4e5a'); ell(g, -1, -130, 3.6, 4, sys.energia ? '#ffcf7a' : '#10141f'); rrect(g, 4.4, -119, 3, 8, 1, '#ff7a2f'); line(g, [[-8.6, -109], [6.6, -109]], '#8a90a0', 1);
}
const SHIP_WIN = [[-33.4, -149.4], [-18.6, -145], [-21.2, -131.8], [-34.4, -136.8]];

// Partes móveis da nave: antena, luzes, janela falhando, escotilha (door = 0..1) e o astronauta na janela (peek)
function drawShipLive(g, S, t, door, peek) {
  const sys = S.sys; g.save(); shipXf(g, sys);
  if (door > 0.01) {
    g.save(); g.beginPath(); g.roundRect(-12, -141.5, 22, 39, 7.5); g.clip(); rrect(g, -12, -142, 22, 41, 0, sys.energia ? '#8a4a18' : '#1d2030'); ell(g, -1, -120, 15, 22, sys.energia ? sphere(g, -1, -120, 21, '#fff0c4', '#ffb45a', '#8a4a18') : sphere(g, -1, -120, 21, '#59627c', '#333a50', '#1d2030'));
    rrect(g, 3, -124, 5, 14, 1, 'rgba(30,24,28,.45)'); g.translate(-door * 23, 0); hatchLeaf(g, sys); g.restore();
  }
  if (peek) {
    g.save(); g.beginPath(); SHIP_WIN.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.clip(); if (!sys.energia) { g.globalAlpha = 0.5; poly(g, SHIP_WIN, '#3d4a68'); g.globalAlpha = 1; }
    const x = -26.6 + Math.sin(t * 0.8) * 1.6, y = -137.5 + Math.sin(t * 1.7) * 0.4; ell(g, x, y + 9, 8, 5, '#c3c7d0'); ell(g, x, y, 6.6, 6.4, sphere(g, x, y, 6.6, '#ffffff', '#dcdde0', '#8a90a0')); ell(g, x + 0.6, y + 0.6, 4.8, 4, '#4b505f'); ell(g, x + 0.6, y + 0.5, 4.2, 3.4, '#d08432'); ell(g, x - 0.8, y - 0.7, 1.4, 0.8, '#fff3d6', -0.5); g.restore();
  }
  if (sys.nav) drawDish(g, 4, -207, t * 0.45, 19);
  if (sys.energia && S.dust > 0.05) for (const s of [-1, 1]) { g.save(); g.translate(s * 46, -128); g.globalAlpha = S.dust * 0.78; poly(g, s < 0 ? [[-80, -38], [-14, -21], [-14, 14], [-80, -3]] : [[14, -21], [80, -38], [80, -3], [14, 14]], s < 0 ? '#b5ab98' : '#857d70'); g.restore(); }
  if (sys.vida && t % 2 < 0.3) ell(g, -16.5, -122.6, 2.6, 2.6, '#d8ffe4');
  if (!sys.energia && (t * 1.3) % 5 < 0.5 && Math.sin(t * 50) > 0) poly(g, [[-33.4, -149.4], [-18.6, -145], [-21.2, -131.8], [-34.4, -136.8]], 'rgba(255,190,90,.8)');
  if (sys.energia) { const k = (t * 0.25) % 1; if (k < 0.3) { const x = lerp(-126, -62, k / 0.3); g.globalAlpha = 0.4; poly(g, [[x, -166 + (x + 126) * 0.26], [x + 7, -164 + (x + 126) * 0.26], [x + 2, -131 + (x + 126) * 0.26], [x - 5, -133 + (x + 126) * 0.26]], '#ffffff'); g.globalAlpha = 1; } }
  const on = allFixed() ? t % 1 < 0.5 : t % 2.4 < 0.2; for (const x of [-60, 60]) { ell(g, x, -103.5, 2.6, 2.2, '#3a3e4a'); ell(g, x, -104.2, 2, 1.7, on ? '#ffb070' : '#7c3210'); }
  g.restore();
}

// st: {t, night, s: dados da estrutura, near: jogador perto}
const STRUCT_ART = {
  solar(g, st) {
    const k = Math.sin((st.sun ?? 0.4) * 1.6 - 0.8) * 7; skirt(g, 40); for (const [x, y] of [[-13, 3], [13, 3], [0, -7]]) { line(g, [[0, -18], [x, y]], '#3a3e4a', 3.6); line(g, [[-0.6, -18.4], [x - 0.6, y - 0.6]], '#c5cad4', 1.5); ell(g, x, y + 0.6, 3.6, 1.8, '#4a4e5a'); }
    rrect(g, -4, -26, 8, 12, 2, hgrad(g, -4, 4, '#dfe2e8', '#6b7180')); const q = [[-4 - k * 0.4, -51 + k], [33, -35 - k], [4 + k * 0.4, -9 - k], [-33, -25 + k]];
    poly(g, q.map(([x, y]) => [x + 1, y + 3.4]), '#23252f'); solarFace(g, q, 5, 4, 0.16 + (st.night ? -0.3 * st.night : 0)); g.globalAlpha = 0.18 * (1 - (st.night || 0)); poly(g, [q[3], [lerp(q[3][0], q[2][0], 0.4), lerp(q[3][1], q[2][1], 0.4)], [lerp(q[0][0], q[1][0], 0.3), lerp(q[0][1], q[1][1], 0.3)], q[0]], '#ffffff'); g.globalAlpha = 1;
    const du = (st.s && st.s.dust) || 0; if (du > 0.05) { g.globalAlpha = du * 0.8; poly(g, q, mixCol('#b5ab98', '#3a3a48', (st.night || 0) * 0.6)); g.globalAlpha = 1; }
    ell(g, 0, -17, 1.7, 1.7, (st.night || 0) > 0.6 ? '#7a2620' : st.near && st.t % 0.6 < 0.3 ? '#e2ffe9' : '#74f29a');
  },
  gerador(g, st) {
    const lv = clamp(((st.s && st.s.o2) ?? 120) / 320, 0, 1), on = lv > 0, t = st.t || 0; skirt(g, 58); ell(g, 0, 1, 27, 11, '#23252f'); ell(g, 0, -1.6, 26, 10.4, '#6b7180'); ell(g, 0, -2.6, 24, 9.2, '#4a4e5a');
    rrect(g, -21, -42, 19, 40, 8.5, hgrad(g, -21, -2, '#ffffff', '#d9dbe0', '#8a90a0', '#4a4e5a')); rrect(g, -21, -14, 19, 4, 0, '#ff7a2f'); rrect(g, -15.5, -35, 8, 18, 3.6, '#141722'); rrect(g, -14.5, -34 + 16 * (1 - lv), 6, 16 * lv, 2.4, '#7fd4e8');
    if (on) for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; if (k < lv) ell(g, -11.5 + Math.sin(i * 9 + t * 3), -19 - k * 15, 1, 1, '#e6fbff'); }
    box(g, 9, 5, 9, 13, 27, '#f08a42', '#7c3210', '#ffbe8c'); poly(g, [[8, -4], [1, -7.5], [1, -17], [8, -13.5]], '#23252f'); ell(g, 15.5, -10, 5.2, 6.6, '#1a1c26', 0.1); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (on ? t * 9 : 0.5); line(g, [[15.5, -10], [15.5 + Math.cos(a) * 4.2, -10 + Math.sin(a) * 5.4]], '#c5cad4', 1.5); }
    line(g, [[-11, -42], [-11, -48], [8, -48], [8, -29]], '#3a3e4a', 4.4); line(g, [[-11.6, -42], [-11.6, -48.6], [7.4, -48.6], [7.4, -29]], '#c5cad4', 1.8); ell(g, 4.6, -10.6, 1.4, 1.4, on ? '#74f29a' : '#ff5a3c'); poly(g, [[14, -29], [24, -34], [26, -41], [12, -36]], '#8a90a0');
  },
  estufa(g, st) {
    const s = st.s || {}, gr = clamp((s.grow ?? 60) / 95, 0, 1), fr = s.food ?? 2, t = st.t || 0; skirt(g, 84); ell(g, 0, 3, 40, 16.5, '#23252f'); ell(g, 0, 0, 39, 15.6, '#c5cad4'); ell(g, 0, -0.6, 35.5, 13.4, '#3a2d26'); ell(g, -4, -2, 28, 9, '#54402f');
    if (st.night > 0.2) { g.globalAlpha = 0.5 * st.night; ell(g, 0, -10, 33, 21, sphere(g, 0, -8, 31, 'rgba(255,140,235,.75)', 'rgba(190,90,220,.3)', 'rgba(120,40,160,0)')); g.globalAlpha = 1; }
    const pl = [[-24, -2], [-13, -6], [0, -8], [13, -6], [24, -2], [-18, 4], [-6, 6], [7, 6], [18, 4]];
    pl.forEach(([x, y], i) => { const h = (6 + (i % 3) * 3) * (0.4 + (fr > 0 ? 1 : gr) * 0.95), w = Math.sin(t * 0.9 + i) * 0.6; line(g, [[x, y], [x + w, y - h]], '#2f7a3a', 1.8); for (const d of [-1, 1]) { ell(g, x + w + d * 3.4, y - h * 0.62, 4, 2, d < 0 ? '#8fe06a' : '#4a9c45', d * -0.5); ell(g, x + w + d * 2.8, y - h, 3.6, 1.9, d < 0 ? '#b6f08a' : '#5cb250', d * -0.6); } if (i < fr * 3) ell(g, x + w + 1.4, y - h * 0.55, 2, 2, i % 2 ? '#ff6b4a' : '#ffb03a'); });
    const dome = () => { g.beginPath(); g.moveTo(-37, 0); g.bezierCurveTo(-39, -51, 39, -51, 37, 0); g.ellipse(0, 0, 37, 14, 0, 0, Math.PI); g.closePath(); }; dome(); g.fillStyle = hgrad(g, -37, 37, 'rgba(225,248,255,.34)', 'rgba(170,225,245,.08)', 'rgba(120,180,215,.26)'); g.fill();
    g.strokeStyle = '#f4f3ef'; g.lineWidth = 2; g.stroke(); g.lineWidth = 1.3; for (const x of [-19, 1, 21]) { g.beginPath(); g.moveTo(x, 13.4 - Math.abs(x) * 0.12); g.quadraticCurveTo(x * 1.06, -24, x * 0.16, -38); g.stroke(); } g.beginPath(); g.moveTo(-34.6, -17); g.quadraticCurveTo(0, 1, 34.6, -17); g.stroke();
    g.beginPath(); g.moveTo(-28, -11); g.quadraticCurveTo(-27, -26, -13, -32); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.stroke(); rrect(g, -5, -43, 10, 6, 2, '#ff7a2f'); ell(g, 0, -44, 2, 1.6, fr > 0 && t % 1 < 0.5 ? '#e2ffe9' : '#74f29a');
  },
  abrigo(g, st) {
    const t = st.t || 0, dr = st.door || 0; skirt(g, 138, 2); ell(g, 0, 3, 67, 28, '#23252f'); ell(g, 0, 0, 66, 27, '#6b7180');
    const dome = () => { g.beginPath(); g.moveTo(-60, -2); g.bezierCurveTo(-63, -84, 63, -84, 60, -2); g.ellipse(0, -2, 60, 24, 0, 0, Math.PI); g.closePath(); }; dome(); g.fillStyle = hgrad(g, -60, 60, '#ffffff', '#ece9e2', '#c3c6cd', '#747a8a', '#2b2e3b'); g.fill(); g.save(); dome(); g.clip();
    const seg = (x, w, col) => { g.beginPath(); g.moveTo(x, 24); g.quadraticCurveTo(x * 1.08, -40, x * 0.18, -64); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }; for (const x of [-50, -30, 2, 32, 52]) { seg(x, 2.2, 'rgba(50,55,72,.4)'); seg(x - 1.4, 0.9, 'rgba(255,255,255,.55)'); }
    for (const [y, k] of [[-26, 34], [-46, 20]]) { g.beginPath(); g.moveTo(-64, y); g.quadraticCurveTo(0, y + k, 64, y); g.strokeStyle = 'rgba(50,55,72,.35)'; g.lineWidth = 1.6; g.stroke(); }
    g.beginPath(); g.moveTo(-64, 0); g.quadraticCurveTo(0, 52, 64, 0); g.lineTo(64, -7); g.quadraticCurveTo(0, 44, -64, -7); g.closePath(); g.fillStyle = hgrad(g, -60, 60, '#ff9a55', '#ff7a2f', '#7c3210'); g.fill(); g.globalAlpha = 0.25; ell(g, 6, 24, 58, 15, '#0c0e16'); g.globalAlpha = 1; g.restore();
    rrect(g, -36, -32, 33, 49, [16, 16, 2, 2], '#3a3e4a'); rrect(g, -34, -30, 29, 46, [14, 14, 1, 1], hgrad(g, -34, -5, '#ffa565', '#d6591a')); rrect(g, -30.5, -26, 22, 41, [11, 11, 1, 1], '#17131a'); g.save(); g.beginPath(); g.roundRect(-30.5, -26, 22, 41, [11, 11, 1, 1]); g.clip();
    if (dr > 0.02) { ell(g, -20, -4, 18, 26, sphere(g, -20, -4, 24, '#fff0c4', '#ffb45a', '#8a4a18')); rrect(g, -27, 4, 9, 11, 1, '#7a4a20'); }
    g.translate(-dr * 21, 0); rrect(g, -30.5, -26, 22, 41, 0, hgrad(g, -30, -8, '#5d6373', '#343846')); rrect(g, -26, -20, 13, 13, 6, '#ffd98a'); rrect(g, -24.6, -18.6, 5, 8, 3, '#fff6dc'); line(g, [[-29, -1], [-10, -1]], '#f2c14e', 2); g.restore();
    ell(g, 24, -30, 7.4, 8.6, '#3a3e4a'); ell(g, 24, -30, 5.4, 6.6, '#ffcf7a'); ell(g, 22.4, -32.4, 1.8, 2.4, '#fff6dc'); line(g, [[16, -57], [18, -80]], '#3a3e4a', 3); line(g, [[15.4, -57], [17.4, -80]], '#e4e6ea', 1.2); ell(g, 18, -81, 2.2, 2.2, t % 1.6 < 0.4 ? '#ffb070' : '#7c3210'); box(g, 38, -46, 8, 8, 6, '#c5cad4', '#5f6472', '#f4f3ef');
  },
  baliza(g, st) {
    const p = 0.5 + 0.5 * Math.sin((st.t || 1.5) * 3); skirt(g, 22); for (const [x, y] of [[-10, 3], [10, 3], [0, -6]]) { line(g, [[0, -14], [x, y]], '#3a3e4a', 3); line(g, [[-0.5, -14.4], [x - 0.5, y - 0.5]], '#c5cad4', 1.3); } line(g, [[0, -10], [0, -40]], '#3a3e4a', 4); line(g, [[-0.8, -10], [-0.8, -40]], '#f4f3ef', 1.7); line(g, [[-2, -24], [2, -24]], '#ff7a2f', 4);
    rrect(g, -7, -42, 14, 4, 1.4, '#4b505f'); rrect(g, -5.4, -52, 10.8, 10.6, 3, '#c9521a'); rrect(g, -4, -51, 8, 8.6, 2.4, mixCol('#ff9a4d', '#fff3d6', p)); rrect(g, -6.4, -55, 12.8, 4, 1.6, '#4b505f'); line(g, [[0, -55], [0, -60]], '#9aa0ae', 1.2);
  },
};
