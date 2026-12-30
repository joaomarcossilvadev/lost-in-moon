'use strict';
// Abastecimento antes de decolar: o último desafio da partida.
// O combustível sobe enquanto não há vazamento. Quatro válvulas ficam em volta da nave, fora da proteção do casco,
// e os meteoros não param. Quem se esconde na nave não termina: com vazamento aberto, o combustível desce.
// G.ign = { S, p: 0 a 1, t, next, rock, v: [{ x, y, leak, k }] }; S.ready = 1 depois de abastecer (vale até o fim da partida).
// Só em partidas com S.ship >= 3; as antigas decolam direto, como quando começaram.

const IGN = {
  first: 5, secs: 1.3, loss: 0.4, far: 17, ring: [5.6, 6.3, 7, 5], // ring = distâncias da nave tentadas para cada válvula
  facil: { len: 40, gap: [11, 15], max: 1, rock: [1.9, 2.8] },
  normal: { len: 60, gap: [7, 11], max: 2, rock: [1.1, 1.7] },
  dificil: { len: 55, gap: [6, 9.5], max: 3, rock: [0.85, 1.35] },
};
const ign = () => (G.ign && G.ign.S === G.S && G.mode === 'play' ? G.ign : null);
const needIgn = () => allFixed() && G.S.ship >= 3 && !G.S.ready;
const leaks = (I) => I.v.filter((v) => v.leak);
const between = (q) => lerp(q[0], q[1], Math.random());

function valveSpot(k) {
  const S = G.S, free = (x, y) => G.W.nodes.every((n) => !isUp(n) || dist(n.x, n.y, x, y) > n.r + 0.75) && S.extra.every((n) => dist(n.x, n.y, x, y) > n.r + 0.7) &&
    S.structs.every((s) => dist(s.x, s.y, x, y) > STRUCTS[s.id].r + 0.8) && (!S.rover || dist(S.rover.x, S.rover.y, x, y) > 1.4) && crackFree(x, y, 0.7);
  for (const d of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6]) for (const r of IGN.ring) { const a = (k + 0.5) * Math.PI / 2 + d, x = MID + Math.cos(a) * r, y = MID + Math.sin(a) * r; if (free(x, y)) return { x, y, leak: 0, k: 0 }; }
  const a = (k + 0.5) * Math.PI / 2; return { x: MID + Math.cos(a) * 6, y: MID + Math.sin(a) * 6, leak: 0, k: 0 };
}
function startIgn() {
  const S = G.S; if (!needIgn() || !inShip() || inCave()) return; if (G.event && G.event.t < G.event.end) { SFX.play('no'); UI.toast('Espere o alerta passar para abastecer.'); return; }
  UI.close(); if (S.p.hp > 0) save(); G.ign = { S, p: 0, t: 0, next: IGN.first, rock: 4, v: [0, 1, 2, 3].map(valveSpot) }; if (G.cut) { G.stayOut = true; G.cut.dir = -1; }
  SFX.play('warn'); UI.toast('O abastecimento começou. Saia da nave e cuide das válvulas.');
}
function stopIgn(msg) { G.ign = null; if (msg) { SFX.play('no'); UI.toast(msg); } }

function stepIgn(dt) {
  if (G.ign && G.ign.S !== G.S) G.ign = null; const I = ign(); if (!I) return; const S = G.S, p = S.p, D = IGN[S.diff], tg = G.target;
  if (inCave() || dist(p.x, p.y, MID, MID) > IGN.far) return stopIgn('Você se afastou e o abastecimento parou. Volte à nave para recomeçar.');
  I.t += dt; S.evt.next = Math.max(S.evt.next, S.time + 40); // nenhum outro alerta por cima deste
  // fechar uma válvula: parado ao lado, segurando o botão de interagir
  const v = tg && tg.kind === 'valve' && !G.cut && !S.riding && p.z <= 0 && (G.keys.has('KeyE') || G.mouse) && !wantsMove() ? tg.o : null;
  for (const o of I.v) if (o !== v) o.k = Math.max(0, o.k - dt * 0.25); // quem larga para desviar não perde tudo
  if (v) {
    G.fixing = true; v.k += dt / IGN.secs; const dx = v.x - p.x, dy = v.y - p.y, l = Math.hypot(dx - dy, dx + dy) || 1; p.fx = (dx - dy) / l; p.fy = (dx + dy) / l;
    if (Math.random() < dt * 14) burst(v.x, v.y, 1, { cols: SPARK, kind: 'spark', h: 0.6, spd: 1.6, up: 1.2, r: 1.3, life: 0.35 });
    if (v.k >= 1) { v.leak = 0; v.k = 0; SFX.play('fix'); flash(v.x, v.y, 80, 0.4, '#8be8a6'); G.rings.push({ x: v.x, y: v.y, r: 0.6, t: 0, life: 0.5 }); } else G.prog = v.k;
  }
  const open = leaks(I);
  for (const o of open) if (Math.random() < dt * 22) burst(o.x, o.y, 1, { cols: ['#e8f6ff', '#bfe6f5'], kind: 'puff', h: 0.7, spd: 1.1, up: 2.2, r: 4, life: 1 });
  if ((I.next -= dt) <= 0) {
    I.next = between(D.gap); const shut = I.v.filter((o) => !o.leak);
    if (open.length < D.max && shut.length) { const o = shut[(Math.random() * shut.length) | 0]; o.leak = 1; o.k = 0; SFX.play('warn'); flash(o.x, o.y, 90, 0.4, '#ff6b4a'); }
  }
  // meteoros miram perto do jogador; o casco protege só quem está colado na nave
  if ((I.rock -= dt) <= 0) {
    I.rock = between(D.rock); const near = Math.random() < 0.33, a = Math.random() * TAU, d = Math.sqrt(Math.random()) * (near ? 1.6 : 8), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (!shielded(x, y)) G.meteors.push({ x, y, t: 1.7, r: 1 + Math.random() * 0.45 });
  }
  I.p = clamp(I.p + (open.length ? -IGN.loss * open.length : 1) * dt / D.len, 0, 1);
  if (I.p >= 1) { S.ready = 1; G.ign = null; G.meteors = []; SFX.play('site'); flash(MID, MID, 300, 0.9, '#8be8a6'); UI.toast('Tanques cheios. Entre na nave e decole.'); if (inShip()) save(true); }
}

