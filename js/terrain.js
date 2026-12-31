'use strict';
// Terreno lunar: mapa de altura com crateras, luz e sombra calculadas uma vez,
// e desenho em blocos (chunks) gerados sob demanda.

// Dois tamanhos de mapa: 0 = o das partidas antigas, 1 = o das novas (S.big), com as regiões mais longe umas das outras.
// map = lado em quadrados, r = raio da área jogável
const SIZES = [{ map: 120, r: 53 }, { map: 164, r: 74 }], SUB = 8;
let BIG = 0, MAP, GN, MID, PLAY_R, TN;
const SHIP_AT = { x: 0, y: 0 };
function setSize(big) { BIG = big ? 1 : 0; MAP = SIZES[BIG].map; PLAY_R = SIZES[BIG].r; GN = MAP * SUB + 1; MID = MAP / 2; TN = MAP * 2 + 1; SHIP_AT.x = SHIP_AT.y = MID; }
setSize(0);
// distâncias e quantidades são escritas para o mapa antigo; no grande, o que fica perto da nave não muda e o resto se espalha
const farD = (d) => (!BIG || d <= 14 ? d : 14 + (d - 14) * (SIZES[1].r - 14) / (SIZES[0].r - 14));
const many = (n) => (BIG ? Math.round(n * 1.7) : n);
const CHUNK = 512, CHUNK_MAX = 80;
const SUN = { x: -0.96, y: 0.28, tan: 0.34 }; // direção de onde vem a luz

const RAMP = (() => {
  const stops = [[0, 13, 15, 24], [0.22, 38, 41, 53], [0.45, 88, 89, 97], [0.68, 142, 139, 136], [0.88, 194, 188, 177], [1, 230, 223, 208]];
  const out = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const a = stops[k], b = stops[k + 1], f = (t - a[0]) / (b[0] - a[0]);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = lerp(a[c + 1], b[c + 1], f);
  }
  return out;
})();

const GRAIN = (() => {
  const r = makeRng(99), g = new Float32Array(65536);
  for (let i = 0; i < g.length; i++) g[i] = r() - 0.5;
  return g;
})();

// Microrrelevo repetível (256x256), já convertido em luz e sombra
const DETAIL = (() => {
  const N = 256, r = makeRng(41), H = new Float32Array(N * N), out = new Float32Array(N * N);
  for (const [P, a] of [[8, 1], [16, 0.75], [32, 0.5], [64, 0.36], [128, 0.2]]) {
    const L = new Float32Array(P * P).map(() => r()), s = N / P;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i / s | 0, y = j / s | 0; let u = i / s - x, v = j / s - y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const X = (x + 1) % P, Y = (y + 1) % P;
      H[j * N + i] += a * lerp(lerp(L[y * P + x], L[y * P + X], u), lerp(L[Y * P + x], L[Y * P + X], u), v);
    }
  }
  for (let k = 0; k < 230; k++) {
    const cx = r() * N, cy = r() * N, R = 1.8 + r() ** 3 * 11, q = Math.ceil(R * 1.5);
    for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const t = Math.hypot(i, j) / R; if (t < 1.5) H[((cy + j) & 255) * N + ((cx + i) & 255)] += R * 0.075 * (t < 1 ? t * t * 1.35 - 1 : 0.7 * (1.5 - t)); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gx = H[j * N + ((i + 1) & 255)] - H[j * N + ((i - 1) & 255)], gy = H[((j + 1) & 255) * N + i] - H[((j - 1) & 255) * N + i];
    out[j * N + i] = clamp((-gx * SUN.x - gy * SUN.y) * 3.4, -1, 1);
  }
  return out;
})();
// direção de onde a nave veio ao cair (plano do mapa)
const TRAIL = { x: -0.99, y: 0.14 };

