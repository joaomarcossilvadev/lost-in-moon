'use strict';
// Base: uma Central liga as construções próximas por tubos e divide energia e ar entre elas.
// A Central guarda tudo no próprio objeto em S.structs: { e: energia, a: ar, store: materiais do depósito }.
// As ligações não são salvas: saem das posições e são refeitas quando algo é construído.

const BASE = {
  link: 5, near: 2, shop: 2.5,      // distância máxima de um tubo; folga em volta de uma construção para usar a base; e em volta da oficina
  e: 200, eBank: 250, a: 150, aHut: 150, // capacidade da central, de cada acumulador, e de ar da central e de cada abrigo
  sun: 3, storm: 3,                 // energia/s por painel; a tempestade solar multiplica
  use: 0.15, hut: 0.1, hutCold: 0.3, farm: 0.35, gen: 0.4, // consumo/s
  farmAir: 0.25, farmGrow: 0.8, genAir: 6, // ar/s da estufa, crescimento extra, ar/s do gerador
  toEn: 18, toAir: 22, toCar: 9,    // recarga do traje e do carro
};
const MODS = ['central', 'acumulador', 'deposito', 'oficina'];
Object.assign(STRUCTS, { central: { n: 'Central da base', r: 0.95 }, acumulador: { n: 'Acumulador', r: 0.6 }, deposito: { n: 'Depósito', r: 0.85 }, oficina: { n: 'Oficina', r: 0.85 } });
RECIPES.splice(RECIPES.findIndex((r) => r.id === 'laser'), 0,
  { id: 'central', kind: 'struct', n: 'Central da base', cost: { ferro: 8, sucata: 6 }, d: 'Libera as estruturas e a oficina. Divide energia e ar' },
  { id: 'acumulador', kind: 'mod', n: 'Acumulador', cost: { silicio: 4, ferro: 2 }, d: `Guarda mais ${BASE.eBank} de energia para a noite` },
  { id: 'deposito', kind: 'mod', n: 'Depósito', cost: { ferro: 6, sucata: 4 }, d: 'Guarda materiais aqui e manda gelo para os geradores' },
  { id: 'oficina', kind: 'mod', n: 'Oficina', cost: { ferro: 8, sucata: 5 }, d: 'Faz brocas, a pistola a laser, melhorias e o carro lunar' });

