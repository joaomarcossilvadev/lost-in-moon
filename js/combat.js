'use strict';
// Combate na superfície: bandos de aliens, de dia e de noite, e a pistola a laser que os derrota.
// S.up.laser = pistola feita na oficina; S.stats.kills = aliens derrotados. G.pack (bando) e G.gun (calor da pistola) não vão para a partida salva.

// v = velocidade em tiles/s, hp = tiros para derrotar, dmg = dano, wind = aviso antes do golpe, h = altura do corpo em px, r = raio
const ALIENS = {
  corredor: { n: 'Corredor', hp: 3, v: 3.2, dmg: 8, wind: 0.4, h: 15, r: 0.4 },   // rápido, morde de perto
  cuspidor: { n: 'Cuspidor', hp: 4, v: 2.3, dmg: 9, wind: 0.65, h: 28, r: 0.4 },  // fica longe e cospe ácido
  cascudo:  { n: 'Cascudo', hp: 9, v: 1.8, dmg: 17, wind: 0.85, h: 18, r: 0.65 }, // investe em linha reta; a casca da frente segura metade do tiro
};
const BAND = { first: 20, gap: [50, 85], ring: [8.5, 12], far: 19, bored: 5, bite: 1.35, spit: 5.4, charge: 6.4 };
const GUN = { range: 8.5, gap: 0.2, heat: 0.115, cool: 0.55, rest: 0.4, show: 1.1 };
const LASER = '#ff4d5e';

// ---------- bandos ----------
// Só depois do suporte de vida. Sem a pistola, eles esperam o segundo dia e vêm um de cada vez.
const raidOn = () => { const S = G.S; return !inCave() && !!S.sys.vida && !tutOn() && !ign() && !(G.cut && G.cut.launch) && (!!S.up.laser || dayNum() >= 2); };
function bandSize() {
  const S = G.S; if (!S.up.laser) return 1; let n = 1 + Math.floor(Math.min(1, heat()) * 2.6 + Math.random() * 1.1);
  if (nightAt(S.time) > 0.6) n--; if (S.diff === 'dificil') n++; return clamp(n, 1, S.diff === 'facil' ? 2 : 5); // à noite já há os espreitadores
}
function bandKind(list) {
  const h = heat(), r = Math.random(); if (!G.S.up.laser) return 'corredor';
  return h >= 0.5 && r < 0.3 && !list.some((c) => c.k === 'cascudo') ? 'cascudo' : h >= 0.2 && r > 0.62 ? 'cuspidor' : 'corredor';
}
const newAlien = (k, id, x, y) => ({ alien: 1, k, id, x, y, s: 'rise', t: 0, z: 0, wx: 1, wy: 0, gait: id * 2, slip: id % 2 ? 1 : -1, side: id % 2 ? 1 : -1, hp: ALIENS[k].hp, cd: 0.6 + (id % 3) * 0.5, hurt: 0, bored: 0, kx: 0, ky: 0 });
function bandSpot(a0) {
  const p = G.S.p; for (let i = 0; i < 24; i++) {
    const a = a0 + (Math.random() - 0.5) * (0.9 + i * 0.25), r = lerp(...BAND.ring, Math.random()), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
    if (dist(x, y, MID, MID) < PLAY_R - 1 && !stalkShy(x, y) && crackFree(x, y, 0.7) && G.W.nodes.every((n) => !isUp(n) || dist(n.x, n.y, x, y) > n.r + 0.6) && blocks().every((s) => dist(s.x, s.y, x, y) > STRUCTS[s.id].r + 0.8)) return [x, y];
  }
  return null;
}
function callBand(B) {
  const a = Math.random() * TAU, n = bandSize(); let got = 0;
  for (let i = 0; i < n; i++) { const q = bandSpot(a); if (!q) continue; B.list.push(newAlien(bandKind(B.list), B.id++, ...q)); got++; }
  if (!got) return false; SFX.play('dig'); SFX.play('screech'); B.warn = 4; const S = G.S;
  if (!S.tips.bando) { S.tips.bando = 1; UI.toast(S.up.laser ? `Aliens! ${fireTip()}` : 'Um alien! Corra para a luz da nave ou da base. Na oficina dá para fazer uma pistola a laser.'); }
  return true;
}
function alienSet(c, s) { c.s = s; c.t = 0; }
const bandAim = (c) => { const p = G.S.p; return [p.x - c.x, p.y - c.y]; };

