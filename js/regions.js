'use strict';
// Regiões da superfície: três áreas longe da nave, cada uma com chão, perigo e material próprios.
// Entre elas e em volta da nave fica a planície, sem perigo extra. S.regs = regiões já visitadas.

// a = direção no mapa, somada ao giro sorteado do mundo; ore = material só dela; more = minério que rende 1 a mais ali
const REGIONS = {
  geada:  { n: 'Planalto Gelado', a: 4.3, col: '#a9d8ff', ore: 'azul', more: 'gelo', tip: 'Só aqui há gelo. O frio gasta muita energia, até de dia.' },
  fumo:   { n: 'Campo de Fumarolas', a: 0.1, col: '#ff9d78', ore: 'obsidiana', more: 'pedra', tip: 'Jatos quentes saem do chão. Afaste-se quando um buraco brilhar.' },
  poeira: { n: 'Mar de Poeira', a: 2.2, col: '#f0d08c', ore: 'vidro', more: 'sucata', tip: 'A poeira funda atrasa o passo, e os redemoinhos dão choque.' },
};
const REG_IDS = Object.keys(REGIONS), REG = { ores: 8, rare: 4, ice: 9, vents: 13, devils: 5, walk: 0.7 };
const VENT = { r: 0.95, warn: 1.6, jet: 1.5, dmg: 14, bat: 10 };
const DEVIL = { r: 0.75, spd: 0.95, en: 14, dmg: 6, bat: 12, rest: 3 };
Object.assign(NODES, {
  azul:      { verb: 'Extrair gelo azul', secs: 2.4, give: [1, 2], r: 0.5, pitch: 1.04 },
  obsidiana: { verb: 'Minerar obsidiana', secs: 2.9, give: [1, 2], r: 0.5, pitch: 0.8 },
  vidro:     { verb: 'Recolher vidro lunar', secs: 2, give: [1, 2], r: 0.45, pitch: 1.18 },
});

// ---------- terreno ----------
// peso (0 a 1) e número da região em cada ponto de uma grade de meio tile; as bordas são irregulares
function regionField(seed, a0) {
  const W = new Float32Array(TN * TN), id = new Uint8Array(TN * TN);
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
    const x = i / 2, y = j / 2, d = dist(x, y, MID, MID); if (d < 14) continue; const a = Math.atan2(y - MID, x - MID), k = j * TN + i;
    const far = smooth(BIG ? 33 : 20, BIG ? 37 : 23, d + (fbm2(x * 0.16 + 11, y * 0.16, seed + 91, 2) - 0.5) * 12), edge = (fbm2(x * 0.11, y * 0.11 + 31, seed + 92, 2) - 0.5) * 0.6;
    REG_IDS.forEach((q, n) => { const u = Math.abs(angDiff(a, a0 + REGIONS[q].a)) + edge, w = far * (1 - (BIG ? smooth(0.48, 0.58, u) : smooth(0.6, 0.7, u))); if (w > W[k]) { W[k] = w; id[k] = n + 1; } });
  }
  return { W, id };
}
// pinta o relevo (luz e brilho do chão) e as cores de cada região
function paintRegions(T, a0) {
  const F = T.reg = regionField(T.seed, a0), { L, I, C, seed } = T;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const q = (j >> 2) * TN + (i >> 2), n = F.id[q] || F.id[q + 1] || F.id[q + TN]; if (!n) continue;
    const u = (i & 3) / 4, v = (j & 3) / 4, W = F.W, w = lerp(lerp(W[q], W[q + 1] || 0, u), lerp(W[q + TN] || 0, W[q + TN + 1] || 0, u), v); if (w <= 0) continue;
    const x = i / SUB, y = j / SUB, k = j * GN + i;
    if (n === 1) { L[k] = L[k] * (1 + 0.24 * w) + w * 0.3 * smooth(0.5, 0.66, fbm2(x * 0.24 + 5, y * 0.24, seed + 97, 2)) * (0.35 + L[k]); I[k] = Math.max(I[k], w * (0.08 + 0.42 * smooth(0.5, 0.72, fbm2(x * 0.42, y * 0.42, seed + 93, 2)))); }
    else if (n === 2) { // rocha escura com veios em brasa
      L[k] *= 1 - 0.5 * w; const e = smooth(0.03, 0.004, Math.abs(noise2(x * 0.62, y * 0.62, seed + 94) - 0.5)) * smooth(0.48, 0.64, noise2(x * 0.21 + 7, y * 0.21, seed + 95)); if (e > 0 && I[k] <= 0) I[k] = -e * w;
    } else L[k] = lerp(L[k], L[k] * 0.62 + 0.24 + Math.sin((x * 0.8 + y * 0.42) * 6.2 + noise2(x * 0.32, y * 0.32, seed + 96) * 9) * 0.05 * (0.3 + L[k]), w); // dunas baixas
  }
  const tint = [[0.76, 0.98, 1.26], [1.2, 0.82, 0.68], [1.3, 1.05, 0.64]];
  for (let q = 0; q < F.id.length; q++) if (F.id[q]) for (let c = 0; c < 3; c++) C[q * 3 + c] = lerp(C[q * 3 + c], tint[F.id[q] - 1][c], F.W[q] * 0.9);
}
function regionOf(T, x, y) {
  if (!T.reg) return null; const i = Math.round(x * 2), j = Math.round(y * 2); if (i < 0 || j < 0 || i >= TN || j >= TN) return null;
  const k = j * TN + i; return T.reg.W[k] > 0.5 ? REG_IDS[T.reg.id[k] - 1] : null;
}
const regionAt = (x, y) => (inCave() ? null : regionOf(G.SW.terrain, x, y));

