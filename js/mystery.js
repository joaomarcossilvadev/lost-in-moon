'use strict';
// O sinal estranho: marcos de pedra que só se erguem à noite e os drones da sonda Vésper que os guardam.
// S.marks = quantos marcos já responderam (0 a 4), S.off = { idDoDrone: hora em que ele volta a funcionar }.

const MARKS = [
  { n: 'Marco das Batidas', d: [15, 20], drones: 1, give: { bateria: 1, kit: 1 }, log: [
    'Três batidas, cinco, oito. Depois, uma voz no rádio do seu capacete: "Aqui é Helena, comandante da Aurora. Pousamos. Respondam, por favor."',
    'O chamado é do dia em que eles chegaram à Lua. A Terra nunca recebeu essa mensagem. A pedra recebeu.'] },
  { n: 'Marco das Vozes', d: [26, 32], drones: 2, give: { titanio: 2, cilindro: 1 }, log: [
    'Agora são dezenas de vozes, em línguas que você nem sempre reconhece. Todas fazem a mesma pergunta: tem alguém aí?',
    'No meio delas há um registro de máquina: "Sonda Vésper. Drones mapeando as pedras. Base não responde. Aguardando ordem para parar." Eles ainda estão aguardando.'] },
  { n: 'Marco do Eco', d: [36, 42], drones: 2, give: { cristal: 2, kit: 1 }, log: [
    'A voz é a sua. É o pedido de socorro que você fez durante a queda, inteiro, até o instante em que o rádio quebrou.',
    'As pedras guardam todo sinal que passa por perto. Só uma tempestade solar forte consegue calar todas por algumas horas. As batidas mudam: três, cinco, oito, silêncio. Parece uma pergunta. Mais perto da nave, um último marco acabou de se erguer.'] },
  { n: 'A Origem', d: [18, 24], drones: 3, give: {}, log: [
    'Você encosta a luva na pedra e responde do jeito que aprendeu: três batidas, cinco, oito. Ela devolve tudo de uma vez. Cada chamado guardado sobe para o céu: o da Aurora, o da Vésper, o seu.',
    'Alguns segundos depois, o rádio estala. "Ouvimos você. Não temos nave para mandar, mas não vamos sair daqui. Volte para casa."',
    'Os drones também receberam a ordem que esperavam. Um deles ficou com você.'] },
];
const DRONE = { view: 5.5, cos: 0.78, touch: 0.75, alert: 0.9, lose: 9, reach: 1, charge: 0.7, zap: 1.5, dmg: 14, en: 15, stun: 3.2 };
const LIME = '#c6ff4a';

const allMarks = () => G.S.marks >= MARKS.length;
const signalOn = () => dayNum() >= 2 && nightAt(G.S.time) > 0.45; // à noite, do segundo dia em diante
const markDone = (n) => n.mark < G.S.marks;
const markRise = (n) => (n.mark > G.S.marks || dayNum() < 2 ? 0.1 : 0.1 + 0.9 * smooth(0.3, 0.85, nightAt(G.S.time)));
// cada batida do sinal acende um ponto da pedra: grupos de 3, 5 e 8
const beatAt = (i) => i * 0.2 + (i >= 3 ? 0.4 : 0) + (i >= 8 ? 0.4 : 0);

// Entram no fim da lista de objetos, com sorteio próprio, para não mudar jogos já salvos.
function addMarks(nodes, seed, holes) {
  const rng = makeRng(seed ^ 0x35f8), base = rng() * TAU;
  MARKS.forEach((m, i) => nodes.push({ id: nodes.length + 1, type: 'marco', ...roomySpot(nodes, 0.7, m.d, base + i * 2.3, rng, holes), v: 0, r: 0.62, decor: 1, tall: true, mark: i }));
}
function startMystery() {
  const marks = G.SW.nodes.filter((n) => n.mark != null); G.markFx = null; G.sigT = 6; G.pet = null; G.drones = [];
  for (const n of marks) for (let k = 0; k < MARKS[n.mark].drones; k++) {
    const a = k / MARKS[n.mark].drones * TAU + n.mark, R = 2.5 + k * 0.7;
    G.drones.push({ drone: 1, id: `d${n.mark}${k}`, home: n, a, R, w: k % 2 ? -0.42 : 0.42, x: n.x + Math.cos(a) * R, y: n.y + Math.sin(a) * R, wx: 1, wy: 0, z: 0, s: 'sleep', t: 0, up: false });
  }
}

