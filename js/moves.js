'use strict';
// Passos sem escorregar, direção no salto, subir e descer do carro e troca da bateria dele.

// ---------- passada ----------
// Enquanto o pé está no chão, ele recua exatamente o que o corpo avança. k = 0 devagar, 1 correndo (com os dois pés no ar entre os passos).
const TILE_PX = 45.25; // um quadrado do mapa, em pixels do desenho
const gaitOf = (k) => { const A = lerp(8, 11.5, k), s = lerp(0.52, 0.28, k); return { A, s, rate: Math.PI * s * TILE_PX / A }; };
// [avanço, altura, ponta para baixo] de um pé na fase q; q = 0 é a hora em que ele pisa
function footAt(q, k) {
  const { A, s } = gaitOf(k), u = ((q / TAU) % 1 + 1) % 1; if (u < s) return [A * (1 - 2 * u / s), 0, 0];
  const v = (u - s) / (1 - s); return [-A * Math.cos(Math.PI * v), Math.sin(Math.PI * v) * lerp(4.5, 7, k), Math.sin(Math.PI * Math.min(1, v * 1.5))];
}
// sobe e desce do quadril: mais baixo com um pé no chão, mais alto no meio do voo
function hipBob(ph, k) { const { s } = gaitOf(k), h = ((ph / Math.PI) % 1 + 1) % 1, on = Math.min(1, 2 * s); return h < on ? -1.3 * Math.sin(Math.PI * h / on) : 3.6 * Math.sin(Math.PI * (h - on) / (1 - on)); }

// dx, dy = quanto ele andou de verdade neste passo, já contando pedras e paredes
function walkBy(dx, dy, dt) {
  const p = G.S.p, d = Math.hypot(dx, dy), T = G.W.terrain; G.pace = lerp(G.pace || 0, clamp(d / dt / (CFG.walkSpeed * 0.9), 0, 1), 1 - Math.exp(-dt * 9)); if (d < 1e-5) return;
  // direção do passo em relação ao rosto: andando de lado ou de costas, as pernas acompanham
  const sx = (dx - dy) * Math.SQRT1_2 / d, sy = (dx + dy) * Math.SQRT1_2 / d, q = 1 - Math.exp(-dt * 16), f = sx * p.fx + sy * p.fy, s = sy * p.fx - sx * p.fy;
  G.stepF = lerp(G.stepF ?? 1, f, q); G.stepS = lerp(G.stepS || 0, s, q);
  const n = Math.floor(G.walk / Math.PI); G.walk += d * gaitOf(G.pace).rate; if (Math.floor(G.walk / Math.PI) === n) return;
  const k = n % 2 ? 0.1 : -0.1, wx = dx / d, wy = dy / d, a = gaitOf(G.pace).A / TILE_PX, x = p.x + wx * a - wy * k, y = p.y + wy * a + wx * k; // a marca fica embaixo do pé que pisou
  G.prints.push({ x, y, a: Math.atan2((wx + wy) * TH, (wx - wy) * TW) }); if (G.prints.length > 600) G.prints.shift();
  SFX.play('step'); dustUp(x, y, 2, { spd: 0.45, up: 0.35, life: 0.8, r: 1.7 }); burst(x, y, 2, { cols: DUST, spd: 0.7, up: 0.6, life: 0.7, r: 0.9 });
}
// vira o rosto pelo lado mais curto
function turnTo(p, ix, iy, q) { const a = Math.atan2(p.fy, p.fx), b = a + angDiff(Math.atan2(iy, ix), a) * q; p.fx = Math.cos(b); p.fy = Math.sin(b); }