class Terrain {
  constructor(seed, bigCraters, a0) {
    this.seed = seed;
    this.H = new Float32Array(GN * GN);
    this.L = new Float32Array(GN * GN);
    this.I = new Float32Array(GN * GN);
    this.chunks = new Map();
    this.craters = bigCraters.slice();
    this._shape();
    this._light();
    this._tint();
    paintRegions(this, a0);
  }

  _shape() {
    const { H, seed } = this, rng = makeRng(seed + 7);
    const big = new Float64Array(GN), fine = new Float64Array(GN), R2 = (PLAY_R - 2.1) ** 2;
    for (let j = 0; j < GN; j++) {
      const y = j / SUB, dy = y - MID; noiseRow(big, GN, SUB, 0.07, 0, y * 0.07, seed, 3); noiseRow(fine, GN, SUB, 0.55, 0, y * 0.55, seed + 9, 1);
      for (let i = 0; i < GN; i++) {
        const dx = i / SUB - MID; let h = big[i] * 3.4 + fine[i] * 0.16;
        if (dx * dx + dy * dy > R2) { const d = Math.hypot(dx, dy); if (d > PLAY_R - 2) h += smooth(PLAY_R - 2, PLAY_R + 12, d) * 4.5; }
        H[j * GN + i] = h;
      }
    }
    // crateras médias e pequenas
    const add = (n, r0, r1, clear) => {
      for (let k = 0, tries = 0; k < n && tries < n * 12; tries++) {
        const r = lerp(r0, r1, rng() ** 2);
        const x = 4 + rng() * (MAP - 8), y = 4 + rng() * (MAP - 8);
        if (dist(x, y, MID, MID) < clear + r) continue;
        if (r > 0.9 && this.craters.some((c) => dist(x, y, c.x, c.y) < (c.r + r) * 1.15)) continue;
        this.craters.push({ x, y, r }); k++;
      }
    };
    add(many(75), 1.3, 4.2, 7);
    add(many(620), 0.28, 0.9, 3);
    for (const c of this.craters) this._stamp(c);
    this.craters.filter((c) => c.r > 2.1 && !c.ice).slice(0, many(8)).forEach((c) => { c.fresh = true; });

    // vales sinuosos (rilles)
    for (const [side, off, len] of BIG ? [[0, 27, 52], [Math.PI * 0.86, 44, 40], [Math.PI * 1.45, 52, 34]] : [[0, 25, 36], [Math.PI * 0.86, 31, 26]]) {
      const a = rng() * 1.2 + side + seed % 7, ca = Math.cos(a), sa = Math.sin(a), ph = rng() * 9, pts = [];
      for (let u = -len; u <= len; u += 0.25) { const v = off + Math.sin(u * 0.17 + ph) * 3.2 + (noise2(u * 0.3, ph, seed + 5) - 0.5) * 4; pts.push([MID + ca * u - sa * v, MID + sa * u + ca * v]); }
      this._carve(pts, 2.1, 0.85, 0.12);
    }

    // área plana em volta da nave
    const base = this.h(MID, MID);
    for (let j = (MID - 9) * SUB; j <= (MID + 9) * SUB; j++) for (let i = (MID - 9) * SUB; i <= (MID + 9) * SUB; i++) {
      const w = 1 - smooth(3, 8.5, dist(i / SUB, j / SUB, MID, MID));
      const k = j * GN + i; H[k] = lerp(H[k], base, w * 0.92);
    }
    // sulco aberto pela nave na queda
    const skid = []; for (let d = 2.4; d < 17; d += 0.2) skid.push([MID + TRAIL.x * d + Math.sin(d * 0.5) * 0.1, MID + TRAIL.y * d + Math.sin(d * 0.45) * 0.35]);
    this._carve(skid, 0.95, 0.27, 0.1);
  }

