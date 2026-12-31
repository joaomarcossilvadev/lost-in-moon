'use strict';
// Astronauta com esqueleto simples: as juntas ficam em 3D local (frente, lado, altura)
// e são projetadas na tela, então toda pose funciona em qualquer direção.

function limb(g, a, b, w, near) {
  line(g, [a, b], near ? '#8f95a5' : '#5d6374', w); line(g, [[a[0] - w * 0.09, a[1] - w * 0.07], [b[0] - w * 0.09, b[1] - w * 0.07]], near ? '#d3d5da' : '#8f95a5', w * 0.78);
  line(g, [[a[0] - w * 0.2, a[1] - w * 0.14], [b[0] - w * 0.2, b[1] - w * 0.14]], near ? '#fbfaf5' : '#b0b5c1', w * 0.36);
}

/* o: fx, fy   direção na tela
      walk     fase da passada; t = relógio
      a        pesos suaves de pose {walk, air, drill, grab, tired, land, dead}
      gait     ritmo da passada (0 devagar, 1 correndo); sf, ss = para onde ele anda em relação ao rosto
      vf, vs   velocidade no ar em relação ao rosto; cell = bateria nas mãos (0..1)
      up       melhorias instaladas; lamp = 0..1 */
function drawAstroArt(g, o) {
  const { fx, fy, t } = o, a = o.a || {}, up = o.up || {}, W = a.walk || 0, A = a.air || 0, D = a.drill || 0, T = a.tired || 0, K = a.land || 0, X = a.dead || 0, V = a.sit || 0, C = a.climb || 0, Q = a.fix || 0, B = a.grab || 0, M = a.aim || 0, U = a.plug || 0, gk = o.gait ?? 1, sf = o.sf ?? 1, ss = o.ss || 0, vf = (o.vf || 0) * A, vs = (o.vs || 0) * A; // V: sentado no carro; B: agachado, pegando com as mãos
  const P = (f, s, u) => [f * fx - s * fy, (f * fy + s * fx) * 0.5 - u], Z = (f, s) => f * fy + s * fx;
  const ax = Math.abs(fx), ay = Math.abs(fy), idle = (1 - W) * (1 - C) * (1 - D) * (1 - B) * (1 - A) * (1 - X), ph = o.walk || 0;
  const br = Math.sin(t * (1.7 + T * 3.2)) * (0.45 + T * 0.55) * (1 - X);
  const hu = lerp(22.5 - K * 6 - D * 2.6 - B * 7.5 - U * 3 - T * 2 - X * 9 + W * (hipBob(ph, gk) - 1.6) + A * 0.8, 8.5, V);
  const lean = V * 1.5 + W * lerp(1.4, 3.4, gk) * sf + vf * 6 + U * 3 + D * 5 + B * 8 + T * 4.5 + K * 3 - A * 0.8 + X * 6, shU = hu + 17.6 - B * 5 + br * 0.5;
  const parts = [], add = (z, f) => parts.push([z, f]);

  // pernas
  const legs = [];
  for (const s of [-1, 1]) {
    const q = ph + (s > 0 ? 0 : Math.PI), near = Z(0, s) >= -0.15;
    const [stride, up1, tip] = footAt(q, gk);
    let ff = stride * sf * W - vf * 6 + (s > 0 ? 6 : -5) * (D + B) + (s > 0 ? 3 : -3) * U + (s > 0 ? 5 : -5) * A + idle * s * 0.8 - X * 6, fu = up1 * W + (s > 0 ? 8 : 4.5) * A;
    if (C) { ff = lerp(ff, 3.5, C); fu = lerp(fu, 4.5 + Math.sin(q) * 4.5, C); } ff = lerp(ff, 15, V); fu = lerp(fu, 0.5, V);
    const hip = [lean * 0.1, hu], an = [ff - 0.6, fu + 4.6]; let df = an[0] - hip[0], du = an[1] - hip[1]; const d = Math.min(20.2, Math.hypot(df, du)), L = 10.3, b = Math.sqrt(Math.max(0.4, L * L - d * d / 4));
    const m = [(hip[0] + an[0]) / 2 - du / d * b, (hip[1] + an[1]) / 2 + df / d * b], sd = s * (4.4 + (D + B) * 1.5) + stride * ss * W - vs * 6;
    const H = P(hip[0], s * 4.2, hip[1]), N = P(m[0], sd, m[1]), F = P(an[0], sd, an[1]), pitch = tip * W * 2.4 + A * 2;
    legs.push([Z(ff * 0.4, s * 5), () => {
      const heel = P(ff - 3.6, sd, fu + 2 + pitch), toe = P(ff + 5.4, sd, fu + 2 - pitch * 0.4);
      limb(g, N, F, 8, near); limb(g, H, N, 9.2, near);
      ell(g, N[0], N[1], 4.6, 3.8, near ? '#a4a9b6' : '#737989'); ell(g, N[0] - 0.8, N[1] - 0.6, 3.2, 2.5, near ? '#eceae5' : '#9da2b0');
      line(g, [heel, toe], '#23262f', 7.6); line(g, [[heel[0], heel[1] - 1.6], [toe[0], toe[1] - 1.6]], near ? '#8b91a1' : '#5b6171', 6.2); line(g, [[heel[0] - 0.8, heel[1] - 3], [toe[0] - 0.8, toe[1] - 2.8]], near ? '#c9ccd4' : '#7d8393', 2.4);
      line(g, [[F[0] - 3.6, F[1] + 0.4], [F[0] + 3.6, F[1] + 0.4]], up.botas ? '#56d6a8' : '#ff7a2f', 2);
      if (up.botas && A > 0.2) { const z = 9 + Math.random() * 5 + Math.hypot(vf, vs) * 5, n = Math.hypot(1, vf * 1.5, vs * 1.5), l = P(ff - 1 - vf * 1.5 * z / n, sd - vs * 1.5 * z / n, fu - z / n), c = P(ff - 1, sd, fu); line(g, [c, l], 'rgba(86,240,200,.45)', 6); line(g, [c, [lerp(c[0], l[0], 0.7), lerp(c[1], l[1], 0.7)]], 'rgba(190,255,236,.95)', 2.8); }
    }]);
  }
  legs.sort((p, q) => p[0] - q[0]).forEach((l) => l[1]());

  // tronco
  const c0 = P(lean * 0.2, 0, hu - 2), c1 = P(lean, 0, shU + 1), tw = 20.5 * ay + 16 * ax;
  add(0, () => {
    const h = c0[1] - c1[1]; g.save(); g.translate(c0[0], c0[1]); g.transform(1, 0, -(c1[0] - c0[0]) / h, 1, 0, 0);
    rrect(g, -tw / 2, -h - 3, tw, h + 5.5, 7, hgrad(g, -tw / 2, tw / 2, '#ffffff', '#ecebe6', '#bfc3cd', '#6f7687'));
    rrect(g, -tw / 2 + 0.4, -3.4, tw - 0.8, 3.6, 1.4, hgrad(g, -tw / 2, tw / 2, '#ff9a55', '#ff7a2f', '#8f3d12'));
    g.strokeStyle = 'rgba(60,66,84,.32)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-tw / 2 + 1, -8); g.quadraticCurveTo(0, -6, tw / 2 - 1, -8); g.moveTo(-tw / 2 + 1.4, -11.4); g.quadraticCurveTo(0, -9.4, tw / 2 - 1.4, -11.4); g.stroke();
    if (fy > -0.2) { g.globalAlpha = 0.9; rrect(g, tw * 0.17 + fx * 3, -h + 0.6, 4.6 * Math.max(0.5, ay), 3.2, 0.6, '#ff7a2f'); g.globalAlpha = 1; }
    g.restore();
  });
  // painel do peito
  if (fy > -0.35) add(Z(8, 0), () => {
    const c = P(lean + 8.4, 0, hu + 8.5), w = 11.5 * Math.max(0, fy) + 5 * ax, x = c[0] - w / 2, y = c[1] - 4.4;
    rrect(g, x, y, w, 8.6, 1.8, hgrad(g, x, x + w, '#8a91a2', '#4b505f')); rrect(g, x + 1, y + 1, w - 2, 3.4, 0.8, '#141722');
    if (w > 7) { rrect(g, x + 1.8, y + 1.8, (w - 3.6) * (0.35 + 0.3 * Math.abs(Math.sin(t * 0.9))), 1.7, 0.4, T > 0.4 && t % 0.6 < 0.3 ? '#ff5a3c' : '#74f29a'); ell(g, x + 2.8, y + 6.4, 1, 1, '#ff7a2f'); ell(g, x + 5.6, y + 6.4, 1, 1, '#f2c14e'); ell(g, x + 8.4, y + 6.4, 1, 1, '#e4e6ea'); }
  });
  // mochila de suporte de vida
  add(Z(-9.5, 0), () => {
    const big = up.mochila ? 1 : 0, c = P(lean * 0.9 - 9.4, 0, hu + 10.5), w = (17.5 + big * 2.5) * ay + (9 + big * 2) * ax, h = 24 + big * 3, x = c[0] - w / 2, y = c[1] - h / 2, back = fy < -0.1;
    if (big) rrect(g, x + 0.5, y - 5.2, w - 1, 7, 3.4, hgrad(g, x, x + w, '#ffa565', '#ff7a2f', '#8f3d12'));
    if (up.tanque) for (const s of [-1, 1]) { const q = c[0] + s * (ay * 5 + 0.5) - 3.6; rrect(g, q, y - 7.5, 7.2, 13, 3.4, hgrad(g, q, q + 7.2, '#e6fbff', '#7fd4e8', '#2b6d80')); }
    rrect(g, x, y, w, h, 4, hgrad(g, x, x + w, '#f7f6f2', '#cdd0d8', '#6b7284')); rrect(g, x + 1.4, y + h - 5, w - 2.8, 3, 1, '#4b505f');
    if (back) {
      rrect(g, x + 2.4, y + 3, w - 4.8, 4.4, 1, '#ff7a2f'); rrect(g, x + 2.6, y + 10, w * 0.32, 7.6, 1.2, '#3a3f4d'); rrect(g, x + w - 2.6 - w * 0.32, y + 10, w * 0.32, 7.6, 1.2, '#3a3f4d');
      for (let i = 0; i < 3; i++) line(g, [[x + 3.6, y + 11.8 + i * 2], [x + 1.6 + w * 0.32, y + 11.8 + i * 2]], '#79808f', 0.8); ell(g, x + w - 2.6 - w * 0.16, y + 13.8, 1.3, 1.3, t % 1.4 < 0.7 ? '#74f29a' : '#24503a');
    } else line(g, [[x + w * 0.5, y + 3], [x + w * 0.5, y + h - 7]], 'rgba(60,66,84,.3)', 0.9);
  });

  // braços
  for (const s of [-1, 1]) {
    const q = ph + (s > 0 ? Math.PI : 0), near = Z(0, s) >= -0.15, mix = (v, to, k) => v.map((c, i) => lerp(c, to[i], k));
    let h = [lean * 0.7 + 2 + Math.cos(q) * 8.5 * W * sf - vf * 5, s * (12.6 + idle * 0.5), hu + 1.5 + W * (2 + Math.max(0, Math.cos(q)) * 4) + br * 0.4];
    h = mix(h, [3 + s * 3, s * 19, hu + 13 + Math.sin(t * 5 + s) * 1.2], A); if (s > 0) h = mix(h, [9, 1.5, hu + 11], T * (1 - D) * (1 - W * 0.6));
    h = mix(h, [s > 0 ? 17 : 11, s * 3.4, hu + (s > 0 ? 5.5 : 9) + Math.sin(t * 60) * 0.5], D);
    if (B) { const m = Math.sin(t * 8.5 + s * 1.57); h = mix(h, [15 + m * 2.6, s * 4.4, 8 + Math.max(0, m) * 11], B); } // uma mão de cada vez
    if (Q) h = mix(h, [9.5, s * (3.4 + Math.sin(t * 9 + s) * 1.6), hu + 10 + Math.cos(t * 11 + s * 2) * 1.6], Q); // mexendo no painel do peito
    if (M) h = mix(h, s > 0 ? [18, 2.4, hu + 13.5] : [13.5, -1.6, hu + 12], M); // pistola com as duas mãos
    if (U) h = mix(h, [13 + (o.cell ?? 1) * 5, s * 5.5, hu + 8], U); // segurando a bateria do carro
    if (C) h = mix(h, [6, s * 7, hu + 24 + Math.sin(q) * 5], C); if (V) h = mix(h, [16.5, s * 4, hu + 9], V); // mãos nos degraus e no manche
    const S = [lean, s * 9.4, shU - 1.4], dd = Math.hypot(h[0] - S[0], h[1] - S[1], h[2] - S[2]), b = Math.sqrt(Math.max(0, 81 - dd * dd / 4)) * 0.85;
    const E = [(S[0] + h[0]) / 2 - b * 0.55, (S[1] + h[1]) / 2 + s * b * 0.55, (S[2] + h[2]) / 2 - b * 0.55], ps = P(...S), pe = P(...E), ph2 = P(...h);
    add(Z(h[0] * 0.45, s * 9.5) + (near ? 0.5 : -0.5), () => {
      ell(g, ps[0], ps[1], 5.4, 5, near ? '#b6bac5' : '#737989'); limb(g, ps, pe, 7.6, near); limb(g, pe, ph2, 6.8, near);
      ell(g, ps[0] - 0.9, ps[1] - 1, 3.8, 3.4, near ? '#fbfaf5' : '#a4a9b6'); ell(g, pe[0], pe[1], 3.5, 3.2, near ? '#c3c7d0' : '#858b9b');
      const cx = lerp(pe[0], ph2[0], 0.66), cy = lerp(pe[1], ph2[1], 0.66); ell(g, cx, cy, 3.7, 3.4, '#4b505f'); ell(g, ph2[0], ph2[1], 4, 3.9, near ? '#c9521a' : '#7f3512'); ell(g, ph2[0] - 0.8, ph2[1] - 0.9, 2.6, 2.4, near ? '#ff9450' : '#b3531f');
      if (B > 0.6 && Math.sin(t * 8.5 + s * 1.57) > 0.15) { const [x, y] = ph2; poly(g, [[x - 5, y - 2], [x + 1, y - 7.5], [x + 5.5, y - 4], [x + 1, y + 1.5]], '#d5d9e2', '#3a3f4d', 1); line(g, [[x - 2, y - 2.4], [x + 2, y - 5.4]], '#ff7a2f', 1.6); } // peça recolhida
    });
  }
  // furadeira
  if (D > 0.3) add(Z(18, 0) + (fy < 0 ? -6 : 6), () => {
    const j = Math.sin(t * 75) * 0.9, bit = (up.broca4 ? BITS[4] : up.broca ? BITS[3] : up.broca2 ? BITS[2] : up.broca1 ? BITS[1] : BITS[0]).col, p0 = P(8, 0, hu + 10), p1 = P(21 + j, 0, hu + 2), p2 = P(26 + j, 0, hu - 2), p3 = P(37 + j, 0, hu - 11);
    line(g, [p0, p1], '#23262f', 9.5); line(g, [p0, p1], '#5b6171', 7.6); line(g, [[p0[0] - 1, p0[1] - 1.4], [p1[0] - 1, p1[1] - 1.4]], '#f2c14e', 3); line(g, [p1, p2], '#9aa0ae', 6);
    const dx = p3[0] - p2[0], dy = p3[1] - p2[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; poly(g, [[p2[0] + nx * 3, p2[1] + ny * 3], [p2[0] - nx * 3, p2[1] - ny * 3], p3], bit[0]);
    for (let i = 0; i < 4; i++) { const k = (i + (t * 9) % 1) / 4, w = 3 * (1 - k); line(g, [[p2[0] + dx * k + nx * w, p2[1] + dy * k + ny * w], [p2[0] + dx * (k + 0.1) - nx * w, p2[1] + dy * (k + 0.1) - ny * w]], bit[1], 1.1); }
  });

  if (U > 0.4 && o.cell != null && o.cell < 1) add(Z(16, 0) + (fy < 0 ? -5 : 5), () => { const c = P(15 + o.cell * 9, 0, hu + 8), x = c[0], y = c[1]; rrect(g, x - 4, y - 12, 8, 4, 1, '#c5cad4'); rrect(g, x - 7.5, y - 9, 15, 17, 2.4, hgrad(g, x - 7, x + 7, '#6b7284', '#2a2d3a')); poly(g, [[x + 1.5, y - 6], [x - 4, y + 1], [x, y + 1], [x - 1.5, y + 6], [x + 4, y - 1.4], [x + 0.4, y - 1.4]], '#f2c14e'); });
  // chave inglesa girando
  if (U > 0.4 && o.wrench) add(Z(18, 0) + (fy < 0 ? -5 : 5), () => { const c = P(17, 0, hu + 9), s = fx < 0 ? -1 : 1; g.save(); g.translate(c[0], c[1]); g.scale(s, 1); drawWrench(g, 0, 0, -0.55 + Math.sin(t * 9) * 0.45); g.restore(); });
  // pistola a laser
  if (M > 0.4 && V < 0.5 && !C) add(Z(20, 2) + (fy < 0 ? -6 : 6), () => {
    const p0 = P(18, 2, hu + 14.5), p1 = P(30, 2, hu + 14.5), p2 = P(35, 2, hu + 14.5), gr = P(17, 2, hu + 10); line(g, [p0, gr], '#23262f', 5); line(g, [p0, gr], '#5d6373', 3.2);
    line(g, [p0, p1], '#23262f', 8.4); line(g, [p0, p1], '#e4e6ea', 6.2); line(g, [[p0[0], p0[1] + 1], [lerp(p0[0], p1[0], 0.55), lerp(p0[1], p1[1], 0.55) + 1]], '#ff7a2f', 2.4); line(g, [p1, p2], '#4b505f', 4.4); ell(g, p2[0], p2[1], 1.9, 1.9, '#ff8a92');
  });

  // capacete
  add(2.2, () => {
    const lk = Math.sin(t * 0.55) * 0.55 * idle * (1 - T), ca = Math.cos(lk), sa = Math.sin(lk), hx = fx * ca - fy * sa, hy = fx * sa + fy * ca;
    const c = P(lean * 1.2 + 0.6 + X * 4 + B * 2, 0, shU + 10 - B * 1.6 - T * 1.6 - X * 3 + br * 0.3), x = c[0], y = c[1], R = 11.4, nk = P(lean, 0, shU + 1.2);
    ell(g, nk[0], nk[1], 9, 4.6, '#6b7284'); ell(g, nk[0] - 0.5, nk[1] - 1, 8.4, 3.9, '#d9dbe0'); ell(g, nk[0], nk[1] - 1.4, 7, 3, '#ff7a2f');
    const m = g.createRadialGradient(x - 4.5, y - 5.5, 1, x, y, R * 1.08); m.addColorStop(0, '#ffffff'); m.addColorStop(0.5, '#eceae5'); m.addColorStop(0.82, '#aeb3c0'); m.addColorStop(1, '#6b7284'); ell(g, x, y, R, R * 0.97, m);
    const vis = clamp((hy + 0.62) / 0.5, 0, 1);
    if (vis > 0) {
      g.save(); g.beginPath(); g.ellipse(x, y, R - 0.5, R * 0.97 - 0.5, 0, 0, TAU); g.clip();
      const vx = x + hx * 6, vy = y + 0.8 + hy * 1.6, rx = 8.9 * (0.45 + 0.55 * vis) * (1 - 0.14 * Math.abs(hx)), ry = 7.4;
      ell(g, vx, vy, rx + 1.7, ry + 1.6, '#4b505f'); ell(g, vx - 0.3, vy - 0.4, rx + 1, ry + 0.9, '#c9a35a');
      const v = g.createLinearGradient(vx - rx, vy - ry, vx + rx * 0.7, vy + ry); v.addColorStop(0, '#ffe3a1'); v.addColorStop(0.32, '#e59434'); v.addColorStop(0.62, '#8a3d1a'); v.addColorStop(1, '#1b1120'); ell(g, vx, vy, rx, ry, X > 0.6 ? '#2a1a20' : v);
      g.beginPath(); g.ellipse(vx, vy, rx, ry, 0, 0, TAU); g.clip(); // reflexo: horizonte lunar e a Terra
      g.globalAlpha = 0.5; ell(g, vx - 1, vy + ry * 1.15, rx * 1.5, ry * 0.75, '#c9b79a'); g.globalAlpha = 0.95; ell(g, vx - rx * 0.42, vy - ry * 0.42, rx * 0.3, ry * 0.2, '#ffffff', -0.55); ell(g, vx + rx * 0.4, vy - ry * 0.34, 1.3, 1.3, '#9fd4ff'); g.restore();
    } else { g.strokeStyle = 'rgba(70,77,96,.35)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x, y + 1, R * 0.62, R * 0.8, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); rrect(g, x - 4, y + 3.4, 8, 3, 1, '#ff7a2f'); }
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, R - 0.9, Math.PI * 0.93, Math.PI * 1.45); g.stroke();
    const l = [x - hy * 9.6 + hx * 1.5, y - 5.4 + hx * 4.6]; rrect(g, l[0] - 2.6, l[1] - 2.4, 5.2, 4.8, 1.4, '#4b505f'); ell(g, l[0] + hx * 1.8, l[1] + hy, 1.7, 1.7, o.lamp > 0.1 ? '#fffbe6' : '#a9aebb');
    const n = [x + hy * 8 - hx * 4, y - 7.5 - hx * 3]; line(g, [n, [n[0] - hx * 1.5, n[1] - 7.5]], '#9aa0ae', 1.2); ell(g, n[0] - hx * 1.5, n[1] - 8, 1.6, 1.6, t % 2 < 1 ? '#ff7a2f' : '#a5481a');
  });
  parts.sort((p, q) => p[0] - q[0]).forEach((p) => p[1]());
}