// ---------- marcos ----------
function touchMark(n) {
  const S = G.S; if (markDone(n)) { G.log = { mark: n.mark, first: false }; SFX.play('get'); UI.open('mark'); return; }
  if (!signalOn()) { SFX.play('no'); UI.toast('A pedra está em silêncio. Volte à noite.'); return; }
  if (G.markFx) return; const last = n.mark === MARKS.length - 1; G.markFx = { n, t: 0, end: last ? 4.6 : 1.5, last };
  SFX.play('mark'); flash(n.x, n.y, 240, 1.1, LIME); dustUp(n.x, n.y, 18, { spd: 1.8 }); G.cam.shake = last ? 7 : 4;
  for (const d of G.drones) if (d.home === n) Object.assign(d, { s: 'stun', t: -5 }); // o pulso derruba os guardas
}
function stepMarks(dt) {
  const S = G.S, p = S.p, f = G.markFx;
  if (f) {
    f.t += dt; if (f.last) G.cam.shake = Math.max(G.cam.shake, 2.5 * (1 - f.t / f.end)); if (f.t < f.end) return;
    G.markFx = null; const i = f.n.mark, m = MARKS[i]; S.marks = i + 1; for (const k in m.give) S.inv[k] = (S.inv[k] || 0) + m.give[k];
    G.log = { mark: i, first: true }; UI.open('mark'); return;
  }
  if (inCave() || !signalOn() || allMarks()) { G.sigT = 6; return; }
  if (!S.sigTip) { S.sigTip = 1; UI.toast('O rádio captou um sinal estranho. Siga os anéis verdes no radar.'); }
  G.sigT += dt; if (G.sigT < 9) return; G.sigT = 0;
  const n = G.W.nodes.find((q) => q.mark === S.marks), v = 0.012 + 0.07 * smooth(34, 3, dist(n.x, n.y, p.x, p.y));
  for (let i = 0; i < 16; i++) SFX.tone(i < 3 ? 392 : i < 8 ? 494 : 587, i < 3 ? 390 : i < 8 ? 491 : 583, 0.16, v, 'sine', beatAt(i));
}