function strike(c, cause, reach) {
  const S = G.S, p = S.p, K = ALIENS[c.k]; if (dist(c.x, c.y, p.x, p.y) > reach || p.z > 0.35 || G.cut) return false; // saltar na hora certa evita o golpe
  SFX.play('hurt'); G.cam.shake = Math.max(G.cam.shake, c.k === 'cascudo' ? 9 : 5); burst(p.x, p.y, 10, { cols: SPARK, kind: 'spark', h: 0.8, spd: 2.6, up: 1.6, r: 1.4, life: 0.5 }); hurt(K.dmg * (S.riding ? 0.5 : 1), cause); return true;
}
function stepAlien(c, dt, B) {
  const S = G.S, p = S.p, K = ALIENS[c.k], [dx, dy] = bandAim(c), D = Math.hypot(dx, dy) || 0.01, hid = stalkHid(), dust = () => { if (Math.random() < dt * 20) dustUp(c.x, c.y, 2, { spd: 1.1, up: 0.8 }); };
  c.t += dt; c.cd -= dt; c.hurt = Math.max(0, c.hurt - dt * 7);
  if (c.s === 'die') { if (c.t > 0.9) c.gone = 1; return; }
  if (c.s === 'dig') { c.z = Math.max(0, c.z - dt * 1.7); dust(); if (c.z <= 0) c.gone = 1; return; }
  if (c.s === 'rise') { c.z = Math.min(1, c.z + dt * 1.5); stalkTurn(c, dx, dy, 1); dust(); if (c.z >= 1) alienSet(c, 'chase'); return; }
  c.bored = hid ? c.bored + dt : 0; if (!B.on || D > BAND.far || c.bored > BAND.bored) return alienSet(c, 'dig'); // o jogador se protegeu ou foi embora
  if (S.riding && (S.rover.v || 0) > 2.5 && D < K.r + 0.55 && !(c.run > G.t)) { c.run = G.t + 0.7; SFX.play('bump'); shotAlien(c, 3, -dx / D, -dy / D); if (c.s === 'die') return; } // atropelado pelo carro
  if (Math.abs(c.kx) + Math.abs(c.ky) > 0.05) { const x = c.x + c.kx * dt, y = c.y + c.ky * dt; if (!stalkShy(x, y)) { c.x = x; c.y = y; } const q = Math.exp(-dt * 9); c.kx *= q; c.ky *= q; }
  const f = hotSpot(c.x, c.y, LIFE.heat); if (f && c.s !== 'charge') { const l = Math.hypot(c.x - f.x, c.y - f.y) || 0.01; if (c.s !== 'chase') alienSet(c, 'chase'); stalkMove(c, (c.x - f.x) / l, (c.y - f.y) / l, K.v * 1.2 * dt); return; }
  if (!hid && !G.hunted) G.hunted = 'bando';
  const go = (x, y, v) => { if (!stalkTo(c, x, y, v, dt)) c.side *= -1; }, round = (R, w) => { const a = Math.atan2(-dy, -dx) + c.side * w; go(p.x + Math.cos(a) * R, p.y + Math.sin(a) * R, K.v * 0.8); };
  if (c.s === 'stun') { if (c.t > 1.5) { alienSet(c, 'chase'); c.cd = 1.4; } return; }
  if (c.k === 'corredor') {
    if (c.s === 'chase') {
      if (hid) return round(Math.max(D, 3), 0.4); if (D < BAND.bite && c.cd <= 0 && B.turn <= 0) { alienSet(c, 'wind'); B.turn = 0.35; return; }
      if (D < 1.05) round(1.3, 0.7); else { const k = D > 3 ? c.side * Math.min(1.4, D * 0.25) : 0; go(p.x - dy / D * k, p.y + dx / D * k, K.v); } // vêm pelos dois lados
    } else if (c.s === 'wind') { stalkTurn(c, dx, dy, dt * 12); if (c.t > K.wind) alienSet(c, 'bite'); }
    else if (c.s === 'bite') { stalkMove(c, c.wx, c.wy, 6 * dt); if (strike(c, 'bando', 0.7) || c.t > 0.24) { alienSet(c, 'back'); c.cd = 1.2; } }
    else if (c.s === 'back') { stalkMove(c, -dx / D, -dy / D, 2.4 * dt); if (c.t > 0.55) alienSet(c, 'chase'); }
  } else if (c.k === 'cuspidor') {
    if (c.s === 'chase') {
      if (!hid && D < 7.6 && D > 1.6 && c.cd <= 0) { alienSet(c, 'wind'); SFX.play('hiss'); return; }
      if (hid) round(Math.max(D, 5), 0.3); else if (D > 6.5) go(p.x, p.y, K.v); else if (D < 3.8) stalkMove(c, -dx / D, -dy / D, K.v * dt); else round(5.2, 0.5);
    } else if (c.s === 'wind') {
      stalkTurn(c, dx, dy, dt * 10); if (c.t < K.wind) return; const l = Math.hypot(c.wx, c.wy) || 1; SFX.play('spit'); alienSet(c, 'chase'); c.cd = 2 + Math.random() * 0.8;
      B.shots.push({ x: c.x + c.wx * 0.5, y: c.y + c.wy * 0.5, vx: c.wx / l * BAND.spit, vy: c.wy / l * BAND.spit, t: 0, end: 1.7 });
    }
  } else if (c.s === 'chase') { // cascudo
    if (hid) return round(Math.max(D, 4), 0.3); if (D < 5 && c.cd <= 0) { alienSet(c, 'wind'); SFX.play('growl'); return; } go(p.x, p.y, K.v);
  } else if (c.s === 'wind') { if (c.t < K.wind - 0.3) stalkTurn(c, dx, dy, dt * 8); dust(); if (c.t > K.wind) { alienSet(c, 'charge'); c.cx = c.wx; c.cy = c.wy; } }
  else if (c.s === 'charge') {
    const ok = stalkMove(c, c.cx, c.cy, BAND.charge * dt); if (Math.random() < dt * 30) dustUp(c.x, c.y, 2, { spd: 1.4, up: 0.8, r: 3.4 });
    if (strike(c, 'chifre', 1)) { p.vz = Math.max(p.vz, S.riding ? 0 : 1.6); alienSet(c, 'stun'); } else if (!ok || c.t > 1.05) alienSet(c, 'stun'); // errou: fica tonto, de guarda aberta
  }
}
function stepShots(B, dt) {
  const p = G.S.p; for (const q of B.shots) {
    q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (Math.random() < dt * 24) burst(q.x, q.y, 1, { cols: ['#d8ff9a', '#8be04a'], kind: 'spark', h: 0.7, spd: 0.4, up: 0.3, r: 1.2, life: 0.4 });
    const hit = dist(q.x, q.y, p.x, p.y) < (G.S.riding ? 0.75 : 0.45) && p.z < 0.4 && !G.cut, wall = G.W.nodes.some((n) => n.tall && isUp(n) && Math.abs(n.x - q.x) < 2 && dist(n.x, n.y, q.x, q.y) < n.r) || G.S.structs.some((s) => dist(s.x, s.y, q.x, q.y) < STRUCTS[s.id].r);
    if (!hit && !wall && q.t < q.end) continue; q.gone = 1; SFX.play('splat'); burst(q.x, q.y, 16, { cols: ['#e6ffb8', '#a6f05a', '#5a9a2a'], kind: 'spark', h: hit ? 0.8 : 0.2, spd: 2.2, up: 1.5, r: 1.6, life: 0.6 });
    if (hit) { G.cam.shake = Math.max(G.cam.shake, 4); hurt(ALIENS.cuspidor.dmg * (G.S.riding ? 0.5 : 1), 'acido'); if (G.mode !== 'play') return; }
  }
  B.shots = B.shots.filter((q) => !q.gone);
}
function stepPack(dt) {
  const S = G.S; if (inCave()) { G.pack = null; return; } let B = G.pack && G.pack.S === S ? G.pack : null; if (!B) B = G.pack = { S, list: [], shots: [], next: BAND.first, id: 0, turn: 0, warn: 0, on: false };
  B.on = raidOn(); B.turn -= dt; B.warn = Math.max(0, B.warn - dt);
  // o próximo bando espera o jogador sair do carro e da luz, e os alertas passarem
  if (B.on && !B.list.length && !G.event && !S.riding && !stalkHid() && (B.next -= dt) <= 0) B.next = callBand(B) ? lerp(...BAND.gap, Math.random()) * diff().gap * (1 - 0.35 * Math.min(1, heat())) * (S.up.laser ? 1 : 1.5) : 3;
  for (const c of B.list) { stepAlien(c, dt, B); if (G.mode !== 'play') return; }
  for (const a of B.list) for (const b of B.list) if (a.id < b.id && a.s !== 'die' && b.s !== 'die') { const x = b.x - a.x, y = b.y - a.y, l = Math.hypot(x, y) || 0.01, m = ALIENS[a.k].r + ALIENS[b.k].r + 0.15; if (l < m) { const q = (m - l) / 2 / l; a.x -= x * q; a.y -= y * q; b.x += x * q; b.y += y * q; } }
  B.list = B.list.filter((c) => !c.gone); stepShots(B, dt);
}
const bandList = () => (G.pack && G.pack.S === G.S && !inCave() ? G.pack.list.filter((c) => c.z > 0.02) : []);
const packAlert = () => (!(G.pack && G.pack.warn > 0) || !bandList().length ? '' : G.S.up.laser ? `Aliens por perto|${fireTip()} Salte para escapar dos golpes.` : 'Alien por perto|Corra para a luz da nave ou da base. A pistola a laser sai na oficina.');

