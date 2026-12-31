'use strict';
// Meteoros no mapa todo, estragos na nave e nas construções, e o conserto com a chave inglesa.
// O estrago vai de 0 a 100 e fica na partida: s.dmg em cada construção e S.hull na nave.
// Com 100 a construção para de funcionar, mas nunca some. A nave só recarrega mais devagar e não decola danificada.

const HIT = {
  dmg: 30, hull: 0.6,     // estrago de cada meteoro; o casco consertado aguenta melhor
  slow: 0.7,              // quanto a recarga da nave perde com 100 de estrago
  near: 0.6, far: 3,      // a cada queda: chance de uma perto do jogador e quantas no resto do mapa
  view: 30,               // além desta distância a queda não faz som nem poeira
  secs: [1.4, 3], per: 50, // tempo do conserto (mínimo e o que soma com 100 de estrago); estrago que uma sucata conserta
};
Object.assign(MAKE_SECS, { chave: 8 });
RECIPES.splice(RECIPES.findIndex((r) => r.id === 'fogo') + 1, 0, { id: 'chave', kind: 'tool', n: 'Chave inglesa', cost: { ferro: 2, sucata: 2 }, d: 'Conserta a nave e as construções atingidas por meteoros. Chegue perto e segure R' });

// ---------- estrago ----------
const dmgOf = (o) => (o === SHIP_AT ? G.S.hull : o.dmg) || 0;
const setDmg = (o, v) => { if (o === SHIP_AT) G.S.hull = v; else if (v > 0) o.dmg = v; else delete o.dmg; G.net = null; };
const intact = (s) => !(s.dmg >= 100);
const hitName = (o) => (o === SHIP_AT ? 'Nave' : STRUCTS[o.id].n);
const hullMul = () => 1 - HIT.slow * dmgOf(SHIP_AT) / 100;
const upTop = (o) => o.x < MID + 200;
const hurtOnes = () => [SHIP_AT, ...G.S.structs].filter((o) => dmgOf(o) > 0);

function meteorHit(o) {
  const S = G.S; if (o !== SHIP_AT && !S.structs.includes(o)) return; const was = dmgOf(o), now = Math.min(100, was + HIT.dmg * diff().dmg * (o === SHIP_AT && S.sys.casco ? HIT.hull : 1)); setDmg(o, now);
  if (o !== SHIP_AT && now >= 100 && was < 100) { SFX.play('off'); UI.toast(`${hitName(o)}: parou de funcionar. Conserte com a chave inglesa.`); }
  else if (was < 100) UI.toast(`Um meteoro atingiu: ${hitName(o).toLowerCase()}.`);
}

// ---------- chuva ----------
// o abrigo inteiro protege o que está em volta, mas ele mesmo pode ser atingido
const skyTargets = () => [SHIP_AT, SHIP_AT, ...G.S.structs.filter((s) => upTop(s) && (s.id === 'abrigo' || !shielded(s.x, s.y)))];
function drop(e, x, y, r, hit) {
  if (dist(x, y, MID, MID) > PLAY_R + 3) return; const free = e.hits < e.max;
  if (!hit) { if (shielded(x, y)) return; hit = G.S.structs.find((s) => upTop(s) && dist(x, y, s.x, s.y) < STRUCTS[s.id].r + 0.45); if (hit && !free) return; } else if (!free) return;
  if (hit) e.hits++; G.meteors.push({ x, y, t: 1.7, r, hit });
}
// chamada a cada queda da chuva. aim = as pancadas certas desta chuva, sorteadas no começo dela
function skyfall(e, cave) {
  const S = G.S, p = S.p, big = () => 1 + Math.random() * 0.5;
  if (!e.aim) { const n = 1 + (Math.random() < 0.5) + (heat() > 0.5); e.hits = 0; e.max = 3 + Math.floor(S.structs.length / 5); e.aim = Array.from({ length: n }, () => 1 + Math.random() * (e.end - 3)).sort((a, b) => a - b); }
  while (e.aim.length && e.t >= e.aim[0]) {
    e.aim.shift(); const L = skyTargets(), o = L[(Math.random() * L.length) | 0];
    if (cave) { if (e.hits++ < e.max) { meteorHit(o); SFX.play('boom', 0.3); } } else drop(e, o.x + (Math.random() - 0.5) * 0.5, o.y + (Math.random() - 0.5) * 0.5, big(), o);
  }
  if (cave) return;
  if (Math.random() < HIT.near) { const a = Math.random() * TAU, d = Math.random() * 8.5; drop(e, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, big()); }
  for (let i = 0; i < HIT.far; i++) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * PLAY_R; drop(e, MID + Math.cos(a) * d, MID + Math.sin(a) * d, big()); }
}