// ---------- salto ----------
// No ar ele tem embalo: solta a tecla e continua; aponta para outro lado e o jato da mochila (ou das botas) empurra para lá.
const AIR = { turn: 7, jet: 13, drift: 0.8, face: 22 };
function airMove(dt, wx, wy, v) {
  const p = G.S.p, a = G.airV || (G.airV = [0, 0]), jet = !!G.S.up.botas, k = 1 - Math.exp(-dt * (jet ? AIR.jet : AIR.turn));
  if (v > 0) {
    const ex = wx * v - a[0], ey = wy * v - a[1], e = Math.hypot(ex, ey); a[0] += ex * k; a[1] += ey * k; G.jetT = Math.max(0, (G.jetT || 0) - dt);
    if (e > 1.2) { // mudando de rumo: o gás sai para o lado contrário
      const z = G.W.terrain.h(p.x, p.y) + p.z * 1.5 + (jet ? 0.15 : 1), l = e / (jet ? 2.6 : 1.7);
      for (let i = 0; i < 2; i++) G.parts.push({ x: p.x, y: p.y, h: z, vx: a[0] - ex / l + (Math.random() - 0.5) * 0.6, vy: a[1] - ey / l + (Math.random() - 0.5) * 0.6, vh: jet ? -0.6 : 0.1, t: 0, life: 0.3 + Math.random() * 0.25, r: jet ? 1.5 : 1.2, col: jet ? '#9dffe0' : '#dfe6f2', glow: jet, kind: jet ? undefined : 'puff', spin: 0 });
      if (!G.jetT) { SFX.play('jet'); G.jetT = 0.3; }
    }
  } else { const d = Math.exp(-dt * AIR.drift); a[0] *= d; a[1] *= d; }
  p.x += a[0] * dt; p.y += a[1] * dt; G.S.stats.dist += Math.hypot(a[0], a[1]) * dt;
}
// velocidade no ar vista pelo corpo, de -1 a 1: [para a frente, para o lado]
function airLook() {
  const a = G.airV, p = G.S.p; if (!a || p.z <= 0) return [0, 0]; const x = (a[0] - a[1]) * Math.SQRT1_2 / 5, y = (a[0] + a[1]) * Math.SQRT1_2 / 5;
  return [clamp(x * p.fx + y * p.fy, -1, 1), clamp(y * p.fx - x * p.fy, -1, 1)];
}