// ---------- drones ----------
// luz forte afasta os drones: nave, abrigo, baliza, sinalizador e central com energia
const litSpot = (x, y) => dist(x, y, MID, MID) < 7 || !!hotSpot(x, y, 4) || G.S.structs.some((s) => intact(s) && ((s.id === 'baliza' && dist(x, y, s.x, s.y) < 4.5) || (s.id === 'abrigo' && dist(x, y, s.x, s.y) < 3.2) || (s.id === 'central' && s.e > 0 && dist(x, y, s.x, s.y) < 5)));
const droneFree = (d) => d.up && (d.s === 'patrol' || d.s === 'stun'); // dá para desligar por trás ou caído
function droneGo(d, x, y, v, dt) {
  const dx = x - d.x, dy = y - d.y, l = Math.hypot(dx, dy); if (l < 0.03) return true; const s = Math.min(l, v * dt), nx = d.x + dx / l * s, ny = d.y + dy / l * s;
  droneTurn(d, dx / l, dy / l, dt); if (d.s === 'chase' && litSpot(nx, ny)) return false; d.x = nx; d.y = ny; return true;
}
function droneTurn(d, x, y, dt) { const q = Math.min(1, dt * 5), a = lerp(d.wx, x, q), b = lerp(d.wy, y, q), l = Math.hypot(a, b); if (l > 0.05) { d.wx = a / l; d.wy = b / l; } else { d.wx = -d.wy; d.wy = x; } }
function stepDrones(dt) {
  const S = G.S, p = S.p; G.hunted = false; if (inCave()) return; const calm = allMarks(), night = signalOn(), hid = !!G.cut || litSpot(p.x, p.y);
  for (const d of G.drones) {
    d.up = dayNum() >= 2 && d.home.mark <= S.marks && !(S.off[d.id] > S.time) && !(calm && d === G.drones[0]); if (!d.up) { d.s = 'sleep'; continue; }
    d.t += dt; const set = (s) => { d.s = s; d.t = 0; }, dx = p.x - d.x, dy = p.y - d.y, D = Math.hypot(dx, dy) || 0.01, hx = d.home.x + Math.cos(d.a) * d.R, hy = d.home.y + Math.sin(d.a) * d.R;
    d.z += ((d.s === 'sleep' || d.s === 'stun' ? 0 : 1) - d.z) * Math.min(1, dt * (d.s === 'stun' ? 9 : 3));
    if (d.s === 'stun') { if (Math.random() < dt * 9) burst(d.x, d.y, 2, { cols: SPARK, kind: 'spark', h: 0.4, spd: 1.6, up: 1.4, r: 1.2, life: 0.4 }); if (d.t > DRONE.stun) set('patrol'); continue; }
    if (!night) { if (d.s !== 'sleep') { if (dist(d.x, d.y, hx, hy) < 0.1) set('sleep'); else { d.s = 'patrol'; droneGo(d, hx, hy, 4, dt); } } continue; }
    if (d.s === 'sleep') set('patrol');
    const sees = !calm && !hid && (D < DRONE.touch || (D < DRONE.view && (dx * d.wx + dy * d.wy) / D > DRONE.cos));
    if (d.s === 'patrol') {
      d.a += d.w * dt; droneGo(d, hx, hy, 1.7, dt);
      if (sees) { set('alert'); SFX.play('drone'); if (!S.droneTip) { S.droneTip = 1; UI.toast('Um drone antigo viu você. Corra, ou chegue por trás dele e aperte E.'); } }
    } else if (d.s === 'alert') { droneTurn(d, dx / D, dy / D, dt); if (d.t > DRONE.alert) set(sees || (!hid && D < DRONE.view) ? 'chase' : 'patrol'); }
    else if (d.s === 'chase') {
      G.hunted = true; if (hid || D > DRONE.lose || !droneGo(d, p.x, p.y, D > 0.7 ? 2.35 + 0.35 * diff().dmg : 0, dt)) { set('patrol'); continue; }
      if (D < DRONE.reach + (S.riding ? 0.3 : 0)) { set('charge'); SFX.play('charge'); }
    } else if (d.s === 'charge') {
      G.hunted = true; if (d.t < DRONE.charge) continue; set('stun'); SFX.play('zap'); flash(d.x, d.y, 150, 0.4, '#9fd8ff'); G.rings.push({ x: d.x, y: d.y, r: DRONE.zap * 0.42, t: 0, life: 0.4 }); burst(d.x, d.y, 26, { cols: ['#dff3ff', '#9fd8ff', '#fff'], kind: 'spark', h: 0.7, spd: 4, up: 1.4, r: 1.5, life: 0.45 });
      if (hid || D > DRONE.zap || p.z > 0.35) continue; // saltar na hora certa evita o choque
      if (S.riding) { S.rover.bat = Math.max(0, S.rover.bat - 20); if (inCabin()) continue; } else p.en = Math.max(0, p.en - DRONE.en);
      G.cam.shake = Math.max(G.cam.shake, 6); SFX.play('hurt'); hurt(DRONE.dmg * (S.riding ? 0.5 : 1), 'drone'); if (G.mode === 'play' && Math.random() < 0.3) setFault('curto');
    }
  }
}
function switchOff(d) {
  if (!droneFree(d)) { SFX.play('no'); if (d.s === 'sleep') UI.toast('A carcaça está fechada. Ela só abre à noite.'); return; }
  const S = G.S; S.stats.drones = (S.stats.drones || 0) + 1; if (d.s === 'patrol') S.stats.quiet = 1; S.off[d.id] = S.time + CFG.respawn; d.up = false; SFX.play('off'); burst(d.x, d.y, 22, { cols: SPARK, kind: 'spark', h: 0.6, spd: 2.6, up: 2, r: 1.4, life: 0.7 }); burst(d.x, d.y, 9, { cols: ['#8a7a5c', '#4b505f', '#b9b7b2'], kind: 'chip', h: 0.6, spd: 1.8, up: 2, r: 3.6, life: 1.4 });
  give('sucata', 2); give('silicio', 1); give('bateria', 1);
}
// o drone que fica: segue você, ilumina e ajuda a minerar
const petBonus = () => (allMarks() ? 1 : 0);
function stepPet(dt) {
  if (!allMarks()) { G.pet = null; return; } const p = G.S.p, [wx, wy] = facing(), tx = p.x - wx * 0.9 - wy * 0.8, ty = p.y - wy * 0.9 + wx * 0.8, d = G.pet || (G.pet = { drone: 1, pet: 1, id: 'pet', x: tx, y: ty, wx, wy, z: 1, s: 'pet', t: 0, up: true });
  if (dist(d.x, d.y, tx, ty) > 14) { d.x = tx; d.y = ty; } const k = 1 - Math.exp(-dt * 2.6); d.x += (tx - d.x) * k; d.y += (ty - d.y) * k; droneTurn(d, wx, wy, dt);
}
function stepMystery(dt) { stepDrones(dt); if (G.mode === 'play') { stepPet(dt); stepMarks(dt); } }
function signalSub() {
  const S = G.S; if (allMarks() || dayNum() < 2 || !S.sigTip) return ''; const on = signalOn();
  if (!on && nextSite()) return ''; return `<p class="sub sig" title="Sinal estranho: siga os anéis verdes no radar, à noite">${ico('ring')}<span>Marcos ${S.marks}/${MARKS.length}</span>${on ? '' : ico('moon')}</p>`;
}
function markPanel() {
  const { mark, first } = G.log, m = MARKS[mark], got = Object.entries(m.give).map(([k, n]) => `<span class="chip"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${n}</b></span>`).join('');
  const after = mark === MARKS.length - 1 ? 'O drone segue você, ilumina o caminho e rende 1 material a mais por jazida. Os outros não atacam mais. As pedras também abriram uma passagem: ela já aparece no radar.' : 'O próximo marco já aparece no radar enquanto for noite.';
  return `<section class="panel small log" role="dialog" aria-label="${m.n}"><h2>${m.n}</h2><div class="diary sig">${m.log.map((t) => `<p>${t}</p>`).join('')}</div>${first ? `${got ? `<div class="chips got">${got}</div>` : ''}<p>${after}</p>` : ''}<button class="go" data-act="close" data-focus>Fechar</button></section>`;
}