// ---------- jazidas e fumarolas ----------
// entram no fim da lista: os jogos já salvos ganham as jazidas sem mudar o resto
// sorteia um lugar livre dentro de uma região, longe dos já escolhidos
function regionSpot(nodes, rng, T) {
  const taken = (x, y, m) => { for (let i = 0; i < nodes.length; i++) { const n = nodes[i], dx = x - n.x, dy = y - n.y, R = n.r + m; if (dx * dx + dy * dy < R * R) return true; } return false; };
  return (id, r, gap, done) => {
    let best = null, score = -1;
    for (let t = 0, ok = 0; t < 900 && ok < 14; t++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * (PLAY_R - 2.5), x = MID + Math.cos(a) * d, y = MID + Math.sin(a) * d;
      if (regionOf(T, x, y) !== id || taken(x, y, r + gap)) continue;
      ok++; const s = done.length ? Math.min(...done.map((q) => dist(x, y, q.x, q.y))) : rng(); if (s > score) { score = s; best = { x, y }; }
    }
    return best;
  };
}
function addRegionOres(nodes, seed, T) {
  const rng = makeRng(seed ^ 0x2c9f), spot = regionSpot(nodes, rng, T);
  for (const id of REG_IDS) { const type = REGIONS[id].ore, done = []; for (let k = 0; k < many(REG.ores); k++) { const o = spot(id, NODES[type].r, 0.55, done); if (!o) break; done.push(o); nodes.push({ id: nodes.length + 1, type, ...o, v: (rng() * 28) | 0, r: NODES[type].r }); } }
  const vents = []; for (let k = 0; k < many(REG.vents); k++) { const o = spot('fumo', 0.5, 0.75, vents); if (!o || vents.some((v) => dist(v.x, v.y, o.x, o.y) < 3.4)) continue; vents.push({ ...o, ph: rng() * 9, per: 7 + rng() * 4 }); }
  let k = 0; for (const n of nodes) if (n.type === 'obsidiana' && k++ >= many(REG.rare)) { n.type = 'ferro'; n.r = NODES.ferro.r; } // obsidiana é rara: as outras jazidas do campo viram rocha
  return vents;
}
// onde achar um material que só existe em um lugar; norte = parte de cima da tela
function rareTip(k) { const b = bitFor(k); return whereIs(k) + (tooHard(k) ? ` Precisa da ${b.n}.` : ''); }
function whereIs(k) {
  if (!ITEMS[k].reg) return `${ITEMS[k].n}: ${k === 'silicio' ? '' : 'raro, '}só nas cavernas. A entrada é o arco rosa no radar.`;
  const r = REGIONS[ITEMS[k].reg], m = regionMid(ITEMS[k].reg), dx = m.x - MID, dy = m.y - MID, i = Math.round(Math.atan2(dx + dy, dx - dy) / (Math.PI / 4));
  return `${ITEMS[k].n}: ${r.n}, ${['a leste', 'a sudeste', 'ao sul', 'a sudoeste', 'a oeste', 'a noroeste', 'ao norte', 'a nordeste'][(i + 8) % 8]} da nave.`;
}
const regionBonus = (n) => { const r = REGIONS[regionAt(n.x, n.y)]; return r && r.more === n.type ? 1 : 0; };
const ventsNow = () => (inCave() ? [] : G.SW.vents.filter((v) => !G.S.structs.some((s) => dist(s.x, s.y, v.x, v.y) < STRUCTS[s.id].r + 0.6)));
const ventFree = (x, y, m) => inCave() || G.SW.vents.every((v) => dist(v.x, v.y, x, y) > m);
// 0 = parada, até 1 = avisando, acima de 1 = soltando o jato
function ventPhase(v) { const t = (G.S.time + v.ph) % v.per, a = v.per - VENT.jet - VENT.warn; return t < a ? 0 : t < a + VENT.warn ? (t - a) / VENT.warn : 1 + (t - a - VENT.warn) / VENT.jet; }

