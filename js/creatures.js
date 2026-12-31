'use strict';
// Criaturas das cavernas. O rastejador é cego e segue o barulho; o enxame de luz é manso e leva até os cristais.
// O calor do sinalizador só espanta. Com a pistola a laser (js/combat.js) o rastejador cai, e outro aparece depois de um tempo. G.life guarda as criaturas da caverna atual e não vai para a partida salva.

const LIFE = { drill: 11, hand: 2.6, step: 3.2, land: 5.5, touch: 1.7, wind: 0.6, dash: 0.3, dashV: 7, hit: 0.7, dmg: 14, away: 13, flare: 16, heat: 4.6 };
const SEGS = [[13, 10], [15, 11.5], [14, 11], [11.5, 9], [8, 6.5]], SEG_GAP = 0.27; // largura e altura de cada parte do corpo, da cabeça à cauda
const crawlers = (i) => Math.max(1, i + 1 + (G.S.diff === 'dificil' ? 1 : G.S.diff === 'facil' ? -1 : 0));

function startLife() {
  const T = G.W.terrain, R = T.rooms, p = G.S.p, far = R.slice(1).sort((a, b) => dist(b.x, b.y, p.x, p.y) - dist(a.x, a.y, p.x, p.y)), L = { w: G.W, bugs: [], swarm: null, z: 0, steps: 0 };
  for (let i = 0; i < crawlers(G.S.cave); i++) { const q = far[i % far.length]; L.bugs.push(newBug(q.x + (i % 2) * 0.6, q.y - (i % 3) * 0.5, i)); }
  const c = far[far.length >> 1]; L.swarm = { swarm: 1, x: c.x, y: c.y, t: 0, fear: 0 }; return (G.life = L);
}
const newBug = (x, y, id) => ({ crawl: 1, id, x, y, wx: 0.7, wy: 0.7, s: 'roam', t: 0, z: 1, wait: 1 + id, hx: x, hy: y, gait: id * 2, seg: SEGS.map((_, i) => ({ x: x - i * 0.19, y: y - i * 0.19 })) });

// ---------- caminho ----------
const roomAt = (T, o) => T.rooms.reduce((b, r) => (dist(r.x, r.y, o.x, o.y) - r.r < dist(b.x, b.y, o.x, o.y) - b.r ? r : b));
function clearWay(T, a, b, dark) { const n = Math.ceil(dist(a.x, a.y, b.x, b.y) / 0.4); for (let i = 1; i <= n; i++) { const x = lerp(a.x, b.x, i / n), y = lerp(a.y, b.y, i / n); if (T.sd(x, y) > -0.3 || (dark && sunlit(x, y))) return false; } return true; }
// salões no caminho até o destino, cada um apontando o seguinte; dark = sem passar pelo salão da saída
function wayTo(T, to, dark) {
  const next = new Map([[to, null]]), q = [to];
  while (q.length) { const r = q.shift(); for (const [m, n] of T.links) { const o = m === r ? n : n === r ? m : null; if (o && !next.has(o) && !(dark && o === T.rooms[0])) { next.set(o, r); q.push(o); } } }
  return next;
}
// próximo ponto para ir de a até b: direto, se der para ver, ou pelo centro dos salões; null = não há caminho
function nextStop(T, a, b, dark) {
  if (clearWay(T, a, b, dark)) return b; const from = roomAt(T, a), to = roomAt(T, b); if (from === to) return b;
  const nx = wayTo(T, to, dark).get(from); if (!nx) return null;
  return clearWay(T, a, nx, dark) || dist(a.x, a.y, from.x, from.y) < 1.4 ? nx : from; // o centro pode ter uma pedra: basta chegar perto
}
const sunlit = (x, y) => { const r = G.W.terrain.rooms[0]; return dist(x, y, r.x, r.y) < r.r + 0.4; }; // salão da saída: a luz do sol segura os rastejadores
const hotSpot = (x, y, r) => (G.flares || []).find((f) => f.t < LIFE.flare && dist(f.x, f.y, x, y) < r);
const haven = (x, y) => sunlit(x, y) || G.S.structs.some((s) => s.id === 'abrigo' && intact(s) && dist(s.x, s.y, x, y) < 2.7);

