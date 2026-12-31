'use strict';
// Fabricação com tempo. S.jobs = fila de itens e melhorias: um de cada vez, na ordem pedida.
// S.wip = construções sendo montadas no chão: todas ao mesmo tempo. Os materiais saem quando o pedido é feito.
// A fila anda durante o jogo e também com o painel Fabricar aberto; as obras só andam durante o jogo.

const JOB_MAX = 5;
const MAKE_SECS = {
  bateria: 4, fogo: 4, cilindro: 5, kit: 6,
  broca1: 12, broca2: 16, broca: 22, broca4: 30, laser: 20,
  mochila: 14, farol: 14, forro: 16, malha: 16, tanque: 18, ions: 18, botas: 20, placas: 20, reciclador: 22,
  r_bau: 15, r_bateria: 16, r_broca: 18, r_cabine: 22, r_motor: 28,
  baliza: 4, solar: 10, acumulador: 12, deposito: 12, gerador: 14, central: 15, estufa: 16, oficina: 20, abrigo: 22, rover: 35,
};
let secsOf = (id) => MAKE_SECS[id] || 10;
const recipeOf = (id) => RECIPES.find((r) => r.id === id);
// tudo o que ocupa lugar no chão, pronto ou em obra
const blocks = () => (G.S.wip.length ? [...G.S.structs, ...G.S.wip] : G.S.structs);
const making = (id) => G.S.jobs.some((j) => j.id === id) || (id === 'rover' && G.S.wip.some((w) => w.id === id));

const worksOk = (jobs, wip) => {
  const f = (o, ks) => !!o && typeof o === 'object' && ks.every((k) => Number.isFinite(o[k]));
  return Array.isArray(jobs) && Array.isArray(wip) && jobs.length <= 20 && jobs.every((j) => f(j, ['t', 'n']) && j.n > 0 && !!recipeOf(j.id)) && wip.every((w) => f(w, ['x', 'y', 't', 'n']) && w.n > 0 && Object.hasOwn(STRUCTS, w.id));
};
function loadWorks(S) { if (!worksOk(S.jobs || [], S.wip || [])) S.jobs = S.wip = []; S.jobs = S.jobs || []; S.wip = S.wip || []; }

function startJob(r) {
  const S = G.S, n = secsOf(r.id); pay(r.cost); if (n <= 0) return finishJob(r.id);
  S.jobs.push({ id: r.id, t: 0, n }); unpin(r.id); SFX.play('rung');
}
function finishJob(id) {
  const S = G.S, r = recipeOf(id); SFX.play('craft');
  if (r.kind === 'item') { give(id, r.qty || 1); S.made[id] = 1; return; }
  unpin(id);
  if (r.kind === 'car') {
    const c = S.rover; if (!c) return; c.up[id] = 1; if (id === 'r_bateria') c.bat = roverMax(); UI.toast(`${r.n}: instalad${id === 'r_bau' || id === 'r_motor' ? 'o' : 'a'} no carro.`);
    burst(c.x, c.y, 26, { cols: SPARK, kind: 'spark', h: 0.7, spd: 2.6, up: 2, r: 1.5, life: 0.8 }); return;
  }
  S.up[id] = 1; if (r.kind === 'tool') { UI.toast('Chave inglesa pronta. Perto de um estrago, segure R.'); return; } if (id === 'tanque') S.p.o2 += 60; if (id === 'ions') S.p.en += 60;
  UI.toast(id === 'laser' ? `Pistola a laser pronta. ${fireTip()}` : `${r.n}: instalada n${BITS.some((b) => b.id === id) ? 'a furadeira' : 'o traje'}.`);
}
function startBuild(id, x, y) {
  const n = secsOf(id), w = { id, x, y, t: 0, n }; if (n <= 0) return finishBuild(w); G.S.wip.push(w); if (id === 'rover') unpin(id); SFX.play('place');
}
// o que dizer embaixo da construção que está na mão: onde não dá, o motivo
function placeLabel() { const s = placeSpot(), why = s.ok ? '' : baseRule(G.place, s.x, s.y); return `${s.ok ? 'Construir aqui' : why ? why.split('.')[0] : 'Não cabe aqui'} (Esc cancela)`; }
function finishBuild(w) {
  const S = G.S, { id, x, y } = w; S.wip = S.wip.filter((q) => q !== w); S.stats.built++; SFX.play('craft');
  if (id === 'rover') { S.rover = { x, y, a: 0.6, bat: 100, up: {}, bag: {} }; UI.toast('Carro lunar pronto. Chegue perto e aperte E para dirigir.'); }
  else {
    const o = { id, x, y }; S.structs.push(o);
    if (id === 'central') UI.toast('Central ligada. Perto dela, Fabricar mostra as estruturas e a oficina.'); else if (id === 'oficina') UI.toast('Oficina pronta. Perto dela, faça brocas, a pistola a laser, melhorias e o carro.');
    else UI.toast(netOf(o) ? `${STRUCTS[id].n}: ligado à base.`.replace(/^(Estufa|Oficina): ligado/, '$1: ligada') : `${STRUCTS[id].n}: pronto.`.replace(/^(Estufa|Baliza): pronto/, '$1: pronta'));
  }
  dustUp(x, y, 26, { spd: 2, up: 1 }); G.rings.push({ x, y, r: 1, t: 0, life: 0.6 });
}
function stepJobs(dt) {
  const S = G.S; let done = false; while (dt > 0 && S.jobs.length) { const j = S.jobs[0], q = Math.min(dt, j.n - j.t); j.t += q; dt -= q; if (j.t < j.n - 1e-6) break; S.jobs.shift(); finishJob(j.id); done = true; }
  if (done && G.panel === 'craft') UI.render();
}
function stepWip(dt) {
  const S = G.S, p = S.p;
  for (const w of [...S.wip]) {
    w.t += dt; if (w.t >= w.n) { finishBuild(w); continue; }
    if (dist(w.x, w.y, p.x, p.y) < 14 && Math.random() < dt * 9) { const a = Math.random() * TAU, R = STRUCTS[w.id].r * 0.7; burst(w.x + Math.cos(a) * R, w.y + Math.sin(a) * R, 3, { cols: SPARK, kind: 'spark', h: 0.2 + w.t / w.n * 1.1, spd: 1.5, up: 1.4, r: 1.3, life: 0.4 }); }
  }
}

