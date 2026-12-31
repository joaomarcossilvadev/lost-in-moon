'use strict';
// Desenho da cena.

const View = {
  cv: null, ctx: null, w: 0, h: 0, dpr: 1, zoomUser: 1, dark: makeCanvas(1, 1), mapT: 0, fade: new WeakMap(), img: new WeakMap(), door: new WeakMap(),
  init() { this.cv = document.getElementById('game'); this.ctx = this.cv.getContext('2d', { alpha: false }); addEventListener('resize', () => this.resize()); this.resize(); },
  resize() {
    this.w = innerWidth; this.h = innerHeight; this.dpr = Math.min(Quality.max, devicePixelRatio || 1);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.dark.width = Math.ceil(this.w / 4) + 1; this.dark.height = Math.ceil(this.h / 4) + 1; // sempre 1/4 da tela, com um ponto de sobra para o modo leve deslocar
    FX.resize(this.w, this.h);
  },

  draw(dt) {
    if (!this.w || !this.h) return; // aba ainda sem tamanho: espera o resize
    const { ctx } = this; ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingQuality = G.mode === 'title' || G.mode === 'end' ? 'high' : 'low'; // 'high' no jogo derruba de 60 para 35 quadros/s
    if (G.mode === 'title' || !G.W) return SPACE.draw(ctx, this.w, this.h, G.t, false);
    if (G.mode === 'end') return SPACE.draw(ctx, this.w, this.h, G.t, true, G.lt);
    this.world(dt);
  },

  world(dt) {
    const { ctx, w, h } = this, S = G.S, T = G.W.terrain, p = S.p, cam = G.cam, launch = G.mode === 'launch', t = G.t, an = G.anim;
    const ride = S.riding && !launch ? S.rover : null, fast = ride ? clamp((ride.v || 0) / CFG.rover.speed, 0, 1) : 0;
    this.pull = lerp(this.pull || 0, fast, 1 - Math.exp(-dt * 1.8)); // em velocidade a câmera se afasta e olha adiante
    cam.z = clamp(h / 680, Touch.on ? 0.68 : 1, 2) * this.zoomUser * (Lite.on ? 1 : 1 - this.pull * 0.14); const Z = cam.z;
    const lift = launch ? Math.max(0, G.lt - 1.4) ** 2 * 26 : 0;
    const cp = launch ? null : cutPose(), hid = !!cp && cp.a <= 0.01;
    const lk = ride ? [((ride.vx || 0) - (ride.vy || 0)) * 13, ((ride.vx || 0) + (ride.vy || 0)) * 9] : [p.fx * 26, p.fy * 16]; // no carro, a câmera olha para onde ele vai, não para onde aponta
    const gx = launch ? 0 : cp ? isoX(p.x, p.y) : isoX(p.x, p.y) + lk[0], gy = launch ? isoY(MID, MID, T.h(MID, MID)) - 70 - lift * 0.55 : cp ? lerp(isoY(p.x, p.y, T.h(p.x, p.y)), cp.y, 0.55) - 22 : isoY(p.x, p.y, T.h(p.x, p.y)) - 22 + lk[1];
    const [mxo, myo] = Look.step(dt, w, h, Z, launch || !!cp || G.mode !== 'play'), f = 1 - Math.exp(-dt * 5); cam.x = lerp(cam.x, gx + mxo, f); cam.y = lerp(cam.y, gy + myo, f);
    const sx = (Math.random() - 0.5) * cam.shake, sy = (Math.random() - 0.5) * cam.shake;
    let ox = w / 2 - (cam.x + sx) * Z, oy = h / 2 - (cam.y + sy) * Z; if (Lite.on) { ox = Math.round(ox * this.dpr) / this.dpr; oy = Math.round(oy * this.dpr) / this.dpr; }
    this.ox = ox; this.oy = oy; const x0 = -ox / Z, y0 = -oy / Z, x1 = x0 + w / Z, y1 = y0 + h / Z;
    ctx.fillStyle = '#06070b'; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(Z, Z); ctx.lineJoin = ctx.lineCap = 'round';
    T.draw(ctx, x0, y0, x1, y1);

    // hora do dia: sol baixo deixa a luz dourada e as sombras longas (no modo leve elas somem à noite, quando quase não se veem)
    const c = S.time % CYCLE, cave = inCave(), night = cave ? CAVE.dark : nightAt(S.time), gold = cave ? 0 : Math.max(smooth(100, 138, c) * (1 - smooth(146, 162, c)), smooth(CYCLE - 14, CYCLE - 2, c), 1 - smooth(0, 26, c));
    const sun = 0.84 * (1 - night * (Lite.on ? 1 : 0.92)), len = 1 + gold * 0.7;
    const at = (o) => [isoX(o.x, o.y), isoY(o.x, o.y, T.h(o.x, o.y))];
    const seen = (q, m) => q[0] > x0 - m && q[0] < x1 + m && q[1] > y0 - m && q[1] < y1 + m;

    // marcas no chão
    for (const s of G.scars) {
      const q = at(s); if (!seen(q, 90)) continue; const R = s.r * 45;
      ell(ctx, q[0], q[1], R * 1.5, R * 0.74, 'rgba(206,199,186,.13)'); ell(ctx, q[0], q[1], R * 1.2, R * 0.6, 'rgba(206,199,186,.2)'); ell(ctx, q[0], q[1], R, R * 0.5, 'rgba(14,15,24,.66)'); ell(ctx, q[0] + R * 0.16, q[1] + R * 0.1, R * 0.76, R * 0.33, 'rgba(160,155,148,.5)');
      ctx.strokeStyle = 'rgba(236,229,214,.4)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(q[0], q[1], R, R * 0.5, 0, -0.5, 1.7); ctx.stroke();
    }
    regionGround(ctx, at, seen, t); drawCracks(ctx, seen); if (!launch || S.structs.length) drawPipes(ctx, seen);
    for (const r of G.tracks) { const q = at(r); if (!seen(q, 40)) continue; for (const s of [-0.48, 0.48]) { ctx.save(); ctx.translate(q[0] + isoX(-r.wy * s, r.wx * s), q[1] + isoY(-r.wy * s, r.wx * s)); ctx.rotate(r.a); ctx.drawImage(FX.track, -5.5, -3.5, 11, 7); ctx.restore(); } }
    for (const r of G.prints) { const q = at(r); if (!seen(q, 10)) continue; ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(r.a); ctx.drawImage(FX.print, -7, -4.1, 14, 8.2); ctx.restore(); }
    for (const r of G.rings) { const q = at(r), k = r.t / r.life, R = r.r * 45 * (0.3 + k * 2.4); ctx.strokeStyle = `rgba(222,214,200,${(1 - k) * 0.55})`; ctx.lineWidth = 7 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(q[0], q[1], R, R / 2, 0, 0, TAU); ctx.stroke(); }
    for (const m of G.meteors) {
      const q = at(m), k = 1 - m.t / 1.7, R = m.r * 45, pulse = 0.5 + 0.5 * Math.sin(k * k * 40);
      ell(ctx, q[0], q[1], R, R / 2, `rgba(255,82,34,${0.12 + k * 0.26})`); ell(ctx, q[0], q[1], R * k, R * k / 2, 'rgba(20,8,8,.42)');
      ctx.strokeStyle = `rgba(255,${120 + pulse * 100 | 0},80,${0.55 + k * 0.45})`; ctx.lineWidth = 2 + pulse; ctx.beginPath(); ctx.ellipse(q[0], q[1], R, R / 2, 0, 0, TAU); ctx.stroke();
      ctx.save(); ctx.translate(q[0], q[1]); ctx.scale(1, 0.5); ctx.rotate(t * 0.8); ctx.setLineDash([R * 0.2, R * 0.19]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R * 1.14, 0, TAU); ctx.stroke(); ctx.restore();
    }

    // anéis azuis em volta dos locais ainda não investigados
    for (const n of G.W.nodes) if (n.site != null && !siteDone(siteOf(n))) { const [x, y] = at(n); if (seen([x, y], 140)) for (const q of [0, 0.5]) { const k = (t * 0.4 + q) % 1; ctx.strokeStyle = `rgba(110,190,255,${(1 - k) * 0.7})`; ctx.lineWidth = 2.6 * (1 - k) + 0.4; ctx.beginPath(); ctx.ellipse(x, y, 70 + k * 60, 35 + k * 30, 0, 0, TAU); ctx.stroke(); } }

    if (!launch) { radioGround(ctx, at, seen, t); mapGround(ctx, at, seen, t); ruinGround(ctx, at); ignGround(ctx, at); lifeGround(ctx, at, seen); stalkGround(ctx, at); packGround(ctx, at); }

    // entidades
    const list = [], push = (o, sp, m) => { const q = at(o); if (seen(q, m || 170)) list.push({ d: o.x + o.y, q, sp, o }); };
    for (const n of G.W.nodes) if (isUp(n)) { const a = ART.node[n.type]; push(n, a[n.v % a.length], n.site != null ? 290 : n.tall ? 210 : 110); }
    for (const n of S.extra) push(n, ART.node[n.type][n.v % ART.node[n.type].length], 110);
    for (const s of S.structs) push(s, ART.struct[s.id], 190);
    if (ign()) for (const v of G.ign.v) push(v, ART.valve[v.leak], 110);
    for (const w of S.wip) push(w, ART.struct[w.id], 190);
    push(SHIP_AT, ART.shipSprite(S.sys), 420);
    if (!cave && !launch) for (const d of G.drones) if (d.up) push(d, null, 330); if (!cave && !launch) for (const d of G.devils || []) push(d, null, 130); if (G.pet && !launch && !hid) push(G.pet, null, 200); if (cave && G.life) for (const c of G.life.bugs) push(c, null, 100); if (!cave && !launch) for (const c of [...stalkList(), ...bandList()]) push(c, null, 110);
    const dead = an.dead || 0;
    const bp = launch ? null : boardPose(), [vf, vs] = airLook(), fuel = G.fuel && G.fuel.ph === 'go' ? G.fuel : null;
    const pilot = { fx: p.fx, fy: p.fy, t, up: S.up, lamp: night, a: an };
    if (S.rover && !ride) push(S.rover, ART.roverSprite(roverLook(S.rover, null)), 170);
    if (ride) push(p, ART.roverSprite(roverLook(ride, pilot)), 170);
    else if (!launch) push(p, ART.astroSprite({ fx: p.fx, fy: p.fy, walk: G.walk, gait: G.pace || 0, sf: G.stepF, ss: G.stepS, vf, vs, cell: fuel ? (fuel.put ? 1 : smooth(0.35, BOARD.plug, fuel.t)) : null, t, wrench: !!G.mend, up: S.up, lamp: p.en > 0 && !dead ? night : 0, a: { ...an, sit: bp ? bp.sit : 0, climb: bp ? bp.climb : an.climb, dead: smooth(0, 0.4, dead) } }), 120);
    const reach = !ride && S.up.farol ? 1.65 : 1; this.reach = reach;
    const ship = list.find((e) => e.o === SHIP_AT), topple = smooth(0.38, 0.8, dead) * 1.42;
    for (const e of list) {
      if (e.o.devil || e.o.crawl || e.o.stalk || e.o.alien) continue; if (e.o.drone) { droneShadow(ctx, e.o, e.q[0], e.q[1], sun); continue; }
      let dx = 0, dy = 0; if (e.o === p) { if (cp && (cp.s < 0.95 || G.cut.ship && G.cut.u > 0.14)) continue; if (bp && bp.u > 0.25) continue; dx = p.z * 26; dy = p.z * 8; if (topple > 0.1) continue; } if (e.o === SHIP_AT) { dx = lift * 0.9; dy = lift * 0.25; }
      blitShadow(ctx, e.sp, e.q[0] + dx, e.q[1] + dy, sun * (e.o === SHIP_AT ? Math.max(0, 1 - lift / 500) : e.o.n && e.o.t != null && S.wip.includes(e.o) ? e.o.t / e.o.n : 1), e.o.mark != null ? len * markRise(e.o) : len);
    }
    // à noite a lanterna projeta sombras que giram com o jogador
    const lampOn = night > 0.05 && (p.en > 0 || ride) && !dead && !launch && !(cp && cp.a < 0.9) && !(S.fault === 'curto' && !ride && Math.sin(t * 23) + Math.sin(t * 7.3) > 1.1);
    if (lampOn) for (const e of list) {
      if (e.o === p || e.o.drone || e.o.devil || e.o.crawl || e.o.stalk || e.o.alien || (e.o.mark != null && e.o.mark > S.marks)) continue; const gx2 = (e.o.x - p.x) - (e.o.y - p.y), gy2 = (e.o.x - p.x) + (e.o.y - p.y), l = Math.hypot(gx2, gy2), ux = gx2 / l, uy = gy2 / l, k = ux * p.fx + uy * p.fy; if (l < 0.5 || l > 9 * reach || k < 0.72) continue;
      blitShadowDir(ctx, e.sp, e.q[0], e.q[1], ux, uy, 0.75 * night * smooth(0.72, 0.9, k) * smooth(9, 4, l));
    }

    list.sort((a, b) => a.d - b.d); if (S.rover) sortCar(list, ride ? p : S.rover, S.rover); // o carro entra na ordem pelo comprimento dele
    if (bp && bp.u > 0.25) { const i = list.findIndex((e) => e.o === p), [me] = i < 0 ? [] : list.splice(i, 1), j = list.findIndex((e) => e.o === S.rover); if (me) list.splice(j + 1, 0, me); }
    const pq = this.pq = cp ? [cp.x, cp.y] : at(p), ease = (map, o, to, r) => { const v = map.get(o) ?? to; const n = v + (to - v) * Math.min(1, dt * r); map.set(o, n); return n; };
    for (const e of list) {
      const [x, y] = e.q, o = e.o; ctx.imageSmoothingQuality = !Lite.on && (o === p || o === SHIP_AT || o === S.rover) ? 'medium' : 'low';
      if (S.wip.includes(o)) { drawWip(ctx, e.sp, o, x, y); continue; } if (o.drone) { drawDrone(ctx, o, x, y); continue; } if (o.devil) { drawDevil(ctx, o, x, y, t); continue; } if (o.crawl) { drawCrawler(ctx, o, at); continue; } if (o.stalk) { drawStalker(ctx, o, x, y); continue; } if (o.alien) { drawAlien(ctx, o, x, y); continue; }
      if (o === p) {
        if (cp) { // subindo a escada ou passando pela porta
          if (hid) continue; ctx.save(); if (cp.clip) { ctx.beginPath(); ctx.roundRect(...cp.clip, 11); ctx.clip(); }
          ctx.globalAlpha = cp.a; if (!(G.cut.ship && G.cut.u > 0.14)) ell(ctx, cp.x, cp.y + 1, 13 * cp.s, 5.6 * cp.s, 'rgba(8,10,18,.45)'); ctx.translate(cp.x, cp.y); ctx.scale(cp.s, cp.s); blit(ctx, e.sp, 0, 0); ctx.restore(); continue;
        }
        if (bp) { ell(ctx, bp.x0, bp.y0 + 1, 13, 5.6, `rgba(8,10,18,${0.45 * (1 - smooth(0.1, 0.6, bp.u))})`); blit(ctx, e.sp, bp.x, bp.y); continue; }
        if (topple > 0) { ell(ctx, x + 18 * topple, y + 2, 14 + topple * 18, 8, 'rgba(8,10,18,.4)'); ctx.save(); ctx.translate(x, y + topple * 3); ctx.rotate(topple); blit(ctx, e.sp, 0, topple * 4); ctx.restore(); }
        else { ell(ctx, x, y + 1, ride ? 40 : 13, ride ? 20 : 5.6, `rgba(8,10,18,${0.5 - Math.min(0.34, p.z * 0.28)})`); if (!ride && Math.abs(an.roll || 0) > 0.01) { ctx.save(); ctx.translate(x, y - p.z * 30 - 22); ctx.rotate(an.roll); blit(ctx, e.sp, 0, 22); ctx.restore(); } else blit(ctx, e.sp, x, y - p.z * 30); }
        continue;
      }
      // objetos altos ficam translúcidos quando escondem o jogador
      const big = o === SHIP_AT ? [74, 215] : o.id === 'abrigo' ? [58, 74] : o.site != null ? [70, 130] : o.tall ? [54, 92] : null; let fade = 1;
      if (big) fade = ease(this.fade, o, !launch && e.d > p.x + p.y && Math.abs(pq[0] - x) < big[0] && pq[1] < y + 6 && pq[1] > y - big[1] ? 0.42 : 1, 9);
      ctx.globalAlpha = fade;
      if (o === SHIP_AT) { if (lift > 0 || (launch && G.lt > 0.5)) this.flame(ctx, x, y - lift, Math.min(1, G.lt - 0.5)); blit(ctx, e.sp, x, y - lift); ctx.save(); ctx.translate(x, y - lift); drawShipLive(ctx, S, t, shipDoor(), launch || (hid && G.cut.ship && !G.cut.sleep)); ctx.restore(); }
      else if (o.mark != null) drawMark(ctx, e.sp, o, x, y);
      else if (STRUCT_ART[o.id]) {
        const nr = dist(o.x, o.y, p.x, p.y) < 2.8 && !(hid && G.cut.o === o);
        this.structImg(ctx, o, x, y, { t, night, s: o, near: nr, sun: c / CFG.dayLen, door: o.id === 'abrigo' ? ease(this.door, o, nr ? 1 : 0, 6) : 0 });
      } else { const hot = G.drilling && G.target && G.target.o === o; blit(ctx, e.sp, x + (hot ? (G.byHand ? Math.sin(t * 16) * 0.6 : Math.sin(t * 60) * 0.9) : 0), y); const nd = NODES[o.type]; if (nd && nd.part) this.beacon(ctx, x, y); if (o.site != null) this.siteMark(ctx, o, x, y); else if (o.rk) ruinTop(ctx, o, x, y, t); }
      ctx.globalAlpha = 1;
    }
    ctx.imageSmoothingQuality = 'low';
    // pedras do teto caindo durante um tremor
    for (const m of G.meteors) if (m.rock && m.t < 0.55) { const q = at(m), a = ART.node.pedra; blit(ctx, a[(m.x * 7 | 0) % a.length], q[0], q[1] - (m.t / 0.55) ** 1.3 * 420); }
    if (G.place && !G.target && G.mode === 'play') {
      const s = placeSpot(), q = at(s), R = STRUCTS[G.place].r * 45 + 6; drawPlaceLink(ctx, s);
      ell(ctx, q[0], q[1], R, R / 2, s.ok ? 'rgba(116,242,154,.3)' : 'rgba(255,80,50,.35)'); ctx.strokeStyle = s.ok ? '#74f29a' : '#ff6b4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(q[0], q[1], R, R / 2, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 0.72; blit(ctx, ART.struct[G.place], q[0], q[1]); ctx.globalAlpha = 1;
    }
    for (const q of G.parts) FX.particle(ctx, q, isoX(q.x, q.y), isoY(q.x, q.y, q.h));
    ctx.globalAlpha = 1; ctx.restore();

    Weather.step(dt); Weather.fall(ctx, w, h, Z);
    const [mr, mg, mb] = Weather.tone([255, lerp(255, 212, gold), lerp(255, 160, gold)]); if (mr + mg + mb < 762) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${mr | 0},${mg | 0},${mb | 0})`; ctx.fillRect(0, 0, w, h); ctx.restore(); }
    if (night > 0.01) this.night(night, ox, oy, Z, at, lift, lampOn);

    // luzes somadas por cima da escuridão
    ctx.save(); ctx.translate(ox, oy); ctx.scale(Z, Z); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    if (lampOn) FX.beam(ctx, pq[0] + (ride ? p.fx * 32 : 0), pq[1] - 8 + (ride ? p.fy * 16 : 0), Math.atan2(p.fy, p.fx), ride ? 680 : 420 * reach, cave ? 0.05 : 0.2 * night);
    if (cave) { const day = 1 - nightAt(S.time); for (const l of G.W.lights) { const q = at(l); if (seen(q, 340)) sunShaft(ctx, q[0], q[1], l.r * 45, l.exit ? 0.35 + day * 0.65 : day * 0.9, t); } }
    if (ride && night > 0.05 && p.fy > -0.15) for (const s of [-8, 8]) FX.glow(ctx, pq[0] + p.fx * 38 - s * p.fy, pq[1] - 19 - p.z * 30 + (p.fy * 38 + s * p.fx) * 0.5, 22, '#ffedc0', 0.9 * night);
    for (const e of list) {
      const [x, y] = e.q, o = e.o, gl = { cristal: '#ff6ab8', gelo: '#6fcaff', silicio: '#3fe0a0', titanio: '#8f7bff', meteorito: '#ff7a3a', azul: '#4a7bff', obsidiana: '#ff4a5a', vidro: '#ffc25a' }[o.type];
      if (gl) {
        if (night > 0.05) FX.glow(ctx, x, y - 13, o.type === 'meteorito' ? 30 : 52, gl, night * (o.type === 'meteorito' ? 0.22 : 0.42) * (0.85 + 0.15 * Math.sin(t * 1.5 + o.id)));
        const k = (t * 0.32 + (o.id % 97) * 0.37) % 1; if (k < 0.13) { const s = Math.sin(k / 0.13 * Math.PI), i = o.id % 3; FX.star(ctx, x + [-8, 7, 1][i], y - [26, 21, 33][i], 9 * s, '#ffffff', s * 0.95); }
      } else if (o.type === 'sucata' || o.type === 'caixa') { const k = (t * 0.25 + (o.id % 89) * 0.41) % 1; if (k < 0.1) { const s = Math.sin(k / 0.1 * Math.PI); FX.star(ctx, x + 9, y - 21, 7 * s, '#fff1d6', s * 0.8); } }
      else if (o.cave != null && o.cave !== RUIN) FX.glow(ctx, x, y - 4, 62, '#ff6ab8', 0.16 + 0.05 * Math.sin(t * 1.7) + 0.3 * night, 0.6);
      else if (o.site != null) { const d = siteDone(siteOf(o)), l = SITE_LAMP[o.type]; if (d || t % 1.6 < 0.8) FX.glow(ctx, x + l[0], y + l[1], d ? 18 : 40, d ? '#74f29a' : '#6fbcff', d ? 0.3 + 0.3 * night : 0.9); if (night > 0.05) FX.glow(ctx, x, y - 20, 110, '#6fa8ff', 0.16 * night); }
      else if (NODES[o.type] && NODES[o.type].part) FX.glow(ctx, x + 17, y - 54, 34, '#ff8a3a', t % 1 < 0.5 ? 0.85 : 0.2);
      else if (o.id && o.dmg >= 100) continue;
      else if (o.id === 'baliza') { FX.glow(ctx, x, y - 47, 26 + 60 * night, '#ffa24a', 0.35 + 0.2 * night); if (night > 0.05 && !Lite.on) for (const a of [0, Math.PI]) FX.beam(ctx, x, y - 44, t * 0.9 + a, 230, 0.2 * night, 0.32); }
      else if (o.id === 'abrigo') { FX.glow(ctx, x - 19, y + 4, 66, '#ff9a3a', 0.1 + 0.24 * night); FX.glow(ctx, x + 24, y - 30, 26, '#ffb050', 0.08 + 0.3 * night); }
      else if (o.id === 'estufa') { const [q, a] = farmGlow(o); FX.glow(ctx, x, y - 12, 74, q, a * night); }
      else if (o.type === 'semente') FX.glow(ctx, x, y - 28, 26, '#ffe14d', t % 1.4 < 0.7 ? 0.75 : 0.15);
      else if (o.id === 'gerador' && o.o2 > 0) FX.glow(ctx, x - 11, y - 25, 34, '#7fd4e8', 0.12 + 0.4 * night);
    }
    if (ship) {
      const [x, y] = ship.q, sy2 = y - lift;
      if (S.sys.energia) { FX.glow(ctx, x - 28, sy2 - 148, 52, '#ffb050', 0.12 + 0.32 * night); if (night > 0.05) for (const s of [-1, 1]) FX.glow(ctx, x + s * 58, y - 6, 120, '#ffd9a0', 0.3 * night, 0.45); }
      if (S.sys.vida) FX.glow(ctx, x - 17, sy2 - 130, 13, '#74f29a', 0.25 + 0.25 * night);
      if (launch && G.lt > 0.5) { const k = Math.min(1, (G.lt - 0.5) * 1.5); FX.glow(ctx, x, sy2 + 30, 300, '#ff9a3a', 0.75 * k); FX.glow(ctx, x, y, 420, '#ffb050', 0.6 * k * Math.max(0, 1 - lift / 700), 0.5); }
    }
    if (!launch) regionGlow(ctx, at, seen, t, night); baseGlow(ctx, at, seen, t, night); mysteryGlow(ctx, at, seen, list, t, night); if (!launch) { ruinGlow(ctx, at, seen, t, night); ignGlow(ctx, at, t); lifeGlow(ctx, at, seen, t); stalkGlow(ctx, at, seen); packGlow(ctx, at, seen, night); radioGlow(ctx, at, seen, t); mapGlow(ctx, at, seen, night); }
    for (const s of G.scars) if (s.t < 7) { const q = at(s); FX.glow(ctx, q[0], q[1], s.r * 62, '#ff5a1c', 0.9 * (1 - s.t / 7) ** 2, 0.5); }
    if (G.drilling && !G.byHand && G.target) { const o = G.target.o, q = at(o); FX.glow(ctx, lerp(pq[0], q[0], 0.7), lerp(pq[1], q[1], 0.7) - 11, 30 + Math.random() * 12, '#ffb25a', 0.55); }
    for (const m of G.meteors) if (m.t < 0.6 && !m.rock) {
      const q = at(m), k = m.t / 0.6, x = q[0] - k * 330, y = q[1] - k * 620, tail = (l, wd, a) => { const g = ctx.createLinearGradient(x, y, x - l * 0.47, y - l * 0.88); g.addColorStop(0, `rgba(255,240,205,${a})`); g.addColorStop(0.2, `rgba(255,160,70,${a * 0.8})`); g.addColorStop(1, 'rgba(255,60,20,0)'); line(ctx, [[x, y], [x - l * 0.47, y - l * 0.88]], g, wd); };
      tail(260, 22, 0.3); tail(190, 9, 0.9); tail(90, 4, 1); FX.glow(ctx, x, y, 60, '#ffb050', 1); FX.glow(ctx, q[0], q[1], 130 * (1 - k), '#ff7a30', 0.6 * (1 - k), 0.5); ell(ctx, x, y, 5, 5, '#fff8e4');
    }
    for (const q of G.parts) FX.particleGlow(ctx, q, isoX(q.x, q.y), isoY(q.x, q.y, q.h));
    for (const q of G.flashes) { const s = at(q), k = q.t / q.life; FX.glow(ctx, s[0], s[1] - 14, q.r * (0.6 + k * 0.7), q.col || '#ffc070', (1 - k) ** 2 * 1.4); }
    ctx.restore(); Weather.embers(ctx, w, h, Z);

    this.overlays(ctx, w, h);
    if (Quality.bloom) FX.bloom(ctx, this.cv, w, h, 0.13 + night * 0.17);
    if (Lite.on ? night <= 0.01 && !Lite.img(ctx, FX.vig, 0, 0, w, h, 'low') : true) ctx.drawImage(FX.vig, 0, 0, w, h);
    this.labels(ctx, ox, oy, Z, at, p);
    if (launch) { ctx.fillStyle = `rgba(5,6,10,${smooth(5.8, 7.4, G.lt)})`; ctx.fillRect(0, 0, w, h); }
    const blk = Math.max(G.fade * 1.3, G.cut ? G.cut.dark : 0); if (blk > 0) { ctx.fillStyle = `rgba(5,6,10,${clamp(blk, 0, 1)})`; ctx.fillRect(0, 0, w, h); }
    this.mapT -= dt; if (this.mapT <= 0) { this.mapT = 0.1; this.radar(); }
  },

  flame(ctx, x, y, k) {
    if (k <= 0) return; const cone = (w0, w1, l, cols) => { const g = ctx.createLinearGradient(0, y - 18, 0, y + l); cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c)); ctx.beginPath(); ctx.moveTo(x - w0, y - 16); ctx.quadraticCurveTo(x - w0 * 1.25, y + l * 0.3, x - w1, y + l); ctx.lineTo(x + w1, y + l); ctx.quadraticCurveTo(x + w0 * 1.25, y + l * 0.3, x + w0, y - 16); ctx.fillStyle = g; ctx.fill(); };
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const l = (170 + Math.random() * 40) * k;
    cone(26, 7, l, ['rgba(255,150,60,.75)', 'rgba(255,90,30,.4)', 'rgba(255,60,20,0)']); cone(19, 4, l * 0.72, ['rgba(255,220,150,.95)', 'rgba(255,150,60,.6)', 'rgba(255,90,30,0)']); cone(11, 2, l * 0.5, ['#ffffff', 'rgba(210,225,255,.8)', 'rgba(255,180,90,0)']);
    for (let i = 0; i < 4; i++) ell(ctx, x, y + 4 + i * 22 * k, 7 - i * 1.4, 4 - i * 0.7, 'rgba(255,255,255,.5)'); ctx.restore();
  },
  // Desenhar uma construção custa ~0,8 ms. Cada uma guarda a própria imagem, refeita 20 vezes por segundo de perto e 4 de longe.
  structImg(ctx, o, x, y, st) {
    const K = Lite.on ? this.dpr * G.cam.z : 2.2, W = 160, H = 136, ax = 80, ay = 98; let q = this.img.get(o); if (!q || q.K !== K) q = { c: makeCanvas(Math.round(W * K), Math.round(H * K)), t: -9, K }; this.img.set(o, q);
    if (st.t - q.t > (st.near ? 0.05 : 0.25) || st.t < q.t) {
      q.t = st.t - (q.t < 0 ? Math.random() * 0.2 : 0); const g = q.c.getContext('2d'); // o sorteio espalha as atualizações entre os quadros
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, q.c.width, q.c.height); g.scale(K, K); g.translate(ax, ay); g.lineJoin = g.lineCap = 'round'; STRUCT_ART[o.id](g, st); paintHurt(g, o);
    }
    if (!Lite.on || !Lite.img(ctx, q.c, x - ax, y - ay, W, H)) ctx.drawImage(q.c, x - ax, y - ay, W, H);
  },
  // lâmpada no alto do local: pisca em azul até ele ser investigado, depois fica verde
  siteMark(ctx, o, x, y) {
    const done = siteDone(siteOf(o)), l = SITE_LAMP[o.type], on = done || G.t % 1.6 < 0.8;
    ell(ctx, x + l[0], y + l[1], 3.6, 3.6, '#23262f'); ell(ctx, x + l[0], y + l[1], 2.6, 2.6, done ? '#74f29a' : on ? '#c4e6ff' : '#24476b');
  },
  beacon(ctx, x, y) {
    for (const o of [0, 0.5]) { const k = (G.t * 0.6 + o) % 1; ctx.strokeStyle = `rgba(255,154,77,${(1 - k) * 0.75})`; ctx.lineWidth = 2.4 * (1 - k) + 0.4; ctx.beginPath(); ctx.ellipse(x, y, 18 + k * 52, 9 + k * 26, 0, 0, TAU); ctx.stroke(); }
    line(ctx, [[x + 15, y - 12], [x + 17, y - 52]], '#3a3e4a', 2.8); line(ctx, [[x + 14.6, y - 12], [x + 16.6, y - 52]], '#d9dbe0', 1.2); ell(ctx, x + 17, y - 54, 4.4, 4.4, '#4b505f'); ell(ctx, x + 17, y - 54, 3.4, 3.4, G.t % 1 < 0.5 ? '#ffc48a' : '#7c3210');
  },

  night(n, ox, oy, Z, at, lift, lampOn) {
    const c = this.dark, g = c.getContext('2d'), k = 0.25, S = G.S, p = S.p;
    if (!this.soft) { const s = this.soft = makeCanvas(128, 128), q = s.getContext('2d'), l = q.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, b] of [[0, 1], [0.35, 0.78], [0.65, 0.32], [0.85, 0.08], [1, 0]]) l.addColorStop(a, `rgba(0,0,0,${b})`); q.fillStyle = l; q.fillRect(0, 0, 128, 128); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height); g.fillStyle = `rgba(5,9,25,${0.87 * n})`; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-out';
    // no modo leve o chão cai sempre no mesmo ponto desta camada: as luzes paradas viram cópias prontas, sem tremer quando a câmera anda
    const lite = Lite.on, sx = lite ? Math.ceil(ox * k) - ox * k : 0, sy = lite ? Math.ceil(oy * k) - oy * k : 0, X = ox * k + sx, Y = oy * k + sy;
    const hole = (wx, wy, r, a, sq, still) => { const x = wx * Z * k + X, y = wy * Z * k + Y, R = r * Z * k, Q = R * (sq || 0.6); if (x < -R || y < -Q || x > c.width + R || y > c.height + Q) return; g.globalAlpha = Math.min(1, a); if (still && lite) Lite.hole(g, this.soft, x, y, R, Q); else g.drawImage(this.soft, x - R, y - Q, R * 2, Q * 2); g.globalAlpha = 1; };
    if (G.mode !== 'launch') { const q = this.pq; hole(q[0], q[1] - 24, lampOn ? 100 : 70, lampOn ? 0.8 : 0.45, 0.85); if (lampOn) { const a = Math.atan2(p.fy, p.fx), x = q[0] * Z * k + X, y = (q[1] - 8) * Z * k + Y; FX.beam(g, x, y, a, (S.riding ? 720 : 440 * (this.reach || 1)) * Z * k, 0.95); } }
    const s = at(SHIP_AT), e = S.sys.energia; hole(s[0], s[1] - 60 - lift, e ? 350 : 170, e ? 0.92 : 0.5, 0.75, !lift); if (lift) hole(s[0], s[1] - lift * 0.6, 520, 0.95);
    for (const o of S.structs) { const q = at(o), L = { baliza: [270, 0.85], abrigo: [240, 0.68], estufa: [170, 0.75], gerador: [100, 0.5], solar: [60, 0.3] }[o.id] || modLight(o); if (!intact(o)) { hole(q[0], q[1] - 18, 50, 0.25, 0, true); continue; } hole(q[0], q[1] - 18, L[0], L[1], 0, true); if (o.id === 'baliza') for (const a of [0, Math.PI]) FX.beam(g, q[0] * Z * k + X, (q[1] - 30) * Z * k + Y, G.t * 0.9 + a, 260 * Z * k, 0.6, 0.32); }
    if (inCave()) { const day = 1 - nightAt(S.time); for (const l of G.W.lights) { const q = at(l); hole(q[0], q[1] - 20, l.r * 125, l.exit ? 0.5 + day * 0.3 : day * 0.75, 0.75, true); } }
    for (const nd of G.W.nodes) { if (!isUp(nd) || dist(nd.x, nd.y, p.x, p.y) > 26) continue; if (nd.site != null) { const q = at(nd); hole(q[0], q[1] - 40, 190, 0.6, 0.8, true); continue; } const d = NODES[nd.type], cr = nd.type === 'cristal' || nd.type === 'gelo' || nd.type === 'silicio' || nd.type === 'titanio' || nd.type === 'semente' || !!(ITEMS[nd.type] && ITEMS[nd.type].reg); if (!cr && !(d && d.part)) continue; const q = at(nd); if (cr) hole(q[0], q[1] - 10, 62, 0.42, 0, true); else hole(q[0], q[1] - 20, 130, 0.65, 0, true); }
    regionHoles(hole, at); mysteryHoles(hole, at); lifeHoles(hole, at); stalkHoles(hole, at); packHoles(hole, at); ruinHoles(hole, at);
    for (const m of G.meteors) { const q = at(m); hole(q[0], q[1], 170, 0.8 * (1 - m.t / 1.7)); }
    for (const f of G.flashes) { const q = at(f); hole(q[0], q[1], f.r * 1.5, 1 - f.t / f.life); }
    for (const f of G.scars) if (f.t < 7) { const q = at(f); hole(q[0], q[1], 90, 0.6 * (1 - f.t / 7)); }
    if (lite) { g.globalCompositeOperation = 'source-over'; g.drawImage(FX.vig, sx - 1, sy - 1, this.w * k + 2, this.h * k + 2); Lite.spread(this.ctx, c, sx * 4, sy * 4); return; } // modo leve: a borda escura vai junto, sem outra passada pela tela
    this.ctx.drawImage(c, 0, 0, c.width * 4, c.height * 4);
  },

  overlays(ctx, w, h) {
    const e = G.event; if (!e || e.type !== 'solar') return;
    const k = e.t < 0 ? 0.12 * (1 + e.t / 14) : 0.3 * Math.min(1, e.end - e.t);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,110,40,${k * (0.8 + Math.random() * 0.2)})`; ctx.fillRect(0, 0, w, h);
    if (e.t > 0) { ctx.strokeStyle = 'rgba(255,220,170,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 70; i++) { const x = Math.random() * w, y = Math.random() * h; ctx.moveTo(x, y); ctx.lineTo(x + 34, y + 9); } ctx.stroke(); }
    ctx.restore();
  },

  labels(ctx, ox, oy, Z, at, p) {
    const q = at(p), px = q[0] * Z + ox, py = (q[1] - p.z * 30) * Z + oy; ctx.textBaseline = 'middle';
    for (const f of G.floats) {
      const a = at(f), x = a[0] * Z + ox, y = (a[1] - 70) * Z + oy - f.t * 34 - f.k * 21; ctx.globalAlpha = clamp((1.7 - f.t) * 2, 0, 1);
      ctx.font = '600 15px Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,7,11,.85)'; ctx.strokeText(f.txt, x, y); ctx.fillStyle = f.col; ctx.fillText(f.txt, x, y);
    }
    ctx.globalAlpha = 1; if (G.mode !== 'play' || G.panel) return; packBars(ctx, ox, oy, Z, at, px, py); wipBars(ctx, ox, oy, Z, at); hurtBars(ctx, ox, oy, Z, at); fuelGauge(ctx, ox, oy, Z, at); tutArrow(ctx, px, py, ox, oy, Z, at, this.w, this.h);
    let txt = null, key = 'E'; if (G.S.riding && G.target) { txt = targetLabel(G.target); key = 'Espaço'; } else if (G.cut) txt = inside() && !G.cut.sleep ? (G.cut.ship ? 'Painel da nave (ande para sair)' : 'Sair do abrigo') : null; else if (G.S.riding) txt = (G.S.rover.v || 0) < 0.4 ? 'Sair do carro' : null; else if (G.place && !G.target) txt = placeLabel(); else if (G.target && !(tutOn() && G.S.tut < 4 && G.target.kind === 'ship')) txt = targetLabel(G.target);
    const tc = Touch.on, md = mendAt(), mt = md ? mendLabel(md) : '', fuel = !tc && canFuel(); if (tc && !txt) txt = mt; if (!txt && !fuel && !mt) return; key = keyName(key); txt = txt && Pad.txt(txt); ctx.font = `600 ${tc ? 13 : 15}px Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif`; ctx.textAlign = 'left';
    // no toque, o botão Ação já fica aceso: basta dizer o que ele faz
    if (tc && !G.S.riding) { const W = ctx.measureText(txt).width + 18, x = px - W / 2, y = py + 30 * Z; ctx.fillStyle = 'rgba(9,11,17,.7)'; ctx.beginPath(); ctx.roundRect(x, y - 12, W, 24, 4); ctx.fill(); ctx.fillStyle = '#f4f1ea'; ctx.fillText(txt, x + 9, y + 1); const pg = G.mend ? G.mend.k : G.prog; if (pg > 0) { ctx.fillStyle = '#ff7a2f'; ctx.fillRect(x, y + 9, W * Math.min(1, pg), 3); } return; }
    const chip = (key, txt, y, prog) => {
      const M = key === 'E' && mouseLive() ? 22 : 0, K = key.length < 2 ? 22 : tc ? 50 : key.length < 4 ? 34 : 62, W = ctx.measureText(txt).width + 28 + K + M, x = X0 - W / 2;
      ctx.fillStyle = 'rgba(9,11,17,.88)'; ctx.beginPath(); ctx.roundRect(x, y - 17, W, 34, 4); ctx.fill();
      ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.roundRect(x + 7, y - 11, K, 22, 3); ctx.fill(); ctx.fillStyle = '#0b0d14'; ctx.textAlign = 'center'; ctx.fillText(key, x + 7 + K / 2, y + 1);
      ctx.textAlign = 'left'; ctx.fillStyle = '#f4f1ea'; ctx.fillText(txt, x + 16 + K + M, y + 1); if (M) drawMouseKey(ctx, x + 7 + K + 15, y);
      if (prog > 0) { ctx.fillStyle = '#ff7a2f'; ctx.fillRect(x, y + 14, W * Math.min(1, prog), 3); }
    };
    let X0 = px, y = py + 30 * Z; if (G.place && !G.target && !G.cut && mouseLive()) { const s = placeSpot(), a = at(s); X0 = a[0] * Z + ox; y = a[1] * Z + oy + STRUCTS[G.place].r * 23 * Z + 26; } if (txt) chip(key, txt, y, G.prog); if (mt) chip(keyName('R'), mt, y + (txt ? 38 : 0), G.mend ? G.mend.k : 0); if (fuel) chip(keyName('R'), 'Pôr bateria', y + (txt ? 38 : 0) + (mt ? 38 : 0), 0);
  },

  // radar: mesma orientação da tela, alcance de 30 tiles
  radar() {
    const c = document.getElementById('radar'), k = Math.min(2, devicePixelRatio || 1), N = Touch.on ? 118 : 148; // no celular o radar é menor: desenha em escala maior
    if (c.width !== N * k) c.width = c.height = N * k;
    const g = c.getContext('2d'), S = G.S, p = S.p, R = N / 2 - 3, sc = R / 30; g.setTransform(k, 0, 0, k, N / 2 * k, N / 2 * k); g.clearRect(-N, -N, N * 2, N * 2);
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = 'rgba(9,11,17,.84)'; g.fill(); g.clip();
    const pos = (o) => { const dx = o.x - p.x, dy = o.y - p.y; return [(dx - dy) * Math.SQRT1_2 * sc, (dx + dy) * Math.SQRT1_2 * sc]; };
    for (const cr of G.W.terrain.craters) if (cr.r > 1.8) { const q = pos(cr); if (Math.hypot(q[0], q[1]) > R + 30) continue; g.beginPath(); g.arc(q[0], q[1], cr.r * sc, 0, TAU); if (cr.ice) { g.fillStyle = 'rgba(130,205,255,.2)'; g.fill(); } g.strokeStyle = 'rgba(190,196,210,.2)'; g.lineWidth = 1; g.stroke(); }
    const cave = inCave(), m = pos({ x: MID, y: MID });
    if (cave) { // planta da caverna: salões e túneis
      const T = G.W.terrain; g.fillStyle = g.strokeStyle = 'rgba(150,140,160,.34)'; g.lineCap = 'round'; g.lineWidth = 2.6 * sc; g.beginPath();
      for (const [a, b] of T.links) { const s = pos(a), e = pos(b), d = Math.hypot(e[0] - s[0], e[1] - s[1]), ux = (e[0] - s[0]) / d, uy = (e[1] - s[1]) / d; g.moveTo(s[0] + ux * (a.r * sc + 3), s[1] + uy * (a.r * sc + 3)); g.lineTo(e[0] - ux * (b.r * sc + 3), e[1] - uy * (b.r * sc + 3)); } g.stroke();
      for (const r of T.rooms) { const q = pos(r); g.beginPath(); g.arc(q[0], q[1], r.r * sc, 0, TAU); g.fill(); } g.lineWidth = 1;
    } else { g.strokeStyle = 'rgba(255,122,47,.5)'; g.beginPath(); g.arc(m[0], m[1], PLAY_R * sc, 0, TAU); g.stroke(); }
    if (!cave) for (const c of S.cracks) { g.beginPath(); c.pts.forEach(([x, y], i) => { const q = pos({ x, y }); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.strokeStyle = c.open ? '#c9785a' : '#ff5a2a'; g.lineWidth = 1.6; g.stroke(); } g.lineWidth = 1;
    const rng = S.sys.nav ? 30 : 11; g.strokeStyle = 'rgba(190,196,210,.16)'; if (!S.sys.nav) { g.beginPath(); g.arc(0, 0, rng * sc, 0, TAU); g.stroke(); }
    for (const n of [...G.W.nodes, ...S.extra]) { if (n.type === 'pedra' || !(ITEMS[n.type] || NODES[n.type] && NODES[n.type].col) || !isUp(n) || dist(n.x, n.y, p.x, p.y) > rng) continue; const q = pos(n); const N = ITEMS[n.type] || NODES[n.type]; if (N.reg) { poly(g, [[q[0], q[1] - 3.6], [q[0] + 3.6, q[1]], [q[0], q[1] + 3.6], [q[0] - 3.6, q[1]]], N.col); continue; } g.fillStyle = N.col; g.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3); }
    regionRadar(g, pos, rng); lifeRadar(g, pos, rng); stalkRadar(g, pos); packRadar(g, pos);
    for (const s of S.structs) { const q = pos(s); g.fillStyle = !s.dmg ? '#74f29a' : intact(s) ? '#ffb03a' : '#ff4a3a'; g.fillRect(q[0] - 2.5, q[1] - 2.5, 5, 5); } skyRadar(g, pos);
    const edge = (o, fn) => { const q = pos(o), d = Math.hypot(q[0], q[1]), l = R - 8; if (d > l) { q[0] *= l / d; q[1] *= l / d; } fn(q[0], q[1]); };
    if (G.t % 1 < 0.65) for (const n of G.W.nodes) if (NODES[n.type] && NODES[n.type].part && isUp(n)) edge(n, (x, y) => { ell(g, x, y, 4.5, 4.5, '#ff7a2f'); ell(g, x, y, 2, 2, '#fff'); });
    // entradas de caverna
    for (const n of G.W.nodes) if (n.cave != null && n.cave !== RUIN && dist(n.x, n.y, p.x, p.y) < 29) { const [x, y] = pos(n); g.beginPath(); g.moveTo(x - 5.5, y + 4.5); g.lineTo(x - 5.5, y); g.arc(x, y, 5.5, Math.PI, 0); g.lineTo(x + 5.5, y + 4.5); g.closePath(); g.fillStyle = S.caves[n.cave] ? '#8f4a74' : '#ff7ac0'; g.fill(); g.strokeStyle = '#0b0d14'; g.lineWidth = 1.2; g.stroke(); ell(g, x, y + 1.8, 2.4, 2.7, '#0b0d14'); }
    mysteryRadar(g, pos, edge, rng); ruinRadar(g, pos, edge); radioRadar(g, edge); mapRadar(g, edge);
    const nx = nextSite();
    for (const n of G.W.nodes) if (n.site != null) {
      const s = siteOf(n), d = siteDone(s), mark = (x, y) => { const q = d ? 3.6 : 6; poly(g, [[x, y - q], [x + q, y], [x, y + q], [x - q, y]], d ? '#4a6c8f' : '#6fbcff', '#0b0d14', 1.2); if (!d) ell(g, x, y, 1.8, 1.8, '#fff'); };
      if (s === nx) { if (G.t % 1.2 < 0.85) edge(n, mark); } else if (dist(n.x, n.y, p.x, p.y) < (d ? 30 : rng)) { const q = pos(n); mark(q[0], q[1]); }
    }
    if (S.rover && !S.riding && !cave) edge(S.rover, (x, y) => { rrect(g, x - 5, y - 3.5, 10, 7, 2, '#0b0d14'); rrect(g, x - 4, y - 2.5, 8, 5, 1.4, '#f2c14e'); });
    edge(cave ? G.W.nodes[0] : { x: MID, y: MID }, (x, y) => poly(g, [[x, y - 6.5], [x + 5.5, y + 5], [x - 5.5, y + 5]], S.hull > 0 && !cave && G.t % 1 < 0.5 ? '#ff7a2f' : '#f4f1ea', '#0b0d14', 1.5));
    g.save(); g.rotate(Math.atan2(p.fy, p.fx)); poly(g, [[7, 0], [-4, -4.4], [-1.6, 0], [-4, 4.4]], '#7fd4e8'); g.restore(); g.restore();
    // anel externo: relógio do dia
    const c0 = (S.time % CYCLE) / CYCLE; g.lineWidth = 3; g.strokeStyle = '#3a4152'; g.beginPath(); g.arc(0, 0, R + 1, -Math.PI / 2, TAU - Math.PI / 2); g.stroke();
    g.strokeStyle = nightAt(S.time) > 0.5 ? '#7d8fe0' : '#f2c14e'; g.beginPath(); g.arc(0, 0, R + 1, -Math.PI / 2, -Math.PI / 2 + TAU * c0); g.stroke();
  },
};