// ---------- subir e descer do carro ----------
// G.brd = { dir: 1 sobe, -1 desce, ph: 'walk' | 'go', u, t, x, y }; G.fuel = { ph, t, x, y, put }
const BOARD = { secs: 0.85, walk: 1.5, reach: 1.02, fuelSecs: 1.9, plug: 0.75, amount: 60, rate: 55 };
const boarding = () => !!(G.brd || G.fuel);
function carSides(r) { // os dois lados do carro, primeiro o mais perto do jogador
  const p = G.S.p, c = Math.cos(r.a), s = Math.sin(r.a), wx = (c + s) * Math.SQRT1_2, wy = (s - c) * Math.SQRT1_2;
  return [[-wy, wx], [wy, -wx]].map(([a, b]) => [r.x + a * BOARD.reach, r.y + b * BOARD.reach]).sort((a, b) => dist(a[0], a[1], p.x, p.y) - dist(b[0], b[1], p.x, p.y))
    .filter(([x, y]) => ![...G.W.nodes, ...G.S.extra].some((n) => Math.abs(n.x - x) < 2 && Math.abs(n.y - y) < 2 && isUp(n) && dist(x, y, n.x, n.y) < n.r + 0.15) && !G.S.structs.some((q) => dist(x, y, q.x, q.y) < STRUCTS[q.id].r + 0.15) && dist(x, y, MID, MID) > 1.7);
}
function busyHands() { G.drilling = false; SFX.drill(false); G.loud = 0; G.target = null; G.prog = 0; G.place = null; }
function boardCar() {
  if (boarding() || G.cut || G.S.riding || G.S.p.z > 0) return; const p = G.S.p, s = carSides(G.S.rover)[0] || [p.x, p.y]; busyHands();
  G.brd = { dir: 1, ph: 'walk', u: 0, t: 0, x: s[0], y: s[1] };
}
function getOff() {
  leaveRover(); if (G.S.riding) return; const p = G.S.p; busyHands(); SFX.play('door'); G.brd = { dir: -1, ph: 'go', u: 1, t: 0, x: p.x, y: p.y };
}
// anda sozinho até (x, y); devolve true quando chegou
function stepTo(o, dt) {
  const p = G.S.p, dx = o.x - p.x, dy = o.y - p.y, l = Math.hypot(dx - dy, dx + dy) || 1; if (Math.hypot(dx, dy) < 0.1 || o.t > BOARD.walk) { p.x = o.x; p.y = o.y; G.moving = false; return true; }
  G.auto = [(dx - dy) / l, (dx + dy) / l]; stepMove(dt); G.auto = null; return false;
}
function stepBoard(dt) {
  const p = G.S.p, r = G.S.rover, move = wantsMove(); G.target = null; if (G.fuel) return stepFuel(dt, move);
  const b = G.brd; b.t += dt; if (!r) { G.brd = null; return; }
  if (b.ph === 'walk') { if (move && b.t > 0.15) { G.brd = null; return stepMove(dt); } if (stepTo(b, dt)) { b.ph = 'go'; b.t = 0; SFX.play('door'); } return; }
  G.moving = false; const was = b.u; b.u = clamp(b.u + b.dir * dt / BOARD.secs, 0, 1); if ((was < 0.3) !== (b.u < 0.3)) SFX.play('rung');
  const x = r.x - p.x, y = r.y - p.y, q = 1 - Math.exp(-dt * 14), k = b.dir;
  if (b.u > 0.55) turnTo(p, Math.cos(r.a), Math.sin(r.a), q); else turnTo(p, (x - y) * k, (x + y) * k, q); // olha para o carro, depois para a frente dele
  if (b.dir > 0 && b.u >= 1) { G.brd = null; enterRover(); r.bv = -70; }
  else if (b.dir < 0 && (b.u <= 0 || (move && b.u < 0.3))) { G.brd = null; G.anim.land = 0.7; dustUp(p.x, p.y, 5, { spd: 0.7, up: 0.4 }); }
}
// posição do astronauta na tela durante a subida; null fora dela
function boardPose() {
  const b = G.brd, r = G.S.rover; if (!b || b.ph !== 'go' || !r) return null; const T = G.W.terrain, k = smooth(0.1, 0.78, b.u);
  const x0 = isoX(b.x, b.y), y0 = isoY(b.x, b.y, T.h(b.x, b.y)), x1 = isoX(r.x, r.y) - 9 * Math.cos(r.a), y1 = isoY(r.x, r.y, T.h(r.x, r.y)) - 4.5 * Math.sin(r.a) - 17 + 9 * (r.pitch || 0);
  return { x: lerp(x0, x1, k), y: lerp(y0, y1, k) - Math.sin(Math.PI * k) * 10, x0, y0, u: b.u, sit: smooth(0.5, 0.95, b.u), climb: Math.sin(Math.PI * clamp(b.u / 0.62, 0, 1)) * 0.75 };
}

