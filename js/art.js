'use strict';
// Base da arte: sprites, sombras, primitivas de desenho e registro de sprites.
// Âncora (0,0) = ponto de contato com o chão; y negativo = para cima.

const SS = 2; // superamostragem dos sprites

function makeSprite(w, h, ax, ay, draw, ss) {
  const k = ss || SS, c = makeCanvas(w * k, h * k), g = c.getContext('2d');
  g.scale(k, k); g.translate(ax, ay); g.lineJoin = 'round'; g.lineCap = 'round';
  draw(g);
  return { c, sh: silhouette(c), w, h, ax, ay };
}
// Canvas com menos de ~17 mil px roda na CPU no Chrome; misturar com os da GPU trava o quadro.
const GPU_MIN = 17000;
function silhouette(c, out) {
  const k = c.width * c.height / 4 > GPU_MIN ? 2 : 1, s = out || makeCanvas(c.width / k, c.height / k), g = s.getContext('2d');
  g.globalCompositeOperation = 'copy'; g.drawImage(c, 0, 0, s.width, s.height);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#080a12'; g.fillRect(0, 0, s.width, s.height);
  g.globalCompositeOperation = 'source-over';
  return s;
}
function blit(ctx, s, x, y) { if (Lite.on && s !== ART.astro && s !== ART.rover && Lite.img(ctx, s.c, x - s.ax, y - s.ay, s.w, s.h)) return; ctx.drawImage(s.c, x - s.ax, y - s.ay, s.w, s.h); }
function blitShadow(ctx, s, x, y, alpha, len) {
  if (alpha <= 0.01) return; const l = len || 1; if (Lite.on && Lite.shadow(ctx, s, x, y, alpha, l)) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
  ctx.transform(0.9, -0.18, -0.95 * l, -0.25 * l, 0, 0);
  ctx.drawImage(s.sh, -s.ax, -s.ay, s.w, s.h); ctx.restore();
}
// sombra projetada por uma lâmpada, na direção (dx, dy) do plano do chão
function blitShadowDir(ctx, s, x, y, dx, dy, alpha) {
  if (alpha <= 0.01) return; let wx = -dy, wy = dx * 0.5; if (wx < 0 || (wx === 0 && wy > 0)) { wx = -wx; wy = -wy; }
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.transform(wx * 0.9, wy * 0.9, -dx * 1.5, -dy * 0.75, 0, 0);
  ctx.drawImage(s.sh, -s.ax, -s.ay, s.w, s.h); ctx.restore();
}

function poly(g, pts, fill, stroke, lw) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
}
function rrect(g, x, y, w, h, r, fill) { if (w <= 0 || h <= 0) return; g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } }
function line(g, pts, col, w) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.strokeStyle = col; g.lineWidth = w; g.stroke();
}
function ell(g, x, y, rx, ry, fill, rot) { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); g.fillStyle = fill; g.fill(); }
function hgrad(g, x0, x1, ...cols) {
  const l = g.createLinearGradient(x0, 0, x1, 0);
  cols.forEach((c, i) => l.addColorStop(i / (cols.length - 1), c)); return l;
}
function mixCol(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
  return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')';
}

