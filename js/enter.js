'use strict';
// Entrar e sair da nave ou do abrigo, durante alertas e para dormir.
// G.cut = { o, ship, ph: 'walk' | 'go', u, dir, sleep, t, wait, dark }
// Em 'walk' o astronauta anda sozinho até a porta. Em 'go', u vai de 0 (no chão) a 1 (lá dentro)
// e a pose sai só de u, então dá para inverter o sentido a qualquer momento.

const CUT = { ship: 2.7, abrigo: 1.2, idle: 0.6, stuck: 1.1, limit: 6 };
const SHIP_DOOR = Math.PI / 4, HUT_DOOR = Math.atan2(1, 0.375); // ângulo da porta em volta do objeto, no mundo
const inside = () => !!G.cut && G.cut.ph === 'go' && G.cut.u >= 1;
const covered = () => !!G.cut && G.cut.ph === 'go' && G.cut.u > 0.7; // já na porta: meteoro não acerta mais
const wantsMove = () => { const [x, y] = steerIn(); return !!(x || y); };

function cutSpot(c) { const a = c.ship ? SHIP_DOOR : HUT_DOOR, r = (c.ship ? 1.55 : STRUCTS.abrigo.r) + 0.27; return [c.o.x + Math.cos(a) * r, c.o.y + Math.sin(a) * r]; }
function refuge() { return inShip() ? SHIP_AT : nearStruct('abrigo', 2.7); }
function startCut(o, sleep) {
  if (G.cut) return; G.brd = G.fuel = null; if (G.S.riding) leaveRover(true);
  G.cut = { o, ship: o === SHIP_AT, ph: 'walk', u: 0, dir: 1, sleep: !!sleep, t: 0, wait: 0, stuck: 0, dark: 0 };
  G.keys.clear(); G.mouse = false; G.drilling = false; SFX.drill(false); G.target = null; G.prog = 0;
}
function endCut() { G.cut = null; G.auto = null; G.idleT = 0; }

// Num alerta, parado perto da nave ou do abrigo, ele entra sozinho. Quem sair no meio do alerta só volta com E.
function autoShelter(dt) {
  if (!G.event) G.stayOut = false;
  const ok = needShelter() && !G.stayOut && !G.cut && !boarding() && !G.S.riding && !G.place && !G.drilling && !G.mouse && !G.keys.size && !G.stick && G.S.p.z <= 0 && !inCave(), o = ok && refuge();
  if (!o) { G.idleT = 0; return; } G.idleT = (G.idleT || 0) + dt; if (G.idleT > CUT.idle) startCut(o);
}

