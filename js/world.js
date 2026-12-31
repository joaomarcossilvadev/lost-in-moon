'use strict';
// Geração do mapa (a partir de uma semente) e estado salvo da partida.

const FOREVER = 1e12;

function makeWorld(seed, big = BIG) {
  setSize(big);
  const rng = makeRng(seed), a0 = rng() * TAU;
  const at = (d, a) => ({ x: MID + Math.cos(a) * d, y: MID + Math.sin(a) * d });
  const iceCraters = [[17, 4.6, 0], [30, 6.2, 2.2], [42, 7.4, 4.3]].map(([d, r, a]) => ({ ...at(farD(d), a0 + a), r, ice: a === 4.3 })); // só a do Planalto Gelado tem gelo
  const parts = [['filtro', 13, 1.5, 2.2], ['modnav', 31, 3.4, 3], ['bico', 44, 5.5, 3.6]].map(([type, d, a, r]) => ({ type, ...at(farD(d), a0 + a), r }));
  const terrain = new Terrain(seed, [...iceCraters, ...parts.map((p) => ({ x: p.x, y: p.y, r: p.r }))], a0);

  const nodes = [];
  const free = (x, y, gap) => dist(x, y, MID, MID) > 4.6 && dist(x, y, MID, MID) < PLAY_R - 2 && nodes.every((n) => dist(x, y, n.x, n.y) > gap);
  const add = (type, x, y) => nodes.push({ id: nodes.length + 1, type, x, y, v: (rng() * 28) | 0, r: type === 'pedra' ? 0.42 : NODES[type].r });
  for (const p of parts) add(p.type, p.x, p.y);
  for (const [i, c] of iceCraters.entries())
    for (let k = 0, t = 0; k < 7 + i * 3 && t < 300; t++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * c.r * 0.8, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
      if (free(x, y, 1.3)) { add('gelo', x, y); k++; }
    }
  // espalha em pequenos grupos entre dois raios
  const scatter = (type, n, d0, d1, group) => {
    if (d1 > 20) { n = many(n); d1 = farD(d1); }
    for (let k = 0, t = 0; k < n && t < 4000; t++) {
      const o = at(Math.sqrt(lerp(d0 * d0, d1 * d1, rng())), rng() * TAU);
      for (let q = 0; q < group && k < n; q++) {
        const x = o.x + (rng() - 0.5) * 3.6 * (q ? 1 : 0), y = o.y + (rng() - 0.5) * 3.6 * (q ? 1 : 0);
        if (free(x, y, 1.4)) { add(type, x, y); k++; }
      }
    }
  };
  scatter('sucata', 7, 5, 12, 1); scatter('ferro', 5, 6, 13, 1); scatter('gelo', 4, 7, 14, 1); scatter('caixa', 1, 6, 10, 1);
  scatter('silicio', 5, 11, 20, 2);
  scatter('sucata', 18, 12, 50, 2); scatter('ferro', 32, 13, 50, 2); scatter('silicio', 24, 18, 50, 2);
  scatter('titanio', 28, 21, 50, 2); scatter('gelo', 8, 16, 50, 1); scatter('caixa', 9, 14, 50, 1);
  scatter('pedra', 270, 5.5, 51, 2);

  // Cenário extra: usa outro sorteio e entra no fim da lista para não mudar jogos já salvos
  const r2 = makeRng(seed ^ 0x5bd1);
  const deco = (type, x, y, r) => nodes.push({ id: nodes.length + 1, type, x, y, v: (r2() * 28) | 0, r, decor: 1, tall: r > 0.7 });
  for (const [type, d, s, r] of [['d_painel', 8.2, 1.7, 0.6], ['d_perna', 11.6, -1.5, 0.35], ['d_placa', 15, 1.3, 0.5]])
    for (let k = 0; k < 8; k++) { const q = s + k * 0.5 * Math.sign(s), x = MID + TRAIL.x * d - TRAIL.y * q, y = MID + TRAIL.y * d + TRAIL.x * q; if (free(x, y, 1.3)) { deco(type, x, y, r); break; } }
  const find = (d0, d1, gap) => { for (let t = 0; t < 400; t++) { const o = at(lerp(d0, d1, r2()), r2() * TAU); if (free(o.x, o.y, gap) && parts.every((p) => dist(o.x, o.y, p.x, p.y) > p.r + 1.5)) return o; } return null; };
  let o = find(farD(20), farD(29), 2.4); if (o) deco('d_rover', o.x, o.y, 0.85);
  o = find(farD(32), farD(44), 2.6); if (o) { deco('d_estagio', o.x, o.y, 1.2); if (free(o.x + 2.3, o.y + 0.5, 1)) deco('d_bandeira', o.x + 2.3, o.y + 0.5, 0.12); }
  for (let k = 0; k < many(22); k++) { o = find(10, farD(51), 2.1); if (o) deco('rochedo', o.x, o.y, 1); }
  spreadOres(nodes, seed); addSites(nodes, seed, [...iceCraters, ...parts]); addCaves(nodes, seed, [...iceCraters, ...parts]); addMarks(nodes, seed, [...iceCraters, ...parts]); addSeeds(nodes, seed, [...iceCraters, ...parts]);
  const vents = addRegionOres(nodes, seed, terrain); addRuin(nodes, seed, [...iceCraters, ...parts, ...vents.map((v) => ({ x: v.x, y: v.y, r: 0.8 }))]); // sempre por último, para não mudar os ids antigos
  settleOres(nodes, seed, terrain); addScenery(nodes, seed, terrain, vents); return { seed, big: BIG, terrain, nodes, iceCraters, vents };
}