// ---------- arte ----------
const OBSIDIAN = hex('#05060b', '#10131d', '#272d3e', '#5b6785');
const MARK_H = 104, GLYPH = []; // pontos gravados na face da frente, em px a partir da base
ART.initMystery = function () {
  const V = [15, 75, 135, 195, 255, 315].map((a) => a * Math.PI / 180), at = (i, k) => { const a = V[(i + 6) % 6], r = lerp(18, 13, k), x = Math.cos(a) * r, y = Math.sin(a) * r; return [x, y, k * (MARK_H + (x - y) * 0.55)]; };
  const body = (g) => {
    for (const [i, n] of [[1, 105], [5, -15], [0, 45]]) { const a = n * Math.PI / 180; face(g, [at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1)], auTone(OBSIDIAN, Math.cos(a), Math.sin(a), 0.1)); }
    face(g, V.map((_, i) => at(i, 1)), ramp3(OBSIDIAN, 0.86)); const P = (i, k) => iso(...at(i, k));
    line(g, [P(0, 0), P(0, 1)], 'rgba(150,170,215,.5)', 1); line(g, [P(1, 0), P(1, 1)], 'rgba(190,208,245,.7)', 1.2); line(g, [P(2, 1), P(1, 1), P(0, 1), P(5, 1)], 'rgba(215,228,255,.75)', 1);
    // reflexos longos do vidro e os pontos gravados
    const F = (u, k) => { const a = P(1, k), b = P(0, k); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; };
    poly(g, [F(0.05, 0.98), F(0.3, 0.98), F(0.16, 0.5), F(0.05, 0.4)], 'rgba(160,185,235,.13)'); poly(g, [F(0.7, 0.3), F(0.95, 0.42), F(0.95, 0.02), F(0.8, 0.02)], 'rgba(160,185,235,.09)');
    GLYPH.length = 0; for (const [n, k] of [[3, 0.82], [5, 0.68], [8, 0.54]]) for (let i = 0; i < n; i++) GLYPH.push(F(0.5 + (i - (n - 1) / 2) * 0.122, k));
    for (const [x, y] of GLYPH) ell(g, x, y, 1.15, 1.15, '#020308');
  };
  const rim = (g) => { const r = makeRng(33); for (const [x, y, w, h] of [[-21, 6, 17, 11], [17, 9, 19, 12], [-4, 14, 14, 8], [27, 1, 12, 8]]) rock3d(g, r, { x, y, w, h, cuts: 6, pal: () => (x > 0 ? PAL.dark : PAL.rock) }); pebbles(g, r, 48, 6, PAL.rock); };
  this.node.marco = [makeSprite(110, 175, 55, 145, body)]; this.markRim = makeSprite(150, 130, 75, 90, rim);
  // corpo do drone: casco redondo, tinta gasta da sonda Vésper
  const shell = (paint, worn) => (g) => {
    g.save(); g.beginPath(); g.ellipse(0, 0, 15, 12.5, 0, 0, TAU); const l = g.createRadialGradient(-6, -7, 1, 0, 0, 17); l.addColorStop(0, '#f6efdf'); l.addColorStop(0.45, '#a9a6a4'); l.addColorStop(0.8, '#55586a'); l.addColorStop(1, '#1b1d28'); g.fillStyle = l; g.fill(); g.clip();
    g.beginPath(); g.ellipse(0, -7, 15, 6, 0, 0, Math.PI); g.lineTo(-15, -20); g.lineTo(15, -20); g.fillStyle = paint; g.globalAlpha = 0.72; g.fill(); g.globalAlpha = 1;
    if (worn) { const r = makeRng(5); for (let i = 0; i < 15; i++) ell(g, r() * 28 - 14, r() * 22 - 12, 0.8 + r() * 2.4, 0.5 + r() * 1.3, i % 3 ? 'rgba(74,44,30,.6)' : 'rgba(226,220,206,.5)', r() * 3); poly(g, [[4, -12], [11, -10], [12, -4], [6, -5]], '#171923', '#8d8b86', 0.7); line(g, [[6, -10], [10, -6]], '#c9762f', 1); }
    line(g, [[-15, -1], [-8, 2.2], [0, 3.2], [8, 2.2], [15, -1]], 'rgba(18,20,30,.75)', 1.3); g.restore(); line(g, [[5, -11], [8, -21]], '#8a90a0', 1.3); ell(g, 8, -21.5, 1.6, 1.6, '#d9dbe0');
  };
  this.droneBody = makeSprite(80, 80, 40, 44, shell('#b98a36', 1)); this.petBody = makeSprite(80, 80, 40, 44, shell('#e8e2d2', 0));
};
function drawMark(ctx, sp, n, x, y) {
  const k = markRise(n); ell(ctx, x, y + 2, 33, 15, 'rgba(8,10,18,.5)');
  ctx.save(); ctx.beginPath(); ctx.rect(x - 60, y - 200, 120, 200); ctx.ellipse(x, y, 34, 13, 0, 0, Math.PI); ctx.clip(); blit(ctx, sp, x, y + (1 - k) * MARK_H); ctx.restore(); blit(ctx, ART.markRim, x, y);
}
const droneCol = (d) => (d.pet || allMarks() ? LIME : { patrol: '#ffc04a', alert: '#ff8a2a', chase: '#ff4326', charge: '#ff4326', stun: Math.random() < 0.3 ? '#ffc04a' : '#3a2a22', sleep: '#2a2d3a' }[d.s]);
// px acima do chão, com um balanço lento
const droneUp = (d) => 9 + d.z * (d.pet ? 48 : 24) + Math.sin(G.t * 2.1 + d.x) * 2.4 * d.z;
const screenDir = (d) => { const x = d.wx - d.wy, y = d.wx + d.wy, l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
function droneShadow(ctx, d, x, y, sun) { const u = droneUp(d), k = d.pet ? 0.62 : 1; ell(ctx, x + u * 0.75, y + u * 0.12, 14 * k, 6 * k, `rgba(8,10,18,${0.2 + 0.32 * sun})`); }
function drawDrone(ctx, d, x, y) {
  const [fx, fy] = screenDir(d), a = Math.atan2(fy, fx), k = d.pet ? 0.62 : 1, col = droneCol(d); ctx.save(); ctx.translate(x, y - droneUp(d)); ctx.scale(k, k); if (d.s === 'stun') ctx.rotate(0.28);
  const pods = [0.7, 2.44, -0.7, -2.44].map((o) => [Math.cos(a + o) * 19, Math.sin(a + o) * 9.5]).sort((p, q) => p[1] - q[1]);
  const pod = ([px, py]) => { line(ctx, [[px * 0.55, py * 0.55], [px, py]], '#3a3e4a', 3.2); ell(ctx, px, py + 2.6, 5, 3, '#14161f'); ell(ctx, px, py, 5.2, 3.2, '#5a606d'); ell(ctx, px - 0.8, py - 0.8, 3.6, 2, '#a9adb8'); };
  const eye = () => { const ex = fx * 9.5, ey = fy * 6 + 1; ell(ctx, ex, ey, 5.6, 5.4, '#14161f'); ell(ctx, ex, ey, 3.9, 3.8, col); if (d.s !== 'sleep') ell(ctx, ex - 1, ey - 1.2, 1.3, 1.2, 'rgba(255,255,255,.9)'); else line(ctx, [[ex - 4, ey], [ex + 4, ey]], '#6b7180', 1.4); };
  pod(pods[0]); pod(pods[1]); if (fy < -0.25) eye(); blit(ctx, d.pet ? ART.petBody : ART.droneBody, 0, 0); pod(pods[2]); pod(pods[3]);
  if (fy >= -0.25) eye(); else { ell(ctx, -fx * 7, 2, 4.4, 3.2, '#14161f'); ell(ctx, -fx * 7, 2, 2.8, 1.8, '#7a5a34'); } ctx.restore(); // de costas aparece só o escape
}
// passe aditivo: visão dos drones, pontos dos marcos e o pulso da pedra
function mysteryGlow(ctx, at, seen, list, t, night) {
  for (const e of list) {
    const o = e.o, [x, y] = e.q;
    if (o.mark != null) {
      const k = markRise(o), v = smooth(0.4, 1, k), dy = (1 - k) * MARK_H, on = markDone(o), f = G.markFx && G.markFx.n === o; if (v <= 0) continue; ctx.fillStyle = LIME;
      GLYPH.forEach(([gx, gy], i) => { const b = G.sigT - beatAt(i), l = on || f ? 1 : b > 0 ? 0.35 + 0.65 * Math.exp(-b * 1.2) : 0.35; ctx.globalAlpha = l * v; ctx.beginPath(); ctx.arc(x + gx, y + gy + dy, 1.05, 0, TAU); ctx.fill(); }); ctx.globalAlpha = 1;
      FX.glow(ctx, x, y - 66 + dy, 46, LIME, (on ? 0.2 : 0.26) * v); FX.glow(ctx, x, y, 130, LIME, 0.09 * v, 0.5);
      if (!on && o.mark === G.S.marks) for (const q of [0, 0.5]) { const r = (t * 0.28 + q) % 1; ctx.strokeStyle = `rgba(198,255,74,${(1 - r) * 0.55 * v})`; ctx.lineWidth = 2.4 * (1 - r) + 0.4; ctx.beginPath(); ctx.ellipse(x, y, 34 + r * 96, 17 + r * 48, 0, 0, TAU); ctx.stroke(); }
    } else if (o.drone) {
      const col = droneCol(o), [fx, fy] = screenDir(o), u = droneUp(o), k = o.pet ? 0.62 : 1, dead = o.s === 'sleep' || o.s === 'stun';
      if (fy >= -0.25 && !dead) FX.glow(ctx, x + fx * 9.5 * k, y - u + fy * 6 * k, 24 * k, col, 0.55 + 0.35 * night); if (!dead) FX.glow(ctx, x, y - u + 12 * k, 17 * k, '#7fc8ff', 0.4 * k); // jato que o mantém no ar
      if (o.pet) { FX.glow(ctx, x, y, 130, '#eaffc0', 0.2 * night, 0.5); continue; } if (dead || allMarks()) continue;
      const [c] = hex(col), R = DRONE.view * 45, a = Math.atan2(fy, fx), w = Math.acos(DRONE.cos), al = o.s === 'patrol' ? 0.2 : 0.26; ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5);
      if (o.s === 'charge') { const q = clamp(o.t / DRONE.charge, 0, 1), Z = DRONE.zap * 45; ctx.fillStyle = `rgba(150,215,255,${0.05 + q * 0.11})`; ctx.beginPath(); ctx.arc(0, 0, Z * q, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(190,232,255,.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, Z, 0, TAU); ctx.stroke(); }
      else { const g = ctx.createRadialGradient(0, 0, 8, 0, 0, R); g.addColorStop(0, `rgba(${c},${al})`); g.addColorStop(0.75, `rgba(${c},${al * 0.5})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a - w, a + w); ctx.closePath(); ctx.fill(); }
      ctx.restore(); if (o.s === 'alert' || o.s === 'chase') { const my = y - u - 36; line(ctx, [[x, my - 11], [x, my]], '#ff6a3a', 4); ell(ctx, x, my + 7, 2.4, 2.4, '#ff6a3a'); }
    }
  }
  const f = G.markFx; if (!f) return; const [x, y] = at(f.n), k = f.t / f.end;
  for (let i = 0; i < (f.last ? 6 : 3); i++) { const r = f.t * 0.9 - i * 0.3; if (r < 0 || r > 1.4) continue; ctx.strokeStyle = `rgba(198,255,74,${(1 - r / 1.4) * 0.8})`; ctx.lineWidth = 5 * (1 - r / 1.4) + 0.5; ctx.beginPath(); ctx.ellipse(x, y, r * 330, r * 165, 0, 0, TAU); ctx.stroke(); }
  if (!f.last) return; const on = smooth(0.25, 1, f.t) * (1 - smooth(f.end - 0.5, f.end, f.t)), top = y - 900; // coluna de luz: os chamados sobem para o céu
  for (const [w, a, c] of [[46, 0.16, '198,255,74'], [20, 0.34, '220,255,150'], [6, 0.85, '250,255,235']]) { const g = ctx.createLinearGradient(0, y - 60, 0, top); g.addColorStop(0, `rgba(${c},${a * on})`); g.addColorStop(1, `rgba(${c},${a * on * 0.15})`); ctx.fillStyle = g; ctx.fillRect(x - w / 2, top, w, y - 60 - top); }
  for (let i = 0; i < 26; i++) { const q = (f.t * 0.6 + i * 0.137) % 1; ctx.globalAlpha = on * (1 - q); ctx.fillStyle = '#f4ffd8'; ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4 + q * 5) * (14 + (i % 5) * 9), y - 70 - q * 620, 1.4 + (i % 3) * 0.7, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; FX.glow(ctx, x, y - 60, 260, LIME, 0.7 * on * (1 - k * 0.3));
}
function mysteryHoles(hole, at) {
  if (G.pet) { const q = at(G.pet); hole(q[0], q[1], 150, 0.6); } if (inCave()) return;
  for (const n of G.W.nodes) if (n.mark != null && n.mark <= G.S.marks) { const q = at(n); hole(q[0], q[1] - 40, 150, 0.6 * smooth(0.4, 1, markRise(n)), 0.9); }
  for (const d of G.drones) if (d.up) { const q = at(d); hole(q[0], q[1] - 12, 95, d.s === 'sleep' ? 0.2 : 0.6); }
  if (G.markFx) { const q = at(G.markFx.n); hole(q[0], q[1] - 60, G.markFx.last ? 620 : 340, Math.min(1, G.markFx.t * 2) * 0.85); }
}
function mysteryRadar(g, pos, edge, rng) {
  const S = G.S, p = S.p; if (inCave() || !signalOn()) return;
  for (const d of G.drones) if (d.up && dist(d.x, d.y, p.x, p.y) < rng) { const [x, y] = pos(d); poly(g, [[x - 3.4, y - 2.6], [x + 3.4, y - 2.6], [x, y + 3.4]], allMarks() ? LIME : '#ff5a3a', '#0b0d14', 0.8); }
  const n = G.W.nodes.find((q) => q.mark === S.marks); if (!n) return;
  edge(n, (x, y) => { for (const o of [0, 0.5]) { const k = (G.t * 0.55 + o) % 1; g.strokeStyle = `rgba(198,255,74,${1 - k})`; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 2 + k * 9, 0, TAU); g.stroke(); } ell(g, x, y, 2.6, 2.6, LIME); }); g.lineWidth = 1;
}
