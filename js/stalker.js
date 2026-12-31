'use strict';
// Espreitadores: aliens que saem do chão só à noite, na superfície, e somem ao amanhecer.
// Eles chegam pelas costas. A lanterna do capacete os segura: no facho eles param, e depois de um instante fogem.
// Não entram em lugares iluminados (litSpot, em mystery.js). A pistola a laser (js/combat.js) os derrota. G.night = { S, list } não vai para a partida salva.

const STALK = { ring: [5.6, 7.4], creep: 3.25, wind: 0.6, leap: 0.34, leapV: 8, hit: 0.75, dmg: 15, near: 1.9, beam: 6, hold: 1.1, away: [12, 20], far: 17, wait: [3.5, 7] };
// 1 na primeira noite, mais com o avanço da partida; o Difícil tem um a mais e o Fácil nunca passa de um
const stalkers = () => { const n = 1 + Math.floor(Math.min(1, heat()) * 2.2); return G.S.diff === 'facil' ? 1 : n + (G.S.diff === 'dificil' ? 1 : 0); };
// só à noite, fora das cavernas; antes do suporte de vida, no tutorial e no abastecimento, eles não aparecem
const stalkNight = () => nightAt(G.S.time) > 0.6 && !inCave() && !!G.S.sys.vida && !tutOn() && !ign();
const lampLit = () => { const S = G.S; return S.p.en > 0 && S.fault !== 'curto' && !G.cut && nightAt(S.time) > 0.05; };
// o facho aponta para onde o astronauta olha, no sentido da tela
function inBeam(c) {
  if (!lampLit()) return false; const S = G.S, p = S.p, dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy), sx = dx - dy, sy = dx + dy, l = Math.hypot(sx, sy) || 1;
  return d < STALK.beam * (S.riding ? 1.6 : S.up.farol ? 1.65 : 1) && (sx * p.fx + sy * p.fy) / l > 0.8;
}
// lugares de onde eles ficam longe: luz forte e os marcos do sinal, que já têm guardas
const stalkShy = (x, y) => litSpot(x, y) || (signalOn() && !allMarks() && G.SW.nodes.some((n) => n.mark != null && n.mark <= G.S.marks && dist(n.x, n.y, x, y) < 9));
const stalkHid = () => !!G.cut || stalkShy(G.S.p.x, G.S.p.y);
const newStalker = (id) => ({ stalk: 1, id, s: 'gone', t: 0, away: 2 + id * 5, x: 0, y: 0, z: 0, wx: 1, wy: 0, lit: 0, gait: id * 2, wait: 4, side: id % 2 ? 1 : -1, R: lerp(...STALK.ring, (id * 0.37) % 1) });
function stalkSet(c, s) { c.s = s; c.t = 0; }