function bugGo(c, x, y, v, dt) {
  const T = G.W.terrain; if ((c.think = (c.think || 0) - dt) <= 0 || !c.way) { c.think = 0.3; c.way = nextStop(T, c, { x, y }, true); if (!c.way) return false; }
  const w = c.way, dx = w.x - c.x, dy = w.y - c.y, l = Math.hypot(dx, dy); if (dist(x, y, c.x, c.y) < 0.3) return true; if (l < 0.2) { c.think = 0; return true; }
  const k = Math.min(1, dt * 7), a = lerp(c.wx, dx / l, k), b = lerp(c.wy, dy / l, k), n = Math.hypot(a, b); if (n > 0.05) { c.wx = a / n; c.wy = b / n; } else { c.wx = -c.wy; c.wy = dx / l; }
  return bugMove(c, Math.min(v * dt, l));
}
function bugMove(c, d) {
  const ox = c.x, oy = c.y, T = G.W.terrain; c.x += c.wx * d; c.y += c.wy * d;
  for (const n of G.W.nodes) { if (n.type === 'pedra' || !isUp(n)) continue; const ex = c.x - n.x, ey = c.y - n.y, m = n.r + 0.1, l = Math.hypot(ex, ey) || 0.01; if (l >= m) continue; if (c.rock !== n || G.t > c.rockT) { c.rock = n; c.side = ex * -c.wy + ey * c.wx < 0 ? -1 : 1; } c.rockT = G.t + 1; const s = c.side, q = m - l; c.x += ex / l * q - c.wy * s * d * 0.9; c.y += ey / l * q + c.wx * s * d * 0.9; } // contorna a pedra sempre pelo mesmo lado
  T.keepIn(c, 0.15); if (haven(c.x, c.y)) { c.x = ox; c.y = oy; return false; }
  c.gait += dist(ox, oy, c.x, c.y) * 9; return true;
}
function bugTail(c) { let a = c; for (const [i, s] of c.seg.entries()) { if (!i) { s.x = c.x; s.y = c.y; a = s; continue; } const dx = s.x - a.x, dy = s.y - a.y, l = Math.hypot(dx, dy) || 0.01; if (l > SEG_GAP) { s.x = a.x + dx / l * SEG_GAP; s.y = a.y + dy / l * SEG_GAP; } a = s; } }