// ---------- rede ----------
const canLink = (id) => id !== 'baliza' && id !== 'rover';
// Cada construção entra na rede pela ligação mais curta até algo já ligado.
function net() {
  const L = G.S.structs; if (G.net && G.net.of === L && G.net.n === L.length) return G.net;
  const N = G.net = { of: L, n: L.length, roots: [], map: new Map(), links: [] };
  for (const c of L) if (c.id === 'central') { c.e = c.e ?? 60; c.a = c.a ?? 60; c.store = c.store || {}; const r = { c, list: [], count: {} }; N.roots.push(r); N.map.set(c, r); }
  const left = new Set(L.filter((s) => canLink(s.id) && !N.map.has(s)));
  while (N.roots.length && left.size) {
    let best = null, bd = BASE.link; for (const s of left) for (const o of N.map.keys()) { const d = dist(s.x, s.y, o.x, o.y); if (d < bd) { bd = d; best = [o, s]; } }
    if (!best) break; const r = N.map.get(best[0]); N.map.set(best[1], r); left.delete(best[1]); N.links.push({ a: best[0], b: best[1], r });
  }
  for (const [s, r] of N.map) { r.list.push(s); r.count[s.id] = (r.count[s.id] || 0) + 1; }
  const up = (r, id) => r.list.filter((s) => s.id === id && intact(s)).length; for (const r of N.roots) { r.cap = BASE.e + BASE.eBank * up(r, 'acumulador'); r.air = BASE.a + BASE.aHut * up(r, 'abrigo'); }
  return N;
}
const netOf = (s) => net().map.get(s);
const powered = (r) => !!r && r.c.e > 0.5 && intact(r.c);
// base ao alcance do jogador (null se não houver)
function nearBase() {
  const p = G.S.p; let best = null, bd = BASE.near; for (const [s, r] of net().map) { const d = dist(s.x, s.y, p.x, p.y) - STRUCTS[s.id].r; if (d < bd) { bd = d; best = r; } } return best;
}
// A nave não guarda mais nada. S.store só existe em partidas antigas: dá para retirar o que sobrou nela até acabar.
const oldStash = () => RAW.some((k) => G.S.store[k] > 0);
const depot = () => { const r = nearBase(), b = r && r.count.deposito ? r.c.store : null; return inShip() && oldStash() && (G.panel === 'ship' || !b) ? G.S.store : b; };
// oficina com energia ao lado do jogador; não basta estar em outro ponto da base
const workshop = () => { const p = G.S.p; return G.S.structs.find((s) => s.id === 'oficina' && intact(s) && dist(s.x, s.y, p.x, p.y) - STRUCTS.oficina.r < BASE.shop && powered(netOf(s))) || null; };
const canWork = () => !!workshop();
// Cada receita tem o seu lugar: '' = qualquer um, 'base' = perto de uma construção ligada, 'oficina' = ao lado da oficina
const SHOP_FAR = () => (nearBase() && !powered(nearBase()) ? 'A oficina está sem energia.' : 'Só na oficina. Chegue perto dela.');
const hasCentral = () => G.S.structs.some((s) => s.id === 'central'), hasShop = () => G.S.structs.some((s) => s.id === 'oficina');
const placeOf = (r) => (r.kind === 'item' || r.kind === 'tool' ? '' : r.kind === 'up' || r.kind === 'car' || r.id === 'rover' ? 'oficina' : r.id === 'central' && !hasCentral() ? '' : 'base');
const lockOf = (r) => { const w = placeOf(r); return !w || (w === 'base' ? hasCentral() : hasShop()) ? '' : w === 'base' || !hasCentral() ? `Construa a Central da base${w === 'base' ? '.' : ' e depois uma oficina.'}` : 'Construa uma oficina na base.'; };
const farOf = (r) => { const w = placeOf(r); return w === 'base' && !nearBase() ? 'Só na base. Chegue perto dela.' : w === 'oficina' && !canWork() ? SHOP_FAR() : ''; };
const canHere = (r) => !lockOf(r) && !farOf(r);
// brocas: nível atual, a que falta para um material, e a anterior que uma broca nova pede
const bitLv = () => { for (let i = BITS.length; i > 1; i--) if (G.S.up[BITS[i - 1].id]) return i; return 1; };
const tooHard = (k) => hardOf(k) > bitLv();
const bitFor = (k) => BITS[hardOf(k) - 1];
const bitBefore = (r) => { const i = BITS.findIndex((b) => b.id === r.id); return i > 1 && bitLv() < i ? `Instale antes a ${BITS[i - 1].n}.` : ''; };
// ponto da rede mais próximo de um lugar onde se quer construir
function linkSpot(x, y) { let best = null, bd = BASE.link; for (const s of net().map.keys()) { const d = dist(x, y, s.x, s.y); if (d < bd) { bd = d; best = s; } } return best; }
function baseRule(id, x, y) {
  if (id === 'rover') return canWork() ? '' : 'Monte o carro ao lado da oficina.';
  if (id === 'central') return blocks().some((s) => s.id === 'central' && dist(x, y, s.x, s.y) < 9) ? 'Já existe uma central aqui perto.' : '';
  return MODS.includes(id) && !linkSpot(x, y) ? 'Longe demais da base. O tubo não alcança.' : '';
}