  _carve(pts, w, depth, rim) {
    const { H } = this, D = new Float32Array(GN * GN).fill(99), R = w * 1.5; let j0 = GN, j1 = 0; // faixa de linhas tocada pelo vale
    for (const [x, y] of pts) { j0 = Math.min(j0, Math.max(0, Math.floor((y - R) * SUB))); j1 = Math.max(j1, Math.min(GN, Math.ceil((y + R) * SUB) + 1)); }
    for (const [x, y] of pts) for (let j = Math.max(0, Math.floor((y - R) * SUB)); j <= Math.min(GN - 1, (y + R) * SUB); j++) for (let i = Math.max(0, Math.floor((x - R) * SUB)); i <= Math.min(GN - 1, (x + R) * SUB); i++) {
      const d = dist(i / SUB, j / SUB, x, y), k = j * GN + i; if (d < D[k]) D[k] = d;
    }
    for (let k = j0 * GN; k < j1 * GN; k++) if (D[k] < R) { const t = D[k] / w; H[k] += -depth * (1 - smooth(0.12, 1, t)) + rim * smooth(0.6, 1, t) * (1 - smooth(1, 1.5, t)); }
  }

  // regiões: basalto azulado, terras altas claras, solo vulcânico alaranjado
  _tint() {
    const C = this.C = new Float32Array(TN * TN * 3), { seed } = this;
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
      const x = i / 2, y = j / 2, o = (j * TN + i) * 3, d = dist(x, y, MID, MID);
      const mare = smooth(0.46, 0.62, fbm2(x * 0.045 + 40, y * 0.045, seed + 55, 2)), far = smooth(9, 18, d);
      const vol = smooth(0.6, 0.76, fbm2(x * 0.075 + 90, y * 0.075, seed + 81, 3)) * far, blue = smooth(0.6, 0.75, fbm2(x * 0.06 + 20, y * 0.06 + 70, seed + 33, 2)) * far * (1 - vol);
      C[o] = lerp(1.07, 0.95, mare) * lerp(1, 1.17, vol) * lerp(1, 0.93, blue); C[o + 1] = lerp(1.03, 0.98, mare) * lerp(1, 0.96, vol) * lerp(1, 0.99, blue); C[o + 2] = lerp(0.97, 1.04, mare) * lerp(1, 0.77, vol) * lerp(1, 1.12, blue);
    }
  }
  _c(x, y, k) {
    let gx = x * 2, gy = y * 2; if (gx < 0) gx = 0; else if (gx > TN - 1.01) gx = TN - 1.01; if (gy < 0) gy = 0; else if (gy > TN - 1.01) gy = TN - 1.01;
    const i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, o = (j * TN + i) * 3 + k, C = this.C; return lerp(lerp(C[o], C[o + 3], u), lerp(C[o + TN * 3], C[o + TN * 3 + 3], u), v);
  }

  _stamp(c) {
    const { H } = this, big = c.r > 0.9;
    const D = c.r * (big ? 0.2 : 0.17), rim = c.r * (big ? 0.055 : 0.05), R = c.r * 1.9;
    const i0 = Math.max(0, Math.floor((c.x - R) * SUB)), i1 = Math.min(GN - 1, Math.ceil((c.x + R) * SUB));
    const j0 = Math.max(0, Math.floor((c.y - R) * SUB)), j1 = Math.min(GN - 1, Math.ceil((c.y + R) * SUB));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = dist(i / SUB, j / SUB, c.x, c.y) / c.r;
      if (t >= 1.9) continue;
      const q = t * t;
      H[j * GN + i] += t < 1 ? D * (Math.max(q, 0.1) - 1) + rim * q * q : rim * ((1.9 - t) / 0.9) ** 2;
    }
  }

  _light() {
    const { H, L, I, seed } = this;
    const sl = Math.hypot(1, SUN.tan), sx = SUN.x / sl, sy = SUN.y / sl, sz = SUN.tan / sl;
    const steps = [];
    for (let s = 0.2; s < 8; s *= 1.28) steps.push([Math.round(SUN.x * s * SUB), Math.round(SUN.y * s * SUB), s * SUN.tan]);
    const wide = new Float64Array(GN), grit = new Float64Array(GN), R2 = (PLAY_R + 8) ** 2; let top = -99; for (let k = 0; k < H.length; k++) if (H[k] > top) top = H[k];
    for (let j = 0; j < GN; j++) { const y = j / SUB, dy = y - MID; noiseRow(wide, GN, SUB, 0.045, 40, y * 0.045, seed + 55, 2); noiseRow(grit, GN, SUB, 1.7, 0, y * 1.7, seed + 3, 1); for (let i = 0; i < GN; i++) {
      const k = j * GN + i, dx = i / SUB - MID; if (BIG && dx * dx + dy * dy > R2) continue; // fora da área visível
      const il = i > 0 ? k - 1 : k, ir = i < GN - 1 ? k + 1 : k, jl = j > 0 ? k - GN : k, jr = j < GN - 1 ? k + GN : k;
      const gx = (H[ir] - H[il]) * SUB * 0.5, gy = (H[jr] - H[jl]) * SUB * 0.5;
      let l = Math.max(0, (-gx * sx - gy * sy + sz) / Math.sqrt(gx * gx + gy * gy + 1));
      let sh = 0; const h = H[k];
      for (let q = 0; q < steps.length; q++) {
        const a = i + steps[q][0], b = j + steps[q][1];
        if (a < 0 || b < 0 || a >= GN || b >= GN || top - h < steps[q][2]) break; // daqui para a frente nada é alto o bastante para fazer sombra
        const over = (H[b * GN + a] - h - steps[q][2]) * 14;
        if (over > sh) { sh = over; if (sh >= 1) { sh = 1; break; } }
      }
      const alb = (1.06 - smooth(0.46, 0.62, wide[i]) * 0.24) * (0.93 + grit[i] * 0.14);
      L[k] = Math.pow(clamp(l * 1.55, 0, 1), 0.85) * alb * (1 - sh * 0.8);
    } }
    // raios claros em volta de crateras recentes e marca do jato embaixo da nave
    const each = (cx, cy, R, fn) => { for (let j = Math.max(0, Math.floor((cy - R) * SUB)); j <= Math.min(GN - 1, (cy + R) * SUB); j++) for (let i = Math.max(0, Math.floor((cx - R) * SUB)); i <= Math.min(GN - 1, (cx + R) * SUB); i++) { const dx = i / SUB - cx, dy = j / SUB - cy, d = Math.hypot(dx, dy); if (d < R) L[j * GN + i] *= fn(d, dx / (d || 1), dy / (d || 1)); } };
    for (const c of this.craters) if (c.fresh) each(c.x, c.y, c.r * 5.5, (d, ux, uy) => { const t = d / c.r, n = noise2(ux * 6 + c.x, uy * 6 + c.y, seed + 12) * 0.6 + noise2(ux * 15 + c.x, uy * 15, seed + 13) * 0.4; return 1 + smooth(0.48, 0.8, n) * 0.45 * (1 - t / 5.5) ** 1.5 * smooth(0.7, 1.2, t) + 0.1 * smooth(2, 1, t); });
    each(MID, MID, 7.5, (d, ux, uy) => (1 + (noise2(ux * 9 + 5, uy * 9 + 5, 3) - 0.45) * 0.55 * smooth(7.5, 3, d)) * (1 - 0.4 * smooth(2.8, 0.5, d)));
    for (const c of this.craters) {
      if (!c.ice) continue;
      const R = c.r * 1.15;
      for (let j = Math.max(0, Math.floor((c.y - R) * SUB)); j <= Math.min(GN - 1, (c.y + R) * SUB); j++)
        for (let i = Math.max(0, Math.floor((c.x - R) * SUB)); i <= Math.min(GN - 1, (c.x + R) * SUB); i++) {
          const x = i / SUB, y = j / SUB, t = dist(x, y, c.x, c.y) / c.r;
          I[j * GN + i] = Math.max(I[j * GN + i], (1 - smooth(0.45, 1.1, t)) * (0.55 + noise2(x * 1.3, y * 1.3, seed + 71) * 0.6));
        }
    }
  }

  _s(A, x, y) {
    let gx = x * SUB, gy = y * SUB;
    if (gx < 0) gx = 0; else if (gx > GN - 1.001) gx = GN - 1.001;
    if (gy < 0) gy = 0; else if (gy > GN - 1.001) gy = GN - 1.001;
    const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * GN + i;
    const a = A[k], b = A[k + 1], c = A[k + GN], d = A[k + GN + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  h(x, y) { return this._s(this.H, x, y); }
  ice(x, y) { return this._s(this.I, x, y); }

  // Gerador: devolve o controle a cada 10 linhas para o jogo não travar
  *_bake(cx, cy) {
    const cv = makeCanvas(CHUNK, CHUNK), ctx = cv.getContext('2d');
    const img = ctx.createImageData(CHUNK, CHUNK), d = img.data;
    const ox = cx * CHUNK, oy = cy * CHUNK, prev = new Float32Array(CHUNK).fill(1.5);
    for (let j = 0; j < CHUNK; j++) {
      if (j % 10 === 9) yield;
      const py = oy + j, its = j === 0 ? 14 : 3;
      for (let i = 0; i < CHUNK; i++) {
        const px = ox + i, u = px / TW, o = (j * CHUNK + i) * 4;
        let h = prev[i], x = 0, y = 0;
        for (let k = 0; k < its; k++) {
          const v = (py + h * HZ) / TH;
          x = (u + v) * 0.5; y = (v - u) * 0.5;
          h = this._s(this.H, x, y);
        }
        prev[i] = h;
        d[o + 3] = 255;
        const dc = Math.hypot(x - MID, y - MID);
        const fade = 1 - smooth(PLAY_R, PLAY_R + 7, dc);
        if (fade <= 0) { d[o] = 6; d[o + 1] = 7; d[o + 2] = 11; continue; }
        let l = this._s(this.L, x, y);
        const g1 = GRAIN[(Math.imul(px, 73856093) ^ Math.imul(py, 19349663)) & 65535];
        const g2 = GRAIN[(Math.imul(px >> 2, 83492791) ^ Math.imul(py >> 1, 29349667)) & 65535];
        l += (g1 * 0.05 + g2 * 0.035) * (0.35 + l);
        l += (DETAIL[((y * 40) & 255) << 8 | ((x * 40) & 255)] * 0.12 + DETAIL[((y * 13 + 77) & 255) << 8 | ((x * 13 + 31) & 255)] * 0.1) * (0.12 + l);
        const q = clamp(l, 0, 1) * 255 | 0, ic = this._s(this.I, x, y);
        let r = Math.min(255, RAMP[q * 3] * this._c(x, y, 0)), g = Math.min(255, RAMP[q * 3 + 1] * this._c(x, y, 1)), b = Math.min(255, RAMP[q * 3 + 2] * this._c(x, y, 2));
        if (ic > 0) { r = r * (1 - ic * 0.35) + 4 * ic; g = g * (1 - ic * 0.05) + 16 * ic; b = b * (1 + ic * 0.12) + 34 * ic; } else if (ic < 0) { r = Math.min(255, r - 215 * ic); g -= 82 * ic; b -= 18 * ic; } // brasa das fumarolas
        d[o] = 6 + (r - 6) * fade; d[o + 1] = 7 + (g - 7) * fade; d[o + 2] = 11 + (b - 11) * fade;
      }
    }
    ctx.putImageData(img, 0, 0);
    // pedrinhas
    const rng = makeRng(this.seed ^ Math.imul(cx + 500, 7349) ^ Math.imul(cy + 500, 9151));
    for (let n = 0; n < 110; n++) {
      const a = 8 + rng() * (CHUNK - 22), b = 8 + rng() * (CHUNK - 16), s = 0.8 + rng() ** 4 * 3;
      const wx = (ox + a) / TW, wy = (oy + b + 30) / TH;
      if (dist((wx + wy) / 2, (wy - wx) / 2, MID, MID) > PLAY_R) continue;
      ctx.fillStyle = 'rgba(12,14,22,.6)'; ctx.beginPath(); ctx.ellipse(a + s * 1.3, b + s * 0.45, s * 1.6, s * 0.6, 0.12, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7e7c7a'; ctx.beginPath(); ctx.ellipse(a, b, s, s * 0.75, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#cfc9bd'; ctx.beginPath(); ctx.ellipse(a - s * 0.3, b - s * 0.25, s * 0.55, s * 0.4, 0, 0, TAU); ctx.fill();
    }
    return cv;
  }

  chunk(cx, cy) {
    const key = cx + ',' + cy;
    let c = this.chunks.get(key);
    if (c) { this.chunks.delete(key); this.chunks.set(key, c); return c; }
    const job = this.job && this.job.key === key ? this.job.it : this._bake(cx, cy);
    if (this.job && this.job.key === key) this.job = null;
    let r; do r = job.next(); while (!r.done);
    return this._keep(key, r.value);
  }
  _keep(key, c) {
    this.chunks.set(key, c);
    if (this.chunks.size > (Touch.on ? CHUNK_MAX / 2 : CHUNK_MAX)) this.chunks.delete(this.chunks.keys().next().value);
    return c;
  }

  // Desenha a área visível; x0..y1 em px de mundo. Pré-gera os chunks vizinhos aos poucos.
  draw(ctx, x0, y0, x1, y1) {
    const a = Math.floor(x0 / CHUNK), b = Math.floor(x1 / CHUNK), c = Math.floor(y0 / CHUNK), e = Math.floor(y1 / CHUNK);
    for (let cy = c; cy <= e; cy++) for (let cx = a; cx <= b; cx++)
      if (!Lite.on || !Lite.tile(ctx, this.chunk(cx, cy), cx * CHUNK, cy * CHUNK, CHUNK)) ctx.drawImage(this.chunk(cx, cy), cx * CHUNK, cy * CHUNK, CHUNK + 0.5, CHUNK + 0.5);
    // velocidade da câmera (px/s, suavizada): o que vai aparecer no próximo segundo é gerado primeiro
    const now = performance.now(), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, v = this.view || { x: mx, y: my, t: now - 16, vx: 0, vy: 0 }, dt = Math.max(0.004, (now - v.t) / 1000), jump = Math.hypot(mx - v.x, my - v.y) > 400;
    const vx = jump ? 0 : lerp(v.vx, clamp((mx - v.x) / dt, -700, 700), 0.15), vy = jump ? 0 : lerp(v.vy, clamp((my - v.y) / dt, -700, 700), 0.15);
    this.view = { x: mx, y: my, t: now, vx, vy };
    do {
      if (!this.job && !(this.job = this._next(a, b, c, e, x0 + vx, y0 + vy, x1 + vx, y1 + vy, mx, my))) break;
      const r = this.job.it.next(); if (r.done) { this._keep(this.job.key, r.value); this.job = null; }
    } while (performance.now() - now < 4);
  }
  _next(a, b, c, e, x0, y0, x1, y1, mx, my) {
    let best = null, bs = 1e9;
    for (let cy = c - 2; cy <= e + 2; cy++) for (let cx = a - 2; cx <= b + 2; cx++) {
      if (this.chunks.has(cx + ',' + cy)) continue; const px = cx * CHUNK, py = cy * CHUNK;
      const out = Math.max(0, px - x1, x0 - px - CHUNK) + Math.max(0, py - y1, y0 - py - CHUNK); if (out > CHUNK) continue;
      const s = out * 4 + Math.hypot(px + CHUNK / 2 - mx, py + CHUNK / 2 - my); if (s < bs) { bs = s; best = [cx, cy]; }
    }
    return best && { key: best[0] + ',' + best[1], it: this._bake(best[0], best[1]) };
  }
}