// ---------- comportamento ----------
// quão longe o barulho do jogador chega agora; durante um tremor, ninguém ouve nada
function noise(L) {
  const p = G.S.p, land = L.z > 0.02 && p.z <= 0.02; L.z = p.z; if (G.quake && G.quake.t > 0) return 0;
  if (G.gun && G.gun.rest < 0.3) return LIFE.drill; if (G.drilling) return G.byHand ? LIFE.hand : LIFE.drill; if (land) return LIFE.land; return G.moving && p.z <= 0.02 ? LIFE.step * (G.stick && Math.hypot(...G.stick) < 0.55 ? 0.45 : 1) * (G.S.up.manto ? 0.5 : 1) : 0;
}
const hiddenIn = () => !!G.cut || haven(G.S.p.x, G.S.p.y);
function bugSet(c, s) { c.s = s; c.t = 0; c.way = null; }
function dig(c, wait, near) { bugSet(c, 'dig'); c.away = wait; c.near = !!near; SFX.play('dig'); }
function stepBug(c, L, dt) {
  const S = G.S, p = S.p, T = G.W.terrain, D = dist(c.x, c.y, p.x, p.y), hid = hiddenIn(), heard = !hid && L.loud > 0 && D < L.loud * (c.s === 'hunt' || c.s === 'seek' ? 1.4 : 1); c.t += dt;
  if (c.s === 'dig') { // entra no chão e reaparece longe
    c.z = Math.max(0, c.z - dt * 1.7); if (c.z > 0 && Math.random() < dt * 22) dustUp(c.x, c.y, 2, { spd: 1.1, up: 0.8 });
    if (c.t < c.away) return; const R = T.rooms.slice(1).sort((a, b) => dist(b.x, b.y, p.x, p.y) - dist(a.x, a.y, p.x, p.y)), way = c.near && wayTo(T, roomAt(T, p), true), q = (way && (R.findLast((r) => way.has(r) && dist(r.x, r.y, p.x, p.y) > 7) || R.find((r) => way.has(r) && dist(r.x, r.y, p.x, p.y) > 5))) || R[Math.random() * Math.ceil(R.length / 2) | 0];
    Object.assign(c, newBug(q.x, q.y, c.id), { z: 0, s: 'rise' }); T.keepIn(c, 0.4); return;
  }
  if (c.s === 'rise') { c.z = Math.min(1, c.z + dt * 1.4); if (Math.random() < dt * 22) dustUp(c.x, c.y, 2, { spd: 1.1, up: 0.8 }); if (c.z >= 1) { bugSet(c, 'roam'); c.wait = 1; } return; }
  const f = hotSpot(c.x, c.y, LIFE.heat);
  if (f && c.s !== 'flee') { bugSet(c, 'flee'); c.fx = f.x; c.fy = f.y; SFX.play('screech'); S.stats.susto = (S.stats.susto || 0) + 1; }
  if (c.s === 'flee') { const l = Math.hypot(c.x - c.fx, c.y - c.fy) || 0.01, k = Math.min(1, dt * 9); c.wx = lerp(c.wx, (c.x - c.fx) / l, k); c.wy = lerp(c.wy, (c.y - c.fy) / l, k); bugMove(c, 3.8 * dt); if (c.t > 1.3) dig(c, LIFE.away); return; }
  if (heard) { c.hx = p.x; c.hy = p.y; }
  const near = !hid && D < LIFE.touch, fast = 2.3 + 0.4 * diff().dmg;
  if (c.s === 'roam') {
    if (heard) { bugSet(c, 'hear'); SFX.play('crawl'); if (!S.tips.crawl) { S.tips.crawl = 1; UI.toast('Um rastejador ouviu você. Ele é cego: pare de fazer barulho e saia da frente.'); } return; }
    if ((c.wait -= dt) > 0) return; if (!c.to) { const R = T.rooms; c.to = R[1 + (Math.random() * (R.length - 1)) | 0]; c.gt = 0; }
    c.gt += dt; const ok = bugGo(c, c.to.x, c.to.y, 0.95, dt); if (!ok || dist(c.x, c.y, c.to.x, c.to.y) < 0.8 || c.gt > 22) { c.to = null; c.way = null; c.wait = 2 + Math.random() * 4; }
  } else if (c.s === 'hear') { bugTurn(c, c.hx - c.x, c.hy - c.y, dt * 6); if (c.t > 0.9) bugSet(c, 'hunt'); }
  else if (c.s === 'hunt') {
    G.hunted = true; if (near && clearWay(T, c, p)) { bugSet(c, 'wind'); SFX.play('hiss'); return; }
    const ok = bugGo(c, c.hx, c.hy, fast, dt); if (!ok && dist(c.x, c.y, c.hx, c.hy) > 5) return dig(c, 3, 1); // a luz da saída barra o caminho: cava por baixo e sai mais perto
    if (!ok || dist(c.x, c.y, c.hx, c.hy) < 0.5 || c.t > 25) bugSet(c, 'seek'); else if (heard) c.t = 0;
  } else if (c.s === 'seek') { // chegou onde ouviu o barulho e procura com as antenas
    if (near && clearWay(T, c, p)) { bugSet(c, 'wind'); SFX.play('hiss'); return; } if (heard) { bugSet(c, 'hunt'); return; }
    bugTurn(c, Math.cos(c.t * 1.9 + c.id), Math.sin(c.t * 1.9 + c.id), dt * 3); if (c.t > 3.6) { bugSet(c, 'roam'); c.wait = 0.5; c.to = null; }
  } else if (c.s === 'wind') { G.hunted = true; if (c.t < LIFE.wind - 0.25) bugTurn(c, p.x - c.x, p.y - c.y, dt * 9); if (c.t > LIFE.wind) bugSet(c, 'dash'); } // empina antes do bote: é a hora de sair da frente
  else if (c.s === 'dash') {
    G.hunted = true; bugMove(c, LIFE.dashV * dt);
    if (!hiddenIn() && dist(c.x, c.y, p.x, p.y) < LIFE.hit && p.z < 0.3) { SFX.play('hurt'); G.cam.shake = Math.max(G.cam.shake, 7); burst(p.x, p.y, 12, { cols: SPARK, kind: 'spark', h: 0.7, spd: 2.6, up: 1.6, r: 1.4, life: 0.5 }); hurt(LIFE.dmg, 'garra'); dig(c, LIFE.away * 0.7); return; }
    if (c.t > LIFE.dash) { c.hx = c.x; c.hy = c.y; bugSet(c, 'seek'); }
  }
}
function bugTurn(c, x, y, k) { const l = Math.hypot(x, y) || 1; k = Math.min(1, k); if ((c.wx * x + c.wy * y) / l < -0.98) { c.wx = -y / l; c.wy = x / l; } const a = lerp(c.wx, x / l, k), b = lerp(c.wy, y / l, k), n = Math.hypot(a, b); if (n > 0.05) { c.wx = a / n; c.wy = b / n; } else { const q = c.wx; c.wx = -c.wy; c.wy = q; } }

