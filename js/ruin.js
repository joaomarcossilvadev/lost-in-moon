'use strict';
// Os Construtores: a câmara que se abre depois das quatro pedras do sinal estranho.
// É uma "caverna" de planta fixa (CAVES[RUIN], em js/caves.js) com três salões em fila e duas portas de luz.
// S.ruin = { a, b, met }: rodadas do altar (9 = porta aberta), contas resolvidas (1) e Construtor acordado (1).

const RUIN_SEQ = { facil: [3, 4], normal: [3, 5], dificil: [3, 5, 8] }; // tamanho de cada rodada do altar
const RUIN_NUM = [3, 5, 8], RUIN_TAPS = { facil: [1, 0, 2], normal: [2, 3, 1], dificil: [3, 4, 3] }; // luzes pedidas; toques que resolvem
const NOTE_HZ = [294, 392, 494, 587], NOTE_COL = ['#6fd8ff', '#ffc75a', '#ff8fd0', '#c6ff4a'], NOTE_T = 0.62;
const ruinOk = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && ['a', 'b', 'met'].every((k) => Number.isFinite(o[k]));
const inRuin = () => inCave() && G.S.cave === RUIN;
const ruinHid = (n) => n.cave === RUIN && !allMarks(); // a entrada só existe depois do último marco
const RX = [Math.SQRT1_2, -Math.SQRT1_2], UP = [-Math.SQRT1_2, -Math.SQRT1_2]; // direita e fundo da tela, no chão

function addRuin(nodes, seed, holes) { const rng = makeRng(seed ^ 0x51c7); nodes.push({ id: nodes.length + 1, type: 'ruina', ...roomySpot(nodes, 1.4, CAVES[RUIN].d, rng() * TAU, rng, holes), v: 0, r: 1.35, decor: 1, tall: true, cave: RUIN }); }

