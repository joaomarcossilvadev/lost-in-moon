'use strict';
// Plantio: cápsulas de sementes espalhadas pelo mapa e plantas da estufa.
// Cada estufa guarda { crop, grow, food }. Sem crop, ela cultiva batatas, que rendem ração sem parar.

const CROPS = {
  batata: { n: 'Batata', secs: 95, give: { racao: 1 }, d: 'Rende ração sem parar e não precisa de semente.' },
  alga:   { n: 'Alga-do-ar', secs: 260, give: { cilindro: 3 }, air: 3, spots: [[9, 16], [25, 34]], d: 'Enquanto está plantada, manda mais ar para a base.' },
  limao:  { n: 'Limão-pilha', secs: 260, give: { bateria: 3 }, spots: [[13, 20], [28, 37]], d: 'O suco ácido dos frutos carrega baterias.' },
  babosa: { n: 'Babosa', secs: 330, give: { kit: 2 }, spots: [[20, 27], [35, 43]], d: 'O gel das folhas trata cortes e queimaduras.' },
  lume:   { n: 'Flor-da-lua', secs: 480, give: { cristal: 2 }, spots: [[34, 41], [42, 48]], d: 'As raízes juntam hélio do solo. Brilha quando está pronta.' },
};
const SEEDS = Object.keys(CROPS).filter((k) => CROPS[k].spots), FARM = { water: 2, max: 3 }; // gelo por plantio; rações que cabem na estufa
NODES.semente = { verb: 'Abrir cápsula de sementes', secs: 1.1, r: 0.4, hand: 1, n: 'Cápsula de sementes', col: '#ffe14d' };

// ---------- mundo ----------
// entram no fim da lista: os jogos já salvos ganham as cápsulas sem mudar o resto
function addSeeds(nodes, seed, holes) {
  const rng = makeRng(seed ^ 0x6e2d), base = rng() * TAU; let i = 0;
  for (const k of [0, 1]) for (const id of SEEDS) nodes.push({ id: nodes.length + 1, type: 'semente', ...roomySpot(nodes, 0.6, CROPS[id].spots[k], base + i * 2.4, rng, holes), v: i++, r: NODES.semente.r, crop: id });
}
function takeSeed(id, S = G.S) { S.seeds[id] = (S.seeds[id] || 0) + 1; }
function openSeed(n) {
  const S = G.S, c = CROPS[n.crop], first = !Object.keys(S.seeds).length; takeSeed(n.crop); floatTxt(`+1 semente: ${c.n}`, NODES.semente.col);
  UI.toast(first ? `Semente de ${c.n}, da missão Aurora. ${S.structs.some((s) => s.id === 'estufa') ? 'Plante na estufa.' : 'Construa uma estufa para plantar.'}` : `Semente de ${c.n}. Plante em uma estufa.`, ART.icon['p_' + n.crop]);
}
// confere e completa o que veio do jogo salvo
const seedsOk = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => SEEDS.includes(k) && Number.isInteger(o[k]) && o[k] >= 0);
const farmOk = (s) => s.crop === undefined || SEEDS.includes(s.crop) && Number.isFinite(s.grow);
function loadFarm(S) {
  if (!seedsOk(S.seeds)) S.seeds = {}; for (const s of S.structs) if (s.id === 'estufa' && !farmOk(s)) { delete s.crop; s.grow = 0; }
  // cápsula que caiu embaixo de uma construção antiga: a semente vai direto para o jogador
  let n = 0; for (const o of G.SW.nodes) if (o.type === 'semente' && !S.taken[o.id] && S.structs.some((s) => dist(s.x, s.y, o.x, o.y) < STRUCTS[s.id].r + o.r)) { S.taken[o.id] = FOREVER; takeSeed(o.crop, S); n++; } return n;
}