function stepSwarm(w, dt) {
  const S = G.S, p = S.p, T = G.W.terrain, cr = G.W.nodes.filter((n) => n.type === 'cristal' && isUp(n)), by = (o) => cr.reduce((b, n) => (!b || dist(n.x, n.y, o.x, o.y) < dist(b.x, b.y, o.x, o.y) ? n : b), null); w.t += dt;
  w.fear = Math.max(0, w.fear - dt); if (G.drilling && !G.byHand && dist(w.x, w.y, p.x, p.y) < 4) w.fear = 3; const D = dist(w.x, w.y, p.x, p.y);
  let to = by(D < 6 ? p : w) || T.rooms[0], v = 1; // perto de você, ele mostra o caminho e espera
  if (w.fear > 0) { v = 2.6; const l = D || 0.01; to = { x: w.x + (w.x - p.x) / l * 2, y: w.y + (w.y - p.y) / l * 2 }; if (T.sd(to.x, to.y) > -0.4) to = roomAt(T, w); }
  else if (D < 6) { v = D > 3.2 ? 0 : 3.4; if (!S.tips.swarm && cr.length) { S.tips.swarm = 1; UI.toast('Um enxame de luz. Ele é manso e voa até os cristais: siga as luzes.'); } }
  if (!(w.think > 0)) { w.think = 0.3; w.way = nextStop(T, w, to); } w.think -= dt; const q = w.way, dx = q.x - w.x, dy = q.y - w.y, l = Math.hypot(dx, dy); if (l > 0.6) { const s = Math.min(l, v * dt); w.x += dx / l * s; w.y += dy / l * s; }
}

function stepLife(dt) {
  for (const f of G.flares || []) {
    f.t += dt; if (f.t < LIFE.flare) { if (Math.random() < dt * 26) burst(f.x, f.y, 1, { cols: ['#fff1e0', '#ff9a7a', '#ff5a4a'], kind: 'spark', h: 0.25, spd: 1.5, up: 1.9, r: 1.3, life: 0.6 }); if (Math.random() < dt * 5) dustUp(f.x, f.y, 1, { h: 0.3, spd: 0.2, up: 0.8, r: 3.2 }); }
  }
  if (G.flares) G.flares = G.flares.filter((f) => f.t < LIFE.flare + 6);
  if (!inCave() || inRuin()) { G.life = null; return; } const L = G.life && G.life.w === G.W ? G.life : startLife(); L.loud = noise(L);
  for (const c of L.bugs) { if (G.mode !== 'play') return; stepBug(c, L, dt); bugTail(c); } stepSwarm(L.swarm, dt);
}