// ---------- conserto ----------
// o estrago ao alcance das mãos, ou null
function mendAt() {
  const S = G.S, p = S.p; if (S.fault || S.riding || G.cut || G.place || boarding()) return null; let best = null, bd = 1.3;
  for (const o of S.structs) if (o.dmg > 0) { const d = dist(o.x, o.y, p.x, p.y) - STRUCTS[o.id].r; if (d < bd) { bd = d; best = o; } }
  return best || (S.hull > 0 && inShip() ? SHIP_AT : null);
}
const mendCost = (o) => Math.ceil(dmgOf(o) / HIT.per);
const mendLabel = (o) => (!G.S.up.chave ? `${hitName(o)}: falta a chave inglesa` : have('sucata') < mendCost(o) ? `${hitName(o)}: falta sucata (${mendCost(o)})` : `Consertar: ${hitName(o).toLowerCase()} (${mendCost(o)} sucata${mendCost(o) > 1 ? 's' : ''})`);
// apertar R explica o que falta; segurar conserta
function mendHint(o) {
  if (!G.S.up.chave) { SFX.play('no'); UI.toast('Faça a chave inglesa em Fabricar. Sai em qualquer lugar.'); } else if (have('sucata') < mendCost(o)) { SFX.play('no'); UI.toast(`Este conserto pede ${mendCost(o)} sucata${mendCost(o) > 1 ? 's' : ''}.`); }
}
function stepMend(dt) {
  const S = G.S, p = S.p, o = mendAt(), m = G.mend; smokeHurt(dt);
  if (!o || !S.up.chave || !G.keys.has('KeyR') || wantsMove() || G.drilling || p.z > 0 || have('sucata') < mendCost(o)) { G.mend = null; return; }
  const q = G.mend = m && m.o === o ? m : { o, k: 0, s: 0 }, x = o.x - p.x, y = o.y - p.y; turnTo(p, x - y || 0.1, x + y, 1 - Math.exp(-dt * 14)); q.k += dt / (HIT.secs[0] + HIT.secs[1] * dmgOf(o) / 100);
  if ((q.s -= dt) <= 0) { q.s = 0.38; SFX.play('rung'); burst(lerp(p.x, o.x, 0.55), lerp(p.y, o.y, 0.55), 5, { cols: SPARK, kind: 'spark', h: 0.8, spd: 1.8, up: 1.4, r: 1.3, life: 0.4 }); }
  if (q.k < 1) return;
  pay({ sucata: mendCost(o) }); setDmg(o, 0); G.mend = null; S.stats.mend = (S.stats.mend || 0) + 1; SFX.play('fix'); UI.toast(`${hitName(o)}: conserto feito.`); flash(o.x, o.y, 90, 0.5, '#74f29a');
}