// ---------- crescimento ----------
const cropOf = (s) => (CROPS[s.crop] ? s.crop : 'batata');
const farmReady = (s) => (s.crop ? s.grow >= CROPS[s.crop].secs : s.food > 0);
const farmRate = (s) => 1 + (powered(netOf(s)) ? BASE.farmGrow : 0);
const farmAir = (s) => BASE.farmAir * (CROPS[cropOf(s)].air || 1);
function growFarm(s, q) {
  const c = CROPS[cropOf(s)]; if (!s.crop) { s.grow = (s.grow || 0) + q; if (s.grow > c.secs) { s.grow = 0; s.food = Math.min(FARM.max, (s.food || 0) + 1); } return; }
  if (s.grow >= c.secs) return; s.grow = Math.min(c.secs, s.grow + q); if (s.grow >= c.secs) { SFX.play('get'); UI.toast(`Colheita pronta na estufa: ${c.n}.`, ART.icon['p_' + s.crop]); }
}
// dormir pula a noite, mas as plantas crescem do mesmo jeito
function farmNight(secs) { for (const s of G.S.structs) if (s.id === 'estufa' && intact(s)) { if (s.crop) growFarm(s, secs * farmRate(s)); else s.food = Math.min(FARM.max, (s.food || 0) + 1); } }

// ---------- ações ----------
function farmLabel(s) {
  const c = CROPS[cropOf(s)]; if (farmReady(s)) return s.crop ? `Colher: ${c.n}` : `Colher ração (${s.food})`;
  return `Cuidar da estufa (${c.n}, ${Math.floor(clamp((s.grow || 0) / c.secs, 0, 1) * 100)}%)`;
}
function useFarm(s) {
  if (!farmReady(s)) { G.farm = s; UI.open('farm'); return; }
  if (!s.crop) { give('racao', s.food); s.food = 0; SFX.play('get'); return; }
  const id = s.crop, c = CROPS[id], S = G.S; for (const k in c.give) if (ITEMS[k].raw && room() < c.give[k]) { SFX.play('no'); UI.toast('Mochila cheia. Guarde materiais antes de colher.'); return; }
  for (const k in c.give) give(k, c.give[k]); takeSeed(id); S.stats['c_' + id] = (S.stats['c_' + id] || 0) + 1; delete s.crop; s.grow = 0; s.food = 0; SFX.play('get');
  burst(s.x, s.y, 14, { cols: ['#8fe06a', '#4a9c45', ITEMS[Object.keys(c.give)[0]].col], h: 0.8, spd: 1.4, up: 1.6, r: 2.2, life: 1.2 }); UI.toast('Colheita feita, com uma semente de volta. A estufa voltou às batatas.');
}
const canPlant = (id) => !!G.farm && !G.farm.crop && G.S.seeds[id] > 0 && have('gelo') >= FARM.water;
function plant(id) {
  if (!canPlant(id)) { SFX.play('no'); return; } const s = G.farm; G.S.seeds[id]--; pay({ gelo: FARM.water }); s.crop = id; s.grow = 0; s.food = 0; SFX.play('use');
}
function uproot() { const s = G.farm; if (!s || !s.crop) return; takeSeed(s.crop); delete s.crop; s.grow = 0; SFX.play('rung'); }