// ---------- sinalizador ----------
function lightFlare() {
  const S = G.S, p = S.p, [wx, wy] = facing(), x = p.x + wx * 0.45, y = p.y + wy * 0.45, ok = inBounds(x, y, 0.2);
  S.inv.fogo--; G.flares.push({ x: ok ? x : p.x, y: ok ? y : p.y, t: 0 }); SFX.play('flare'); flash(x, y, 170, 0.5, '#ff8a6a');
}
function firstFlares() { const S = G.S; if (S.tips.fogo) return; S.tips.fogo = 1; give('fogo', 2); UI.toast(`Havia 2 sinalizadores presos na escada. O calor espanta o que vive aqui. ${Touch.on ? 'Toque no item' : `Aperte ${keyName('5')}`} para acender.`); }

// ---------- arte ----------
const BUG_COL = { roam: '#8fd8ff', rise: '#8fd8ff', dig: '#8fd8ff', seek: '#ffc04a', hear: '#ffc04a', hunt: '#ff7a3a', wind: '#ff4326', dash: '#ff4326', flee: '#d8c6ff' };
function drawCrawler(ctx, c, at) {
  if (c.z <= 0.02) return; const [hx, hy] = at(c), dx = c.wx - c.wy, dy = (c.wx + c.wy) * 0.5, rear = c.s === 'wind' ? Math.min(1, c.t * 4) : c.s === 'hear' ? 0.4 : 0, P = c.seg.map((s, i) => ({ i, q: at(s) })); ctx.save(); ctx.globalAlpha *= Math.min(1, c.z * 1.4);
  for (const { i, q } of P) ell(ctx, q[0] + 3, q[1] + 2, SEGS[i][0] * 1.15 * c.z, SEGS[i][0] * 0.55 * c.z, 'rgba(6,6,12,.4)');
  for (const { i, q } of P.sort((a, b) => a.q[1] - b.q[1])) {
    const [w, h] = SEGS[i], pr = c.seg[Math.max(0, i - 1)], me = c.seg[i], ax = i ? pr.x - me.x : c.wx, ay = i ? pr.y - me.y : c.wy, vx = ax - ay, vy = (ax + ay) * 0.5, l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l, up = (h * 0.95 + (i < 2 ? rear * (i ? 5 : 13) : 0)) * c.z, x = q[0], y = q[1] - up, k = c.z;
    for (const s of [-1, 1]) { const g = Math.sin(c.gait + i * 1.5 + (s > 0 ? Math.PI : 0)), px = -uy * 2 * s, py = ux * s, n = Math.hypot(px, py) || 1, X = px / n, Y = py / n, r = w * 0.85, fx = q[0] + X * (r + 10) + ux * g * 5, fy = q[1] + Y * (r + 10) * 0.55 + uy * g * 5 - Math.max(0, g) * 3; line(ctx, [[x + X * r * 0.6, y + Y * r * 0.4], [x + X * (r + 6) + ux * g * 3, y - 5 + Y * r * 0.4], [fx, fy]], '#3a3444', 3.4 * k); line(ctx, [[x + X * (r + 6) + ux * g * 3, y - 5 + Y * r * 0.4], [fx, fy]], '#8f86a0', 1.4 * k); }
    const g = ctx.createRadialGradient(x - w * 0.35, y - h * 0.55, 1, x, y, w * 1.15); g.addColorStop(0, '#f1e6ee'); g.addColorStop(0.4, '#b3a3b6'); g.addColorStop(0.8, '#5f5470'); g.addColorStop(1, '#2a2436'); ell(ctx, x, y, w * k, h * k, g);
    ctx.strokeStyle = 'rgba(32,26,44,.6)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(x - ux * w * 0.3, y - uy * h * 0.3 + 1, w * 0.72 * k, h * 0.66 * k, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); // borda da placa
    if (i) { ell(ctx, x, y - h * 0.35, 2.6 * k, 1.8 * k, BUG_COL[c.s]); continue; }
    // cabeça sem olhos: boca em pinça e duas antenas que apalpam o ar
    const X = -uy * 2, Y = ux, n = Math.hypot(X, Y) || 1, o = 4 + rear * 4 + (c.s === 'dash' ? 4 : 0); for (const s of [-1, 1]) {
      const bx = x + ux * w * 0.75 + X / n * s * 5, by = y + uy * w * 0.6 + Y / n * s * 3 + 3; line(ctx, [[bx, by], [bx + ux * 7 + X / n * s * o, by + uy * 6 + Y / n * s * o * 0.5], [bx + ux * 13 + X / n * s * o * 0.3, by + uy * 11 + 1]], '#1e1826', 3.6); line(ctx, [[bx, by], [bx + ux * 7 + X / n * s * o, by + uy * 6 + Y / n * s * o * 0.5]], '#e9d6c0', 1.5);
      const wv = Math.sin(G.t * (c.s === 'roam' ? 2.2 : 7) + s * 1.3 + c.id) * 6; ctx.strokeStyle = '#cdbfd4'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + ux * w * 0.5 + X / n * s * 4, y - h * 0.4); ctx.quadraticCurveTo(x + ux * 22 + X / n * s * 14, y - 20 + uy * 12, x + ux * 36 + X / n * s * (17 + wv), y - 12 + uy * 26 + wv * 0.5); ctx.stroke();
    }
  }
  ctx.restore();
}
function lifeGround(ctx, at, seen) {
  for (const f of G.flares || []) { const [x, y] = at(f); if (!seen([x, y], 60)) continue; const on = f.t < LIFE.flare; ell(ctx, x, y + 1, 11, 5, 'rgba(8,8,14,.45)'); line(ctx, [[x - 9, y + 1], [x + 5, y - 5]], '#1b1d28', 6); line(ctx, [[x - 9, y], [x + 3, y - 5]], on ? '#e8452a' : '#5a3a36', 4); line(ctx, [[x - 9, y], [x - 5, y - 1.6]], '#d9dbe0', 4); }
  const L = G.life; if (!L || !inCave()) return; for (const c of L.bugs) if (c.s === 'wind') { const [x, y] = at(c), k = Math.min(1, c.t / LIFE.wind), a = Math.atan2(c.wx + c.wy, c.wx - c.wy), R = 45 * (LIFE.dashV * LIFE.dash + LIFE.hit); ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.5); ctx.fillStyle = `rgba(255,70,38,${0.12 + 0.3 * k})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a - 0.28, a + 0.28); ctx.closePath(); ctx.fill(); ctx.restore(); } // para onde vai o bote
}
const motes = (w, fn) => { const N = Lite.on ? 9 : 17; for (let i = 0; i < N; i++) { const a = w.t * (0.5 + (i % 5) * 0.16) + i * 2.4, r = (0.5 + 0.5 * Math.sin(w.t * 0.7 + i * 1.7)) * (w.fear > 0 ? 76 : 40) + 8; fn(Math.cos(a) * r, Math.sin(a) * r * 0.5 - 34 - Math.sin(w.t * 1.3 + i * 2.1) * 16, i); } };
function lifeGlow(ctx, at, seen, t) {
  for (const f of G.flares || []) { if (f.t > LIFE.flare) continue; const [x, y] = at(f); if (!seen([x, y], 330)) continue; const k = Math.min(1, (LIFE.flare - f.t) / 1.5) * (0.82 + 0.18 * Math.sin(t * 31) * Math.sin(t * 17)); FX.glow(ctx, x, y, LIFE.heat * 52, '#ff4a36', 0.36 * k, 0.52); FX.glow(ctx, x + 5, y - 7, 46, '#ff7a5a', 0.95 * k); ell(ctx, x + 6, y - 7, 3.6, 3.6, '#fff4e8'); }
  const L = G.life; if (!L || !inCave()) return;
  for (const c of L.bugs) {
    if (c.z < 0.1) continue; const [x, y] = at(c), col = BUG_COL[c.s]; if (!seen([x, y], 90)) continue; for (const [i, s] of c.seg.entries()) if (i) { const q = at(s); FX.glow(ctx, q[0], q[1] - SEGS[i][1] * 1.3 * c.z, 13, col, 0.5 * c.z); }
    if (['hear', 'hunt', 'wind', 'dash'].includes(c.s)) { const my = y - 58; line(ctx, [[x, my - 11], [x, my]], col, 4); ell(ctx, x, my + 7, 2.4, 2.4, col); }
  }
  const w = L.swarm, [x, y] = at(w); if (!seen([x, y], 140)) return; FX.glow(ctx, x, y - 30, 105, '#6fffd8', 0.2, 0.8); ctx.fillStyle = '#e4fff6';
  motes(w, (a, b, i) => { if (!Lite.on) FX.glow(ctx, x + a, y + b, 9 + (i % 3) * 3, i % 4 ? '#6fffd8' : '#ffb0e0', 0.6 + 0.3 * Math.sin(w.t * 4 + i)); ctx.beginPath(); ctx.arc(x + a, y + b, 1.3 + (i % 3) * 0.5, 0, TAU); ctx.fill(); });
}
function lifeHoles(hole, at) {
  for (const f of G.flares || []) if (f.t < LIFE.flare) { const q = at(f); hole(q[0], q[1] - 6, 300, 0.92 * Math.min(1, (LIFE.flare - f.t) / 1.5)); }
  const L = G.life; if (!L || !inCave()) return; const w = at(L.swarm); hole(w[0], w[1] - 28, 150, 0.62, 0.75); for (const c of L.bugs) if (c.z > 0.1) { const q = at(c); hole(q[0], q[1] - 10, c.s === 'roam' ? 52 : 84, (c.s === 'roam' ? 0.38 : 0.62) * c.z); }
}
function lifeRadar(g, pos, rng) {
  const L = G.life, p = G.S.p; if (!L || !inCave()) return; const w = pos(L.swarm); if (dist(L.swarm.x, L.swarm.y, p.x, p.y) < rng) { ell(g, w[0], w[1], 4.4, 4.4, 'rgba(111,255,216,.35)'); ell(g, w[0], w[1], 2, 2, '#b8ffec'); }
  for (const c of L.bugs) if (c.z > 0.4 && dist(c.x, c.y, p.x, p.y) < 11) { const [x, y] = pos(c); poly(g, [[x - 3.6, y - 2.8], [x + 3.6, y - 2.8], [x, y + 3.6]], c.s === 'roam' ? '#c9a6b8' : '#ff5a3a', '#0b0d14', 0.8); }
}
ART.initLife = function () {
  const c = makeCanvas(64, 64), g = c.getContext('2d'); g.translate(32, 32); g.lineJoin = g.lineCap = 'round'; g.rotate(0.5); rrect(g, -6, -10, 12, 36, 3, hgrad(g, -6, 6, '#ff8a6a', '#a8281a')); rrect(g, -6, 15, 12, 8, 0, '#d9dbe0'); rrect(g, -4, -14, 8, 6, 1, '#4b505f');
  for (const [a, r] of [[-2.3, 13], [-1.95, 17], [-1.57, 19], [-1.2, 17], [-0.85, 13]]) line(g, [[Math.cos(a) * 5, -14 + Math.sin(a) * 4], [Math.cos(a) * r, -14 + Math.sin(a) * r * 0.85]], '#ffc48a', 2.6); ell(g, 0, -16, 5.5, 6, '#fff4e0'); this.icon.fogo = c.toDataURL();
};