const regsOk = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => REG_IDS.includes(k));
function loadRegions(S) {
  if (!regsOk(S.regs)) S.regs = {}; G.devils = null; G.reg = null;
  for (const n of G.SW.nodes) if (ITEMS[n.type] && ITEMS[n.type].reg && S.structs.some((s) => dist(s.x, s.y, n.x, n.y) < STRUCTS[s.id].r + n.r)) S.taken[n.id] = FOREVER; // embaixo de uma construção antiga
}

// ---------- regras ----------
const coldMul = () => (G.S.up.forro ? 0.25 : 1);
const regionWalk = () => (G.reg === 'poeira' && !G.S.up.malha && G.S.p.z <= 0 ? REG.walk : 1);
const armour = (cause) => (G.S.up.placas && ['meteoro', 'pedra', 'fenda', 'vapor', 'garra', 'bote', 'bando', 'chifre', 'acido'].includes(cause) ? 0.6 : G.S.up.malha && cause === 'drone' ? 0.5 : 1);

function stepRegion(dt) {
  const S = G.S, p = S.p; if (inCave()) { G.reg = null; return; }
  const id = G.reg = regionAt(p.x, p.y), hid = !!G.cut;
  if (id && !S.regs[id] && !hid) { S.regs[id] = 1; SFX.play('use'); UI.toast(`${REGIONS[id].n}. ${REGIONS[id].tip}`); }
  const near = (n, o) => { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 9; burst(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, n, o); };
  if (id === 'poeira' && Math.random() < dt * 6) near(1, { cols: DUST, kind: 'puff', h: 0.1, up: 0.3, spd: 0.9, r: 3.2, life: 2 });
  if (!hid) { stepVents(dt); stepDevils(dt); }
}
function stepVents(dt) {
  const S = G.S, p = S.p;
  for (const v of ventsNow()) {
    const d = dist(v.x, v.y, p.x, p.y); if (d > 16) continue; const k = ventPhase(v); if (k <= 1) { v.on = v.hit = 0; continue; }
    if (!v.on) { v.on = 1; if (d < 11) { SFX.play('steam', clamp(1.15 - d / 12, 0.2, 1)); G.cam.shake = Math.max(G.cam.shake, 4 - d * 0.5); } dustUp(v.x, v.y, 10, { spd: 1.8, up: 1 }); }
    if (Math.random() < dt * 24) burst(v.x, v.y, 1, { cols: ['#fff'], kind: 'puff', h: 0.4, spd: 0.5, up: 4.2, r: 4.6, life: 1.3 }); if (Math.random() < dt * 14) burst(v.x, v.y, 1, { cols: SPARK, kind: 'spark', h: 0.2, spd: 0.9, up: 4.5, r: 1.6, life: 0.7 });
    if (v.hit || d > VENT.r + (S.riding ? 0.3 : 0) || k > 1.85) continue; v.hit = 1; SFX.play('hurt');
    if (S.riding) { S.rover.vh = 2.4; S.rover.hy = (S.rover.hy || 0) + 0.2; S.rover.bat = Math.max(0, S.rover.bat - VENT.bat); } else { p.z = Math.max(p.z, 0.05); p.vz = 3.4; }
    hurt(S.riding ? VENT.dmg * 0.5 : VENT.dmg, 'vapor'); if (G.mode !== 'play') return;
  }
}
// redemoinhos de poeira com carga elétrica: vagam sem perseguir o jogador
function devilGoal(T) { for (let t = 0; t < 200; t++) { const a = Math.random() * TAU, d = lerp(BIG ? 34 : 20, PLAY_R - 3, Math.random()), x = MID + Math.cos(a) * d, y = MID + Math.sin(a) * d; if (regionOf(T, x, y) === 'poeira') return [x, y]; } return null; }
function stepDevils(dt) {
  const S = G.S, p = S.p, T = G.SW.terrain;
  if (!G.devils) { G.devils = []; for (let k = 0; k < 80 && G.devils.length < many(REG.devils); k++) { const o = devilGoal(T); if (o && dist(o[0], o[1], p.x, p.y) > 6) G.devils.push({ devil: 1, x: o[0], y: o[1], go: devilGoal(T), rest: 0, ph: Math.random() * 9 }); } }
  for (const d of G.devils) {
    d.rest = Math.max(0, d.rest - dt); let dx = d.go[0] - d.x, dy = d.go[1] - d.y, l = Math.hypot(dx, dy); if (l < 0.5) { d.go = devilGoal(T) || d.go; continue; }
    const a = Math.atan2(dy, dx) + Math.sin(G.t * 0.7 + d.ph) * 0.9; d.x += Math.cos(a) * DEVIL.spd * dt; d.y += Math.sin(a) * DEVIL.spd * dt; if (regionOf(T, d.x, d.y) !== 'poeira' && l < 60 && !d.back) { d.back = 1; d.go = devilGoal(T) || d.go; } else if (regionOf(T, d.x, d.y) === 'poeira') d.back = 0;
    const D = dist(d.x, d.y, p.x, p.y); if (D < 13 && Math.random() < dt * 5) dustUp(d.x, d.y, 1, { spd: 1.3, up: 0.8, r: 2.6 });
    if (D > DEVIL.r + (S.riding ? 0.35 : 0) || d.rest || p.z > 0.6) continue; d.rest = DEVIL.rest; burst(d.x, d.y, 18, { cols: ['#dff3ff', '#9fd8ff', '#fff'], kind: 'spark', h: 0.7, spd: 3, up: 1.6, r: 1.4, life: 0.45 });
    if (S.up.malha) { SFX.play('rung'); continue; }
    SFX.play('zap'); flash(d.x, d.y, 120, 0.35, '#9fd8ff'); G.cam.shake = Math.max(G.cam.shake, 4);
    if (S.riding) { S.rover.bat = Math.max(0, S.rover.bat - DEVIL.bat); continue; }
    p.en = Math.max(0, p.en - DEVIL.en); hurt(DEVIL.dmg, 'choque'); if (G.mode !== 'play') return; if (Math.random() < 0.3) setFault('curto');
  }
}
function regionHud() { const id = inCave() ? null : G.reg, v = id ? REGIONS[id].n : ''; if (UI.cache.reg === v) return; UI.cache.reg = v; const e = $('reg'); e.hidden = !v; e.textContent = v; if (id) e.style.color = REGIONS[id].col; }

