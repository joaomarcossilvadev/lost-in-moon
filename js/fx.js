'use strict';
// Luzes e partículas pré-desenhadas.

const FX = {
  _glow: new Map(), cone: null, puff: null, print: null, vig: null, bloomA: makeCanvas(1, 1), bloomB: makeCanvas(1, 1),

  init() {
    // facho da lanterna: aponta para +x, origem na borda esquerda
    const N = 256, c = this.cone = makeCanvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / N, y = (j - N / 2) / N, r = Math.hypot(x, y), a = Math.abs(Math.atan2(y, x));
      const v = (Math.exp(-((a / 0.3) ** 4)) * 0.85 + Math.exp(-((a / 0.62) ** 2)) * 0.25) * smooth(1, 0.25, r) * smooth(0, 0.09, r) * (1 + 0.12 * Math.sin(r * 34) * Math.exp(-r * 5));
      const o = (j * N + i) * 4; im.data[o] = 255; im.data[o + 1] = 244; im.data[o + 2] = 214; im.data[o + 3] = clamp(v, 0, 1) * 255;
    }
    g.putImageData(im, 0, 0);
    // nuvem de poeira iluminada pela esquerda
    const p = this.puff = makeCanvas(64, 64), q = p.getContext('2d'), r = makeRng(8);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = r() * 15, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, s = 7 + r() * 9, l = q.createRadialGradient(x, y, 0, x, y, s), k = 175 - (x - 32) * 2.6 | 0; l.addColorStop(0, `rgba(${k},${k - 4},${k - 12},.34)`); l.addColorStop(1, `rgba(${k},${k - 4},${k - 12},0)`); q.fillStyle = l; q.fillRect(0, 0, 64, 64); }
    // pegada de bota, apontando para +x
    const b = this.print = makeCanvas(48, 28), k = b.getContext('2d'); k.scale(3, 3); k.translate(8, 4.6);
    k.fillStyle = 'rgba(232,225,210,.3)'; k.beginPath(); k.ellipse(0.4, -0.7, 5.6, 2.5, 0, 0, TAU); k.ellipse(-5, -0.6, 2.4, 2.1, 0, 0, TAU); k.fill();
    k.fillStyle = 'rgba(10,12,20,.55)'; k.beginPath(); k.ellipse(1, 0, 4.9, 2.1, 0, 0, TAU); k.fill(); k.beginPath(); k.ellipse(-4.9, 0, 1.9, 1.7, 0, 0, TAU); k.fill();
    k.strokeStyle = 'rgba(190,184,174,.42)'; k.lineWidth = 0.55; for (let i = -2; i < 5; i += 1.4) { k.beginPath(); k.moveTo(i, -1.5); k.lineTo(i, 1.5); k.stroke(); }
  },
  resize(w, h) {
    const v = this.vig = makeCanvas(w / 4, h / 4), g = v.getContext('2d'), W = v.width, H = v.height; g.scale(W, H); const l = g.createRadialGradient(0.5, 0.48, 0.34, 0.5, 0.5, 0.78);
    l.addColorStop(0, 'rgba(3,4,10,0)'); l.addColorStop(1, 'rgba(3,4,10,.4)'); g.fillStyle = l; g.fillRect(0, 0, 1, 1);
    const fit = (c, q) => { const k = Math.max(1 / q, Math.sqrt(GPU_MIN * 1.1 / (w * h))); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); }; fit(this.bloomA, 5); fit(this.bloomB, 14);
  },
  // mancha de luz colorida, elíptica como o chão
  glow(ctx, x, y, r, col, a, sq) {
    let s = this._glow.get(col);
    if (!s) { s = makeCanvas(128, 128); const g = s.getContext('2d'), l = g.createRadialGradient(64, 64, 0, 64, 64, 64), [c] = hex(col); for (const [k, v] of [[0, 1], [0.18, 0.62], [0.42, 0.24], [0.7, 0.07], [1, 0]]) l.addColorStop(k, `rgba(${c},${v})`); g.fillStyle = l; g.fillRect(0, 0, 128, 128); this._glow.set(col, s); }
    if (a <= 0.004) return; ctx.globalAlpha = Math.min(1, a); const q = r * (sq || 1); if (!Lite.on || !Lite.glow(ctx, s, col, x, y, r, q, a)) ctx.drawImage(s, x - r, y - q, r * 2, q * 2); ctx.globalAlpha = 1;
  },
  beam(ctx, x, y, ang, len, a, wide) { if (a <= 0.004 || Lite.on && Lite.beam(ctx, this.cone, x, y, ang, len, a, wide || 0.5)) return; ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.translate(x, y); ctx.scale(1, 0.5); ctx.rotate(ang); ctx.drawImage(this.cone, 0, -len * (wide || 0.5), len, len * 2 * (wide || 0.5)); ctx.restore(); },
  star(ctx, x, y, r, col, a) { ctx.globalAlpha = a; ctx.fillStyle = col; for (const [w, h] of [[r, r * 0.11], [r * 0.11, r]]) { ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x, y + h); ctx.fill(); } ctx.globalAlpha = 1; },

  particle(ctx, q, x, y) {
    const k = q.t / q.life, a = clamp((1 - k) * 1.6, 0, 1);
    if (q.kind === 'puff') { const r = q.r * (2.2 + k * 3.4); ctx.globalAlpha = a * 0.55 * Math.min(1, k * 8 + 0.3); ctx.drawImage(this.puff, x - r, y - r * 0.8, r * 2, r * 1.6); }
    else if (q.kind === 'spark') return;
    else if (q.kind === 'chip') { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(q.spin * q.t); const r = q.r; poly(ctx, [[-r, 0.4 * r], [-0.3 * r, -r], [r, -0.2 * r], [0.3 * r, r]], q.col); poly(ctx, [[-r, 0.4 * r], [-0.3 * r, -r], [0.1 * r, 0]], 'rgba(255,255,255,.4)'); ctx.restore(); }
    else { ctx.globalAlpha = a; ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(x, y, q.r, 0, TAU); ctx.fill(); }
  },
  // passe aditivo
  particleGlow(ctx, q, x, y) {
    const a = clamp(1 - q.t / q.life, 0, 1);
    if (q.kind === 'spark') { const dx = (q.vx - q.vy) * TW * 0.05, dy = ((q.vx + q.vy) * TH - q.vh * HZ) * 0.05; ctx.globalAlpha = a; line(ctx, [[x - dx, y - dy], [x, y]], q.col, q.r); ctx.globalAlpha = a * 0.35; line(ctx, [[x - dx * 1.5, y - dy * 1.5], [x, y]], q.col, q.r * 3); ctx.globalAlpha = 1; }
    else if (q.glow) this.glow(ctx, x, y, q.r * 5, '#ffb25a', a * 0.5);
  },
  // realce suave das partes claras
  bloom(ctx, cv, w, h, amt) {
    const a = this.bloomA.getContext('2d'), b = this.bloomB.getContext('2d'), A = this.bloomA, B = this.bloomB;
    a.globalCompositeOperation = 'copy'; a.drawImage(cv, 0, 0, A.width, A.height); a.globalCompositeOperation = 'multiply'; a.drawImage(A, 0, 0); a.drawImage(A, 0, 0);
    b.globalCompositeOperation = 'copy'; b.drawImage(A, 0, 0, B.width, B.height);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = amt; ctx.drawImage(B, 0, 0, w, h); ctx.restore();
  },
};
