'use strict';
// Perigos da superfície: terremotos que abrem fendas, poeira nos painéis solares e defeitos no traje.
// S.cracks = [{ pts, born, open }], S.dust = poeira nos painéis da nave (0 a 1), s.dust = idem em cada painel construído,
// S.fault = defeito atual do traje (chave de FAULTS), S.wear = quando o desgaste causa o próximo defeito.

const CRACK = { warn: 2.4, life: CYCLE * 1.2, half: 0.4, dmg: 22, fall: 10, max: 10, every: 2.2, jumpSpeed: 3.6 };
const DUST_RATE = 1 / 420, DUST_LOSS = 0.8;
const needShelter = () => !!G.event && G.event.type !== 'sismo';

// ---------- fendas ----------
// ponto mais próximo da fenda e meia largura ali (as pontas afinam)
function crackAt(c, x, y) {
  let best = null; const n = c.pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = c.pts[i], [bx, by] = c.pts[i + 1], dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), qx = ax + dx * t, qy = ay + dy * t, d = dist(x, y, qx, qy);
    if (!best || d < best.d) best = { d, x: qx, y: qy, u: (i + t) / n, nx: -dy, ny: dx };
  }
  best.w = crackHalf(best.u); return best;
}
const crackHalf = (u) => CRACK.half * Math.min(1, u * 5, (1 - u) * 5);
const crackFree = (x, y, m) => inCave() || (G.S.cracks || []).every((c) => crackAt(c, x, y).d > m);

