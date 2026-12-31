'use strict';
// Cavernas de lava: mundos subterrâneos pequenos, ligados a entradas na superfície.
// S.cave guarda em qual delas o jogador está (null = superfície). Cada uma fica bem longe do mapa
// principal (300 tiles), então tudo que mede distância até a nave, o carro ou a base continua certo.

// n = nome, d = [distância mínima, máxima da nave], rooms = salões, ore = lugares sorteados para cada tipo,
// keep = quantos deles valem mesmo; o resto vira rocha comum (assim nada muda de lugar nos jogos já salvos)
// O ferro daqui virou silício, que só existe nas cavernas. more = jazidas a mais, postas no fim da lista
const CAVES = [
  { n: 'Caverna do Eco', d: [14, 20], rooms: 5, tint: [1.12, 0.98, 0.88], ore: { cristal: 4, titanio: 2, silicio: 3, ferro: 4 }, keep: { cristal: 2, titanio: 2, ferro: 0 }, more: { silicio: 3 } },
  { n: 'Caverna Azul', d: [26, 32], rooms: 7, tint: [0.86, 0.99, 1.2], ore: { cristal: 6, titanio: 3, silicio: 3, ferro: 4, gelo: 3 }, keep: { cristal: 3, titanio: 2, gelo: 0, ferro: 0 }, more: { silicio: 4 } },
  { n: 'Caverna Funda', d: [39, 46], rooms: 9, tint: [1.12, 0.88, 1.1], ore: { cristal: 8, titanio: 3, silicio: 3, ferro: 4, gelo: 2 }, keep: { cristal: 5, titanio: 3, gelo: 0, ferro: 0 }, more: { silicio: 5 } },
  // câmara dos Construtores (js/ruin.js): planta fixa, só abre depois do sinal estranho e não conta como caverna
  { n: 'Câmara dos Construtores', d: [30, 42], rooms: 4, tint: [0.8, 1.05, 1], rough: 0.5, plan: [[0, 0, 3.2], [10, -4, 4.6], [20.5, -9, 4.6], [28, -18, 4.8]], ore: {} },
];
const RUIN = 3; // índice da câmara; as cavernas de verdade vêm antes
const CAVE = { o2: 1.35, dark: 0.8, quake: [24, 40], quakeLen: 7, rockDmg: 18 };
const inCave = () => !!G.S && G.S.cave != null;
// limite da área jogável: raio do mapa na superfície, parede da caverna embaixo
const CAVE_AT = 60; // as cavernas ficam fora do mapa, sempre no mesmo lugar, seja qual for o tamanho dele
const inBounds = (x, y, m) => (inCave() ? G.W.terrain.sd(x, y) < -m : dist(x, y, MID, MID) < PLAY_R - m);

const segDist = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy), 0, 1); return dist(x, y, a.x + dx * t, a.y + dy * t); };

