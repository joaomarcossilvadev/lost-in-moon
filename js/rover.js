'use strict';
// Direção do carro lunar: aceleração, derrapagem, saltos nas bordas de cratera e bateria.
// S.rover = { x, y, a, bat, ... } existe depois de construído; S.riding indica que o jogador está nele.

const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function enterRover() {
  const S = G.S, r = S.rover, p = S.p;
  Object.assign(r, { v: 0, vx: 0, vy: 0, vh: 0, hy: G.W.terrain.h(r.x, r.y), steer: 0 });
  S.riding = 1; p.x = r.x; p.y = r.y; p.z = p.vz = 0; p.fx = Math.cos(r.a); p.fy = Math.sin(r.a); G.target = null; SFX.play('craft');
  if (roverUp('r_bau')) fillTrunk();
  if (!r.used) { r.used = 1; UI.toast('WASD dirige. Pare o carro e aperte E para sair.'); }
}

function leaveRover(force) {
  const S = G.S, r = S.rover, p = S.p;
  if (!force && ((r.v || 0) > 3 || p.z > 0.2)) { UI.toast('Reduza a velocidade para sair.'); SFX.play('no'); return; }
  const [wx, wy] = facing(), free = (x, y) => dist(x, y, MID, MID) > 1.8 && dist(x, y, MID, MID) < PLAY_R - 0.5 && [...G.W.nodes, ...S.extra].every((n) => !isUp(n) || dist(x, y, n.x, n.y) > n.r + 0.25) && S.structs.every((s) => dist(x, y, s.x, s.y) > STRUCTS[s.id].r + 0.25);
  const spots = [[-wy, wx], [wy, -wx], [-wx, -wy], [wx, wy]].map(([a, b]) => [r.x + a * 1.05, r.y + b * 1.05]), q = spots.find((s) => free(...s)) || spots[0];
  S.riding = 0; r.v = r.vx = r.vy = 0; p.x = q[0]; p.y = q[1]; p.z = p.vz = 0; dustUp(p.x, p.y, 5, { spd: 0.7, up: 0.4 }); SFX.play('step');
}