const IGN_AIM = { at: () => { const I = ign(), p = G.S.p; return I ? leaks(I).sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0] || null : null; } };
const ignPct = (I) => Math.floor(I.p * 100);
function ignAlert() {
  const I = ign(); if (!I) return ''; const n = leaks(I).length;
  return n ? `${n > 1 ? `${n} vazamentos` : 'Vazamento'}! Combustível em ${ignPct(I)}% e baixando|Siga a seta e segure E ao lado da válvula. Fuja dos círculos vermelhos.` : `Abastecendo: ${ignPct(I)}%|Desvie dos meteoros e espere o próximo vazamento.`;
}
function ignGoal() { const I = ign(); return I ? `<small>Último passo</small><b>Encha os tanques</b><div class="count"><img src="${ART.icon.gelo}" alt=""><i><i style="width:${ignPct(I)}%"></i></i><b>${ignPct(I)}%</b></div>` : ''; }

// ---------- desenho ----------
ART.initIgn = function () {
  this.valve = [0, 1].map((open) => makeSprite(70, 80, 35, 58, (g) => {
    ell(g, 0, 2, 17, 8, 'rgba(0,0,0,.35)'); ell(g, 0, 0, 13, 6.5, '#596074'); ell(g, 0, -3, 13, 6.5, '#8d95a8');
    g.fillStyle = hgrad(g, -7, 7, '#e9edf5', '#5f6779'); g.fillRect(-7, -30, 14, 27); ell(g, 0, -30, 7, 3.5, '#f4f6fa'); g.fillStyle = open ? '#ff4b32' : '#4fd07f'; g.fillRect(-7, -20, 14, 6);
    ell(g, 0, -38, 12, 6, '#ff7a2f'); ell(g, 0, -38, 7, 3.4, '#3a2417'); line(g, [[-11, -38], [11, -38]], '#ff7a2f', 2.4); line(g, [[0, -43], [0, -33]], '#ff7a2f', 2.4);
  }));
};
// mangueiras no chão, da nave até cada válvula
function ignGround(ctx, at) {
  const I = ign(); if (!I) return; ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const [i, v] of I.v.entries()) {
    const P = []; for (let k = 0; k <= 14; k++) { const u = k / 14, w = Math.sin(u * Math.PI * 2 + i) * 0.35 * Math.sin(u * Math.PI), a = Math.atan2(v.y - MID, v.x - MID), r = lerp(1.3, dist(v.x, v.y, MID, MID), u); P.push(at({ x: MID + Math.cos(a) * r - Math.sin(a) * w, y: MID + Math.sin(a) * r + Math.cos(a) * w })); }
    const path = () => { ctx.beginPath(); P.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); };
    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 9; path(); ctx.strokeStyle = '#7d8496'; ctx.lineWidth = 6; path(); ctx.strokeStyle = v.leak ? '#ff6b4a' : '#bfe6f5'; ctx.lineWidth = 2; ctx.setLineDash([9, 13]); ctx.lineDashOffset = v.leak ? 0 : -G.t * 34; path();
  }
  ctx.restore();
}
function ignGlow(ctx, at, t) { const I = ign(); if (!I) return; for (const v of I.v) { const [x, y] = at(v); FX.glow(ctx, x, y - 17, v.leak ? 60 : 22, v.leak ? '#ff5a3c' : '#4fd07f', v.leak ? 0.45 + 0.25 * Math.sin(t * 9) : 0.3); } }