function stepBase(dt) {
  const S = G.S, e = G.event, storm = e && e.type === 'solar' && e.t > 0 ? BASE.storm : 1, night = nightAt(S.time);
  for (const r of net().roots) {
    const c = r.c, on = powered(r), cave = c.x > MID + 200; let gen = 0, use = BASE.use, air = 0;
    if (intact(c)) for (const s of r.list) {
      if (!intact(s)) continue; if (s.id === 'solar' && !cave) gen += BASE.sun * clean(s.dust) * (1 - night) * storm;
      else if (s.id === 'abrigo') use += cave || night > 0.3 ? BASE.hutCold : BASE.hut;
      else if (s.id === 'estufa' && on) { use += BASE.farm; air += farmAir(s); growFarm(s, BASE.farmGrow * dt); }
      else if (s.id === 'gerador') {
        if (!(s.o2 > 0) && r.count.deposito && c.store.gelo > 0 && c.a < r.air - 80) { c.store.gelo--; s.o2 = 80; }
        if (on && s.o2 > 0 && c.a < r.air - 0.5) { const q = Math.min(BASE.genAir, s.o2 / dt); s.o2 -= q * dt; air += q; use += BASE.gen; }
      }
    }
    r.re = gen - use; r.ra = air; c.e = clamp(c.e + r.re * dt, 0, r.cap); c.a = clamp(c.a + air * dt, 0, r.air);
    if (c.e <= 0 && !c.out && intact(c)) { c.out = 1; SFX.play('off'); UI.toast('A base ficou sem energia. Faltam painéis limpos ou acumuladores.'); } else if (c.e > 25) c.out = 0;
  }
  // recarrega o traje perto de qualquer construção ligada
  const r = nearBase(), p = S.p; if (r && intact(r.c)) {
    const q = Math.max(0, Math.min(BASE.toEn * dt, r.c.e, maxEn() - p.en)), o = Math.max(0, Math.min(BASE.toAir * dt, r.c.a, maxO2() - p.o2)); p.en += q; r.c.e -= q; p.o2 += o; r.c.a -= o;
  }
  const v = S.rover; if (v && v.bat < roverMax()) for (const [s, b] of net().map) if (intact(b.c) && dist(s.x, s.y, v.x, v.y) < 3.4) { const q = Math.min(BASE.toCar * dt, b.c.e, roverMax() - v.bat); v.bat += q; b.c.e -= q; break; }
}