function stalkSpot(c) {
  const p = G.S.p, [fx, fy] = facing(), back = Math.atan2(-fy, -fx);
  for (let i = 0; i < 14; i++) { const a = back + (Math.random() - 0.5) * (1.6 + i * 0.3), r = 9 + Math.random() * 3.5, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; if (dist(x, y, MID, MID) < PLAY_R - 1 && !stalkShy(x, y) && G.W.nodes.every((n) => !isUp(n) || dist(n.x, n.y, x, y) > n.r + 0.5)) return Object.assign(c, { x, y }); }
  return null;
}
// anda e contorna pedras sempre pelo mesmo lado; false = a luz barrou o caminho
function stalkMove(c, wx, wy, d) {
  if (c.wx * wx + c.wy * wy < -0.98) { c.wx = -wy; c.wy = wx; } // de costas para o destino: gira por um dos lados
  const k = Math.min(1, d * 3.5), a = lerp(c.wx, wx, k), b = lerp(c.wy, wy, k), n = Math.hypot(a, b); if (n > 0.05) { c.wx = a / n; c.wy = b / n; } else { c.wx = -wy; c.wy = wx; }
  const ox = c.x, oy = c.y; c.x += c.wx * d; c.y += c.wy * d;
  const push = (x, y, r) => { const ex = c.x - x, ey = c.y - y, l = Math.hypot(ex, ey) || 0.01; if (l >= r) return; if (!(G.t < c.rockT)) c.slip = ex * -c.wy + ey * c.wx < 0 ? -1 : 1; c.rockT = G.t + 0.8; const q = r - l; c.x += ex / l * q - c.wy * c.slip * d * 0.9; c.y += ey / l * q + c.wx * c.slip * d * 0.9; };
  for (const o of G.W.nodes) if (Math.abs(o.x - c.x) < 2.2 && Math.abs(o.y - c.y) < 2.2 && isUp(o)) push(o.x, o.y, o.r + 0.2);
  for (const o of G.S.structs) push(o.x, o.y, STRUCTS[o.id].r + 0.3); if (G.S.rover) push(G.S.rover.x, G.S.rover.y, 0.8);
  if (stalkShy(c.x, c.y) && !stalkShy(ox, oy)) { c.x = ox; c.y = oy; return false; } c.gait += dist(ox, oy, c.x, c.y) * 5.5; return true;
}
function stalkTo(c, x, y, v, dt) { const dx = x - c.x, dy = y - c.y, l = Math.hypot(dx, dy); return l < 0.05 || stalkMove(c, dx / l, dy / l, Math.min(l, v * dt)); }
function stalkFlee(c, x, y) { stalkSet(c, 'flee'); c.fx = x; c.fy = y; c.lit = 0; SFX.play('screech'); }