// ---------- dano nos aliens ----------
const goo = (x, y, n, cols) => burst(x, y, n, { cols, kind: 'spark', h: 0.6, spd: 2.4, up: 1.7, r: 1.7, life: 0.6 });
const GOO = { corredor: ['#ffb27a', '#e0563a', '#7a1f1a'], cuspidor: ['#e6ffb8', '#a6f05a', '#4f8a26'], cascudo: ['#ffd98a', '#ffae3a', '#5b6785'], stalk: ['#e4d8ff', '#b58cff', '#4a3a78'], crawl: ['#f1e6ee', '#b3a3b6', '#8fd8ff'] };
function fallen(x, y, cols) { const S = G.S; S.stats.kills = (S.stats.kills || 0) + 1; SFX.play('splat'); goo(x, y, 34, cols); dustUp(x, y, 12, { spd: 1.6, up: 0.9 }); flash(x, y, 90, 0.4, cols[1]); }
function shotAlien(c, n, ux, uy) {
  if (c.s === 'die' || c.z < 0.35) return; const front = c.k === 'cascudo' && c.s !== 'stun' && ux * c.wx + uy * c.wy < -0.2, q = front ? n * 0.5 : n; c.hp -= q; c.hurt = 1; c.bored = 0;
  if (front) burst(c.x + c.wx * 0.4, c.y + c.wy * 0.4, 5, { cols: SPARK, kind: 'spark', h: 0.7, spd: 3, up: 1.6, r: 1.2, life: 0.35 }); else goo(c.x, c.y, 6, GOO[c.k]);
  const k = c.k === 'cascudo' ? 0.4 : 2.2; c.kx += ux * k; c.ky += uy * k; if (c.k === 'cascudo' && !G.S.tips.cascudo) { G.S.tips.cascudo = 1; UI.toast('A casca da frente do cascudo segura metade do tiro. Desvie da investida e atire enquanto ele está tonto.'); }
  if (c.hp <= 0) { alienSet(c, 'die'); fallen(c.x, c.y, GOO[c.k]); }
}
// tudo o que a pistola acerta: bandos, espreitadores, rastejadores e drones acordados
function gunTargets() {
  const T = bandList().filter((c) => c.s !== 'die' && c.z > 0.35).map((c) => ({ o: c, h: ALIENS[c.k].h, hit: (x, y) => shotAlien(c, 1, x, y) }));
  for (const c of stalkList()) if (c.z > 0.35 && c.s !== 'dig') T.push({ o: c, h: 22, hit() { c.hp = (c.hp ?? 4) - 1; goo(c.x, c.y, 6, GOO.stalk); if (c.hp > 0) { if (c.s === 'stalk') { stalkSet(c, 'creep'); } return; } c.hp = 4; c.z = 0; c.lit = 0; stalkSet(c, 'gone'); c.away = 45; fallen(c.x, c.y, GOO.stalk); } });
  if (inCave() && G.life) for (const c of G.life.bugs) if (c.z > 0.35 && c.s !== 'dig') T.push({ o: c, h: 12, hit() { c.hp = (c.hp ?? 4) - 1; goo(c.x, c.y, 6, GOO.crawl); if (c.hp > 0) { c.hx = G.S.p.x; c.hy = G.S.p.y; if (['roam', 'seek', 'hear'].includes(c.s)) bugSet(c, 'hunt'); return; } fallen(c.x, c.y, GOO.crawl); c.hp = 4; bugSet(c, 'dig'); c.z = 0; c.away = 45; c.near = false; } });
  if (!inCave() && !allMarks()) for (const d of G.drones) if (d.up && ['patrol', 'alert', 'chase', 'charge'].includes(d.s) && d.z > 0.4) T.push({ o: d, h: 34, calm: d.s === 'patrol', hit() { d.hp = (d.hp ?? 3) - 1; burst(d.x, d.y, 6, { cols: SPARK, kind: 'spark', h: 1, spd: 2.4, up: 1.6, r: 1.3, life: 0.4 }); if (d.hp > 0) { if (d.s === 'patrol') { d.s = 'alert'; d.t = 0; } return; } d.hp = 3; d.s = 'stun'; d.t = -3; SFX.play('off'); } }); // cai por uns segundos: é a hora de desligar
  return T;
}