// ---------- desenho ----------
function smokeHurt(dt) {
  if (inCave()) return; const p = G.S.p;
  for (const o of hurtOnes()) {
    const d = dmgOf(o), ship = o === SHIP_AT, R = ship ? 0.9 : STRUCTS[o.id].r * 0.5; if (!upTop(o) || dist(o.x, o.y, p.x, p.y) > 22) continue;
    if (Math.random() < dt * (1.5 + d * 0.05)) burst(o.x + (Math.random() - 0.5) * R, o.y + (Math.random() - 0.5) * R, 1, { cols: ['#4a4a54', '#33333c', '#6b6a70'], kind: 'puff', h: ship ? 2.4 : 0.7, spd: 0.25, up: 1.3, r: 2.6 + d * 0.02, life: 1.8 });
    if (d >= 60 && Math.random() < dt * 1.6) burst(o.x, o.y, 6, { cols: SPARK, kind: 'spark', h: ship ? 2 : 0.8, spd: 1.7, up: 1.4, r: 1.3, life: 0.45 });
  }
}
// queimado e rachaduras por cima da construção já desenhada
function paintHurt(g, o) {
  const d = (o.dmg || 0) / 100; if (!d) return; const rng = makeRng(((o.x * 71 + o.y * 131) | 0) + 7); g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(14,10,12,${0.1 + d * 0.34})`; g.fillRect(-80, -98, 160, 136);
  for (let i = 0; i < 2 + d * 5; i++) { const x = (rng() - 0.5) * 54, y = -8 - rng() * 34; ell(g, x, y, 5 + rng() * 6, 3.5 + rng() * 4, 'rgba(16,11,12,.62)'); line(g, [[x, y], [x + (rng() - 0.5) * 18, y + 5 + rng() * 6], [x + (rng() - 0.5) * 26, y + 12 + rng() * 9]], '#120d10', 1.6); }
  g.restore();
}
// barra do que sobrou, embaixo do que foi atingido
function hurtBars(ctx, ox, oy, Z, at) {
  if (inCave()) return; const p = G.S.p, near = mendAt(); // o que está ao alcance já aparece na etiqueta do R
  for (const o of hurtOnes()) {
    if (o === near || !upTop(o) || dist(o.x, o.y, p.x, p.y) > 13) continue; const ship = o === SHIP_AT, q = at(o), x = q[0] * Z + ox, y = q[1] * Z + oy + (ship ? 1.5 : STRUCTS[o.id].r) * 24 * Z + 12, d = dmgOf(o), W = 54, out = d >= 100;
    ctx.fillStyle = 'rgba(9,11,17,.86)'; ctx.beginPath(); ctx.roundRect(x - W / 2 - 22, y - 9, W + 30, 18, 4); ctx.fill(); ctx.drawImage(hurtIcon(), x - W / 2 - 20, y - 9, 18, 18);
    ctx.fillStyle = '#2b3140'; ctx.fillRect(x - W / 2, y - 2.5, W, 5); ctx.fillStyle = out ? '#ff4a3a' : d > 55 ? '#ff9a3a' : '#f2c14e'; ctx.fillRect(x - W / 2, y - 2.5, out ? W : W * (1 - d / 100), 5);
  }
}
const hurtImg = {};
const hurtIcon = () => (hurtImg.c = hurtImg.c || Object.assign(new Image(), { src: ART.icon.chave }));
// no radar: os meteoros caindo
function skyRadar(g, pos) { for (const m of G.meteors) if (!m.rock) { const q = pos(m), k = 1 - m.t / 1.7; g.strokeStyle = `rgba(255,110,60,${0.35 + 0.65 * k})`; g.lineWidth = 1.4; g.beginPath(); g.arc(q[0], q[1], 1.5 + 3 * (1 - k), 0, TAU); g.stroke(); } }
// a chave nas mãos do astronauta: p0 = mão, a = giro
function drawWrench(g, x, y, a) {
  g.save(); g.translate(x, y); g.rotate(a); line(g, [[-2, 0], [13, 0]], '#23262f', 6.4); line(g, [[-2, 0], [13, 0]], '#c5cad4', 4.4); line(g, [[-2, -0.8], [6, -0.8]], '#ff7a2f', 2.6);
  g.lineCap = 'butt'; for (const [w, c] of [[6.4, '#23262f'], [4, '#e4e6ea']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(17, 0, 5, 0.75, TAU - 0.75); g.stroke(); } g.restore();
}
function wrenchIcon(g) { g.save(); g.translate(-13, 14); g.scale(1.9, 1.9); drawWrench(g, 0, 0, -0.85); g.restore(); }
