'use strict';
// Modo leve, para navegador que desenha sem a placa de vídeo. Nele, redimensionar imagens a cada quadro é o que mais pesa.
// Aqui cada imagem é guardada já no tamanho exato em que aparece na tela e depois só copiada, ponto a ponto. A nitidez não muda.

const Lite = {
  on: false, imgs: new WeakMap(), shs: new WeakMap(), glows: new Map(), big: [], holes: new Map(), half: null, fan: null,
  set(on) { if (this.on !== on) this.clear(); this.on = on; },
  clear() { this.imgs = new WeakMap(); this.shs = new WeakMap(); this.glows.clear(); this.big = []; this.holes.clear(); this.half = this.fan = null; },

  // escala atual do desenho, ou null se houver rotação ou inclinação
  _m(ctx) { if (!this.on || ctx !== View.ctx) return null; const m = ctx.getTransform(); return m.b || m.c || Math.abs(m.a - m.d) > 1e-6 ? null : m; },
  _put(ctx, m, c, x, y) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, Math.round(x), Math.round(y)); ctx.setTransform(m); return true; },
  _new(w, h, fn) { const c = makeCanvas(w, h), g = c.getContext('2d'); fn(g); return c; },
  sized(src, w, h, q) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (src.width === w && src.height === h) return src; let e = this.imgs.get(src);
    if (!e || e.w !== w || e.h !== h) {
      e = { w, h, c: this._new(w, h, (g) => { g.imageSmoothingQuality = q || 'high'; g.drawImage(src, 0, 0, w, h); }) }; this.imgs.set(src, e);
      if (w * h > 3e5) { this.big.push(src); if (this.big.length > 28) this.imgs.delete(this.big.shift()); } // blocos de terreno: guarda só os últimos
    }
    return e.c;
  },

  img(ctx, src, x, y, w, h, q) { const m = this._m(ctx); return !!m && this._put(ctx, m, this.sized(src, w * m.a, h * m.a, q), m.e + x * m.a, m.f + y * m.a); },
  // bloco de terreno: um pixel a mais para não abrir fresta entre vizinhos
  tile(ctx, src, x, y, n) { const m = this._m(ctx); if (!m) return false; const N = Math.ceil(n * m.a) + 1; return this._put(ctx, m, this.sized(src, N, N, 'low'), m.e + x * m.a, m.f + y * m.a); },
  shadow(ctx, s, x, y, alpha, len) {
    if (s === ART.astro || s === ART.rover) return false; const m = this._m(ctx); if (!m) return false; const k = m.a, l = Math.round(len * 12) / 12;
    let e = this.shs.get(s.sh); if (!e || e.k !== k) this.shs.set(s.sh, e = { k, v: new Map() }); let q = e.v.get(l);
    if (!q) {
      const px = [], py = []; for (const a of [-s.ax, s.w - s.ax]) for (const b of [-s.ay, s.h - s.ay]) { px.push((0.9 * a - 0.95 * l * b) * k); py.push((-0.18 * a - 0.25 * l * b) * k); }
      const x0 = Math.floor(Math.min(...px)), y0 = Math.floor(Math.min(...py)); if (e.v.size > 3) e.v.clear();
      q = { x: x0, y: y0, c: this._new(Math.ceil(Math.max(...px)) - x0, Math.ceil(Math.max(...py)) - y0, (g) => { g.setTransform(0.9 * k, -0.18 * k, -0.95 * l * k, -0.25 * l * k, -x0, -y0); g.drawImage(s.sh, -s.ax, -s.ay, s.w, s.h); }) }; e.v.set(l, q);
    }
    ctx.globalAlpha = alpha; this._put(ctx, m, q.c, m.e + x * k + q.x, m.f + y * k + q.y); ctx.globalAlpha = 1; return true;
  },
  glow(ctx, src, col, x, y, r, q, al) {
    const m = this._m(ctx); if (!m) return false; const a = Math.round(r * m.a / 3) * 3, b = Math.round(q * m.a / 3) * 3; if (a < 3 || b < 3 || a > 330) return false; const key = col + a + '|' + b; let c = this.glows.get(key);
    if (!c) { if (this.glows.size > 90) this.glows.delete(this.glows.keys().next().value); this.glows.set(key, c = this._new(a * 2, b * 2, (g) => g.drawImage(src, 0, 0, a * 2, b * 2))); }
    // a borda que somaria menos de 1 em 255 fica de fora
    const u = clamp(0.0168 / al, 0, 0.3), i = Math.floor(a * u), j = Math.floor(b * u), w = (a - i) * 2, h = (b - j) * 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, i, j, w, h, Math.round(m.e + x * m.a - a) + i, Math.round(m.f + y * m.a - b) + j, w, h); ctx.setTransform(m); return true;
  },
  // abertura de luz parada, na camada da noite
  hole(g, src, x, y, r, q) {
    const a = Math.max(1, Math.round(r)), b = Math.max(1, Math.round(q)), key = a + '|' + b; let c = this.holes.get(key);
    if (!c) { if (this.holes.size > 40) this.holes.clear(); this.holes.set(key, c = this._new(a * 2, b * 2, (h) => h.drawImage(src, 0, 0, a * 2, b * 2))); }
    g.drawImage(c, Math.round(x - a), Math.round(y - b));
  },
  // Estende a camada da noite (1/4 da tela) pela tela toda. Suavizar tudo de uma vez era o que mais pesava:
  // aqui a suavização vai só até a metade, e o resto é cópia. A diferença na imagem é de no máximo 3 em 255.
  spread(ctx, c, dx, dy) {
    const d = View.dpr, w = Math.round(c.width * 2 * d), h = Math.round(c.height * 2 * d); let q = this.half; if (!q || q.width !== w || q.height !== h) q = this.half = makeCanvas(w, h);
    const g = q.getContext('2d'); g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'low'; g.drawImage(c, 0, 0, w, h);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(q, -Math.round(dx * d), -Math.round(dy * d), w * 2, h * 2); ctx.restore();
  },
  // facho da lanterna: enquanto a direção não muda, usa a imagem já girada
  beam(ctx, src, x, y, ang, len, a, wide) {
    const m = this._m(ctx); if (!m) return false; const L = len * m.a; let e = this.fan; const turn = e ? Math.abs(ang - e.ang) : 9;
    if (!e || e.L !== L || e.wide !== wide || (turn > 0.002 && turn < TAU - 0.002)) { this.fan = { ang, L, wide, c: null }; return false; }
    if (!e.c) {
      const C = Math.cos(e.ang), S = Math.sin(e.ang), px = [], py = []; for (const u of [0, L]) for (const v of [-L * wide, L * wide]) { px.push(u * C - v * S); py.push((u * S + v * C) / 2); }
      e.x = Math.floor(Math.min(...px)); e.y = Math.floor(Math.min(...py));
      e.c = this._new(Math.ceil(Math.max(...px)) - e.x, Math.ceil(Math.max(...py)) - e.y, (g) => { g.translate(-e.x, -e.y); g.scale(1, 0.5); g.rotate(e.ang); g.drawImage(src, 0, -L * wide, L, L * 2 * wide); });
    }
    ctx.globalAlpha = Math.min(1, a); this._put(ctx, m, e.c, m.e + x * m.a + e.x, m.f + y * m.a + e.y); ctx.globalAlpha = 1; return true;
  },
};