// ---------- pistola ----------
const gunHeld = () => G.keys.has('KeyF') || !!G.fire;
const gunReady = () => { const S = G.S; return !!S.up.laser && !S.riding && !G.cut && !G.place && G.mode === 'play' && !G.panel; };
function gunHint() { // apertou sem poder atirar: diz o motivo
  const S = G.S; if (G.mode !== 'play' || G.panel || G.cut || gunReady()) return; if (G.place) return;
  SFX.play('no'); UI.toast(!S.up.laser ? `Você ainda não tem arma. Faça a pistola a laser na oficina.` : 'Desça do carro para atirar.');
}
const wallAt = (x, y) => inCave() && G.W.terrain.sd(x, y) > -0.1;
const clearShot = (o) => { if (!inCave()) return true; const p = G.S.p, n = Math.ceil(dist(o.x, o.y, p.x, p.y) / 0.35); for (let i = 1; i < n; i++) if (wallAt(lerp(p.x, o.x, i / n), lerp(p.y, o.y, i / n))) return false; return true; };
// Com o mouse, o raio é a linha reta que se vê na tela, da pistola até o cursor. Tudo é medido em pixels do mundo, na altura
// da pistola: assim o relevo não desvia a mira, e acerta quem o raio atravessa. Sem ninguém na frente, ele termina no cursor.
const GUN_H = 36, BODY = { corredor: 25, cuspidor: 25, cascudo: 36 };
function mouseShot() {
  const p = G.S.p, T = G.W.terrain, up = (o, h) => [isoX(o.x, o.y), isoY(o.x, o.y, T.h(o.x, o.y)) - h], C = up(p, GUN_H + p.z * 30);
  let vx = (G.mx - View.ox) / G.cam.z - C[0], vy = (G.my - View.oy) / G.cam.z - C[1], l = Math.hypot(vx, vy); if (l < 6) { vx = p.fx * 2; vy = p.fy; l = Math.hypot(vx, vy); } vx /= l; vy /= l; const tip = 34 / Math.hypot(vx, vy * 2) + 10, far = Math.max(l, tip); // tip = logo depois da ponta da pistola
  let wx = vx / TW + vy / TH, wy = vy / TH - vx / TW; const w = Math.hypot(wx, wy), K = 2 / w; wx /= w; wy /= w; // direção no chão, e quantos pixels ela anda por tile
  let best = null, bd = GUN.range, at = 0;
  for (const q of gunTargets()) {
    const D = dist(q.o.x, q.o.y, p.x, p.y); if (D > bd) continue; const m = up(q.o, q.h), dx = m[0] - C[0], dy = m[1] - C[1], t = dx * vx + dy * vy; if (t < 0 && D > 0.9) continue;
    if (Math.abs(dx * vy - dy * vx) < (BODY[q.o.k] || 26) && clearShot(q.o)) { best = q; bd = D; at = Math.max(tip, t); }
  }
  let r = best ? at / K : 0; if (!best) { const end = Math.min(GUN.range, far / K); while (r < end && !wallAt(p.x + wx * r, p.y + wy * r)) r = Math.min(end, r + 0.2); at = Math.max(tip, r * K); }
  return { q: best, x: best ? best.o.x : p.x + wx * r, y: best ? best.o.y : p.y + wy * r, h: GUN_H, fx: vx, fy: vy * 2, wx, wy, end: [C[0] + vx * at, C[1] + vy * at] };
}
// no teclado, no controle e no toque, escolhe o alvo sozinho
function gunAim() {
  if (G.fire) return mouseShot(); const p = G.S.p, dir = facing(); let best = null, bs = 1e9;
  for (const q of gunTargets()) {
    const dx = q.o.x - p.x, dy = q.o.y - p.y, D = Math.hypot(dx, dy) || 0.01, cos = (dx * dir[0] + dy * dir[1]) / D; if (D > GUN.range) continue;
    if (q.calm) continue; const s = D + (1 - cos) * 1.6; if (s < bs && clearShot(q.o)) { bs = s; best = q; }
  }
  if (best) return { q: best, x: best.o.x, y: best.o.y, h: best.h };
  let r = 0.4; while (r < GUN.range && !wallAt(p.x + dir[0] * r, p.y + dir[1] * r)) r += 0.3; return { q: null, x: p.x + dir[0] * r, y: p.y + dir[1] * r, h: 24 };
}
function stepGun(dt) {
  const S = G.S, p = S.p, g = G.gun || (G.gun = { heat: 0, cd: 0, rest: 9, lock: false, beams: [], aim: null });
  for (const b of g.beams) b.t += dt; g.beams = g.beams.filter((b) => b.t < 0.13); g.cd -= dt; g.rest += dt;
  if (g.lock || g.rest > GUN.rest) g.heat = Math.max(0, g.heat - GUN.cool * dt); if (g.lock && g.heat <= 0) { g.lock = false; SFX.play('rung'); }
  if (!gunHeld() || !gunReady()) return;
  const a = gunAim(), dx = a.x - p.x, dy = a.y - p.y, sx = a.fx ?? dx - dy, sy = a.fy ?? dx + dy, l = Math.hypot(sx, sy) || 1, L = Math.hypot(dx, dy) || 1; p.fx = sx / l; p.fy = sy / l; G.gunT = GUN.show; // de frente para o alvo, mesmo andando para trás
  const ray = { x: a.x, y: a.y, h: a.h, end: a.end, fx: p.fx, fy: p.fy, px: p.x, py: p.y, z: p.z }, now = g.beams[g.beams.length - 1]; if (now) Object.assign(now, ray); // o raio aceso acompanha a mira e o jogador
  if (g.lock || g.cd > 0) return; g.cd = GUN.gap; g.rest = 0; g.heat += GUN.heat; S.stats.shots = (S.stats.shots || 0) + 1; SFX.play('laser');
  g.beams.push({ ...ray, hit: !!a.q, t: 0 }); if (a.q) a.q.hit(a.wx ?? dx / L, a.wy ?? dy / L); else burst(a.x, a.y, 4, { cols: SPARK, kind: 'spark', h: a.end ? 1.2 : 0.3, spd: 1.6, up: 1.2, r: 1.2, life: 0.35 });
  if (g.heat >= 1) { g.heat = 1; g.lock = true; SFX.play('hot'); if (!S.tips.quente) { S.tips.quente = 1; UI.toast('A pistola esquentou. Espere a barra esvaziar, ou atire em rajadas curtas.'); } }
}