// ---------- desenho ----------
function regionGround(ctx, at, seen, t) {
  for (const v of ventsNow()) {
    const [x, y] = at(v); if (!seen([x, y], 90)) continue; const k = ventPhase(v), R = VENT.r * 45, hot = k > 0 ? Math.min(1, k) : 0;
    if (k > 0 && k <= 1) { const a = 0.5 + 0.5 * Math.sin(k * k * 34); ell(ctx, x, y, R, R / 2, `rgba(255,82,34,${0.12 + k * 0.24})`); ctx.strokeStyle = `rgba(255,${120 + a * 100 | 0},80,${0.45 + k * 0.5})`; ctx.lineWidth = 2 + a; ctx.beginPath(); ctx.ellipse(x, y, R, R / 2, 0, 0, TAU); ctx.stroke(); }
    ell(ctx, x, y, 27, 13.5, '#3b3132'); ell(ctx, x - 2, y - 1.6, 23, 11, '#6d5750'); ell(ctx, x, y, 18, 8.4, '#241a1c'); ell(ctx, x + 1, y + 1.2, 14, 6, mixCol('#5a1c10', '#ff9a3a', 0.25 + hot * 0.75)); ell(ctx, x + 1, y + 1.8, 8, 3.2, mixCol('#a83a18', '#fff0c0', hot));
  }
}
function drawDevil(ctx, d, x, y, t) {
  const N = 11, sway = (k) => Math.sin(t * 2.6 + d.ph + k * 3.1) * 7 * k; ell(ctx, x + 8, y + 3, 32, 12, 'rgba(8,10,18,.42)');
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), r = 7 + k * 21 + Math.sin(t * 5 + i) * 1.6, a = t * 7 - i * 0.8 + d.ph, X = x + sway(k), Y = y - 2 - k * 66;
    ell(ctx, X, Y, r, r * 0.42, `rgba(222,192,134,${0.34 - k * 0.2})`); ctx.lineWidth = 3.4 - k * 1.6; ctx.strokeStyle = `rgba(255,238,198,${0.95 - k * 0.5})`; ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.42, 0, a, a + 2.5); ctx.stroke();
    ctx.strokeStyle = `rgba(84,60,36,${0.85 - k * 0.45})`; ctx.beginPath(); ctx.ellipse(X, Y, r * 0.86, r * 0.36, 0, a + 3, a + 5); ctx.stroke();
  }
}
function regionGlow(ctx, at, seen, t, night) {
  for (const v of ventsNow()) {
    const k = ventPhase(v), [x, y] = at(v); if (!seen([x, y], k > 1 ? 200 : 60)) continue; FX.glow(ctx, x, y, 34 + 40 * Math.min(1, k), '#ff7a30', 0.22 + 0.25 * night + 0.5 * Math.min(1, k), 0.55); if (k <= 1) continue;
    const a = smooth(1, 1.12, k) * (1 - smooth(1.7, 2, k)), H = 190 * smooth(1, 1.25, k);
    for (const [w0, w1, c, m] of [[13, 34, '255,150,80', 0.35], [8, 20, '255,214,160', 0.45], [4, 9, '255,250,235', 0.6]]) { const g = ctx.createLinearGradient(0, y, 0, y - H); g.addColorStop(0, `rgba(${c},${m * a})`); g.addColorStop(1, `rgba(${c},0)`); const s = Math.sin(t * 21 + v.ph) * 3; poly(ctx, [[x - w0, y], [x - w1 + s, y - H], [x + w1 + s, y - H], [x + w0, y]], g); }
    FX.glow(ctx, x, y - 50, 90, '#ffb27a', 0.45 * a);
  }
  sceneGlow(ctx, at, seen, t, night);
  if (inCave() || !G.devils) return;
  for (const d of G.devils) { const [x, y] = at(d); if (!seen([x, y], 120)) continue; FX.glow(ctx, x, y - 30, 58, '#7fc8ff', 0.14 + 0.2 * night); if ((t * 2.3 + d.ph) % 1 < 0.22) { const q = [[x + Math.sin(d.ph + t * 40) * 9, y - 4]]; for (let i = 1; i < 5; i++) q.push([x + Math.sin(t * 57 + i * 2.4) * (6 + i * 4), y - i * 14]); line(ctx, q, 'rgba(190,232,255,.95)', 1.7); } }
}
function regionHoles(hole, at) { for (const v of ventsNow()) { const [x, y] = at(v), k = Math.min(1, ventPhase(v)); hole(x, y - 14, 90 + 70 * k, 0.45 + 0.4 * k); } if (!inCave()) for (const d of G.devils || []) { const [x, y] = at(d); hole(x, y - 30, 90, 0.4); } }
function regionRadar(g, pos, rng) {
  if (inCave()) return; const p = G.S.p; for (const v of ventsNow()) if (dist(v.x, v.y, p.x, p.y) < rng) { const [x, y] = pos(v); g.strokeStyle = '#ff7a3a'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, ventPhase(v) > 0 ? 3.4 : 2.2, 0, TAU); g.stroke(); }
  for (const d of G.devils || []) if (dist(d.x, d.y, p.x, p.y) < rng) { const [x, y] = pos(d); ell(g, x, y, 2.4, 2.4, '#bfe6ff'); } g.lineWidth = 1;
}
// nome das regiões visitadas no mapa grande
function regionNames(g, px, N) {
  g.save(); g.font = `600 ${N < 420 ? 12 : 15}px Bahnschrift, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(8,9,15,.8)';
  for (const id of REG_IDS) if (G.S.regs[id]) { const q = regionMid(id), [x, y] = px(q); g.strokeText(REGIONS[id].n, x, y); g.fillStyle = REGIONS[id].col; g.fillText(REGIONS[id].n, x, y); } g.restore();
}
function regionMid(id) {
  const T = G.SW.terrain, M = T.regMid = T.regMid || {}; if (M[id]) return M[id]; let x = 0, y = 0, n = 0; const F = T.reg, q = REG_IDS.indexOf(id) + 1;
  for (let j = 0; j < TN; j += 2) for (let i = 0; i < TN; i += 2) if (F.id[j * TN + i] === q && F.W[j * TN + i] > 0.5 && dist(i / 2, j / 2, MID, MID) < PLAY_R) { x += i / 2; y += j / 2; n++; } return (M[id] = n ? { x: x / n, y: y / n } : SHIP_AT);
}

CRY.azul = ['#e2ecff', '#8fb2ff', '#4a7bff', '#2447b8', '#101f63']; CRY.obsidiana = ['#ffb3ac', '#6e5566', '#3a2a3a', '#1d1522', '#0b0810'];
Object.assign(NODE_ART, {
  azul(g, r) { skirt(g, 46); rock3d(g, r, { y: -1, w: 38, h: 12, d: 32, pal: () => PAL.frost }); cluster(g, r, CRY.azul, [[-11, -4, 14, 24, -4], [11, -5, 15, 29, 5], [0, -8, 18, 41, 0], [-3, 1, 13, 17, -2], [15, 1, 8, 13, 6]]); pebbles(g, r, 38, 3, PAL.frost); },
  obsidiana(g, r) { skirt(g, 46); rock3d(g, r, { y: -2, w: 42, h: 15, d: 34, pal: () => PAL.rust }); cluster(g, r, CRY.obsidiana, [[-13, -3, 12, 23, -10], [-5, -7, 14, 38, -6], [7, -7, 15, 34, 7], [15, -2, 10, 19, 11], [1, 1, 11, 18, 1]]); for (const [x, y] of [[-8, -20], [8, -17], [2, -8]]) line(g, [[x, y], [x + 2.5, y + 8]], '#ff5a4a', 1.5); pebbles(g, r, 40, 3, PAL.dark); },
  vidro(g, r) {
    skirt(g, 42); pebbles(g, r, 38, 5, PAL.tan);
    for (const [x, y, s] of [[-9, -9, 11], [9, -8, 9.5], [0, -17, 12], [-1, -3, 8.5], [15, -1, 5], [-16, -1, 5.5]]) { const k = s * (0.9 + r() * 0.2), l = g.createRadialGradient(x - k * 0.35, y - k * 0.4, 0, x, y, k); l.addColorStop(0, '#fffbe6'); l.addColorStop(0.35, '#ffd98a'); l.addColorStop(0.75, '#d98a2e'); l.addColorStop(1, '#7a3f12'); g.fillStyle = l; g.beginPath(); g.ellipse(x, y, k, k * 0.92, 0, 0, TAU); g.fill(); ell(g, x - k * 0.34, y - k * 0.42, k * 0.24, k * 0.15, '#ffffff', -0.6); g.strokeStyle = 'rgba(255,240,200,.75)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, k * 0.8, 0.3, 1.5); g.stroke(); }
  },
});
ART.initRegions = function () {
  const ic = (id, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; fn(g); this.icon[id] = c.toDataURL(); };
  ic('forro', (g) => { poly(g, [[-22, -16], [-10, -23], [10, -23], [22, -16], [18, -2], [13, -5], [13, 23], [-13, 23], [-13, -5], [-18, -2]], hgrad(g, -20, 20, '#dfeaff', '#8fb2ff', '#3a5fd0')); for (let y = -12; y < 22; y += 8) line(g, [[-12, y], [12, y]], '#2f4fae', 2); line(g, [[0, -21], [0, 22]], '#ffffff', 2.4); });
  ic('placas', (g) => { poly(g, [[0, -26], [21, -18], [18, 8], [0, 26], [-18, 8], [-21, -18]], hgrad(g, -20, 20, '#7a6076', '#2b1e2c')); poly(g, [[0, -19], [14, -13], [12, 5], [0, 17]], '#1a121e'); line(g, [[-13, -13], [-10, 6]], '#ffb3ac', 2.6); line(g, [[0, -19], [0, 17]], '#ff5a4a', 2.2); });
  ic('malha', (g) => { poly(g, [[-13, -25], [6, -25], [6, 1], [21, 8], [21, 16], [-13, 16]], hgrad(g, -13, 21, '#ffe9b8', '#d98a2e')); g.save(); g.beginPath(); g.rect(-13, -25, 19, 41); g.clip(); for (let i = -60; i < 40; i += 7) { line(g, [[i, -28], [i + 46, 18]], '#8a4c14', 1.3); line(g, [[i + 46, -28], [i, 18]], '#8a4c14', 1.3); } g.restore(); rrect(g, -18, 16, 44, 7, 3, '#4b505f'); poly(g, [[14, -26], [6, -11], [12, -11], [9, 0], [20, -15], [14, -15]], '#9fd8ff'); });
};