// ---------- bateria do carro ----------
const nearCar = () => { const S = G.S, r = S.rover; return !!r && !S.riding && !inCave() && dist(r.x, r.y, S.p.x, S.p.y) < 1.75; };
const canFuel = () => G.mode === 'play' && !boarding() && !G.cut && !G.place && !G.S.fault && G.S.p.z <= 0 && nearCar() && !(G.S.up.chave && mendAt()) && (G.S.inv.bateria || 0) > 0 && G.S.rover.bat + (G.S.rover.fuel || 0) < roverMax() - 8;
function pressFuel() {
  if (G.mode !== 'play' || G.panel || G.S.fault) return false;
  if (!canFuel()) { const o = mendAt(); if (o) { mendHint(o); return false; } if (nearCar() && !boarding()) { SFX.play('no'); UI.toast(G.S.inv.bateria ? 'A bateria do carro já está cheia.' : 'Você não tem bateria. Dá para fabricar.'); } return false; }
  const p = G.S.p, s = carSides(G.S.rover)[0] || [p.x, p.y]; busyHands(); G.fuel = { ph: 'walk', t: 0, x: s[0], y: s[1], put: false }; return true;
}
function stepFuel(dt, move) {
  const f = G.fuel, p = G.S.p, r = G.S.rover, inv = G.S.inv; f.t += dt; if (!r || (move && f.t > 0.15) || (!f.put && !inv.bateria)) { G.fuel = null; return stepMove(dt); }
  if (f.ph === 'walk') { if (stepTo(f, dt)) { f.ph = 'go'; f.t = 0; } return; }
  G.moving = false; const x = r.x - p.x, y = r.y - p.y; turnTo(p, x - y || 0.1, (x + y) * (x + y < 0 ? 0.35 : 1), 1 - Math.exp(-dt * 14)); // de costas para a tela, gira um pouco para a bateria aparecer
  if (!f.put && f.t >= BOARD.plug) { // só aqui a bateria sai da mochila
    f.put = true; inv.bateria--; r.fuel = (r.fuel || 0) + BOARD.amount; SFX.play('place'); floatTxt(`+${BOARD.amount} carga`, '#f2c14e', r.x, r.y);
    const X = lerp(p.x, r.x, 0.6), Y = lerp(p.y, r.y, 0.6); burst(X, Y, 14, { cols: ['#fff6c9', '#f2c14e', '#9fd4ff'], kind: 'spark', h: 0.7, spd: 2, up: 1.6, r: 1.2, life: 0.45 }); flash(X, Y, 70, 0.4, '#f2c14e');
  }
  if (f.t >= BOARD.fuelSecs) G.fuel = null;
}
// a carga da bateria colocada entra aos poucos, mesmo que ele saia de perto
function pourFuel(dt) { const r = G.S.rover; if (!r || !(r.fuel > 0)) return; const q = Math.min(r.fuel, BOARD.rate * dt); r.fuel -= q; r.bat = Math.min(roverMax(), r.bat + q); if (r.fuel < 0.01) r.fuel = 0; }
// medidor em cima do carro enquanto a carga entra
function fuelGauge(ctx, ox, oy, Z, at) {
  const r = G.S.rover; if (!r || !(r.fuel > 0)) return; const q = at(r), x = q[0] * Z + ox, y = (q[1] - 78) * Z + oy, w = 54, k = r.bat / roverMax();
  ctx.fillStyle = 'rgba(9,11,17,.88)'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 4, y - 11, w + 13, 22, 5); ctx.fill(); ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 7, w, 14, 3); ctx.stroke(); ctx.fillStyle = '#f4f1ea'; ctx.fillRect(x + w / 2 + 1, y - 3, 3, 6);
  ctx.fillStyle = k < 0.25 ? '#ff8d73' : '#f2c14e'; ctx.fillRect(x - w / 2 + 2, y - 5, (w - 4) * k, 10);
}

// ---------- ordem de desenho do carro ----------
// O carro é comprido: comparar só o centro dele erra com o que está ao lado da frente ou da traseira.
// Aqui vale o ponto do eixo do carro mais próximo de cada objeto.
function sortCar(list, car, r) {
  const i = list.findIndex((e) => e.o === car); if (i < 0) return; const [e] = list.splice(i, 1), c = Math.cos(r.a), s = Math.sin(r.a), wx = (c + s) * Math.SQRT1_2, wy = (s - c) * Math.SQRT1_2, L = 0.62;
  let hi = list.length, at = list.findIndex((q) => q.d > e.d), lo = 0; if (at < 0) at = list.length; const late = [];
  list.forEach((q, j) => {
    const dx = q.o.x - car.x, dy = q.o.y - car.y; if (Math.abs(dx) + Math.abs(dy) > 4.5) return;
    const f = clamp(dx * wx + dy * wy, -L, L), nx = dx - wx * f, ny = dy - wy * f, under = q.o.type === 'pedra' && Math.hypot(nx, ny) < 0.55;
    if (nx + ny > 0.02 && !under) hi = Math.min(hi, j); else { lo = j + 1; if (j > hi) late.push(q); }
  });
  if (late.length) { const set = new Set(late), rest = list.filter((q) => !set.has(q)); rest.splice(hi, 0, ...late, e); list.splice(0, list.length, ...rest); return; }
  list.splice(clamp(at, lo, hi), 0, e);
}