// Última palavra sobre o que existe na superfície: nenhum titânio, silício ou ferro, e gelo só no Planalto Gelado. O resto vira rocha comum.
// Troca só o tipo, sem mexer em posições e ids; o gelo a mais entra no fim da lista.
function settleOres(nodes, seed, T) {
  for (const n of nodes) if (n.type === 'titanio' || (n.type === 'gelo' && regionOf(T, n.x, n.y) !== 'geada')) { n.type = 'pedra'; n.r = NODES.pedra.r; }
  const rng = makeRng(seed ^ 0x4be3), spot = regionSpot(nodes, rng, T), done = nodes.filter((n) => n.type === 'gelo');
  for (let k = 0; k < many(REG.ice); k++) { const o = spot('geada', NODES.gelo.r, 0.9, done); if (!o) break; done.push(o); nodes.push({ id: nodes.length + 1, type: 'gelo', ...o, v: (rng() * 28) | 0, r: NODES.gelo.r }); }
  for (const n of nodes) if (n.type === 'ferro' || n.type === 'silicio') { n.type = 'pedra'; n.r = NODES.pedra.r; } // só agora, para o gelo a mais cair nos mesmos lugares de antes
}

// Decide qual minério fica em cada jazida. Posições e ids não mudam, então jogos salvos continuam valendo.
// Em cada faixa, a próxima jazida escolhida é a mais distante das já escolhidas do mesmo minério.
function spreadOres(nodes, seed) {
  const rng = makeRng(seed ^ 0x71a3), ores = nodes.filter((n) => n.type === 'ferro' || n.type === 'silicio' || n.type === 'titanio');
  const left = new Set(ores), set = (n, type) => { n.type = type; n.r = NODES[type].r; left.delete(n); };
  for (const type of ['titanio', 'silicio']) {
    const done = [];
    for (const [a, b, count] of ORE_BANDS[type]) for (let k = 0, d0 = farD(a), d1 = farD(b); k < many(count); k++) {
      let best = null, score = -1;
      for (const n of left) {
        const d = dist(n.x, n.y, MID, MID); if (d < d0 || d >= d1) continue;
        const s = done.length ? Math.min(...done.map((q) => dist(n.x, n.y, q.x, q.y))) : rng(); if (s > score) { score = s; best = n; }
      }
      if (!best) break; set(best, type); done.push(best);
    }
  }
  for (const n of [...left]) set(n, 'ferro');
}

function newState(seed, diff = 'normal') {
  const D = DIFFS[diff], c = SIZES[1].map / 2; // jogo novo: mapa grande
  return {
    v: 1, ship: 3, big: 1, seed, diff, time: 4,
    p: { x: c + 2.2, y: c + 1.9, z: 0, vz: 0, fx: 0.4, fy: 0.92, hp: 100, o2: 100, en: 100, food: 85 },
    inv: { ...D.inv }, store: {}, fed: {}, sys: {}, up: {}, reserve: D.reserve,
    structs: [], jobs: [], wip: [], extra: [], taken: {}, sites: {}, cave: null, caves: {}, cracks: [], dust: 0, hull: 0, fault: null, wear: 300 * D.gap, marks: 0, off: {}, nid: 100000, deaths: 0, easiest: diff, tut: 0, tips: {}, made: {}, pins: [], radio: newRadio(), seen: null, flag: null, seeds: {}, regs: {}, ruin: { a: 0, b: 0, met: 0 },
    evt: { next: D.first, n: 0 }, stats: { mined: 0, dist: 0, built: 0 },
  };
}

// 0 = dia pleno, 1 = noite plena
function nightAt(time) { const c = time % CYCLE; return smooth(140, 156, c) * (1 - smooth(CYCLE - 12, CYCLE, c)); }