// ---------- painel ----------
const perSec = (v) => (Math.abs(v) < 0.05 ? 'estável' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')} por segundo`);
function basePanel() {
  const r = nearBase(); if (!r) return `<section class="panel small" role="dialog" aria-label="Base"><h2>Base</h2><p>Chegue mais perto da base.</p><button class="go" data-act="close" data-focus>Fechar</button></section>`;
  const meter = (k, n, v, max, d) => `<div class="meter ${k}"><b>${n}</b><span>${Math.floor(v)} de ${max}, ${d}</span><div class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></div></div>`;
  const got = Object.entries(r.count).map(([k, n]) => `<span class="chip"><img src="${ART.icon[k]}" alt="">${STRUCTS[k].n} <b>${n}</b></span>`).join('');
  const rows = RECIPES.filter((q) => q.kind === 'mod').map((q) => `<li><img src="${ART.icon[q.id]}" alt=""><div><h3>${q.n}</h3><p>${q.d}</p>${UI.chips(q.cost)}</div><button data-act="craft" data-id="${q.id}" ${canPay(q.cost) ? '' : 'disabled'}>Construir</button></li>`).join('');
  const shop = r.count.oficina ? `<h4>Oficina</h4><p>${powered(r) ? 'Funcionando. Chegue perto dela para usar.' : 'Sem energia.'}</p>` : '<h4>Oficina</h4><p>Construa uma oficina para fazer brocas, a pistola a laser, melhorias e o carro.</p>';
  return `<section class="panel" role="dialog" aria-label="Base"><header><h2>Base</h2><span>${powered(r) ? 'Funcionando' : intact(r.c) ? 'Sem energia' : 'Central danificada: não funciona'}</span><button class="x" data-act="close" data-focus>Fechar</button></header><div class="cols"><div class="basecol">
    ${meter('en', 'Energia', r.c.e, r.cap, perSec(r.re || 0))}${meter('o2', 'Ar', r.c.a, r.air, perSec(r.ra || 0))}
    <div class="chips got">${got}</div><p>Painel solar, gerador, estufa e abrigo se ligam sozinhos quando ficam perto da base.</p><button data-act="open" data-id="craft">Construir estruturas</button>
    <h4>Módulos</h4><ul class="list">${rows}</ul></div><aside>${r.count.deposito ? UI.depot(r.c.store, 'Base') : '<h4>Depósito</h4><p>Construa um depósito para guardar materiais aqui.</p>'}${shop}</aside></div></section>`;
}
const baseHud = () => { const r = nearBase(); return r ? `<span class="cap" title="Base: energia e ar guardados"><img src="${ART.icon.central}" alt="Base"><img src="${ART.icon.bateria}" alt="energia"><b>${Math.floor(r.c.e)}</b><img src="${ART.icon.cilindro}" alt="ar"><b>${Math.floor(r.c.a)}</b></span>` : ''; };

// ---------- tubos ----------
const thisWorld = (o) => (o.x > MID + 200) === inCave();
function pipe(a, b) {
  const T = G.W.terrain, l = dist(a.x, a.y, b.x, b.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l, pts = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14, k = Math.sin(u * Math.PI) * Math.min(0.35, l * 0.08), x = lerp(a.x, b.x, u) + nx * k, y = lerp(a.y, b.y, u) + ny * k; pts.push([isoX(x, y), isoY(x, y, T.h(x, y))]); } return pts;
}
function paintPipe(ctx, q) {
  line(ctx, q.map(([x, y]) => [x + 2.4, y + 2.8]), 'rgba(8,10,18,.42)', 8); line(ctx, q, '#23262f', 8); line(ctx, q, '#8f95a3', 5.6); line(ctx, q.map(([x, y]) => [x - 0.6, y - 1.3]), '#e4e6ea', 1.7);
  for (const i of [3, 7, 11]) { const [x, y] = q[i], [m, n] = q[i + 1], l = Math.hypot(m - x, n - y) || 1, u = (m - x) / l * 2.2, v = (n - y) / l * 2.2; ctx.lineCap = 'butt'; line(ctx, [[x - u, y - v], [x + u, y + v]], '#23262f', 10.4); line(ctx, [[x - u * 0.7, y - v * 0.7], [x + u * 0.7, y + v * 0.7]], '#ff7a2f', 8.6); ctx.lineCap = 'round'; }
}
function drawPipes(ctx, seen) { for (const k of net().links) { if (!thisWorld(k.a)) continue; k.q = k.q || pipe(k.a, k.b); if (seen(k.q[7], 240)) paintPipe(ctx, k.q); } }
// prévia do tubo enquanto se escolhe o lugar
function drawPlaceLink(ctx, s) { if (!canLink(G.place) || G.place === 'central') return; const o = linkSpot(s.x, s.y); if (!o) return; ctx.save(); ctx.globalAlpha = 0.7; ctx.setLineDash([9, 7]); line(ctx, pipe(o, s), s.ok ? '#74f29a' : '#ff6b4a', 4); ctx.restore(); }
function baseGlow(ctx, at, seen, t, night) {
  for (const k of net().links) {
    if (!k.q || !thisWorld(k.a) || !powered(k.r) || !seen(k.q[7], 240)) continue; const back = k.b.id === 'solar' || k.b.id === 'gerador'; if (k.b.id === 'solar' && night > 0.7) continue;
    for (const o of [0, 0.5]) { let u = (t * 0.35 + o) % 1; if (back) u = 1 - u; const i = Math.min(13, u * 14 | 0), f = u * 14 - i; FX.glow(ctx, lerp(k.q[i][0], k.q[i + 1][0], f), lerp(k.q[i][1], k.q[i + 1][1], f), 13, k.b.id === 'gerador' ? '#7fd4e8' : '#ffd27a', (0.4 + 0.45 * night) * Math.sin(u * Math.PI)); }
  }
  for (const [s, r] of net().map) {
    if (!powered(r) || !thisWorld(s) || !MODS.includes(s.id)) continue; const [x, y] = at(s); if (!seen([x, y], 200)) continue;
    if (s.id === 'central') { FX.glow(ctx, x, y - 12, 34, '#8fe0ff', 0.12 + 0.3 * night); FX.glow(ctx, x, y, 150, '#ffd9a0', 0.16 * night, 0.5); } else if (s.id === 'oficina') FX.glow(ctx, x - 39, y - 38, 44, '#ffdc9a', 0.15 + 0.5 * night); else if (s.id === 'acumulador') FX.glow(ctx, x, y - 14, 34, '#74f29a', 0.08 + 0.26 * night);
  }
}
// luz que cada módulo abre na noite: [raio, força]
const modLight = (s) => (powered(netOf(s)) ? { central: [260, 0.8], oficina: [170, 0.7], deposito: [90, 0.45], acumulador: [90, 0.5] } : { central: [60, 0.3], oficina: [50, 0.25], deposito: [50, 0.25], acumulador: [50, 0.25] })[s.id];

// ---------- arte ----------
const HOT = hex('#3a1608', '#93390f', '#ea6a2c', '#ffb27a');
Object.assign(STRUCT_ART, {
  central(g, st) {
    const r = st.s && netOf(st.s), t = st.t || 0, e = r ? r.c.e / r.cap : 0.7, a = r ? r.c.a / r.air : 0.55, on = !r || powered(r); skirt(g, 104, 2);
    for (const [x, y] of [[-34, 9], [34, 9], [-32, -11], [32, -11]]) { ell(g, x, y + 1, 8, 4.6, '#23262f'); ell(g, x, y - 1, 7, 4, '#8a90a0'); }
    drum(g, 0, 0, 40, 0, 7, ['#a9aebb', '#6b7180', '#3a3e4a', '#1b1d28'], '#7a808e'); drum(g, 0, 0, 31, 7, 40, ['#ffffff', '#ece9e2', '#b9bdc7', '#6b7180', '#2b2e3b'], '#d5d7dc'); drum(g, 0, 0, 31.3, 11, 16, ['#ffa565', '#ff7a2f', '#b34a14', '#4a1c08'], 'rgba(0,0,0,0)');
    drum(g, 0, 0, 24, 40, 43, ['#c5cad4', '#8a90a0', '#4a4e5a'], '#6b7180'); g.beginPath(); g.moveTo(-17, -43); g.bezierCurveTo(-17, -66, 17, -66, 17, -43); g.ellipse(0, -43, 17, 8, 0, 0, Math.PI); g.closePath(); g.fillStyle = hgrad(g, -17, 17, '#ffffff', '#dcdde0', '#8a90a0', '#3a3d4b'); g.fill();
    rrect(g, -12, -50, 24, 8.4, 4, '#23262f'); rrect(g, -10.6, -48.8, 21.2, 6, 3, on ? '#ffcf7a' : '#1b2030'); for (const x of [-4, 3.4]) line(g, [[x, -49], [x, -43]], '#23262f', 1.3); line(g, [[0, -60], [0, -70]], '#3a3e4a', 3.4); line(g, [[-0.6, -60], [-0.6, -70]], '#e4e6ea', 1.3); drawDish(g, 0, -75, on ? t * 0.6 : 0.8, 11);
    // mostrador: energia em cima, ar embaixo
    rrect(g, -17, -24, 34, 17, 3, '#3a3e4a'); rrect(g, -15.4, -22.4, 30.8, 13.8, 2, '#0d1220'); if (on) for (const [y, k, c] of [[-20, e, '#f2c14e'], [-14.4, a, '#7fd4e8']]) { rrect(g, -12.6, y, 25.2, 3.6, 1, '#232a3c'); rrect(g, -12.6, y, 25.2 * clamp(k, 0, 1), 3.6, 1, c); } else if (t % 1.2 < 0.6) rrect(g, -3, -18, 6, 6, 1, '#ff5a3c');
  },
  acumulador(g, st) {
    const r = st.s && netOf(st.s), k = r ? clamp(r.c.e / r.cap, 0, 1) : 0.7; skirt(g, 62, 1); prism(g, -20, 20, -14, 14, 0, 6, AU.dark, AU.grey);
    for (let i = 0; i < 3; i++) {
      const x = -17 + i * 12; prism(g, x, x + 9.5, -10, 10, 6, 33, AU.grey, AU.white); face(g, [[x + 1.6, 10.2, 9], [x + 8, 10.2, 9], [x + 8, 10.2, 30], [x + 1.6, 10.2, 30]], '#10141f');
      const v = clamp(k * 3 - i, 0, 1), top = 9.8 + 19.4 * v; if (v > 0.02) face(g, [[x + 2.4, 10.4, 9.8], [x + 7.2, 10.4, 9.8], [x + 7.2, 10.4, top], [x + 2.4, 10.4, top]], k < 0.2 ? '#ff7a2f' : '#74f29a');
    }
    line(g, [iso(-12, 0, 35), iso(0, 0, 38), iso(12, 0, 35)], '#23262f', 4); line(g, [iso(-12, 0, 35.6), iso(0, 0, 38.6), iso(12, 0, 35.6)], '#ff7a2f', 2); band(g, -20, 20, -14, 14, 1.6, 4.2, HOT);
  },
  deposito(g) {
    skirt(g, 94, 2); prism(g, -28, 22, -16, 16, 0, 23, AU.white); band(g, -28, 22, -16, 16, 8, 13, HOT); for (let x = -23; x < 22; x += 7) line(g, [iso(x, 16.2, 1), iso(x, 16.2, 22)], 'rgba(30,33,44,.32)', 1);
    for (const y of [-7, 0, 7]) line(g, [iso(22.2, y, 2), iso(22.2, y, 21)], y ? 'rgba(20,22,32,.4)' : '#14161f', 1.4); for (const y of [-2.5, 2.5]) line(g, [iso(22.4, y, 9), iso(22.4, y, 14)], '#e4e6ea', 1.6);
    prism(g, -25, 9, -13, 13, 23, 40, AU.grey); for (let x = -20; x < 8; x += 6) line(g, [iso(x, 13.2, 24), iso(x, 13.2, 39)], 'rgba(20,22,32,.35)', 1); band(g, -25, 9, -13, 13, 35, 38, HOT);
    prism(g, 11, 20, -8, 4, 23, 31, AU.gold); prism(g, 26, 38, 2, 14, 0, 11, AU.gold); band(g, 26, 38, 2, 14, 4, 6, AU.dark); prism(g, 10, 20, 21, 31, 0, 9, AU.grey); ell(g, ...iso(24, 25, 4), 5.6, 5.6, '#4b505f'); ell(g, ...iso(24, 25, 5), 4, 3.6, '#8a90a0');
  },
  oficina(g, st) {
    const t = st.t || 0, work = st.near && powered(st.s && netOf(st.s)); skirt(g, 98, 2); prism(g, -28, 28, -24, 24, 0, 5, AU.dark, AU.grey); for (let i = -20; i < 24; i += 10) line(g, [iso(-28, i, 5), iso(28, i, 5)], 'rgba(12,14,21,.3)', 1);
    // painel de ferramentas no fundo
    prism(g, -28, -23, -24, 20, 5, 36, AU.white); for (const [y, h] of [[-17, 9], [-9, 13], [-1, 8], [7, 12]]) { line(g, [iso(-22.6, y, 30), iso(-22.6, y, 30 - h)], '#4a4e5a', 2.6); ell(g, ...iso(-22.6, y, 30), 2.4, 2.6, '#ff7a2f'); }
    prism(g, -14, 18, -20, -8, 5, 17, AU.grey, AU.white); prism(g, -10, -2, -17, -11, 17, 22, HOT); { const p = iso(9, -14, 18); ell(g, p[0], p[1], 6, 3, '#4b505f'); ell(g, p[0], p[1] - 1.6, 6, 3, '#c5cad4'); }
    // braço mecânico: trabalha quando você está por perto
    const q = work ? Math.sin(t * 2.2) : 0.3, el = [4 + q * 3, 3, 34], hand = [9 + q * 7, -9, 22 + (work ? Math.abs(Math.sin(t * 4.4)) * 3 : 4)]; drum(g, 0, 8, 7, 5, 11, ['#ffa565', '#ea6a2c', '#93390f'], '#c9521a'); pole(g, [0, 8, 10], el, 5.4, '#ff9a55'); pole(g, el, hand, 4, '#c5cad4'); ell(g, ...iso(...el), 3.4, 3.4, '#23262f'); ell(g, ...iso(...hand), 2.4, 2.4, '#4b505f');
    if (work && Math.sin(t * 37) > 0.2) { const h = iso(hand[0], hand[1], hand[2] - 3); for (let i = 0; i < 4; i++) line(g, [h, [h[0] + Math.cos(t * 50 + i * 1.7) * 6, h[1] + Math.sin(t * 43 + i * 2.1) * 5]], '#ffe6a8', 1); }
    prism(g, 14, 26, 8, 21, 5, 21, HOT); for (const z of [10, 15]) line(g, [iso(14, 21.2, z), iso(26, 21.2, z)], '#4a1c08', 1.2); pole(g, [-20, 20, 5], [-20, 20, 40], 3); { const p = iso(-20, 20, 42); rrect(g, p[0] - 5, p[1] - 3, 14, 5, 2, '#3a3e4a'); rrect(g, p[0] - 3, p[1] + 1, 10, 2.6, 1, '#fff0c4'); }
  },
});