class CaveTerrain {
  constructor(seed, i, rng) {
    const X = CAVE_AT + 300 * (i + 1), Y = CAVE_AT, rooms = this.rooms = [{ x: X, y: Y, r: 3.3 }], links = this.links = [], plan = CAVES[i].plan, rough = CAVES[i].rough || 1.5;
    if (plan) { rooms.length = 0; for (const [a, b, r] of plan) { rooms.push({ x: X + a, y: Y + b, r }); if (rooms.length > 1) links.push(rooms.slice(-2)); } }
    this.seed = seed + i * 31; this.tint = CAVES[i].tint; this.chunks = new Map(); this.craters = [];
    for (let t = 0, last = 0; t < 900 && rooms.length < CAVES[i].rooms; t++) {
      const k = rng() < 0.65 ? last : (rng() * rooms.length) | 0, f = rooms[k], a = rng() * TAU, r = 2.9 + rng() * 2, d = f.r + r + 1.8 + rng() * 2.6, q = { x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, r };
      if (rooms.some((o, n) => dist(o.x, o.y, q.x, q.y) < o.r + r + 1.6 || (n !== k && segDist(o.x, o.y, f, q) < o.r + 2.2)) || links.some(([m, n]) => m !== f && n !== f && segDist(q.x, q.y, m, n) < r + 2.2)) continue;
      rooms.push(q); links.push([f, q]); last = rooms.length - 1;
    }
    // campo de distância até a parede: negativo no chão, positivo dentro da rocha
    const pad = 6; this.x0 = Math.min(...rooms.map((q) => q.x - q.r)) - pad; this.y0 = Math.min(...rooms.map((q) => q.y - q.r)) - pad;
    this.nx = Math.ceil((Math.max(...rooms.map((q) => q.x + q.r)) + pad - this.x0) * SUB) + 1; this.ny = Math.ceil((Math.max(...rooms.map((q) => q.y + q.r)) + pad - this.y0) * SUB) + 1;
    const D = this.D = new Float32Array(this.nx * this.ny);
    for (let j = 0; j < this.ny; j++) for (let k = 0; k < this.nx; k++) {
      const x = this.x0 + k / SUB, y = this.y0 + j / SUB; let s = 99; for (const q of rooms) s = Math.min(s, dist(x, y, q.x, q.y) - q.r); for (const [a, b] of links) s = Math.min(s, segDist(x, y, a, b) - 1.45);
      D[j * this.nx + k] = s < 4 ? s + (fbm2(x * 0.55, y * 0.55, this.seed, 2) - 0.5) * rough : s;
    }
  }
  h() { return 0; }
  ice() { return 0; }
  sd(x, y) {
    const gx = (x - this.x0) * SUB, gy = (y - this.y0) * SUB, n = this.nx; if (gx < 0 || gy < 0 || gx >= n - 1 || gy >= this.ny - 1) return 9;
    const i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, k = j * n + i, D = this.D; return lerp(lerp(D[k], D[k + 1], u), lerp(D[k + n], D[k + n + 1], u), v);
  }
  // direção em que a parede está
  grad(x, y) { const e = 0.2, a = this.sd(x + e, y) - this.sd(x - e, y), b = this.sd(x, y + e) - this.sd(x, y - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; }
  keepIn(p, m) { for (let k = 0; k < 4; k++) { const s = this.sd(p.x, p.y) + m; if (s <= 0) return; const [a, b] = this.grad(p.x, p.y); p.x -= a * s; p.y -= b * s; } }

  // Varre cada coluna de baixo para cima: acima do último pixel de chão nasce a parede do fundo.
  *_bake(cx, cy) {
    const cv = makeCanvas(CHUNK, CHUNK), ctx = cv.getContext('2d'), img = ctx.createImageData(CHUNK, CHUNK), d = img.data, HM = 104, T = this.tint;
    const ox = cx * CHUNK, oy = cy * CHUNK, last = new Float64Array(CHUNK).fill(1e9), lit = new Float32Array(CHUNK), wh = new Float32Array(CHUNK);
    for (let j = CHUNK - 1 + HM; j >= 0; j--) {
      if (j % 40 === 0) yield; const py = oy + j;
      for (let i = 0; i < CHUNK; i++) {
        const px = ox + i, u = px / TW, v = py / TH, x = (u + v) * 0.5, y = (v - u) * 0.5, s = this.sd(x, y); let l = 0;
        if (s < 0) {
          last[i] = py; if (j >= CHUNK) continue;
          l = (0.5 + (noise2(x * 0.42, y * 0.42, this.seed + 4) - 0.5) * 0.24 + DETAIL[((y * 38) & 255) << 8 | ((x * 38) & 255)] * 0.13 + DETAIL[((y * 12 + 77) & 255) << 8 | ((x * 12 + 31) & 255)] * 0.12) * (0.3 + 0.7 * smooth(0, -1.5, s));
        } else {
          const t = last[i] - py;
          if (t === 1) { const [a, b] = this.grad(x, y), sx = -(a - b) * Math.SQRT1_2, sy = -(a + b) * Math.SQRT1_2; lit[i] = 0.46 + 0.4 * Math.max(0, -sx) + 0.24 * Math.max(0, sy); wh[i] = (62 + noise2(px * 0.021, 3, this.seed) * 26 + noise2(px * 0.09, 7, this.seed) * 14) * smooth(0.02, 0.6, sy); } // a parede baixa até sumir nas laterais
          if (j >= CHUNK) continue;
          if (t < wh[i]) {
            const k = t / wh[i], f = noise2(px * 0.07 + t * 0.02, t * 0.05, this.seed + 8), g = noise2(px * 0.2, t * 0.11, this.seed + 9);
            l = lit[i] * (0.45 + f * 0.75 + (g - 0.5) * 0.4) * (1 - smooth(0.4, 1, k)) * smooth(-2, 9, t) + DETAIL[((t * 2.3) & 255) << 8 | ((px * 1.3) & 255)] * 0.09 * (1 - k);
          } else l = s < 0.55 ? 0.17 * (1 - s / 0.55) : 0; // borda da rocha na frente
        }
        const o = (j * CHUNK + i) * 4; d[o + 3] = 255; if (l <= 0.005) { d[o] = 5; d[o + 1] = 6; d[o + 2] = 10; continue; }
        l += GRAIN[(Math.imul(px, 73856093) ^ Math.imul(py, 19349663)) & 65535] * 0.05 * (0.3 + l); const q = (clamp(l, 0, 1) * 255 | 0) * 3;
        d[o] = Math.min(255, RAMP[q] * T[0]); d[o + 1] = Math.min(255, RAMP[q + 1] * T[1]); d[o + 2] = Math.min(255, RAMP[q + 2] * T[2]);
      }
    }
    ctx.putImageData(img, 0, 0); return cv;
  }
}
for (const k of ['chunk', '_keep', 'draw', '_next']) CaveTerrain.prototype[k] = Terrain.prototype[k];

function makeCave(seed, i) {
  if (i === RUIN) return makeRuin(seed);
  const rng = makeRng((seed ^ 0x3ca5) + i * 977), terrain = new CaveTerrain(seed, i, rng), { rooms, links } = terrain, nodes = [], c = CAVES[i];
  const add = (type, x, y, r, o) => nodes.push({ id: 200000 + i * 1000 + nodes.length, type, x, y, v: (rng() * 28) | 0, r, ...o });
  add('c_saida', rooms[0].x - 1.1, rooms[0].y - 1.1, 0.55, { exit: 1 });
  // nada nasce colado na parede nem no eixo dos túneis, para o caminho ficar sempre livre
  const put = (type, r, o, pool) => {
    for (let t = 0; t < 400; t++) {
      const q = pool[(rng() * pool.length) | 0], a = rng() * TAU, d = Math.sqrt(rng()) * q.r, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d;
      if (terrain.sd(x, y) > -(r + 0.3) || links.some(([m, n]) => segDist(x, y, m, n) < r + 0.75) || nodes.some((n) => dist(x, y, n.x, n.y) < n.r + r + 0.55)) continue;
      add(type, x, y, r, o); return true;
    }
    return false;
  };
  // os cristais preferem os salões do fundo
  const far = rooms.slice(1).sort((a, b) => dist(b.x, b.y, rooms[0].x, rooms[0].y) - dist(a.x, a.y, rooms[0].x, rooms[0].y)), deep = far.slice(0, Math.ceil(far.length * 0.6));
  for (const k in c.ore) for (let n = 0; n < c.ore[k]; n++) put(k, NODES[k].r, {}, k === 'cristal' || k === 'titanio' ? deep : far);
  for (let k = 0; k < c.rooms + 2; k++) put('estalagmite', 0.55, { decor: 1, tall: true }, far);
  for (let k = 0; k < c.rooms * 3; k++) put('pedra', 0.42, {}, rooms);
  for (const k in c.keep) nodes.filter((n) => n.type === k).slice(c.keep[k]).forEach((n) => { n.type = k === 'ferro' ? 'silicio' : 'pedra'; n.r = NODES[n.type].r; });
  for (const k in c.more) for (let n = 0; n < c.more[k]; n++) put(k, NODES[k].r, {}, far);
  // aberturas no teto por onde entra sol
  const lights = [{ x: rooms[0].x - 1.1, y: rooms[0].y - 1.1, r: 1.5, exit: 1 }, ...far.filter((_, k) => k % 3 === 1).map((q) => ({ x: q.x, y: q.y, r: 1.2 }))];
  return { seed, cave: i, terrain, nodes, iceCraters: [], lights };
}

function addCaves(nodes, seed, holes) {
  const rng = makeRng(seed ^ 0x6e1d), base = rng() * TAU;
  CAVES.slice(0, RUIN).forEach((c, i) => nodes.push({ id: nodes.length + 1, type: 'caverna', ...roomySpot(nodes, 1.35, c.d, base + i * 2.2, rng, holes), v: 0, r: 1.35, decor: 1, tall: true, cave: i }));
}

// troca o mundo ativo; só a caverna atual fica na memória
function loadWorld(S) {
  if (!G.SW || G.SW.seed !== S.seed || G.SW.big !== (S.big ? 1 : 0)) { G.SW = makeWorld(S.seed, S.big); G.CW = null; }
  if (S.cave == null) { G.W = G.SW; return; }
  if (!G.CW || G.CW.cave !== S.cave || G.CW.seed !== S.seed) G.CW = makeCave(S.seed, S.cave); G.W = G.CW;
}
function goTo(cave, x, y) {
  const S = G.S, p = S.p; S.cave = cave; loadWorld(S); p.x = x; p.y = y; p.z = p.vz = 0;
  Object.assign(G, { target: null, prog: 0, meteors: [], flares: [], life: null, parts: [], rings: [], flashes: [], quake: null, quakeIn: lerp(...CAVE.quake, Math.random()) * 0.7 * diff().gap, fade: 1 });
  G.cam.x = isoX(x, y); G.cam.y = isoY(x, y, G.W.terrain.h(x, y)); SFX.play('cave');
}
function enterCave(n) {
  const S = G.S; goTo(n.cave, CAVE_AT + 300 * (n.cave + 1) + 0.4, CAVE_AT + 0.4); S.p.fx = 0; S.p.fy = 1; S.caves[n.cave] = 1; UI.toast(CAVES[n.cave].n); if (n.cave === RUIN) return;
  if (!S.caveTip) { S.caveTip = 1; UI.toast('Aqui o ar acaba mais rápido. A saída aparece no radar.'); }
  firstFlares();
}
function exitCave() { const n = G.SW.nodes.find((q) => q.cave === G.S.cave); goTo(null, n.x + 1.25, n.y + 1.25); }

// tremores: avisam, sacodem e derrubam pedras perto do jogador
function stepCave(dt) {
  const S = G.S, p = S.p; if (!G.quake) { G.quakeIn = (G.quakeIn ?? 20) - dt; if (G.quakeIn <= 0) { G.quake = { t: -2.5, next: 0 }; SFX.play('quake'); } return; }
  const q = G.quake; q.t += dt; G.cam.shake = Math.max(G.cam.shake, q.t < 0 ? 1.5 : 3);
  if (q.t > 0 && q.t < CAVE.quakeLen && (q.next -= dt) <= 0) {
    q.next = 0.4 + Math.random() * 0.4; const a = Math.random() * TAU, d = Math.random() * 4.5, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (inBounds(x, y, 0.3) && !shielded(x, y)) G.meteors.push({ x, y, t: 1.7, r: 0.65 + Math.random() * 0.3, rock: 1 });
  }
  if (q.t > CAVE.quakeLen + 1.5) { G.quake = null; G.quakeIn = lerp(...CAVE.quake, Math.random()) * diff().gap; }
}
// aviso único ao passar perto da primeira entrada
function hintCave() {
  const S = G.S, p = S.p; if (S.caveSeen) return; if (Object.keys(S.caves).length) { S.caveSeen = 1; return; }
  if (G.W.nodes.some((n) => n.cave != null && n.cave !== RUIN && dist(n.x, n.y, p.x, p.y) < 9)) { S.caveSeen = 1; UI.toast('Há uma caverna aqui perto. Ela é o sinal rosa no radar.'); }
}
function caveGoal() {
  if (inRuin()) return ruinGoal();
  const n = G.W.nodes.filter((q) => q.type === 'cristal' && isUp(q)).length, left = n > 1 ? `Restam ${n} cristais de hélio.` : n ? 'Resta 1 cristal de hélio.' : 'Você já pegou todos os cristais.';
  return `<b title="${left}">${ico('arch')}${CAVES[G.S.cave].n}</b><span class="chips"><span class="chip ${n ? '' : 'ok'}" title="${left}">${pic('cristal')}<b>${n}</b>${n && tooHard('cristal') ? pic(bitFor('cristal').id) : ''}</span></span>${tipRow(`${ico('arrow')}<span>Saída: seta branca</span>`)}`;
}
function landRock(m) {
  const S = G.S, p = S.p, d = dist(m.x, m.y, p.x, p.y); SFX.play('land'); SFX.play('bump'); G.cam.shake = Math.max(G.cam.shake, clamp(7 - d, 1, 6));
  dustUp(m.x, m.y, 14, { spd: 1.9, up: 1.2, r: 3.4 }); burst(m.x, m.y, 14, { cols: ['#8d8b8a', '#4a4a54', '#6a6a72'], kind: 'chip', spd: 2.4, up: 2.2, r: 4, life: 1.4 }); G.rings.push({ x: m.x, y: m.y, r: m.r, t: 0, life: 0.45 });
  if (d < m.r + 0.2) { hurt(CAVE.rockDmg, 'pedra'); SFX.play('hurt'); }
}

// ---------- arte ----------
CRY.cristal = ['#fff4fb', '#ffc2e6', '#ff7ac0', '#b83a86', '#5a1748'];
Object.assign(NODE_ART, {
  cristal(g, r) {
    skirt(g, 46); rock3d(g, r, { y: -2, w: 42, h: 16, d: 34, pal: () => PAL.dark });
    cluster(g, r, CRY.cristal, [[-10, -5, 9, 30, -8], [10, -6, 9, 34, 7], [0, -9, 13, 50, 1], [-15, 0, 7, 17, -9], [16, -1, 7, 18, 9], [4, 1, 8, 20, 2], [-5, 1, 7, 15, -3]]); pebbles(g, r, 42, 3, PAL.dark);
  },
  estalagmite(g, r) {
    const w = 34 + r() * 12, h = 66 + r() * 40; skirt(g, w * 1.3, 2); rock3d(g, r, { x: w * 0.46, y: 3, w: w * 0.6, h: h * 0.42, cuts: 7, pal: () => PAL.rock });
    for (let k = 0; k < 4; k++) rock3d(g, r, { y: -k * h * 0.2, w: w * (1 - k * 0.22), h: h * (0.42 - k * 0.04), d: w * (0.9 - k * 0.2), cuts: 8, rough: 0.3, pal: () => PAL.rock }); pebbles(g, r, w * 1.2, 5, PAL.rock);
  },
});
Object.assign(SITE_ART, {
  caverna(g) {
    const r = makeRng(21); skirt(g, 132, 0); const rim = (a, s, h) => rock3d(g, r, { x: Math.cos(a) * 58, y: Math.sin(a) * 27 - 2, w: s, h, d: s * 0.8, cuts: 9, pal: () => (r() < 0.5 ? PAL.rock : PAL.dark) });
    for (const [a, s, h] of [[-2.75, 34, 30], [-2.2, 40, 44], [-1.6, 46, 52], [-1.0, 40, 40], [-0.4, 34, 28]]) rim(a, s, h);
    // boca do poço: parede do fundo iluminada por dentro
    ell(g, 0, 0, 55, 25, '#5d5b60'); ell(g, 0, 1.5, 51, 22.5, '#2a2a34'); g.save(); g.beginPath(); g.ellipse(0, 1.5, 51, 22.5, 0, 0, TAU); g.clip();
    const l = g.createLinearGradient(0, -22, 0, 22); l.addColorStop(0, '#6d5a6a'); l.addColorStop(0.35, '#3a2437'); l.addColorStop(1, '#08070c'); g.fillStyle = l; g.fillRect(-60, -30, 120, 60);
    for (let k = 0; k < 11; k++) line(g, [[-50 + k * 10, -26], [-48 + k * 9.6 + r() * 4, -2 + r() * 8]], 'rgba(10,8,14,.45)', 2 + r() * 2); ell(g, 0, 20, 46, 17, '#050508');
    crystal(g, -24, 0, 6, 15, -3, CRY.cristal); crystal(g, -17, 2, 5, 11, 1, CRY.cristal); crystal(g, 27, 1, 6, 13, 3, CRY.cristal); g.restore();
    // escada de corda presa em duas estacas
    line(g, [[5, 27], [5, 12]], '#23262f', 4); line(g, [[21, 24], [21, 9]], '#23262f', 4); line(g, [[4.4, 27], [4.4, 12]], '#ff7a2f', 1.8); line(g, [[20.4, 24], [20.4, 9]], '#ff7a2f', 1.8);
    for (const x of [6, 20]) line(g, [[x, 14], [x - 3, -6]], '#c9a35a', 1.6); for (let k = 0; k < 5; k++) line(g, [[5.6 - k * 0.6, 11 - k * 4], [19.6 - k * 0.6, 10 - k * 4]], '#e0c07c', 1.8);
    for (const [a, s, h] of [[2.9, 24, 17], [2.35, 20, 12], [0.35, 24, 16]]) rim(a, s, h); pebbles(g, r, 122, 8, PAL.rock);
  },
  c_saida(g) {
    const r = makeRng(8); skirt(g, 60, 0); for (const [x, y, w, h] of [[-26, -6, 26, 18], [22, -9, 28, 20], [-16, 7, 16, 9], [25, 5, 15, 9]]) rock3d(g, r, { x, y, w, h, cuts: 7, pal: () => PAL.rock });
    for (const x of [-7, 7]) { const l = g.createLinearGradient(0, -190, 0, 0); l.addColorStop(0, 'rgba(224,192,124,0)'); l.addColorStop(0.3, '#c9a35a'); l.addColorStop(1, '#e0c07c'); line(g, [[x, 0], [x + 1, -190]], l, 2); }
    for (let k = 0; k < 15; k++) { g.globalAlpha = Math.min(1, (16 - k) / 7); line(g, [[-7, -7 - k * 11.5], [7.6, -7 - k * 11.5]], '#f0d9a0', 2.4); line(g, [[-7, -5.6 - k * 11.5], [7.6, -5.6 - k * 11.5]], '#7a5a28', 1); } g.globalAlpha = 1; pebbles(g, r, 52, 5, PAL.rock);
  },
});
// facho de sol que entra pelo teto, com poeira flutuando
function sunShaft(ctx, x, y, R, k, t) {
  if (k <= 0.02) return; const top = 330, g = ctx.createLinearGradient(0, y - top, 0, y); g.addColorStop(0, 'rgba(255,244,214,0)'); g.addColorStop(0.35, `rgba(255,240,206,${0.07 * k})`); g.addColorStop(1, `rgba(255,232,190,${0.12 * k})`);
  for (const w of [1, 0.62]) { ctx.beginPath(); ctx.moveTo(x - 60 - R * 0.4 * w, y - top); ctx.lineTo(x - 60 + R * 0.4 * w, y - top); ctx.lineTo(x + R * w, y); ctx.ellipse(x, y, R * w, R * w * 0.5, 0, 0, Math.PI); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); }
  FX.glow(ctx, x, y, R * 1.7, '#ffe6b8', 0.14 * k, 0.5); ctx.fillStyle = '#fff4d8';
  for (let i = 0; i < 12; i++) { const q = (t * 0.04 + i * 0.083) % 1, h = q * 200; ctx.globalAlpha = Math.sin(q * Math.PI) * 0.7 * k; ctx.beginPath(); ctx.arc(x - h * 0.18 + Math.sin(t * 0.5 + i * 2.4) * R * 0.5, y - h, 0.9 + (i % 3) * 0.4, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
}
ART.initCaves = function () {
  const ic = (id, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; fn(g); this.icon[id] = c.toDataURL(); };
  ic('reciclador', (g) => { rrect(g, -20, -22, 40, 44, 7, hgrad(g, -20, 20, '#fff', '#b9bec9', '#6b7180')); ell(g, 0, 0, 14, 14, '#23262f'); g.strokeStyle = '#ff7ac0'; g.lineWidth = 4; for (const a of [0, Math.PI]) { g.beginPath(); g.arc(0, 0, 8.5, a + 0.35, a + 2.6); g.stroke(); const e = a + 2.75; poly(g, [[Math.cos(e) * 13.5, Math.sin(e) * 13.5], [Math.cos(e) * 3.6, Math.sin(e) * 3.6], [Math.cos(e + 0.75) * 9, Math.sin(e + 0.75) * 9]], '#ff7ac0'); } });
  ic('farol', (g) => { poly(g, [[-2, -11], [29, -25], [29, 25], [-2, 11]], hgrad(g, -2, 29, 'rgba(255,240,190,.95)', 'rgba(255,225,150,.1)')); rrect(g, -28, -7, 17, 14, 3, '#4b505f'); poly(g, [[-12, -7], [0, -13], [0, 13], [-12, 7]], hgrad(g, -12, 0, '#8a90a0', '#e4e6ea')); ell(g, 0, 0, 4, 12, '#fffbe6'); rrect(g, -23, -4, 6, 8, 1, '#ff7ac0'); });
  ic('r_motor', (g) => { rrect(g, -25, -12, 26, 26, 5, hgrad(g, -25, 1, '#d5d7dc', '#6b7180')); ell(g, -12, 1, 8, 8, '#23262f'); ell(g, -12, 1, 5.5, 5.5, '#ff7ac0'); poly(g, [[1, -8], [13, -14], [13, 16], [1, 10]], '#4b505f'); poly(g, [[14, -9], [30, 1], [14, 11]], hgrad(g, 14, 30, '#ffd0ea', 'rgba(255,122,192,.2)')); line(g, [[-20, -18], [-4, -18]], '#ff7a2f', 4); });
};