function stepStalker(c, dt, dark) {
  const S = G.S, p = S.p, dx = p.x - c.x, dy = p.y - c.y, D = Math.hypot(dx, dy) || 0.01, hid = stalkHid(), dust = () => { if (Math.random() < dt * 20) dustUp(c.x, c.y, 2, { spd: 1.1, up: 0.8 }); }; c.t += dt;
  if (c.s === 'gone') { if (dark && c.t > c.away && !hid && stalkSpot(c)) { stalkSet(c, 'rise'); c.z = 0; c.lit = 0; c.wx = dx / D; c.wy = dy / D; SFX.play('dig'); } return; }
  if (c.s === 'dig') { c.z = Math.max(0, c.z - dt * 1.6); dust(); if (c.z <= 0) { stalkSet(c, 'gone'); c.away = lerp(...STALK.away, Math.random()); } return; }
  if (!dark || D > STALK.far) return stalkSet(c, 'dig'); // amanheceu, ou o jogador foi embora
  if (c.s === 'rise') { c.z = Math.min(1, c.z + dt * 1.3); dust(); if (c.z >= 1) { stalkSet(c, 'stalk'); c.wait = lerp(...STALK.wait, Math.random()); } return; }
  if (c.s === 'flee') { const l = Math.hypot(c.x - c.fx, c.y - c.fy) || 0.01; stalkMove(c, (c.x - c.fx) / l, (c.y - c.fy) / l, 5.2 * dt); if (c.t > 1.3) stalkSet(c, 'dig'); return; }
  const f = hotSpot(c.x, c.y, LIFE.heat); if (f) return stalkFlee(c, f.x, f.y);
  // no facho: para, se encolhe e, se a luz continuar, foge
  const lit = c.s !== 'leap' && inBeam(c); c.lit = lit ? c.lit + dt : Math.max(0, c.lit - dt * 0.5);
  if (lit && c.s !== 'froze') { stalkSet(c, 'froze'); SFX.play('hiss'); if (!S.tips.stalk) { S.tips.stalk = 1; UI.toast('Um espreitador. Ele teme a luz: mantenha a lanterna nele até ele fugir.'); } }
  if (c.s === 'froze') {
    stalkTurn(c, dx, dy, dt * 5); if (c.lit > STALK.hold) { S.stats.olho = (S.stats.olho || 0) + 1; return stalkFlee(c, p.x, p.y); }
    if (!lit && c.t > 0.35) { stalkSet(c, 'stalk'); c.wait = Math.min(c.wait, 1.2); } if (lit) c.t = 0; return;
  }
  const [fx, fy] = facing(), a = Math.atan2(-dy, -dx), back = Math.atan2(-fy, -fx), off = angDiff(back, a), fast = S.riding && (S.rover.v || 0) > 1.5;
  if (c.s === 'stalk') { // dá a volta, fora da luz, até ficar atrás; só um ataca por vez
    c.wait -= dt; const b = a + (hid ? c.side * 0.35 : clamp(off, -0.5, 0.5)), R = hid ? Math.max(D, c.R) : c.R, ok = stalkTo(c, p.x + Math.cos(b) * R, p.y + Math.sin(b) * R, 2.7, dt); if (!ok) c.side *= -1;
    if (c.wait <= 0 && !hid && !fast && Math.abs(off) < 0.8 && !G.night.list.some((o) => ['creep', 'wind', 'leap'].includes(o.s))) { stalkSet(c, 'creep'); SFX.play('stalk'); if (!S.tips.creep) { S.tips.creep = 1; UI.toast('Alguma coisa se move atrás de você. Vire-se!'); } }
    return;
  }
  if (hid || fast) { stalkSet(c, 'stalk'); c.wait = lerp(...STALK.wait, Math.random()); return; }
  if (!G.hunted) G.hunted = 'noite'; // o aviso do drone, se houver um, vem primeiro
  if (c.s === 'creep') { if (D < STALK.near) { stalkSet(c, 'wind'); SFX.play('hiss'); return; } if (!stalkTo(c, p.x, p.y, STALK.creep * (0.85 + 0.15 * diff().dmg), dt) || c.t > 14) { stalkSet(c, 'stalk'); c.wait = 3; } }
  else if (c.s === 'wind') { if (c.t < STALK.wind - 0.22) stalkTurn(c, dx, dy, dt * 10); if (c.t > STALK.wind) stalkSet(c, 'leap'); } // agacha antes do salto: é a hora de virar ou sair da frente
  else if (c.s === 'leap') {
    c.x += c.wx * STALK.leapV * dt; c.y += c.wy * STALK.leapV * dt;
    if (dist(c.x, c.y, p.x, p.y) < STALK.hit && p.z < 0.35) { SFX.play('hurt'); G.cam.shake = Math.max(G.cam.shake, 7); burst(p.x, p.y, 12, { cols: SPARK, kind: 'spark', h: 0.8, spd: 2.6, up: 1.6, r: 1.4, life: 0.5 }); hurt(STALK.dmg * (S.riding ? 0.5 : 1), 'bote'); if (G.mode === 'play') stalkFlee(c, p.x, p.y); return; }
    if (c.t > STALK.leap) { stalkSet(c, 'stalk'); c.wait = 2.2; }
  }
}
function stalkTurn(c, x, y, k) { const l = Math.hypot(x, y) || 1; k = Math.min(1, k); if ((c.wx * x + c.wy * y) / l < -0.98) { c.wx = -y / l; c.wy = x / l; } const a = lerp(c.wx, x / l, k), b = lerp(c.wy, y / l, k), n = Math.hypot(a, b); if (n > 0.05) { c.wx = a / n; c.wy = b / n; } else { c.wx = -y / l; c.wy = x / l; } }

function stepNight(dt) {
  const dark = stalkNight(); if (inCave()) { G.night = null; return; } let L = G.night && G.night.S === G.S ? G.night : null;
  if (!L) { if (!dark) return; L = G.night = { S: G.S, list: [] }; } const n = dark ? stalkers() : 0; while (L.list.length < n) L.list.push(newStalker(L.list.length));
  for (const c of L.list) { stepStalker(c, dt, dark); if (G.mode !== 'play') return; } if (!dark && L.list.every((c) => c.s === 'gone')) G.night = null;
}
const stalkList = () => (G.night && G.night.S === G.S && !inCave() ? G.night.list.filter((c) => c.z > 0.02) : []);
const stalkAlert = () => (G.hunted !== 'noite' ? '' : lampLit() ? 'Espreitador atrás de você|Vire-se para ele: a luz da lanterna o segura e o espanta.' : 'Espreitador atrás de você|Sua lanterna está apagada. Corra para a luz da nave, de um abrigo ou de um sinalizador.');

