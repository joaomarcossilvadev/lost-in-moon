'use strict';
// ---------- Cena de abertura e final: a Terra sobre o horizonte lunar ----------
const SPACE = {
  earth: null, ground: null, key: '',
  makeEarth() {
    const N = 640, c = makeCanvas(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, R = N * 0.44;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i - N / 2) / R, y = (j - N / 2) / R, q = x * x + y * y, o = (j * N + i) * 4;
      if (q > 1) { const f = clamp(1 - (Math.sqrt(q) - 1) / 0.13, 0, 1) ** 2.6 * clamp(0.5 - x * 0.6 - y * 0.35, 0, 1); d[o] = 110; d[o + 1] = 175; d[o + 2] = 255; d[o + 3] = f * 190; continue; }
      const z = Math.sqrt(1 - q), land = fbm3(x * 1.7 + 4.2, y * 1.7 + 1.1, z * 1.7 + 2.6, 5), cl = fbm3(x * 2.6 + 9 + y, y * 5.2 + 3, z * 2.6, 5);
      let r = 14, gg = 50, b = 112;
      if (land > 0.53) { const k = smooth(0.53, 0.68, land); r = lerp(58, 158, k); gg = lerp(98, 128, k); b = lerp(54, 82, k); }
      else { const k = smooth(0.44, 0.53, land); r += 12 * k; gg += 46 * k; b += 40 * k; }
      const pole = smooth(0.84, 0.93, Math.abs(y) + (land - 0.5) * 0.55); r = lerp(r, 232, pole); gg = lerp(gg, 238, pole); b = lerp(b, 244, pole);
      const cc = smooth(0.5, 0.68, cl); r = lerp(r, 246, cc); gg = lerp(gg, 249, cc); b = lerp(b, 255, cc);
      const l = clamp((-x * 0.72 - y * 0.42 + z * 0.55) * 1.35 + 0.05, 0, 1), rim = (1 - z) ** 2.5 * l;
      d[o] = r * l + 90 * rim + 3; d[o + 1] = gg * l + 150 * rim + 5; d[o + 2] = b * l + 230 * rim + 12; d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); this.earth = c;
  },
  // Usa a superfície real do mapa, vista em perspectiva
  makeGround(w, h) {
    const T = G.W.terrain;
    const W = Math.ceil(w / 1.5), H = Math.ceil(h * 0.36 / 1.5), c = makeCanvas(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
    for (let i = 0; i < W; i++) {
      const u = i / W - 0.5, top = H * (0.1 + u * u * 0.42) + fbm2(i * 0.014, 3, 5, 4) * H * 0.12;
      for (let j = Math.max(0, Math.floor(top)); j < H; j++) {
        const v = (j - top) / (H - top) + 0.055, z = 5 / v;
        const gx = MID + u * z * 2.3, gy = MID + 46 - z; let l = T._s(T.L, gx, gy); l = lerp(l, 0.42, smooth(22, 80, z) * 0.85);
        l += (DETAIL[((gy * 40) & 255) << 8 | ((gx * 40) & 255)] * 0.09 + DETAIL[((gy * 11 + 77) & 255) << 8 | ((gx * 11 + 31) & 255)] * 0.1) * smooth(40, 8, z);
        l += GRAIN[(Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & 65535] * 0.08; l *= lerp(1.05, 0.75, smooth(0.3, 1, v));
        const q = clamp(l, 0.03, 0.95) * 255 | 0, o = (j * W + i) * 4;
        d[o] = RAMP[q * 3]; d[o + 1] = RAMP[q * 3 + 1]; d[o + 2] = RAMP[q * 3 + 2]; d[o + 3] = 255 * clamp(j - top + 1, 0, 1);
      }
    }
    g.putImageData(im, 0, 0); this.ground = c;
  },
  // lift: 0 = pousado; > 0 = nave subindo rumo à Terra (final)
  draw(ctx, w, h, t, ending, k) {
    if (!this.earth) this.makeEarth();
    const key = w + 'x' + h + G.W.seed; if (key !== this.key) { this.key = key; this.makeGround(w, h); }
    ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, w, h);
    const r = makeRng(4);
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h * 0.85, s = r(); ctx.globalAlpha = (0.25 + s * 0.7) * (0.8 + 0.2 * Math.sin(t * (0.4 + s) + i)); ctx.fillStyle = s > 0.9 ? '#ffe3c0' : '#dfe8ff'; ctx.fillRect(x, y, s > 0.93 ? 2 : 1.2, s > 0.93 ? 2 : 1.2); }
    ctx.globalAlpha = 1;
    const stays = ending && G.ending === 'ficar', grow = ending && !stays ? 1 + smooth(0, 12, k) * 0.35 : 1, E = Math.min(w * 0.5, h * 0.72) * grow, ex = w * 0.69, ey = h * 0.35 + Math.sin(t * 0.05) * 3;
    ctx.drawImage(this.earth, ex - E / 2, ey - E / 2, E, E);
    const gy = h * 0.64 + (ending && !stays ? smooth(0, 9, k) * h * 0.4 : 0);
    ctx.drawImage(this.ground, 0, gy, w, h * 0.36 + 2);
    const u = h / 900;
    if (!ending) {
      const s = ART.shipSprite({}), a = ART.astroSprite({ fx: 0.45, fy: -0.89, walk: 0, moving: false, t });
      const put = (sp, x, y, z) => { ctx.save(); ctx.translate(x, y); ctx.scale(z, z); blitShadow(ctx, sp, 0, 0, 0.75); blit(ctx, sp, 0, 0); ctx.restore(); };
      put(s, w * 0.86, h * 0.83, 1.25 * u); put(a, w * 0.64, h * 0.88, 1.5 * u);
    } else if (stays) stayScene(ctx, w, h, t, k, u, ex, ey, E);
    else {
      departLights(ctx, w, h, t, k, gy, u, ex, ey, E); stoneLights(ctx, t, k, u, ex, ey, E, w, h);
      const p = smooth(0, 11, k), x = lerp(w * 0.3, ex - E * 0.08, p), y = lerp(h * 0.8, ey + E * 0.06, p), z = lerp(0.9, 0.05, Math.sqrt(p)) * u;
      ctx.save(); ctx.translate(x, y); ctx.rotate(0.5 * p); ctx.scale(z, z);
      const f = 90 + Math.sin(t * 40) * 14, gr = ctx.createLinearGradient(0, -20, 0, f); gr.addColorStop(0, '#fff6dc'); gr.addColorStop(0.3, '#ffb25a'); gr.addColorStop(1, 'rgba(255,90,30,0)');
      poly(ctx, [[-20, -18], [20, -18], [4, f], [-4, f]], gr); blit(ctx, ART.shipSprite(FULL_SHIP), 0, 0); if (['sinal', 'todos', 'pedra'].includes(G.ending)) { ctx.translate(118 + Math.sin(t * 0.9) * 10, -70); ctx.scale(2, 2); drawDrone(ctx, petAt(0), 0, 0); } ctx.restore();
    }
  },
};
const FULL_SHIP = Object.fromEntries(SYSTEMS.map((s) => [s.id, true]));