// ---------- desenho ----------
const ALIEN_COL = { corredor: '#ffd24a', cuspidor: '#b6ff5a', cascudo: '#ffae3a' };
const SKIN = { corredor: ['#ffb08a', '#b5432f', '#3a1114'], cuspidor: ['#b8d6a0', '#4f7a4a', '#16281c'], cascudo: ['#aebbd6', '#4a5674', '#141a2a'] };
function drawAlien(ctx, c, x, y) {
  const die = c.s === 'die' ? Math.min(1, c.t / 0.5) : 0, k = c.z, wdx = c.wx - c.wy, wdy = (c.wx + c.wy) * 0.5, l = Math.hypot(wdx, wdy) || 1, ux = wdx / l, uy = wdy / l, nx = -uy * 1.2, ny = ux * 0.6, W = c.s === 'wind' ? Math.min(1, c.t * 3.5) : 0, bite = c.s === 'bite' ? 1 : 0, stun = c.s === 'stun' ? 1 : 0;
  const parts = [], add = (f, s, fn) => parts.push([f * uy + s * ny, fn]), up = (1 - die * 0.75) * k, B = (f, s, u) => [x + ux * f + nx * s, y + uy * f + ny * s - u * up + (1 - k) * 6];
  const skin = c.hurt > 0.35 ? ['#ffffff', '#ffe9d8', '#c98f7a'] : SKIN[c.k], blob = (o, w, h, cols = skin) => { const g = ctx.createRadialGradient(o[0] - w * 0.3, o[1] - h * 0.55, 1, o[0], o[1], w * 1.15); g.addColorStop(0, cols[0]); g.addColorStop(0.45, cols[1]); g.addColorStop(1, cols[2]); ell(ctx, o[0], o[1], w * k, h * k * (1 - die * 0.45), g); };
  const leg = (f, s, hu, out, w, ph) => add(f, s * out * 0.6, () => { const g = Math.sin(c.gait + ph), lift = die || W ? 0 : Math.max(0, Math.cos(c.gait + ph)) * 5, o = B(f, s * 4, hu), m = B(f + g * 3, s * out * 0.72, hu + 7), e = B(f + g * 7, s * out, 0); e[1] -= lift; line(ctx, [o, m, e], '#0c0a12', w + 2.4); line(ctx, [o, m, e], skin[1], w); line(ctx, [m, e], skin[0], w * 0.35); });
  const eye = (f, s, u, r) => add(f + 2, s, () => { if (uy < -0.45 || die > 0.4) return; const o = B(f, s, u); ell(ctx, o[0], o[1], r + 1, r + 1, '#0c0a12'); ell(ctx, o[0], o[1], r, r * (stun ? 0.4 : 1), c.s === 'wind' ? '#fff3c4' : ALIEN_COL[c.k]); });
  ctx.save(); ctx.globalAlpha *= Math.min(1, k * 1.5) * (c.s === 'die' ? 1 - smooth(0.5, 0.9, c.t) : 1); ctx.lineCap = ctx.lineJoin = 'round';
  if (c.k === 'corredor') {
    ell(ctx, x, y + 1, 20 * k, 8.5 * k, 'rgba(4,4,10,.42)'); for (const s of [-1, 1]) { leg(-9, s, 11, 17, 3, s > 0 ? 0 : 3.14); leg(0, s, 11, 18, 3, s > 0 ? 3.14 : 0); leg(8, s, 11, 16, 3, s > 0 ? 0.6 : 3.7); }
    add(-11, 0, () => { const o = B(-11, 0, 14); blob(o, 11, 9); for (let i = 0; i < 3; i++) { const q = B(-17 + i * 6, 0, 21 + (i === 1 ? 2 : 0)); line(ctx, [q, [q[0] - ux * 4, q[1] - 7 * up]], skin[2], 3); line(ctx, [q, [q[0] - ux * 4, q[1] - 7 * up]], '#ffcf8a', 1.2); } });
    add(1, 0, () => blob(B(1, 0, 13), 8.5, 7.5)); add(12, 0, () => blob(B(12, 0, 14 - W * 3), 7.4, 6.4)); eye(16, -3.4, 16 - W * 3, 1.9); eye(16, 3.4, 16 - W * 3, 1.9);
    for (const s of [-1, 1]) add(15, s * 7, () => { const P = [B(8, s * 5, 13), B(15 - W * 5, s * 10, 23 + W * 9), B(24 + bite * 9 - W * 4, s * 4, 6 + W * 14)]; line(ctx, P, '#0c0a12', 5.4); line(ctx, P, skin[1], 3.4); line(ctx, P.slice(1), '#ffe2c0', 1.6); }); // pinças em foice
  } else if (c.k === 'cuspidor') {
    ell(ctx, x, y + 1, 19 * k, 8 * k, 'rgba(4,4,10,.42)'); for (const s of [-1, 1]) { leg(-7, s, 20, 15, 3.6, s > 0 ? 0 : 3.14); leg(6, s, 20, 15, 3.6, s > 0 ? 3.14 : 0); }
    add(-6, 0, () => { const q = W * 4 + Math.sin(G.t * 4 + c.id) * 0.8, o = B(-6, 0, 32); blob(o, 12.5 + q, 12 + q, c.hurt > 0.35 ? skin : ['#f4ffd0', '#9fe04a', '#2f5a1a']); for (const [a, b, r] of [[-3, 2, 2.4], [4, -3, 1.8], [2, 5, 1.5]]) ell(ctx, o[0] + a, o[1] + b, r, r, 'rgba(240,255,200,.55)'); });
    add(4, 0, () => blob(B(4, 0, 25), 8, 9.5)); add(11, 0, () => { const a = B(6, 0, 30), h = B(13, 0, 40 + W * 4); line(ctx, [a, h], '#0c0a12', 8.4); line(ctx, [a, h], skin[1], 6); blob(h, 7.6, 6.8); const m = B(23 + W * 2, 0, 38 + W * 3); line(ctx, [h, m], '#0c0a12', 6.6); line(ctx, [h, m], skin[1], 4.4); ell(ctx, m[0], m[1], 3 + W, 2.6 + W, W ? '#eaffb0' : '#1c2f14'); });
    eye(16, -4, 43 + W * 4, 2.1); eye(16, 4, 43 + W * 4, 2.1);
  } else {
    ell(ctx, x, y + 2, 32 * k, 14 * k, 'rgba(4,4,10,.45)'); for (const s of [-1, 1]) { leg(-14, s, 10, 25, 5.4, s > 0 ? 0 : 3.14); leg(-1, s, 10, 27, 5.4, s > 0 ? 3.14 : 0); leg(12, s, 10, 24, 5.4, s > 0 ? 0.6 : 3.7); }
    add(-3, 0, () => {
      const o = B(-3, 0, 19); blob(o, 25, 18); ctx.lineWidth = 2; for (const f of [-13, -4, 5]) { const q = B(f, 0, 19), h = 17 - Math.abs(f + 3) * 0.5; ctx.strokeStyle = 'rgba(8,10,20,.75)'; ctx.beginPath(); ctx.ellipse(q[0], q[1], (6 + Math.abs(nx) * 13) * k, h * 0.85 * k, 0, Math.PI, TAU); ctx.stroke(); } // placas
      const hot = stun || W ? 1 : 0.55; for (const [f, s, u] of [[-13, 5, 30], [-3, -5, 35], [6, 5, 31]]) { const a = B(f, s, u), b = B(f + 5, s * 0.2, u - 5); line(ctx, [a, b], `rgba(255,174,58,${hot})`, 2.4); }
    });
    add(20, 0, () => { const h = B(20, 0, 13 - W * 4); blob(h, 10.5, 9.5); const t = B(40, 0, 20 - W * 9), a = B(24, -4, 15 - W * 4), b = B(24, 4, 15 - W * 4), m = B(24, 0, 20 - W * 4); poly(ctx, [a, m, t], '#f6e3bd', '#0c0a12', 1.6); poly(ctx, [b, m, t], '#b9996a', '#0c0a12', 1.6); });
    eye(26, -6.5, 14 - W * 4, 2.1); eye(26, 6.5, 14 - W * 4, 2.1);
  }
  parts.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
  if (stun) for (let i = 0; i < 3; i++) { const a = G.t * 5 + i * TAU / 3; FX.star(ctx, x + Math.cos(a) * 17, y - 50 + Math.sin(a) * 6, 6, '#ffe28a', 0.9); }
  ctx.restore();
}
// faixa da investida do cascudo, no chão
function packGround(ctx, at) {
  if (!G.pack || inCave()) return; for (const c of G.pack.list) if (c.k === 'cascudo' && c.s === 'wind') { const [x, y] = at(c), q = Math.min(1, c.t / ALIENS.cascudo.wind), a = Math.atan2(c.wx + c.wy, c.wx - c.wy); ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); ctx.rotate(a); ctx.fillStyle = `rgba(255,120,40,${0.14 + 0.3 * q})`; ctx.beginPath(); ctx.roundRect(0, -30, 45 * BAND.charge * 1.05 * q, 60, 26); ctx.fill(); ctx.restore(); }
  for (const s of G.pack.shots) { const [x, y] = at(s); ell(ctx, x, y, 7, 3.4, 'rgba(6,10,6,.5)'); }
}
function packGlow(ctx, at, seen, night) {
  if (G.pack && !inCave()) {
    for (const c of bandList()) {
      const [x, y] = at(c), col = ALIEN_COL[c.k], K = ALIENS[c.k]; if (!seen([x, y], 90) || c.s === 'die') continue; FX.glow(ctx, x, y - K.h, 40, col, (0.1 + 0.3 * night) * c.z);
      if (c.k === 'cuspidor' && c.s === 'wind') FX.glow(ctx, x, y - 34, 40, '#b6ff5a', 0.8 * Math.min(1, c.t * 2)); if (c.s === 'wind' || c.s === 'bite' || c.s === 'charge') { const my = y - K.h - 40; line(ctx, [[x, my - 10], [x, my]], '#ff4a3a', 4); ell(ctx, x, my + 6.5, 2.3, 2.3, '#ff4a3a'); }
    }
    for (const s of G.pack.shots) { const [x, y] = at(s), h = y - 24 - Math.sin(Math.min(1, s.t / s.end) * Math.PI) * 8; FX.glow(ctx, x, h, 26, '#a6f05a', 0.9); ell(ctx, x, h, 5, 4.6, '#eaffc0'); }
  }
  const g = G.gun; if (!g) return;
  for (const b of g.beams) {
    const q = 1 - b.t / 0.13, a = at({ x: b.px, y: b.py }), m = [a[0] + b.fx * 34, a[1] + b.fy * 17 - 36 - b.z * 30], e = at(b), E = b.end || [e[0], e[1] - b.h];
    line(ctx, [m, E], `rgba(255,60,80,${0.35 * q})`, 11 * q + 2); line(ctx, [m, E], `rgba(255,120,130,${0.9 * q})`, 4.5 * q + 0.6); line(ctx, [m, E], `rgba(255,240,235,${q})`, 1.8); FX.glow(ctx, m[0], m[1], 24, LASER, 0.9 * q); FX.glow(ctx, E[0], E[1], b.hit ? 46 : 26, LASER, 0.95 * q);
  }
}
function packHoles(hole, at) { for (const c of bandList()) { const q = at(c); hole(q[0], q[1] - 18, 78, 0.5 * c.z); } if (G.pack) for (const s of G.pack.shots) { const q = at(s); hole(q[0], q[1] - 22, 70, 0.7); } if (G.gun) for (const b of G.gun.beams) { const q = at(b); hole(q[0], q[1] - 14, 120, 0.7 * (1 - b.t / 0.13)); } }
// vida de quem já levou tiro, e o calor da pistola ao lado do jogador
function packBars(ctx, ox, oy, Z, at, px, py) {
  const bar = (x, y, w, v, col) => { ctx.fillStyle = 'rgba(6,7,11,.8)'; ctx.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 7); ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * clamp(v, 0, 1), 4); };
  for (const c of bandList()) { const K = ALIENS[c.k]; if (c.s === 'die' || c.hp >= K.hp) continue; const q = at(c); bar(q[0] * Z + ox, (q[1] - K.h - 34) * Z + oy, 34, c.hp / K.hp, '#ff6b4a'); }
  const g = G.gun; if (g && g.heat > 0.02 && G.S.up.laser && !G.cut) bar(px, py - 74 * Z, 46, g.heat, g.lock ? (G.t % 0.3 < 0.15 ? '#ff3a2a' : '#7a1f1a') : g.heat > 0.7 ? '#ff7a2f' : '#ffd27a');
}
function packRadar(g, pos) { const p = G.S.p; for (const c of bandList()) if (c.s !== 'die' && dist(c.x, c.y, p.x, p.y) < 14) { const [x, y] = pos(c); poly(g, [[x - 3.8, y - 3], [x + 3.8, y - 3], [x, y + 3.8]], '#ff5a3a', '#0b0d14', 0.8); } }