// ---------- desenho ----------
const STALK_COL = { froze: '#fff2b0', flee: '#d8c6ff', creep: '#ff5a8a', wind: '#ff3a4a', leap: '#ff3a4a' }, stalkCol = (c) => STALK_COL[c.s] || '#b58cff';
// corpo baixo e comprido, quatro pernas finas de dois ossos e uma crista de luzes
function stalkPose(c, x, y) {
  const dx = c.wx - c.wy, dy = (c.wx + c.wy) * 0.5, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy * 1.2, ny = ux * 0.6;
  const low = c.s === 'wind' ? Math.min(1, c.t * 4) : c.s === 'froze' ? 0.75 : c.s === 'creep' ? 0.35 : 0, air = c.s === 'leap' ? Math.sin(Math.min(1, c.t / STALK.leap) * Math.PI) * 13 : 0, h = (27 - low * 11) * c.z + air - (1 - c.z) * 8, B = (k, up) => [x + ux * k, y + uy * k - h - (up || 0)];
  return { ux, uy, nx, ny, h, air, head: B(21, 6 - low * 4), chest: B(10, 2), hip: B(-12, 0), tail: B(-30, 7 + Math.sin(G.t * 3 + c.id) * 3) };
}
function drawStalker(ctx, c, x, y) {
  const q = stalkPose(c, x, y), k = c.z, { ux, uy, nx, ny } = q; ctx.save(); ctx.globalAlpha *= Math.min(1, k * 1.5); ctx.lineCap = ctx.lineJoin = 'round'; ell(ctx, x, y + 2, 25 * k, 10 * k, 'rgba(4,4,10,.45)');
  const leg = (o, s, ph, fwd) => { const g = Math.sin(c.gait + ph), up = Math.max(0, Math.cos(c.gait + ph)) * 5 * (c.s === 'froze' || c.s === 'wind' ? 0 : 1), fx = o[0] + nx * s * 11 + ux * (fwd + g * 8), fy = o[1] + q.h + ny * s * 11 + uy * (fwd + g * 8) - up - (q.air ? q.air * 0.9 : 0), mx = (o[0] + fx) / 2 + nx * s * 7 - ux * 3, my = (o[1] + fy) / 2 - 11 * k; line(ctx, [o, [mx, my], [fx, fy]], '#0e0b18', 6 * k); line(ctx, [o, [mx, my], [fx, fy]], '#6a5d98', 3.4 * k); line(ctx, [[mx, my], [fx, fy]], '#b3a6dc', 1.3 * k); };
  const far = ny > 0 ? -1 : 1; leg(q.hip, far, 0, -4); leg(q.chest, far, Math.PI, 6);
  line(ctx, [q.hip, q.tail], '#0e0b18', 7 * k); line(ctx, [q.hip, q.tail], '#3b3358', 4 * k);
  const blob = (o, w, h) => { const g = ctx.createRadialGradient(o[0] - w * 0.3, o[1] - h * 0.6, 1, o[0], o[1], w * 1.2); g.addColorStop(0, '#c3b6ea'); g.addColorStop(0.45, '#6c5f9c'); g.addColorStop(1, '#1d1733'); ell(ctx, o[0], o[1], w * k, h * k, g); };
  const mid = [(q.hip[0] + q.chest[0]) / 2, (q.hip[1] + q.chest[1]) / 2 - 1.5], P = [[q.hip, 11, 9], [mid, 11.5, 9], [q.chest, 12.5, 10.5]]; if (uy < 0) P.reverse(); if (uy < 0) stalkHead(ctx, c, q, blob, k); for (const [o, w, h] of P) blob(o, w, h);
  leg(q.hip, -far, Math.PI, -4); leg(q.chest, -far, 0, 6); if (uy >= 0) stalkHead(ctx, c, q, blob, k);
  for (let i = 0; i < 5; i++) { const u = i / 4, ax = lerp(q.hip[0], q.chest[0], u), ay = lerp(q.hip[1], q.chest[1], u) - 8 * k; line(ctx, [[ax, ay + 2], [ax - ux * 4, ay - 6 - Math.sin(u * Math.PI) * 4]], stalkCol(c), 2 * k); } ctx.restore();
}
function stalkEyes(c, q) { const s = c.s === 'froze' ? 0.35 : (G.t * 0.7 + c.id * 0.4) % 4 < 0.12 ? 0.1 : 1; return { s, at: [-1, 1].map((e) => [q.head[0] + q.ux * 6 + q.nx * e * 4.2, q.head[1] - 1 + q.uy * 4 + q.ny * e * 4.2]) }; }
function stalkHead(ctx, c, q, blob, k) {
  line(ctx, [q.chest, q.head], '#2a2342', 9 * k); blob(q.head, 10, 8); if (q.uy < -0.35) return; // de costas não se vê o rosto
  const e = stalkEyes(c, q); for (const [x, y] of e.at) { ell(ctx, x, y, 3.8 * k, 3.6 * k * e.s, '#ffe9a8'); ell(ctx, x, y, 1.5 * k, 2.8 * k * e.s, '#1a0d20'); }
}
function stalkGround(ctx, at) { for (const c of stalkList()) if (c.s === 'wind') { const [x, y] = at(c), k = Math.min(1, c.t / STALK.wind), a = Math.atan2(c.wx + c.wy, c.wx - c.wy); ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); ctx.fillStyle = `rgba(255,58,74,${0.14 + 0.32 * k})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 45 * (STALK.leapV * STALK.leap + STALK.hit), a - 0.28, a + 0.28); ctx.closePath(); ctx.fill(); ctx.restore(); } }
// olhos e crista brilham por cima da escuridão: é assim que se percebe um deles longe da luz
function stalkGlow(ctx, at, seen) {
  for (const c of stalkList()) {
    const [x, y] = at(c); if (!seen([x, y], 110)) continue; const q = stalkPose(c, x, y), col = stalkCol(c), e = stalkEyes(c, q); FX.glow(ctx, (q.hip[0] + q.chest[0]) / 2, (q.hip[1] + q.chest[1]) / 2 - 8, 34, col, 0.42 * c.z);
    if (q.uy >= -0.35) for (const [a, b] of e.at) { FX.glow(ctx, a, b, 9, '#ffd98a', 0.5 * c.z * e.s); if (e.s > 0.3) for (const s of [-1, 1]) ell(ctx, a + s * 1.6, b, 0.9, 1.9 * e.s, 'rgba(255,240,190,.7)'); }
    if (['creep', 'wind', 'leap'].includes(c.s)) { const my = y - 70; line(ctx, [[x, my - 11], [x, my]], col, 4); ell(ctx, x, my + 7, 2.4, 2.4, col); }
  }
}
function stalkHoles(hole, at) { for (const c of stalkList()) { const q = at(c); hole(q[0], q[1] - 20, c.s === 'stalk' ? 62 : 92, (c.s === 'stalk' ? 0.34 : 0.62) * c.z); } }
function stalkRadar(g, pos) { const p = G.S.p; for (const c of stalkList()) if (c.z > 0.4 && dist(c.x, c.y, p.x, p.y) < 10) { const [x, y] = pos(c); poly(g, [[x - 3.6, y - 2.8], [x + 3.6, y - 2.8], [x, y + 3.6]], c.s === 'stalk' ? '#b58cff' : '#ff3a6a', '#0b0d14', 0.8); } }
ART.initNight = function () {
  const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 34); g.lineJoin = g.lineCap = 'round'; poly(g, [[-22, -2], [-12, -20], [0, -26], [12, -20], [22, -2], [13, 17], [0, 24], [-13, 17]], hgrad(g, -22, 22, '#6d6196', '#17122a'), '#a99bd6', 1.6);
  for (const s of [-1, 1]) { ell(g, s * 9, -1, 7, 8, '#fff2b0'); ell(g, s * 8, 0, 2.6, 6, '#1a0d20'); line(g, [[s * 5, -24], [s * 9, -31]], '#b58cff', 2.6); } this.icon.espreita = c.toDataURL();
};