// ---------- desenho ----------
// a construção sobe do chão conforme o tempo passa; o resto aparece apagado
function drawWip(ctx, sp, w, x, y) {
  const k = clamp(w.t / w.n, 0, 1), top = y + 26 - (sp.ay + 26) * k, R = STRUCTS[w.id].r * 45 + 4;
  ctx.save(); ctx.setLineDash([7, 6]); ctx.strokeStyle = 'rgba(255,196,112,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, R, R / 2, 0, 0, TAU); ctx.stroke(); ctx.restore();
  const a = ctx.globalAlpha; ctx.globalAlpha = 0.24; blit(ctx, sp, x, y); ctx.globalAlpha = a;
  ctx.save(); ctx.beginPath(); ctx.rect(x - sp.ax, top, sp.w, y + sp.h - top); ctx.clip(); blit(ctx, sp, x, y); ctx.restore();
  if (k > 0.04) { const W = R * 0.92; line(ctx, [[x - W, top], [x + W, top]], 'rgba(255,214,140,.75)', 1.6); }
}
function wipBars(ctx, ox, oy, Z, at) {
  for (const w of G.S.wip) {
    const q = at(w), x = q[0] * Z + ox, y = q[1] * Z + oy + STRUCTS[w.id].r * 24 * Z + 14; if (x < -60 || y < -20 || x > View.w + 60 || y > View.h + 20) continue; const s = Math.ceil(w.n - w.t), W = 62;
    ctx.fillStyle = 'rgba(9,11,17,.86)'; ctx.beginPath(); ctx.roundRect(x - W / 2 - 6, y - 11, W + 12, 24, 4); ctx.fill(); ctx.fillStyle = '#2b3140'; ctx.fillRect(x - W / 2, y + 6, W, 3); ctx.fillStyle = '#ff7a2f'; ctx.fillRect(x - W / 2, y + 6, W * Math.min(1, w.t / w.n), 3);
    ctx.font = '600 13px Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f4f1ea'; ctx.fillText(`${s} s`, x, y - 2);
  }
}
// fila em ícones: no painel mostra tudo; no botão Fabricar, só o que está sendo feito
const jobBar = (j) => `<i style="width:${Math.round(j.t / j.n * 50) * 2}%"></i>`;
function queueHtml() { const L = G.S.jobs; return L.map((j, i) => `<span class="${i ? '' : 'now'}" title="${recipeOf(j.id).n}"><img src="${ART.icon[j.id]}" alt="${recipeOf(j.id).n}">${i ? '' : `<b>${Math.ceil(j.n - j.t)} s</b><u>${jobBar(j)}</u>`}</span>`).join(''); }
function jobHtml() { const j = G.S.jobs[0]; return j ? `<img src="${ART.icon[j.id]}" alt=""><b>${Math.ceil(j.n - j.t)} s</b><u>${jobBar(j)}</u>` : ''; }
function worksHud() {
  UI.html('job', jobHtml()); const on = !!G.S.jobs.length; if (UI.cache.busy !== on) { UI.cache.busy = on; $('job').parentElement.classList.toggle('busy', on); }
  if (G.panel === 'craft' && $('fila')) UI.html('fila', queueHtml());
}