const ART = {
  node: {}, struct: {}, icon: {}, astro: null, ship: null, shipKey: '',
  init() {
    const big = { ...SCENE_VARS, estalagmite: 4, rochedo: 5, d_rover: 1, d_estagio: 1, d_painel: 1, d_perna: 1, d_placa: 1, d_bandeira: 1 };
    for (const k in NODE_ART) {
      const vars = big[k] || (k === 'pedra' ? 14 : 5); this.node[k] = [];
      for (let v = 0; v < vars; v++) this.node[k].push(makeSprite(big[k] ? 210 : 100, big[k] ? 200 : 90, big[k] ? 105 : 50, big[k] ? 160 : 70, (g) => NODE_ART[k](g, makeRng(v * 97 + 13))));
    }
    for (const k in STRUCT_ART) this.struct[k] = makeSprite(160, 136, 80, 98, (g) => STRUCT_ART[k](g, { t: 1 }));
    this.astro = { c: makeCanvas(130 * 2.5, 120 * 2.5), w: 130, h: 120, ax: 65, ay: 94 }; this.astro.sh = makeCanvas(195, 180);
    const ic = (id, scale, dy, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32 + dy); g.scale(scale, scale); g.lineJoin = g.lineCap = 'round'; fn(g, makeRng(13)); this.icon[id] = c.toDataURL(); };
    for (const k of [...RAW, 'filtro', 'modnav', 'bico']) ic(k, { modnav: 0.92, filtro: 1.15, sucata: 1.15 }[k] || 1.08, 17, NODE_ART[k]);
    for (const k in STRUCT_ART) ic(k, { abrigo: 0.42, solar: 0.8, estufa: 0.68, gerador: 0.98, baliza: 0.92, central: 0.62, acumulador: 0.86, deposito: 0.66, oficina: 0.66 }[k], k === 'abrigo' ? 11 : 20, (g) => STRUCT_ART[k](g, { t: 1 }));
    ic('chave', 1, 0, wrenchIcon);
    ic('cilindro', 1, 0, (g) => { rrect(g, -11, -20, 22, 44, 9, hgrad(g, -11, 11, '#fff', '#c3c8d2', '#6b7180')); rrect(g, -11, -4, 22, 9, 0, '#7fd4e8'); rrect(g, -5, -27, 10, 8, 2, '#ff7a2f'); });
    ic('bateria', 1, 0, (g) => { rrect(g, -7, -25, 14, 7, 2, '#c5cad4'); rrect(g, -15, -20, 30, 44, 5, hgrad(g, -15, 15, '#5d6373', '#2a2d3a')); poly(g, [[3, -14], [-9, 5], [-1, 5], [-4, 18], [9, -2], [1, -2]], '#f2c14e'); });
    ic('racao', 1, 0, (g) => { poly(g, [[-18, -20], [18, -22], [20, 22], [-19, 21]], hgrad(g, -18, 18, '#dfe2e8', '#8a90a0')); poly(g, [[-18, -10], [18.4, -11], [19.4, 10], [-18.5, 9]], '#5f9c43'); ell(g, 0, 0, 7, 7, '#f0d9a0'); });
    ic('kit', 1, 0, (g) => { rrect(g, -8, -22, 16, 10, 4, '#9aa0ae'); rrect(g, -23, -16, 46, 36, 6, hgrad(g, -23, 23, '#fff', '#b9bec9')); rrect(g, -4, -9, 8, 22, 1, '#e8452a'); rrect(g, -11, -2, 22, 8, 1, '#e8452a'); });
    const up = { mochila: '#ff7a2f', tanque: '#7fd4e8', ions: '#f2c14e', botas: '#56d6a8' };
    ic('mochila', 1, 0, (g) => { rrect(g, -17, -22, 34, 45, 9, hgrad(g, -17, 17, '#ffa565', '#b84d14')); rrect(g, -12, 0, 24, 16, 4, '#4b505f'); line(g, [[-8, -13], [8, -13]], '#fff', 3); });
    for (const [k, a, b, c, n] of [['broca1', '#ffdcc0', '#b0572a', '#6b3016', 2], ['broca2', '#d6fbec', '#2f8f70', '#1d5f4a', 3], ['broca', '#efeaff', '#5a4da8', '#40367f', 4], ['broca4', '#ffe3f1', '#c23a7c', '#7d1f4d', 5]]) ic(k, 1, 0, (g) => { // um anel por nível no encaixe
      rrect(g, -13, -26, 26, 17, 4, '#4b505f'); for (let i = 0; i < n; i++) rrect(g, -n * 2.4 + 0.9 + i * 4.8, -22, 3, 9, 1, '#ffd98a'); poly(g, [[-12, -8], [12, -8], [0, 27]], hgrad(g, -12, 12, a, b)); line(g, [[-9, -1], [9, 3]], c, 2.5); line(g, [[-6, 8], [6, 11]], c, 2.5);
    });
    ic('tanque', 1, 0, (g) => { for (const x of [-20, 2]) { rrect(g, x, -18, 18, 42, 8, hgrad(g, x, x + 18, '#fff', '#6b7180')); rrect(g, x, -2, 18, 8, 0, up.tanque); } line(g, [[-11, -18], [-11, -25], [11, -25], [11, -18]], '#ff7a2f', 4); });
    ic('ions', 1, 0, (g) => { rrect(g, -21, -18, 42, 38, 6, hgrad(g, -21, 21, '#5d6373', '#2a2d3a')); for (let i = 0; i < 3; i++) rrect(g, -15 + i * 11, -10, 8, 22, 2, up.ions); line(g, [[-10, -23], [10, -23]], '#c5cad4', 5); });
    ic('botas', 1, 0, (g) => { poly(g, [[-13, -24], [6, -24], [6, 2], [21, 8], [21, 16], [-13, 16]], hgrad(g, -13, 21, '#fff', '#8a90a0')); rrect(g, -14, 15, 36, 6, 2, '#4b505f'); rrect(g, -13, -14, 19, 5, 0, up.botas); poly(g, [[-9, 21], [-1, 21], [-5, 30]], '#ff7a2f'); });
  },
  shipSprite(sys) {
    const key = SYSTEMS.map((s) => (sys[s.id] ? 1 : 0)).join('');
    if (key !== this.shipKey) { this.shipKey = key; this.ship = makeSprite(290, 270, 145, 238, (g) => { shipXf(g, sys); drawShipArt(g, sys); }); }
    return this.ship;
  },
  astroSprite(o) {
    const s = this.astro, g = s.c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s.c.width, s.c.height);
    g.scale(2.5, 2.5); g.translate(s.ax, s.ay); g.lineJoin = g.lineCap = 'round';
    drawAstroArt(g, o); silhouette(s.c, s.sh); return s;
  },
};