function makeRuin(seed) {
  const terrain = new CaveTerrain(seed, RUIN, makeRng(seed ^ 0x77e1)), R = terrain.rooms, nodes = [], put = (type, o, x, y, r, e) => nodes.push({ id: 200000 + RUIN * 1000 + nodes.length, type, x: o.x + RX[0] * x + UP[0] * y, y: o.y + RX[1] * x + UP[1] * y, v: 0, r, decor: 1, ...e });
  nodes.push({ id: 200000 + RUIN * 1000, type: 'c_saida', x: R[0].x - 1.1, y: R[0].y - 1.1, v: 0, r: 0.55, exit: 1 });
  put('b_altar', R[1], 0, -0.5, 0.5, { rk: 'altar' }); for (let i = 0; i < 4; i++) put('b_pedra', R[1], (i - 1.5) * 1.75, 1.7 + (i % 3 ? 0.45 : 0), 0.42, { rk: 'nota', i, tall: true });
  put('b_altar', R[2], 0, -0.9, 0.5, { rk: 'zera' }); for (let i = 0; i < 3; i++) put('b_pedra', R[2], (i - 1) * 2.1, 1.6 + (i === 1 ? 0.5 : 0), 0.42, { rk: 'conta', i, tall: true });
  put('b_ser', R[3], 0, 0.7, 0.95, { rk: 'ser', tall: true });
  // portas: no meio do túnel, entre dois pilares
  const doors = [1, 2].map((k) => { const a = R[k], b = R[k + 1], d = dist(a.x, a.y, b.x, b.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, m = a.r + (d - a.r - b.r) / 2; return { x: a.x + ux * m, y: a.y + uy * m, ux, uy }; });
  for (const q of doors) for (const s of [-1, 1]) nodes.push({ id: 200000 + RUIN * 1000 + nodes.length, type: 'b_pilar', x: q.x - q.uy * 1.35 * s, y: q.y + q.ux * 1.35 * s, v: 0, r: 0.3, decor: 1, tall: true });
  for (const [k, x, y] of [[3, -2.6, 1.9], [3, 2.6, 1.9], [3, -3.1, -0.6], [3, 3.1, -0.6]]) put('b_pilar', R[k], x, y, 0.3, { tall: true });
  return { seed, cave: RUIN, terrain, nodes, doors, iceCraters: [], lights: [{ x: R[0].x - 1.1, y: R[0].y - 1.1, r: 1.5, exit: 1 }] };
}

// ---------- estado da visita ----------
const ruinRounds = () => RUIN_SEQ[G.S.diff], doorOpen = (i) => (i ? G.S.ruin.b > 0 : G.S.ruin.a >= 9);
function ruinState() {
  if (G.ruin && G.ruin.w === G.W) return G.ruin; const S = G.S, rng = makeRng(S.seed ^ 0x2c1d), seq = [];
  while (seq.length < 8) { const q = (rng() * 4) | 0; if (q !== seq[seq.length - 1]) seq.push(q); }
  const R = (G.ruin = { w: G.W, seq, lit: [0, 0, 0, 0], red: 0, play: -1, wait: 0, got: 0, heard: false, n: [0, 0, 0], open: [doorOpen(0) ? 1 : 0, doorOpen(1) ? 1 : 0], wake: 0, on: S.ruin.met ? 1 : 0 }); ruinZero(R); return R;
}
// começa sempre a poucos toques da solução: cada toque acende uma luz na pedra e outra na seguinte
function ruinZero(R) { const t = RUIN_TAPS[G.S.diff]; R.n = G.S.ruin.b ? [...RUIN_NUM] : RUIN_NUM.map((v, i) => (((v - t[i] - t[(i + 2) % 3]) % 9) + 9) % 9); }
const ruinLen = () => ruinRounds()[Math.min(G.S.ruin.a, ruinRounds().length - 1)];
function ruinNote(R, i, k = 1) { R.lit[i] = 1; SFX.tone(NOTE_HZ[i], NOTE_HZ[i] * 0.995, 0.6, 0.17 * k, 'sine'); SFX.tone(NOTE_HZ[i] * 2, NOTE_HZ[i] * 1.99, 0.35, 0.05 * k, 'sine'); }

function ruinLabel(n) {
  const S = G.S, R = ruinState(); if (n.rk === 'altar') return S.ruin.a >= 9 ? 'O altar está em silêncio' : 'Ouvir o altar'; if (n.rk === 'nota') return 'Tocar na pedra';
  if (n.rk === 'conta') return S.ruin.b ? `${R.n[n.i]} luzes acesas` : `Acender uma luz (agora ${R.n[n.i]})`; if (n.rk === 'zera') return S.ruin.b ? 'As três contas estão certas' : 'Recomeçar as contas'; return S.ruin.met ? 'Ouvir o Construtor de novo' : 'Tocar no Construtor';
}
function touchRuin(n) {
  const S = G.S, R = ruinState(); if (R.wake) return;
  if (n.rk === 'altar') { if (S.ruin.a >= 9) return SFX.play('no'); if (R.play < 0) { R.play = 0; R.got = 0; R.wait = 0; } return; }
  if (n.rk === 'nota') {
    if (R.play >= 0 || R.wait > 0) return; ruinNote(R, n.i); if (S.ruin.a >= 9) return; if (!R.heard) { UI.toast('Ouça o altar primeiro: ele mostra a ordem.'); return; }
    if (R.seq[R.got] !== n.i) { R.got = 0; R.red = 1; R.wait = 1.1; SFX.play('no'); return; }
    if (++R.got < ruinLen()) return; R.got = 0; S.ruin.a++; SFX.play('mark'); flash(n.x, n.y, 200, 0.7, LIME);
    if (S.ruin.a >= ruinRounds().length) { S.ruin.a = 9; UI.toast('A primeira porta se abriu.'); G.cam.shake = 4; } else { R.wait = 1.5; UI.toast('Certo. A próxima ordem é mais longa.'); } return;
  }
  if (n.rk === 'zera') { if (S.ruin.b) return SFX.play('no'); ruinZero(R); SFX.play('use'); return; }
  if (n.rk === 'conta') {
    if (S.ruin.b) return SFX.play('no'); for (const i of [n.i, (n.i + 1) % 3]) R.n[i] = (R.n[i] + 1) % 9; SFX.tone(NOTE_HZ[n.i], NOTE_HZ[n.i] * 0.995, 0.4, 0.15, 'sine');
    if (R.n.every((v, i) => v === RUIN_NUM[i])) { S.ruin.b = 1; SFX.play('mark'); UI.toast('A segunda porta se abriu.'); flash(n.x, n.y, 220, 0.8, LIME); G.cam.shake = 4; } return;
  }
  if (S.ruin.met) { SFX.play('get'); G.log = { first: false }; UI.open('ruin'); return; }
  R.wake = 0.001; SFX.play('mark'); G.cam.shake = 5; flash(n.x, n.y, 260, 1.2, LIME);
}
function stepRuin(dt) {
  if (!inRuin()) { G.ruin = null; return; } const S = G.S, p = S.p, R = ruinState();
  p.o2 = Math.min(maxO2(), p.o2 + 5 * dt); // a câmara ainda tem ar: dá para pensar com calma
  for (let i = 0; i < 4; i++) R.lit[i] = Math.max(0, R.lit[i] - dt * 1.9); R.red = Math.max(0, R.red - dt * 1.2); for (const i of [0, 1]) R.open[i] = Math.min(1, R.open[i] + (doorOpen(i) ? dt * 0.8 : 0));
  if (R.wait > 0 && (R.wait -= dt) <= 0) R.play = 0; // depois de um erro ou de um acerto, o altar toca sozinho
  if (R.play >= 0) { const k = Math.floor(R.play / NOTE_T); R.play += dt; const j = Math.floor(R.play / NOTE_T); if (R.play === dt || j !== k) { if (j < ruinLen()) ruinNote(R, R.seq[j], 0.85); else { R.play = -1; R.heard = true; } } }
  for (const [i, d] of G.W.doors.entries()) if (!doorOpen(i)) { const a = (p.x - d.x) * d.ux + (p.y - d.y) * d.uy, l = Math.abs(-(p.x - d.x) * d.uy + (p.y - d.y) * d.ux); if (l < 2.4 && a > -0.4 && a < 1.6) { p.x -= d.ux * (a + 0.4); p.y -= d.uy * (a + 0.4); if (!S.tips.door) { S.tips.door = 1; UI.toast('Uma porta de luz. As pedras deste salão devem abri-la.'); } } }
  if (R.wake) {
    R.wake += dt; R.on = smooth(0.3, 2.6, R.wake); G.cam.shake = Math.max(G.cam.shake, 2 * (1 - R.wake / 3.4)); if (R.wake < 3.4) return;
    R.wake = 0; S.ruin.met = 1; S.up.manto = 1; SFX.play('site'); G.log = { first: true }; UI.open('ruin');
  }
}

// ---------- textos ----------
const RUIN_LOG = [
  'Não há voz. As palavras chegam já entendidas, como se fossem uma lembrança sua.',
  '"Espalhamos pedras por muitos mundos. Cada uma guarda os chamados de quem está só. Três, cinco, oito: é assim que uma pedra pergunta se há alguém."',
  '"A primeira ficou no seu mundo, no fundo do mar, antes de existir quem a escutasse. Um dia ela parou de responder. As outras chamam por ela desde então. Esta câmara esperou, e eu dormi."',
  '"Você respondeu. O manto respira junto com você. A pedra viva quer voltar para casa. Leve-a, se quiser."',
];
function ruinPanel() {
  const chip = (k, n) => `<span class="chip"><img src="${ART.icon[k]}" alt="">${n}</span>`;
  return `<section class="panel small log" role="dialog" aria-label="O Construtor"><h2>O Construtor</h2><div class="diary sig">${RUIN_LOG.map((t) => `<p>${t}</p>`).join('')}</div>${G.log && G.log.first ? `<div class="chips got">${chip('manto', 'Manto dos Construtores')}${chip('pedraviva', 'Pedra viva')}</div><p>O manto gasta 30% menos ar e energia e abafa seus passos nas cavernas. A pedra viva espera na nave: a escolha de levá-la aparece na hora de decolar.</p>` : ''}<button class="go" data-act="close" data-focus>Fechar</button></section>`;
}
function ruinGoal() {
  const r = G.S.ruin, L = ruinRounds(), t = r.a < 9 ? ['O altar das vozes', `Ouça o altar e repita a ordem nas quatro pedras. Rodada ${Math.min(r.a + 1, L.length)} de ${L.length}.`] : !r.b ? ['As três contas', 'Deixe 3, 5 e 8 luzes, da esquerda para a direita. Cada toque acende uma luz na pedra e outra na seguinte. Depois da última vem a primeira, e a nona luz apaga todas.'] : !r.met ? ['Alguém dorme aqui', 'Vá até o último salão e toque na figura de pedra.'] : ['O Construtor acordou', 'Leve a pedra viva na nave, se quiser. Para sair, siga a seta branca no radar.'];
  return `<small>${CAVES[RUIN].n}</small><b>${t[0]}</b><p>${t[1]}</p>`;
}
const ruinDoor = () => G.SW.nodes.find((n) => n.cave === RUIN);
function ruinSub() { if (!allMarks() || G.S.ruin.met) return ''; const n = ruinDoor(), p = G.S.p; return `<p class="sub sig" title="As pedras abriram uma passagem. Siga o hexágono verde no radar.">${ico('hex')}<span>Passagem a ${Math.round(dist(n.x, n.y, p.x, p.y) * 0.3) * 10} m</span></p>`; }

// ---------- arte ----------
const hexPts = (x, y, r, k = 0.5) => [0, 1, 2, 3, 4, 5].map((i) => [x + Math.cos(i * TAU / 6) * r, y + Math.sin(i * TAU / 6) * r * k]);
ART.initRuin = function () {
  // prisma de seis lados de obsidiana, base em (0,0)
  const prism = (g, x, y, r, h, top = 0.86) => {
    const V = [15, 75, 135, 195, 255, 315].map((a) => a * Math.PI / 180), at = (i, k) => { const a = V[(i + 6) % 6], q = lerp(r, r * top, k); return [Math.cos(a) * q, Math.sin(a) * q, k * h]; }, P = (i, k) => { const q = iso(...at(i, k)); return [x + q[0], y + q[1]]; };
    for (const [i, n] of [[1, 105], [5, -15], [0, 45]]) { const a = n * Math.PI / 180; poly(g, [P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1)], auTone(OBSIDIAN, Math.cos(a), Math.sin(a), 0.1)); }
    poly(g, V.map((_, i) => P(i, 1)), ramp3(OBSIDIAN, 0.8)); line(g, [P(1, 0), P(1, 1), P(0, 1), P(0, 0)], 'rgba(160,180,225,.45)', 1); line(g, [P(2, 1), P(1, 1), P(0, 1), P(5, 1)], 'rgba(215,228,255,.7)', 1);
  };
  const S = (w, h, ax, ay, fn) => [makeSprite(w, h, ax, ay, fn)];
  this.node.b_altar = S(90, 70, 45, 48, (g) => { prism(g, 0, 0, 17, 7, 1); prism(g, 0, -7, 11, 13, 1.15); });
  this.node.b_pedra = S(80, 130, 40, 108, (g) => { prism(g, 0, 2, 16, 5, 1); prism(g, 0, -3, 12, 72, 0.8); });
  this.node.b_pilar = S(70, 170, 35, 150, (g) => { prism(g, 0, 2, 13, 6, 1); prism(g, 0, -4, 9, 118, 0.7); });
  this.node.b_ser = S(170, 90, 85, 55, (g) => { prism(g, 0, 6, 44, 8, 1); prism(g, 0, -2, 34, 7, 0.95); });
  this.node.ruina = S(210, 150, 105, 90, (g) => {
    const r = makeRng(61); skirt(g, 132, 0); for (const [x, y, h] of [[-46, -18, 40], [0, -30, 56], [46, -18, 44]]) prism(g, x, y, 11, h, 0.75);
    poly(g, hexPts(0, 0, 58), '#3b3f4d'); poly(g, hexPts(0, 1, 53), '#10131c'); g.save(); g.beginPath(); for (const [x, y] of hexPts(0, 1, 53)) g.lineTo(x, y); g.closePath(); g.clip();
    const l = g.createLinearGradient(0, -26, 0, 28); l.addColorStop(0, '#5f7a2c'); l.addColorStop(0.45, '#24331c'); l.addColorStop(1, '#070a0a'); g.fillStyle = l; g.fillRect(-60, -30, 120, 62); for (let k = 0; k < 5; k++) poly(g, hexPts(0, 6 + k * 5, 46 - k * 8), null, `rgba(198,255,74,${0.5 - k * 0.08})`, 1.6); g.restore();
    for (const [x, y, h] of [[-54, 16, 18], [54, 16, 22]]) prism(g, x, y, 9, h, 0.8); pebbles(g, r, 122, 7, PAL.rock);
  });
  const ic = (id, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; fn(g); this.icon[id] = c.toDataURL(); };
  ic('manto', (g) => { poly(g, [[-9, -24], [9, -24], [24, 20], [10, 27], [0, 20], [-10, 27], [-24, 20]], hgrad(g, -24, 24, '#5b6785', '#10131d'), '#aebbdd', 1.6); poly(g, [[-9, -24], [9, -24], [4, -12], [-4, -12]], '#c6ff4a'); for (const [x, y] of [[-5, -3], [0, -3], [5, -3], [-8, 6], [-4, 6], [0, 6], [4, 6], [8, 6]]) ell(g, x, y, 1.7, 1.7, '#c6ff4a'); });
  ic('pedraviva', (g) => { poly(g, [[-13, -12], [0, -26], [13, -12], [16, 14], [0, 25], [-16, 14]], hgrad(g, -16, 16, '#5b6785', '#0b0e17'), '#aebbdd', 1.6); line(g, [[0, -26], [0, 25]], 'rgba(190,208,245,.35)', 1.4); ell(g, 0, 0, 7, 7, 'rgba(198,255,74,.35)'); ell(g, 0, 0, 3.8, 3.8, '#c6ff4a'); });
};
// a figura de pedra: k = 0 dormindo, 1 acordada
function drawBuilder(ctx, x, y, k, t) {
  const fl = k * (13 + Math.sin(t * 1.4) * 2.5), bow = (1 - k) * 9, C = ['#0b0e17', '#171c2a', '#2a3247', '#4a5673', '#93a2c8'], P = (pts, c) => poly(ctx, pts, C[c], 'rgba(174,187,221,.35)', 0.8);
  ctx.save(); ctx.translate(x, y - 14 - fl); ell(ctx, 0, fl + 2, 34 - k * 6, 10 - k * 2, 'rgba(4,6,12,.55)');
  ctx.strokeStyle = `rgba(${lerp(74, 198, k) | 0},${lerp(86, 255, k) | 0},${lerp(115, 74, k) | 0},.9)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -104 + bow, 25, 0, TAU); ctx.stroke(); // aro atrás da cabeça
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.25 * k; ell(ctx, Math.cos(a) * 25, -104 + bow + Math.sin(a) * 25, 2.6, 2.6, k > 0.5 ? '#efffd0' : '#4a5673'); }
  P([[-34, 0], [-8, -8], [0, 4], [-12, 9]], 1); P([[34, 0], [8, -8], [0, 4], [12, 9]], 0); // pernas dobradas
  P([[-20, -66], [0, -80], [0, 2], [-15, -4]], 3); P([[20, -66], [0, -80], [0, 2], [15, -4]], 1); P([[-20, -66], [0, -80], [0, -44]], 4); P([[20, -66], [0, -80], [0, -44]], 2); // tronco
  for (const s of [-1, 1]) { const u = k * 9; P([[s * 19, -72], [s * 34, -64 - u * 0.4], [s * 25, -48]], s < 0 ? 3 : 1); P([[s * 29, -58 - u * 0.4], [s * 35, -34 - u], [s * 24, -8 - u * 1.6], [s * 22, -34 - u]], s < 0 ? 2 : 1); P([[s * 24, -9 - u * 1.6], [s * 30, -4 - u * 1.8], [s * 14, 1 - u * 1.8], [s * 18, -7 - u * 1.6]], s < 0 ? 4 : 2); }
  ctx.save(); ctx.translate(0, bow); P([[-6, -84], [6, -84], [4, -76], [-4, -76]], 1); P([[-13, -108], [0, -128], [0, -82], [-9, -88]], 3); P([[13, -108], [0, -128], [0, -82], [9, -88]], 1); P([[-13, -108], [0, -128], [0, -110]], 4); line(ctx, [[0, -112], [0, -94]], k > 0.05 ? `rgba(239,255,208,${k})` : 'rgba(60,70,95,.8)', 2.6); ctx.restore();
  const D = []; for (const [n, yy] of [[3, -62], [5, -53], [8, -44]]) for (let i = 0; i < n; i++) D.push([(i - (n - 1) / 2) * 3.7, yy]); D.forEach(([a, b], i) => ell(ctx, a, b, 1.3, 1.3, k * 17 > i ? '#efffd0' : 'rgba(10,12,20,.8)')); ctx.restore();
}
function ruinGround(ctx, at) {
  if (!inRuin()) return; const R = ruinState(), T = G.W.terrain.rooms; ctx.lineJoin = 'round'; // desenhos gravados no chão
  T.forEach((r, i) => {
    const [x, y] = at(r), on = i === 0 || (i === 1 ? G.S.ruin.a >= 9 : i === 2 ? G.S.ruin.b : R.on > 0.5), c = on ? 'rgba(198,255,74,.34)' : 'rgba(150,170,215,.2)', q = r.r * 45; if (!i) return;
    for (const k of [0.86, 0.8, 0.44]) poly(ctx, hexPts(x, y, q * k), null, c, k === 0.86 ? 3 : 1.4); for (let j = 0; j < 6; j++) { const a = j * TAU / 6; line(ctx, [[x + Math.cos(a) * q * 0.44, y + Math.sin(a) * q * 0.22], [x + Math.cos(a) * q * 0.8, y + Math.sin(a) * q * 0.4]], c, 1.4); }
  });
  for (const [i, d] of G.W.doors.entries()) { const a = at(T[i + 1]), b = at(T[i + 2]); ctx.setLineDash([12, 9]); line(ctx, [a, b].map(([x, y], j) => { const o = j ? a : b, l = Math.hypot(o[0] - x, o[1] - y), k = T[i + 1 + j].r * 45 * 0.7 / l; return [lerp(x, o[0], k), lerp(y, o[1], k)]; }), doorOpen(i) ? 'rgba(198,255,74,.4)' : 'rgba(150,170,215,.2)', 2); ctx.setLineDash([]); }
}
// por cima do objeto: a figura no pedestal e o disco escuro que dá contraste às luzes das contas
function ruinTop(ctx, o, x, y, t) { if (o.rk === 'ser') drawBuilder(ctx, x, y, ruinState().on, t); else if (o.rk === 'conta') { ell(ctx, x, y - 104, 31, 31, 'rgba(6,9,18,.86)'); ctx.strokeStyle = 'rgba(110,130,180,.5)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y - 104, 31, 0, TAU); ctx.stroke(); } }
function ruinGlow(ctx, at, seen, t, night) {
  const S = G.S, p = S.p; if (S.up.manto && G.mode === 'play' && !G.cut) { const [x, y] = at(p); FX.glow(ctx, x, y - 24 - p.z * 30, 40, LIME, 0.1 + 0.08 * night); }
  if (!inCave() && allMarks()) { const n = ruinDoor(), [x, y] = at(n); if (seen([x, y], 260)) { FX.glow(ctx, x, y, 95, LIME, 0.3 + 0.08 * Math.sin(t * 1.6), 0.55); if (!S.ruin.met) for (const q of [0, 0.5]) { const r = (t * 0.25 + q) % 1; poly(ctx, hexPts(x, y, 62 + r * 80), null, `rgba(198,255,74,${(1 - r) * 0.6})`, 2.6 * (1 - r) + 0.4); } } }
  if (!inRuin()) return; const R = ruinState();
  for (const n of G.W.nodes) {
    if (!n.rk) continue; const [x, y] = at(n); if (!seen([x, y], 200)) continue;
    if (n.rk === 'altar') { const on = R.play >= 0, L = ruinLen(); FX.glow(ctx, x, y - 24, on ? 70 : 44, R.red > 0 ? '#ff5a3a' : LIME, S.ruin.a >= 9 ? 0.18 : on ? 0.55 : 0.32 + 0.15 * Math.sin(t * 2.4)); if (S.ruin.a < 9) for (let i = 0; i < L; i++) ell(ctx, x + (i - (L - 1) / 2) * 9, y - 48, 2.8, 2.8, i < R.got ? '#efffd0' : 'rgba(198,255,74,.28)'); }
    else if (n.rk === 'nota') { const k = R.lit[n.i], c = R.red > 0 ? '#ff5a3a' : NOTE_COL[n.i]; FX.glow(ctx, x, y - 52, 34 + 40 * k, c, 0.3 + 0.7 * Math.max(k, R.red)); for (let i = 0; i <= n.i; i++) ell(ctx, x, y - 34 - i * 11, 3 + k * 1.4, 3 + k * 1.4, c); if (k > 0) FX.glow(ctx, x, y, 80, c, 0.45 * k, 0.5); }
    else if (n.rk === 'conta') { const v = R.n[n.i], q = RUIN_NUM[n.i], ok = v === q; FX.glow(ctx, x, y - 96, 46, ok ? LIME : '#8fb6ff', ok ? 0.45 : 0.1); for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * TAU / 8, X = x + Math.cos(a) * 21, Y = y - 104 + Math.sin(a) * 21; if (i < q) { ctx.strokeStyle = 'rgba(255,214,120,.95)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(X, Y, 5.6, 0, TAU); ctx.stroke(); } ell(ctx, X, Y, 3.8, 3.8, i < v ? (i < q ? '#d8ff80' : '#ff6a4a') : 'rgba(140,160,205,.14)'); } }
    else if (n.rk === 'zera') FX.glow(ctx, x, y - 24, 36, '#8fb6ff', S.ruin.b ? 0.12 : 0.4);
    else { const k = R.on, f = R.wake ? Math.sin(Math.min(1, R.wake / 3.4) * Math.PI) : 0; FX.glow(ctx, x, y - 70, 110, LIME, 0.12 + 0.3 * k + 0.4 * f); FX.glow(ctx, x, y - 118 - k * 13, 40, '#efffd0', 0.45 * k + 0.4 * f); for (let i = 0; i < 14 && k > 0.02; i++) { const q = (t * 0.22 + i * 0.137) % 1; ctx.globalAlpha = Math.sin(q * Math.PI) * 0.8 * k; ell(ctx, x + Math.sin(i * 2.4 + q * 4) * (30 + (i % 4) * 9), y - q * 170, 1.6, 1.6, '#efffd0'); } ctx.globalAlpha = 1; }
  }
  for (const [i, d] of G.W.doors.entries()) { // cortina de luz entre os pilares
    const k = 1 - R.open[i]; if (k <= 0.01) continue; const a = at({ x: d.x - d.uy * 1.2, y: d.y + d.ux * 1.2 }), b = at({ x: d.x + d.uy * 1.2, y: d.y - d.ux * 1.2 }), H = 112 * k; if (!seen(a, 200)) continue; const g = ctx.createLinearGradient(0, Math.min(a[1], b[1]) - H, 0, Math.max(a[1], b[1])); g.addColorStop(0, 'rgba(120,170,255,.06)'); g.addColorStop(0.5, `rgba(130,180,255,${0.26 * k})`); g.addColorStop(1, `rgba(190,215,255,${0.55 * k})`);
    poly(ctx, [a, b, [b[0], b[1] - H], [a[0], a[1] - H]], g); for (let j = 0; j < 9; j++) { const q = (j + 0.5) / 9, x = lerp(a[0], b[0], q), y = lerp(a[1], b[1], q); line(ctx, [[x, y], [x, y - H * (0.6 + 0.4 * Math.sin(t * 1.7 + j * 1.9))]], `rgba(205,225,255,${0.4 * k})`, 1.4); } FX.glow(ctx, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 90, '#8fb6ff', 0.4 * k, 0.6);
  }
}
function ruinHoles(hole, at) {
  if (!inCave() && allMarks()) { const q = at(ruinDoor()); hole(q[0], q[1] - 20, 190, 0.6); } if (!inRuin()) return; const R = ruinState();
  for (const [i, r] of G.W.terrain.rooms.entries()) if (i) { const q = at(r); hole(q[0], q[1] - 20, r.r * 78, 0.62, 0.62); }
  for (const n of G.W.nodes) if (n.rk) { const q = at(n); hole(q[0], q[1] - 50, n.rk === 'ser' ? 200 + 90 * R.on : 110, 0.55 + (n.rk === 'nota' ? 0.4 * R.lit[n.i] : 0), 0.9); } for (const d of G.W.doors) { const q = at(d); hole(q[0], q[1] - 30, 150, 0.5); }
}
function ruinRadar(g, pos, edge) {
  const S = G.S, hexa = (x, y, r, c) => poly(g, hexPts(x, y, r, 1), c, '#0b0d14', 1);
  if (inRuin()) { const n = G.W.nodes.find((q) => q.rk === (S.ruin.a < 9 ? 'altar' : !S.ruin.b ? 'zera' : 'ser')); edge(n, (x, y) => hexa(x, y, 4.6, LIME)); for (const [i, d] of G.W.doors.entries()) if (!doorOpen(i)) { const [x, y] = pos(d); ell(g, x, y, 2.6, 2.6, '#8fb6ff'); } return; }
  if (inCave() || !allMarks()) return; const n = ruinDoor(); if (S.ruin.met) { if (dist(n.x, n.y, S.p.x, S.p.y) < 29) { const [x, y] = pos(n); hexa(x, y, 4, '#6d8a34'); } return; }
  edge(n, (x, y) => { const k = (G.t * 0.7) % 1; poly(g, hexPts(x, y, 4 + k * 8, 1), null, `rgba(198,255,74,${1 - k})`, 1.6); hexa(x, y, 5, LIME); });
}
// final da pedra viva: ela pulsa ao lado da nave, e o mar responde
function stoneLights(ctx, t, k, u, ex, ey, E, w, h) {
  if (G.ending !== 'pedra') return; const p = smooth(0, 11, k), x0 = lerp(w * 0.3, ex - E * 0.08, p), y0 = lerp(h * 0.8, ey + E * 0.06, p), x1 = ex + E * 0.1, y1 = ey + E * 0.2; ctx.save(); ctx.globalCompositeOperation = 'lighter';
  FX.glow(ctx, x0, y0, lerp(60, 16, p) * u, LIME, 0.6 + 0.3 * Math.sin(t * 5)); const c = (k - 2) % 6; if (k > 2) for (let i = 0; i < 16; i++) { const q = (c - beatAt(i) * 0.55) / 1.7; if (q > 0 && q < 1) FX.glow(ctx, lerp(x0, x1, q), lerp(y0, y1, q) - Math.sin(q * Math.PI) * h * 0.03, 11 * u, LIME, 0.85 * Math.sin(q * Math.PI)); }
  if (k > 5) for (const o of [0, 0.33, 0.66]) { const r = (k * 0.3 + o) % 1; ctx.strokeStyle = `rgba(150,255,190,${(1 - r) * 0.7 * smooth(5, 6.5, k)})`; ctx.lineWidth = 2.4 * u; ctx.beginPath(); ctx.ellipse(x1, y1, E * 0.12 * r, E * 0.08 * r, -0.3, 0, TAU); ctx.stroke(); } if (k > 5) FX.glow(ctx, x1, y1, 46 * u, '#9affbe', (0.45 + 0.35 * Math.sin(k * 4)) * smooth(5, 6.5, k)); ctx.restore();
}