ART.initCombat = function () {
  const ic = (id, fn) => { const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; fn(g); this.icon[id] = c.toDataURL(); };
  ic('laser', (g) => { poly(g, [[-14, -2], [-4, -2], [-8, 22], [-18, 22]], hgrad(g, -18, -4, '#5d6373', '#23262f')); rrect(g, -20, -15, 34, 14, 4, hgrad(g, -20, 14, '#ffffff', '#c3c8d2', '#6b7180')); rrect(g, -14, -11, 15, 6, 2, '#ff7a2f'); rrect(g, 13, -12, 9, 8, 1.5, '#4b505f'); line(g, [[23, -8], [30, -8]], '#ff4d5e', 5); line(g, [[23, -8], [30, -8]], '#ffe9e6', 2); line(g, [[-2, -1], [2, 6], [-5, 8]], '#9aa0ae', 2.4); });
  ic('bando', (g) => { for (const s of [-1, 1]) { line(g, [[s * 12, 0], [s * 24, -16], [s * 14, -29]], '#3a1114', 7); line(g, [[s * 12, 0], [s * 24, -16], [s * 14, -29]], '#e0785a', 3.6); } poly(g, [[-18, -8], [0, -18], [18, -8], [13, 14], [0, 24], [-13, 14]], hgrad(g, -18, 18, '#ffb08a', '#b5432f', '#4a1614'), '#3a1114', 2); for (const s of [-1, 1]) { ell(g, s * 7.5, -1, 5, 5.6, '#1a0a0c'); ell(g, s * 7.5, -1, 3.6, 4.2, '#ffd24a'); } line(g, [[-6, 13], [-2, 17], [2, 17], [6, 13]], '#1a0a0c', 2.6); });
};