function openCrack(cx, cy) {
  const S = G.S; if (S.cracks.length >= CRACK.max) return false;
  const solid = G.W.nodes.filter((n) => isUp(n) && (n.tall || (NODES[n.type] && NODES[n.type].part)));
  for (let t = 0; t < 40; t++) {
    let a = Math.random() * TAU; const n = 6 + (Math.random() * 3 | 0), pts = [[0, 0]];
    for (let i = 0; i < n; i++) { const [x, y] = pts[i], b = a + (Math.random() - 0.5) * 1.3; pts.push([x + Math.cos(b) * 0.95, y + Math.sin(b) * 0.95]); a += (Math.random() - 0.5) * 0.3; }
    const m = pts[n >> 1], k = t < 12 ? 0 : (t - 12) * 0.2, ox = cx - m[0] + (Math.random() - 0.5) * k, oy = cy - m[1] + (Math.random() - 0.5) * k; for (const q of pts) { q[0] += ox; q[1] += oy; }
    const ok = pts.every(([x, y]) => { const d = dist(x, y, MID, MID); return d > 5.8 && d < PLAY_R - 1 && solid.every((o) => dist(x, y, o.x, o.y) > o.r + 0.9) && S.structs.every((s) => dist(x, y, s.x, s.y) > STRUCTS[s.id].r + 1.2) && (!S.rover || S.riding || dist(x, y, S.rover.x, S.rover.y) > 1.6) && crackFree(x, y, 1.5); });
    if (ok) { S.cracks.push({ pts: pts.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]), born: S.time }); return true; }
  }
  return false;
}
function stepQuake(e, dt) {
  const p = G.S.p; if (inRuin()) return; if (inCave()) { if (!G.quake && !e.cave) { e.cave = 1; G.quake = { t: 0, next: 0 }; } return; }
  G.cam.shake = Math.max(G.cam.shake, 3); if (Math.random() < dt * 9) { const a = Math.random() * TAU, d = Math.random() * 7; dustUp(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 3, { spd: 0.6, up: 0.7 }); }
  e.next -= dt; if (e.next > 0 || e.t > e.end - CRACK.warn) return;
  // a primeira nasce embaixo do jogador; as outras, em volta
  const first = !e.n, a = Math.random() * TAU, d = first ? 0 : 3 + Math.random() * 5; e.n = (e.n || 0) + 1; e.next = CRACK.every; openCrack(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
}
function stepCracks() {
  const S = G.S, p = S.p; if (!S.cracks.length) return;
  for (const c of S.cracks) {
    if (c.open || S.time < c.born + CRACK.warn) continue; c.open = 1; SFX.play('crack'); G.cam.shake = Math.max(G.cam.shake, 6);
    if (!inCave()) for (const [x, y] of c.pts) { dustUp(x, y, 6, { spd: 1.2, up: 1.6, r: 3.4 }); burst(x, y, 4, { cols: ['#8d8b8a', '#4a4a54'], kind: 'chip', spd: 1.8, up: 2.2, r: 3 }); }
    const q = crackAt(c, p.x, p.y); if (!inCave() && q.d < q.w + 0.3 && p.z < 0.25 && !G.cut) { if (S.riding) { S.rover.vh = 2.6; S.rover.hy += 0.2; S.rover.bat = Math.max(0, S.rover.bat - 15); } hurt(S.riding ? CRACK.dmg * 0.5 : CRACK.dmg, 'fenda'); SFX.play('hurt'); }
    // minério exposto na borda
    for (let k = 0, t = 0; k < 2 && t < 20 && S.extra.length < 25; t++) {
      const i = 1 + (Math.random() * (c.pts.length - 2) | 0), [x0, y0] = c.pts[i], [x1, y1] = c.pts[i + 1], l = dist(x0, y0, x1, y1), s = Math.random() < 0.5 ? 1.15 : -1.15, x = x0 - (y1 - y0) / l * s, y = y0 + (x1 - x0) / l * s;
      const r = Math.random(), type = r < METEOR_ORE.titanio ? 'titanio' : r < METEOR_ORE.titanio + METEOR_ORE.silicio ? 'silicio' : 'ferro';
      if (dist(x, y, p.x, p.y) < 1 || !crackFree(x, y, 0.95) || [...G.SW.nodes, ...S.extra].some((n) => isUp(n) && dist(n.x, n.y, x, y) < n.r + 0.8)) continue;
      S.extra.push({ id: S.nid++, type, x, y, v: (Math.random() * 28) | 0, r: NODES[type].r }); k++;
    }
  }
  S.cracks = S.cracks.filter((c) => S.time < c.born + CRACK.life);
}
// a pé: a fenda barra quem anda e fere quem cai dentro; no ar dá para passar por cima
function crackWalk(landed) {
  const p = G.S.p; if (inCave() || p.z > 0.02 || p.vz > 0) return;
  for (const c of G.S.cracks) {
    if (!c.open) continue; const q = crackAt(c, p.x, p.y), m = q.w + 0.17; if (q.w < 0.06 || q.d >= m) continue;
    let nx = p.x - q.x, ny = p.y - q.y, l = Math.hypot(nx, ny); if (l < 0.02) { nx = q.nx; ny = q.ny; l = Math.hypot(nx, ny); }
    p.x = q.x + nx / l * m; p.y = q.y + ny / l * m; if (landed && q.d < q.w * 0.75) { hurt(CRACK.fall, 'fenda'); SFX.play('hurt'); dustUp(p.x, p.y, 8, { spd: 1 }); }
  }
}
// de carro: em velocidade ele salta a fenda; devagar, bate na borda
function crackDrive(sp, hit) {
  const S = G.S, r = S.rover, p = S.p; if (p.z > 0.12) return;
  for (const c of S.cracks) {
    if (!c.open) continue; const q = crackAt(c, p.x, p.y); if (q.w < 0.06 || q.d >= q.w + 0.45) continue;
    if (sp > CRACK.jumpSpeed) { S.stats.leap = 1; r.vh = 2.5; r.hy = Math.max(r.hy ?? 0, G.W.terrain.h(p.x, p.y)) + 0.13; p.z = 0.13; r.bv = (r.bv || 0) + 70; SFX.play('bump'); dustUp(p.x, p.y, 10, { spd: 1.6 }); return; }
    hit(q.x, q.y, q.w + 0.45);
  }
}

// ---------- poeira ----------
function addDust(x, y, r, k) {
  const S = G.S; for (const s of S.structs) if (s.id === 'solar' && dist(s.x, s.y, x, y) < r) s.dust = Math.min(1, (s.dust || 0) + k);
  if (S.sys.energia && dist(x, y, MID, MID) < r + 2) S.dust = Math.min(1, (S.dust || 0) + k);
}
function stepDust(dt) {
  const S = G.S; let top = 0; for (const s of S.structs) if (s.id === 'solar') { s.dust = Math.min(1, (s.dust || 0) + DUST_RATE * dt); top = Math.max(top, s.dust); }
  if (S.sys.energia) { S.dust = Math.min(1, (S.dust || 0) + DUST_RATE * 0.7 * dt); if (S.dust > 0.5 && !S.dustTip) { S.dustTip = 1; UI.toast('Poeira nos painéis da nave. Limpe no painel da nave, em Energia.'); } }
  if (top > 0.5 && !S.panelTip) { S.panelTip = 1; UI.toast('Um painel solar está empoeirado. Chegue perto e aperte E para limpar.'); }
}
const clean = (d) => 1 - DUST_LOSS * (d || 0); // quanto um painel ainda rende
function wipe(o, x, y, h) { o.dust = 0; SFX.play('wipe'); burst(x, y, 26, { cols: DUST, kind: 'puff', h, spd: 1.4, up: 0.8, r: 3.2, life: 1.3 }); }

// ---------- traje ----------
const faultMul = (k) => (G.S.fault && FAULTS[G.S.fault][k]) || 1;
const freeFix = () => canWork() || !!nearStruct('abrigo', 2.7);
function setFault(id) {
  const S = G.S; if (S.fault) return; const all = Object.keys(FAULTS).filter((k) => k !== 'curto' || !S.up.malha); if (id && !all.includes(id)) return; S.fault = id || all[(Math.random() * all.length) | 0]; G.fix = 0;
  SFX.play('warn'); UI.toast(`Defeito no traje: ${FAULTS[S.fault].n.toLowerCase()}.`);
}
function stepFault(dt) {
  const S = G.S, p = S.p; G.fixing = false;
  if (!S.fault) { G.fix = 0; if (S.time > S.wear && !freeFix() && !S.riding && !G.cut) setFault(); return; }
  if (S.fault === 'ar' && Math.random() < dt * 9 && !inside()) burst(p.x, p.y, 1, { cols: ['#e8f6ff'], kind: 'puff', h: 1.1 + p.z, spd: 1.3, up: 0.5, r: 2.4, life: 0.7 });
  if (S.fault === 'curto' && Math.random() < dt * 2.2 && !inside()) burst(p.x, p.y, 5, { cols: SPARK, kind: 'spark', h: 1 + p.z, spd: 1.6, up: 1.2, r: 1.2, life: 0.4 });
  const ok = G.keys.has('KeyR') && !wantsMove() && !G.drilling && p.z <= 0 && (!G.cut || inside()) && (!S.riding || (S.rover.v || 0) < 0.4);
  if (!ok) { G.fix = Math.max(0, (G.fix || 0) - dt * 0.6); return; }
  const free = freeFix(), scrap = have('sucata') > 0; G.fixing = true; G.fix = (G.fix || 0) + dt / (free || scrap ? 2.5 : 7);
  if (Math.random() < dt * 12) burst(p.x, p.y, 1, { cols: SPARK, kind: 'spark', h: 0.9, spd: 1.4, up: 1, r: 1.2, life: 0.35 });
  if (G.fix < 1) return;
  if (!free && scrap) pay({ sucata: 1 }); UI.toast(`${FAULTS[S.fault].n}: consertado.`); S.fault = null; G.fix = 0; G.fixing = false; S.wear = S.time + lerp(240, 400, Math.random()) * diff().gap; SFX.play('fix');
}
function faultHud() {
  const f = G.S.fault && FAULTS[G.S.fault]; if (!f) return ''; const how = freeFix() ? 'Segure R para consertar.' : have('sucata') > 0 ? 'Pare e segure R (usa 1 sucata).' : 'Pare e segure R. Sem sucata, demora mais.';
  return `<b>${f.n}</b><span><em>${f.d}</em> ${how}</span><i style="width:${Math.round(clamp(G.fix || 0, 0, 1) * 100)}%"></i>`;
}

// ---------- desenho ----------
const crackShape = new WeakMap();
function crackPoly(c) {
  let s = crackShape.get(c); if (s) return s; const T = G.W.terrain, n = c.pts.length - 1, L = [], R = [], M = [], sub = 3, h = (i, k) => { const v = Math.sin(i * 12.99 + k * 78.2 + c.pts[0][0] * 9.1) * 43758.5; return v - Math.floor(v); };
  for (let i = 0; i <= n * sub; i++) {
    const u = i / (n * sub), k = Math.min(n - 1, Math.floor(i / sub)), f = i / sub - k, [ax, ay] = c.pts[k], [bx, by] = c.pts[k + 1], l = dist(ax, ay, bx, by), nx = -(by - ay) / l, ny = (bx - ax) / l, x = lerp(ax, bx, f), y = lerp(ay, by, f), w = crackHalf(u), g = T.h(x, y);
    const at = (d) => [isoX(x + nx * d, y + ny * d), isoY(x + nx * d, y + ny * d, g)]; L.push(at(w * (0.75 + h(i, 1) * 0.5))); R.push(at(-w * (0.75 + h(i, 2) * 0.5))); M.push(at((h(i, 3) - 0.5) * 0.16));
  }
  s = { L, R, M, all: [...L, ...R.reverse()] }; crackShape.set(c, s); return s;
}
function paintCrack(ctx, s, grow) {
  const path = (dy) => { ctx.beginPath(); s.all.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + dy) : ctx.moveTo(x, y + dy))); ctx.closePath(); };
  ctx.save(); path(0); ctx.strokeStyle = 'rgba(208,200,186,.34)'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = 'rgba(30,28,32,.5)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#5f5a55'; ctx.fill(); ctx.clip(); // parede do fundo iluminada; o resto cai no escuro
  path(5 * grow); ctx.fillStyle = '#2d2a2c'; ctx.fill(); path(11 * grow); ctx.fillStyle = '#0a090c'; ctx.fill(); ctx.restore();
}
function drawCracks(ctx, seen) {
  const S = G.S; if (inCave()) return;
  for (const c of S.cracks) {
    const s = crackPoly(c); if (!seen(s.M[s.M.length >> 1], 330)) continue; const age = S.time - c.born;
    if (!c.open) { // aviso: a rachadura corre pelo chão e pulsa em vermelho
      const k = clamp(age / CRACK.warn, 0, 1), m = s.M.slice(0, Math.max(2, Math.ceil(s.M.length * Math.min(1, k * 1.6)))), pulse = 0.5 + 0.5 * Math.sin(age * age * 9);
      line(ctx, m, `rgba(255,82,34,${0.16 + k * 0.2 + pulse * 0.14})`, 34 * (0.4 + k * 0.6)); line(ctx, m, `rgba(255,${120 + pulse * 100 | 0},80,.8)`, 3.4); line(ctx, m, '#14100f', 1.8 + k * 2.4); continue;
    }
    const fade = 1 - smooth(CRACK.life - 12, CRACK.life, age); if (age < CRACK.warn + 0.3) { paintCrack(ctx, s, smooth(CRACK.warn, CRACK.warn + 0.3, age)); continue; }
    // aberta de vez: vira uma imagem pronta, porque recortar dez fendas a cada quadro custa caro
    if (!s.img) { const xs = s.all.map((q) => q[0]), ys = s.all.map((q) => q[1]), K = 2; s.x = Math.min(...xs) - 6; s.y = Math.min(...ys) - 6; s.w = Math.max(...xs) + 6 - s.x; s.h = Math.max(...ys) + 6 - s.y; s.img = makeCanvas(Math.ceil(s.w * K), Math.ceil(s.h * K)); const g = s.img.getContext('2d'); g.scale(K, K); g.translate(-s.x, -s.y); g.lineJoin = g.lineCap = 'round'; paintCrack(g, s, 1); }
    ctx.globalAlpha = fade; ctx.drawImage(s.img, s.x, s.y, s.img.width / 2, s.img.height / 2); ctx.globalAlpha = 1;
  }
}