// ---------- painel ----------
const farmTime = (q) => { const s = Math.max(1, Math.ceil(q)); return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`; };
function farmPanel() {
  const S = G.S, s = G.farm, id = cropOf(s), c = CROPS[id], rate = farmRate(s), k = clamp((s.grow || 0) / c.secs, 0, 1), ice = have('gelo') >= FARM.water;
  const gain = (q) => Object.entries(q.give).map(([i, n]) => `<span class="chip"><img src="${ART.icon[i]}" alt="">${ITEMS[i].n} <b>${n}</b></span>`).join('');
  const rows = Object.entries(CROPS).map(([i, q]) => {
    if (q.spots && !(i in S.seeds) && i !== id) return '<li class="lock"><i>?</i><div><h3>Semente não encontrada</h3><p>Procure cápsulas da missão Aurora. No radar e no mapa, são os pontos amarelos.</p></div></li>';
    const n = S.seeds[i] || 0, note = i === id ? '<em>Plantada aqui</em>' : !q.spots ? '' : `<button data-act="plant" data-id="${i}" ${canPlant(i) ? '' : 'disabled'}>Plantar</button>`;
    return `<li><img src="${ART.icon['p_' + i]}" alt=""><div><h3>${q.n}${q.spots ? ` <small>${n === 1 ? '1 semente' : n + ' sementes'}</small>` : ''}</h3><p>${q.d}</p><span class="chips">${gain(q)}<span class="time">Cresce em ${farmTime(q.secs / rate)}</span></span></div>${note}</li>`;
  }).join('');
  return `<section class="panel farm" role="dialog" aria-label="Estufa"><header><h2>Estufa</h2><button class="x" data-act="close" data-focus>Fechar</button></header>
    <div class="now"><img src="${ART.icon['p_' + id]}" alt=""><div class="meter food"><b>${c.n}</b><span>${farmReady(s) ? 'Pronta para colher' : `Pronta em ${farmTime((c.secs - (s.grow || 0)) / rate)}`}</span><div class="bar"><i style="width:${Math.round(k * 100)}%"></i></div></div>${s.crop ? '<button data-act="uproot">Arrancar e guardar a semente</button>' : ''}</div>
    <p>${rate > 1 ? 'Ligada à base, ela cresce quase duas vezes mais rápido.' : 'Ligada a uma base com energia, ela cresce quase duas vezes mais rápido.'} Dormir também adianta a colheita.</p>
    <h4>Plantar ${s.crop ? '<span class="warn">Colha ou arranque a planta atual antes.</span>' : `<span class="chips"><span class="chip ${ice ? 'ok' : ''}"><img src="${ART.icon.gelo}" alt="">Gelo para regar <b>${Math.min(have('gelo'), 99)}/${FARM.water}</b></span></span>`}</h4>
    <ul class="list">${rows}</ul></section>`;
}

// ---------- arte ----------
// planta com a raiz em (x, y); k = crescimento de 0 a 1, i = posição no canteiro
const PLANT_ART = {
  batata(g, x, y, k, ripe, t, i) {
    const h = (6 + (i % 3) * 3) * (0.4 + k * 0.95), w = Math.sin(t * 0.9 + i) * 0.6; line(g, [[x, y], [x + w, y - h]], '#2f7a3a', 1.8);
    for (const d of [-1, 1]) { ell(g, x + w + d * 3.4, y - h * 0.62, 4, 2, d < 0 ? '#8fe06a' : '#4a9c45', d * -0.5); ell(g, x + w + d * 2.8, y - h, 3.6, 1.9, d < 0 ? '#b6f08a' : '#5cb250', d * -0.6); } if (ripe) ell(g, x + w + 1.4, y - h * 0.55, 2, 2, i % 2 ? '#ff6b4a' : '#ffb03a');
  },
  alga(g, x, y, k, ripe, t, i) {
    for (const [d, m, col] of [[-2.6, 0.75, '#1f7f86'], [2.4, 0.85, '#35b3a6'], [0, 1, '#6fe0c8']]) { const h = (7 + (i % 3) * 2 + 10 * k) * m, w = Math.sin(t * 1.3 + i + d) * 1.6; g.beginPath(); g.moveTo(x + d * 0.4, y); g.bezierCurveTo(x + d - 3, y - h * 0.35, x + d + 3 + w, y - h * 0.65, x + d + w, y - h); g.strokeStyle = col; g.lineWidth = 2.5; g.stroke(); if (ripe) { ell(g, x + d + w, y - h - 1, 2.3, 2.3, '#7fd4e8'); ell(g, x + d + w - 0.7, y - h - 1.7, 0.8, 0.8, '#ffffff'); } }
  },
  limao(g, x, y, k, ripe, t, i) {
    const h = 6 + 9 * k, r = 2.6 + 4.6 * k, w = Math.sin(t * 0.8 + i) * 0.4; line(g, [[x, y], [x + w, y - h]], '#7a5232', 2); ell(g, x + w + r * 0.45, y - h + 0.6, r, r * 0.8, '#2f6e34'); ell(g, x + w - r * 0.4, y - h - 0.6, r, r * 0.8, '#4a9c45'); ell(g, x + w - r * 0.5, y - h - r * 0.45, r * 0.62, r * 0.42, '#86d264');
    if (ripe) for (const [a, b] of [[-0.8, 0.25], [0.15, -0.5], [0.9, 0.35]]) { ell(g, x + w + a * r, y - h + b * r, 2.3, 1.9, '#f7d42f'); ell(g, x + w + a * r - 0.6, y - h + b * r - 0.6, 0.8, 0.6, '#fff7bd'); }
  },
  babosa(g, x, y, k, ripe, t, i) {
    const h = 6 + 8 * k; for (const [a, m, col] of [[-1.05, 0.72, '#3c8a62'], [1.05, 0.72, '#2f6e55'], [-0.55, 0.92, '#6cc48c'], [0.55, 0.92, '#4fa377'], [0, 1, '#9be3b0']]) { const u = Math.sin(a) * h * m, v = -Math.cos(a) * h * m, n = 1.7; poly(g, [[x - n * Math.cos(a), y - n * Math.sin(a)], [x + u, y + v], [x + n * Math.cos(a), y + n * Math.sin(a)]], col); }
    if (ripe) { line(g, [[x, y - h * 0.7], [x + 0.6, y - h - 6]], '#5cb250', 1.3); for (let q = 0; q < 3; q++) ell(g, x + 0.6 + (q % 2 ? 1 : -1) * 0.9, y - h - 2.5 - q * 2, 1.7, 1.2, q % 2 ? '#ff7a2f' : '#ffb03a'); }
  },
  lume(g, x, y, k, ripe, t, i) {
    const h = 6 + (i % 3) * 2 + 9 * k, w = Math.sin(t * 0.7 + i) * 0.8, X = x + w, Y = y - h; line(g, [[x, y], [X, Y]], '#4d6fa8', 1.6); ell(g, x - 2.6, y - h * 0.35, 3, 1.4, '#6f93c9', 0.5); ell(g, x + 2.6, y - h * 0.45, 3, 1.4, '#3f5c93', -0.5);
    if (k < 0.55) { ell(g, X, Y, 1.6, 2.1, '#b9a6ff'); return; } const r = ripe ? 3.1 : 1.6 + k; for (let q = 0; q < 5; q++) { const a = q / 5 * TAU - Math.PI / 2; ell(g, X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.8, r * 0.82, r * 0.6, q % 2 ? '#e9dcff' : '#ffffff', a); } ell(g, X, Y, r * 0.55, r * 0.5, ripe ? '#ff7ac0' : '#b9a6ff');
  },
};
const BED = [[-13, -6], [0, -8], [13, -6], [-24, -2], [24, -2], [-18, 4], [18, 4], [-6, 6], [7, 6]], BED_BIG = [[-17, -4], [0, -7], [17, -4], [-9, 5], [10, 5]];
function drawBed(g, s, t) { // canteiro da estufa; árvores e babosas são maiores e ficam mais espaçadas
  const id = cropOf(s), c = CROPS[id], ripe = s.crop ? farmReady(s) : false, k = clamp((s.grow ?? 60) / c.secs, 0, 1), food = s.food ?? 2;
  (id === 'limao' || id === 'babosa' ? BED_BIG : BED).forEach(([x, y], i) => { if (s.crop) PLANT_ART[id](g, x, y, k, ripe, t, i); else PLANT_ART.batata(g, x, y, food > 0 ? 1 : k, i < food * 3, t, i); });
}
const farmGlow = (s) => (s.crop === 'lume' && farmReady(s) ? ['#cdb8ff', 0.55] : s.crop === 'alga' ? ['#58d8d0', 0.45] : ['#e070d8', 0.5]);
NODE_ART.semente = (g) => {
  skirt(g, 32, 0); for (const [x, y] of [[-10, 2], [10, 2], [0, 6]]) line(g, [[x * 0.6, -6], [x, y]], '#4b505f', 2.6); ell(g, 0, -3, 12, 5, '#23262f');
  rrect(g, -10.5, -27, 21, 25, 8, hgrad(g, -10.5, 10.5, '#ffffff', '#c5cad4', '#5f6472')); rrect(g, -6.5, -22, 13, 13, 4, '#17302a'); rrect(g, -5.3, -20.8, 10.6, 10.6, 3, '#2f6b52');
  line(g, [[0, -11], [0, -16]], '#8fe06a', 1.5); ell(g, -2.3, -16.6, 2.6, 1.4, '#b6f08a', 0.5); ell(g, 2.3, -17, 2.6, 1.4, '#6cc45a', -0.5); line(g, [[-4, -19.6], [-1.4, -19.6]], 'rgba(255,255,255,.7)', 1.2); rrect(g, -10.5, -7, 21, 3.4, 1, '#ff7a2f'); ell(g, 0, -28, 2.6, 2.2, '#ffe14d');
};
ART.initFarm = function () {
  for (const id in PLANT_ART) { const c = makeCanvas(96, 96), g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.translate(48, 78); g.scale(3, 3); ell(g, 0, 1.5, 12, 4, '#3a2d26'); ell(g, 0, 0.6, 10.5, 3, '#6b4f39'); PLANT_ART[id](g, 0, 0, 1, true, 0, id === 'babosa' ? 0 : 1); this.icon['p_' + id] = c.toDataURL(); }
};