function stepCut(dt) {
  const c = G.cut, p = G.S.p, [fx, fy] = cutSpot(c), move = wantsMove(); c.t += dt; G.target = null; G.drilling = false;
  if (c.ph === 'walk') {
    if (move) { G.stayOut = true; endCut(); return stepMove(dt); } // o jogador retomou o controle
    // contorna o objeto até ficar de frente para a porta
    const door = c.ship ? SHIP_DOOR : HUT_DOOR, a = Math.atan2(p.y - c.o.y, p.x - c.o.x), da = angDiff(door, a), R = (c.ship ? 1.55 : STRUCTS.abrigo.r) + 0.5;
    let tx = fx, ty = fy; if (Math.abs(da) > 0.4) { const b = a + clamp(da, -0.55, 0.55); tx = c.o.x + Math.cos(b) * R; ty = c.o.y + Math.sin(b) * R; }
    const dx = tx - p.x, dy = ty - p.y, ix = dx - dy, iy = dx + dy, l = Math.hypot(ix, iy) || 1, x0 = p.x, y0 = p.y;
    if (dist(p.x, p.y, fx, fy) < 0.12 || c.t > CUT.limit) { p.x = fx; p.y = fy; p.z = p.vz = 0; c.ph = 'go'; c.t = 0; G.auto = null; return; }
    G.auto = [ix / l, iy / l]; stepMove(dt); G.auto = null;
    // algo no caminho: depois de um instante, passa por cima
    c.stuck = dist(p.x, p.y, x0, y0) < CFG.walkSpeed * dt * 0.35 ? c.stuck + dt : Math.max(0, c.stuck - dt * 0.5);
    if (c.stuck > CUT.stuck) { const k = Math.min(1, CFG.walkSpeed * dt / Math.hypot(dx, dy)); p.x = x0 + dx * k; p.y = y0 + dy * k; }
    return;
  }
  p.x = fx; p.y = fy; G.moving = false;
  if (c.u >= 1 && c.dir > 0) return stepInside(c, dt, move);
  if (move && !c.sleep && c.dir > 0 && c.u < 0.72) { c.dir = -1; c.launch = 0; G.stayOut = true; }
  const was = c.u, from = cutPose(); c.u = clamp(c.u + c.dir * dt / (c.ship ? CUT.ship : CUT.abrigo), 0, 1);
  const to = cutPose(), gone = Math.hypot(to.x - from.x, (to.y - from.y) * 2) / TILE_PX, pace = () => { G.moving = true; G.pace = 0.2; G.stepF = 1; G.stepS = 0; G.walk += gone * gaitOf(0.2).rate; };
  const cross = (k) => (was < k) !== (c.u < k), q = Math.min(1, dt * 12); p.fx = lerp(p.fx, 0, q);
  if (c.ship) {
    if (c.u < 0.14) { pace(); p.fy = lerp(p.fy, c.dir > 0 ? -1 : 1, q); } else p.fy = lerp(p.fy, c.u > 0.8 && c.dir < 0 ? 1 : -1, q);
    if (c.u >= 0.14 && c.u < 0.72) { const n = Math.floor(G.walk / Math.PI); G.walk += dt * 9.5; if (Math.floor(G.walk / Math.PI) !== n) SFX.play('rung'); }
    if (cross(0.6)) SFX.play('door');
  } else { if (c.u < 0.85) pace(); p.fy = lerp(p.fy, c.dir > 0 ? -1 : 1, q); if (cross(0.5)) SFX.play('door'); }
  if (c.dir > 0 && c.u >= 1) { c.wait = 0; SFX.play('door'); }
  if (c.dir < 0 && c.u <= 0) { p.fx = 0; p.fy = 1; endCut(); }
}
function stepInside(c, dt, move) {
  const leave = () => { c.dir = -1; c.wait = 0; SFX.play('door'); }; c.wait += dt;
  if (c.launch) { if (c.wait > 0.5) liftoff(); return; }
  if (c.sleep && !G.event && !c.slept) { // escurece, passa a noite, clareia
    c.dark = Math.min(1, c.dark + dt * 1.3); if (c.dark >= 1 && c.wait > 1.3) { c.slept = 1; c.wait = 0; c.dark = 0; if (canSleep()) passNight(); G.fade = 1.5; } return;
  }
  c.dark = Math.max(0, c.dark - dt * 2);
  if (c.slept) { if (c.wait > 1) leave(); return; }
  if (move || G.place) { if (G.event) G.stayOut = true; c.sleep = false; return leave(); }
  if (G.event || G.meteors.length) c.wait = 0; else if (c.wait > 0.5) leave();
}

// ---------- desenho ----------
// ponto da nave na tela, com a mesma escala e inclinação do sprite
function shipPt(x, y, sys) { if (!sys.motor) { const c = Math.cos(-0.085), s = Math.sin(-0.085); [x, y] = [x * c - y * s - 6, x * s + y * c + 6]; } return [x * 1.06, y * 1.06]; }
// posição, tamanho, transparência e recorte do astronauta; null fora da animação
function cutPose() {
  const c = G.cut; if (!c || c.ph !== 'go') return null;
  const T = G.W.terrain, p = G.S.p, u = c.u, ox = isoX(c.o.x, c.o.y), oy = isoY(c.o.x, c.o.y, T.h(c.o.x, c.o.y)), fx = isoX(p.x, p.y), fy = isoY(p.x, p.y, T.h(p.x, p.y)), mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  if (!c.ship) { const k = smooth(0, 0.7, u), q = mix([fx, fy], [ox - 19.5, oy + 13], k); return { x: q[0], y: q[1], s: 1 - 0.36 * smooth(0.2, 0.75, u), a: 1 - smooth(0.72, 0.92, u), clip: u > 0.72 ? [ox - 32, oy - 40, 25, 58] : null }; }
  const S = G.S.sys, at = (x, y) => { const q = shipPt(x, y, S); return [ox + q[0], oy + q[1]]; }, foot = at(0, 5), top = at(-1, -96), sill = at(-1, -101.5);
  const q = u < 0.14 ? mix([fx, fy], foot, u / 0.14) : u < 0.72 ? mix(foot, top, (u - 0.14) / 0.58) : mix(top, sill, smooth(0.72, 0.86, u));
  return { x: q[0], y: q[1], s: 1 - 0.36 * smooth(0.7, 0.87, u), a: 1 - smooth(0.87, 0.96, u) };
}
// quanto a escotilha da nave está aberta
const shipDoor = () => { const c = G.cut; return c && c.ship && c.ph === 'go' ? smooth(0.54, 0.7, c.u) * (1 - smooth(0.95, 1, c.u)) : 0; };