function stepDrive(dt) {
  const S = G.S, p = S.p, r = S.rover, T = G.W.terrain, C = CFG.rover; G.moving = false;
  const lock = G.drilling ? 0 : 1; // perfurando, o carro fica parado
  const [ix, iy] = steerIn(), gas = clamp(Math.hypot(ix, iy), 0, 1);
  const air = p.z > 0.05, max = r.bat > 0 ? C.speed * (r.up.r_motor ? C.turbo : 1) : C.limp; let want = 0, steer = 0;
  if (lock && (ix || iy)) {
    const da = angDiff(Math.atan2(iy, ix), r.a), grip = air ? 0.25 : 0.5 + 0.5 * Math.min(1, r.v / 2.5);
    r.a += clamp(da, -C.turn * grip * dt, C.turn * grip * dt); steer = clamp(da * 1.2, -0.55, 0.55); want = max * gas * Math.max(0.22, Math.cos(da));
  }
  r.steer = lerp(r.steer || 0, steer, Math.min(1, dt * 9)); p.fx = Math.cos(r.a); p.fy = Math.sin(r.a);
  const [wx, wy] = facing(), slope = (T.h(p.x + wx * 0.6, p.y + wy * 0.6) - T.h(p.x - wx * 0.6, p.y - wy * 0.6)) / 1.2; want *= clamp(1 - slope * 0.55, 0.55, 1.12);
  r.brake = want < r.v - 0.6;
  if (!air) { r.v += clamp(want - r.v, -C.brake * dt, C.accel * dt); const g = Math.min(1, dt * C.grip); r.vx = lerp(r.vx || 0, wx * r.v, g); r.vy = lerp(r.vy || 0, wy * r.v, g); }
  p.x += r.vx * dt; p.y += r.vy * dt; const sp = Math.hypot(r.vx, r.vy); S.stats.dist += sp * dt; r.spin = (r.spin || 0) + (r.vx * wx + r.vy * wy) * dt * 4.1;

  // preso entre jazidas (acelerando sem sair do lugar): passa por cima das pequenas por um instante
  r.ghost = Math.max(0, (r.ghost || 0) - dt);
  if (!lock || !(ix || iy) || air) r.jam = null;
  else if (!r.jam) r.jam = { x: p.x, y: p.y, t: 0 };
  else if ((r.jam.t += dt) > 0.7) { if (dist(p.x, p.y, r.jam.x, r.jam.y) < 0.3) { r.ghost = 1.2; r.bv = (r.bv || 0) + 60; } r.jam = null; }

  // batidas: tira só a parte da velocidade que vai contra o obstáculo
  const hit = (x, y, m) => {
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 0.001; if (d >= m) return; const nx = dx / d, ny = dy / d, into = -(r.vx * nx + r.vy * ny); p.x = x + nx * m; p.y = y + ny * m;
    if (into > 0) { r.vx += nx * into * 1.25; r.vy += ny * into * 1.25; r.v = Math.max(0, r.v - into * 0.8); if (into > 2.4) { G.cam.shake = Math.max(G.cam.shake, into * 0.9); r.bv = (r.bv || 0) + 50; SFX.play('bump'); burst(p.x - nx * 0.6, p.y - ny * 0.6, 7, { cols: SPARK, kind: 'spark', h: 0.5, spd: 2.4, up: 1.4, r: 1.3, life: 0.5 }); dustUp(p.x - nx * 0.6, p.y - ny * 0.6, 6, { spd: 1.2 }); } }
  };
  for (const n of [...G.W.nodes, ...S.extra]) {
    if (Math.abs(n.x - p.x) > 2 || Math.abs(n.y - p.y) > 2 || !isUp(n)) continue;
    if (n.type === 'pedra') { // pedras pequenas: passa por cima, sacode e perde um pouco de velocidade
      if (p.z < 0.25 && dist(n.x, n.y, p.x, p.y) < 0.62) { if (r.rock !== n.id) { r.rock = n.id; r.bv = (r.bv || 0) + 34 + sp * 9; r.v *= 0.84; r.vx *= 0.84; r.vy *= 0.84; SFX.play('land'); dustUp(p.x, p.y, 4, { spd: 1 }); } } else if (r.rock === n.id) r.rock = 0;
    } else if (n.tall || (p.z < 0.35 && !r.ghost)) hit(n.x, n.y, n.r + C.r);
  }
  for (const s of S.structs) hit(s.x, s.y, STRUCTS[s.id].r + C.r); hit(MID, MID, 1.6 + C.r); crackDrive(sp, hit);
  const dc = dist(p.x, p.y, MID, MID); if (dc > PLAY_R) { const nx = (p.x - MID) / dc, ny = (p.y - MID) / dc, out = r.vx * nx + r.vy * ny; p.x = MID + nx * PLAY_R; p.y = MID + ny * PLAY_R; if (out > 0) { r.vx -= nx * out; r.vy -= ny * out; r.v *= 0.96; } }

  // altura: em baixa gravidade o carro decola nas bordas das crateras
  const h = T.h(p.x, p.y), old = r.gh ?? h; r.vh = (r.vh || 0) - 4.4 * dt; r.hy = (r.hy ?? h) + r.vh * dt;
  if (r.hy <= h) { const fall = -r.vh; if (air && p.z < 0.6 && fall > 1) { r.bv = (r.bv || 0) - fall * 26; G.cam.shake = Math.max(G.cam.shake, fall * 1.3); SFX.play('land'); dustUp(p.x, p.y, 14, { spd: 1.9, up: 0.6 }); G.rings.push({ x: p.x, y: p.y, r: 0.7, t: 0, life: 0.45 }); } r.hy = h; r.vh = clamp((h - old) / dt, -3, 2.3); }
  r.gh = h; p.z = r.hy - h < 0.04 ? 0 : r.hy - h; r.x = p.x; r.y = p.y;

  // suspensão e inclinação
  r.bv = ((r.bv || 0) - (r.b || 0) * 190 * dt) * Math.exp(-dt * 7) + (Math.random() - 0.5) * sp * 0.9; r.b = clamp((r.b || 0) + r.bv * dt, -4, 5);
  const e = Math.min(1, dt * (air ? 2 : 11)), px = HZ / 45; r.pitch = lerp(r.pitch || 0, air ? clamp(r.vh * 0.09, -0.3, 0.3) : clamp(slope * px, -0.4, 0.4), e); r.tilt = lerp(r.tilt || 0, air ? 0 : clamp((T.h(p.x - wy * 0.5, p.y + wx * 0.5) - T.h(p.x + wy * 0.5, p.y - wx * 0.5)) * px, -0.4, 0.4), e);

  if (p.z <= 0 && sp > 0.2) {
    r.tr = (r.tr || 0) + sp * dt; if (r.tr > 0.2) { r.tr = 0; G.tracks.push({ x: p.x, y: p.y, wx, wy, a: Math.atan2((wx + wy) * TH, (wx - wy) * TW) }); if (G.tracks.length > 700) G.tracks.shift(); }
    // rabo de galo de poeira nas rodas de trás
    if (Math.random() < dt * sp * 8) { const s = Math.random() < 0.5 ? 0.48 : -0.48, x = p.x - wx * 0.6 - wy * s, y = p.y - wy * 0.6 + wx * s; G.parts.push({ x, y, h: T.h(x, y), vx: -r.vx * 0.22 + (Math.random() - 0.5) * 0.7, vy: -r.vy * 0.22 + (Math.random() - 0.5) * 0.7, vh: 0.4 + Math.random() * sp * 0.2, t: 0, life: 0.7 + Math.random() * 0.8, r: 1.6 + sp * 0.32, col: DUST[0], kind: 'puff' }); }
  }
  r.bat = Math.max(0, r.bat - (C.drain * sp / C.speed + nightAt(S.time) * C.lights) * dt);
  if (r.bat <= 0 && !r.flat) { r.flat = 1; UI.toast('Bateria do carro no fim. Ele anda devagar até recarregar.'); SFX.play('warn'); } else if (r.bat > 8) r.flat = 0;
}

// recarga: na nave, ao lado de um painel solar ou, devagar, com a célula do próprio carro
function chargeRover(dt) {
  const S = G.S, r = S.rover; if (!r) return; const day = 1 - nightAt(S.time); let q = 0.4 * day;
  if (dist(r.x, r.y, MID, MID) < 4.8) q += S.sys.energia ? 14 * clean(S.dust) : 5 * day;
  const sun = S.structs.filter((s) => s.id === 'solar' && !netOf(s) && dist(s.x, s.y, r.x, r.y) < 3.4); if (sun.length) q += 9 * day * Math.max(...sun.map((s) => clean(s.dust)));
  r.bat = Math.min(roverMax(), r.bat + q * dt);
}

const roverLook = (r, driver) => ({ a: r.a, steer: r.steer, spin: r.spin, pitch: r.pitch, tilt: r.tilt, bounce: r.b, up: r.up, drill: G.drilling && driver ? G.t * 16 : 0, brake: r.brake && driver, t: G.t, driver, on: !!driver && nightAt(G.S.time) > 0.05 });
