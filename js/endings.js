'use strict';
// Finais e conquistas. Os dois ficam num registro à parte do jogo salvo, então valem entre partidas.

const ENDS = [
  { id: 'casa', n: 'De volta para casa', t: 'A Lua diminui na janela. Você está vivo, a nave aguentou e a Terra ainda não sabe de nada disso.', hint: 'Conserte a nave e decole.' },
  { id: 'aurora', n: 'Os diários da Aurora', t: 'Cinco diários viajam ao seu lado. Quando você pousar, alguém finalmente vai ler o que Helena, Inês e Davi fizeram na Lua.', hint: 'Decole com os cinco diários da missão Aurora.' },
  { id: 'sinal', n: 'A Terra estava ouvindo', t: 'O rádio chama antes de você sair da órbita: "Estamos vendo sua nave." O pequeno drone responde primeiro, com três batidas.', hint: 'Responda ao sinal estranho e decole.' },
  { id: 'todos', n: 'Ninguém ficou para trás', t: 'Os diários estão a bordo e os chamados guardados nas pedras chegaram à Terra. A Aurora, a Vésper e você voltam na mesma viagem.', hint: 'Decole com os cinco diários e o sinal respondido.' },
  { id: 'pedra', n: 'O chamado respondido', t: 'A pedra viaja ao seu lado, morna como uma mão. Quando a Terra enche a janela, ela bate três, cinco, oito. No fundo do mar, alguma coisa acorda e responde.', hint: 'Acorde o Construtor, conserte a nave e decole levando a pedra viva.' },
  { id: 'ficar', n: 'Uma luz na Lua', t: 'Você desliga os motores. A base tem ar, comida e energia, e o próximo chamado vai encontrar alguém acordado para responder.', hint: 'Responda ao sinal, conserte a nave e tenha uma base com energia, abrigo, estufa, gerador e dois painéis solares. A escolha aparece na nave.' },
];
// ic = ícone; ok(S) é conferida a cada segundo; end = só vale ao decolar
const FEATS = [
  { id: 'ar', n: 'Primeiro fôlego', d: 'Conserte o suporte de vida', ic: 'filtro', ok: (S) => S.sys.vida },
  { id: 'nave', n: 'Pronta para voar', d: 'Conserte os seis sistemas da nave', ic: 'bico', ok: () => allFixed() },
  { id: 'mina', n: 'Garimpo', d: 'Recolha 200 materiais', ic: 'broca', ok: (S) => S.stats.mined >= 200 },
  { id: 'longe', n: 'Andarilho', d: 'Percorra 10 km', ic: 'botas', ok: (S) => S.stats.dist * 3 >= 10000 },
  { id: 'mapa', n: 'Cartógrafo', d: 'Explore 90% do mapa', ic: 'mapa', ok: () => explored() >= 0.9 },
  { id: 'traje', n: 'Traje completo', d: 'Instale todas as melhorias do traje', ic: 'mochila', ok: (S) => RECIPES.every((r) => r.kind !== 'up' || S.up[r.id]) },
  { id: 'carro', n: 'Carro completo', d: 'Instale todas as melhorias do carro', ic: 'r_motor', ok: (S) => !!S.rover && RECIPES.every((r) => r.kind !== 'car' || S.rover.up[r.id]) },
  { id: 'salto', n: 'Voo raso', d: 'Salte uma fenda com o carro', ic: 'rover', ok: (S) => S.stats.leap },
  { id: 'fio', n: 'Por um fio', d: 'Fique com menos de 5 de oxigênio e sobreviva', ic: 'cilindro', ok: (S) => S.stats.thin },
  { id: 'alertas', n: 'Tempo ruim', d: 'Sobreviva a 12 alertas', ic: 'kit', ok: (S) => S.evt.n >= 12 },
  { id: 'aurora', n: 'Cinco diários', d: 'Encontre todos os locais da Aurora', ic: 'abrigo', ok: () => sitesFound() === SITES.length },
  { id: 'fundo', n: 'Fundo da Lua', d: 'Desça às três cavernas', ic: 'cristal', ok: (S) => [0, 1, 2].every((k) => S.caves[k]) },
  { id: 'susto', n: 'Luz no escuro', d: 'Espante 5 rastejadores com sinalizadores', ic: 'fogo', ok: (S) => S.stats.susto >= 5 },
  { id: 'olho', n: 'Olho no olho', d: 'Espante 10 espreitadores com a lanterna', ic: 'espreita', ok: (S) => S.stats.olho >= 10 },
  { id: 'laser', n: 'Linha de frente', d: 'Derrote 25 aliens com a pistola a laser', ic: 'laser', ok: (S) => S.stats.kills >= 25 },
  { id: 'sinal', n: 'Três, cinco, oito', d: 'Responda ao sinal estranho', ic: 'farol', ok: () => allMarks() },
  { id: 'construtor', n: 'Primeiro contato', d: 'Acorde o Construtor', ic: 'manto', ok: (S) => S.ruin.met },
  { id: 'radio', n: 'Câmbio, desligo', d: 'Cumpra 5 pedidos do rádio', ic: 'modnav', ok: (S) => S.radio.n >= 5 },
  { id: 'drones', n: 'Sucata voadora', d: 'Desligue 5 drones', ic: 'sucata', ok: (S) => S.stats.drones >= 5 },
  { id: 'sombra', n: 'Passos leves', d: 'Desligue um drone sem ele ver você', ic: 'baliza', ok: (S) => S.stats.quiet },
  { id: 'base', n: 'Vida própria', d: 'Ligue 10 construções à mesma base', ic: 'central', ok: () => net().roots.some((r) => r.list.length >= 10) },
  { id: 'horta', n: 'Dedo verde', d: 'Colha as quatro plantas da missão Aurora', ic: 'p_lume', ok: (S) => SEEDS.every((k) => S.stats['c_' + k]) },
  { id: 'regioes', n: 'Três mundos', d: 'Visite as três regiões da Lua', ic: 'azul', ok: (S) => REG_IDS.every((k) => S.regs[k]) },
  { id: 'cedo', n: 'Sem tempo a perder', d: 'Decole até o fim do dia 7', ic: 'bateria', end: 1, ok: () => dayNum() <= 7 },
  { id: 'vivo', n: 'Uma vida só', d: 'Decole sem ter morrido na partida', ic: 'racao', end: 1, ok: (S) => S.deaths === 0 },
  { id: 'dificil', n: 'Lua cruel', d: 'Jogue do começo ao fim no Difícil e decole', ic: 'titanio', end: 1, ok: (S) => S.easiest === 'dificil' },
];

const Log = {
  KEY: 'lost-in-moon-feitos', d: null,
  get() { if (!this.d) { try { this.d = JSON.parse(localStorage.getItem(this.KEY)); } catch { /* registro ilegível: começa vazio */ } if (!this.d || typeof this.d !== 'object') this.d = {}; this.d.f = this.d.f || {}; this.d.e = this.d.e || {}; } return this.d; },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.d)); Cloud.touch(); } catch { /* armazenamento indisponível */ } },
};
const featCount = () => FEATS.filter((f) => Log.get().f[f.id]).length, endCount = () => ENDS.filter((e) => Log.get().e[e.id]).length;

function checkFeats(end) {
  const got = FEATS.filter((f) => !Log.get().f[f.id] && (end || !f.end) && f.ok(G.S)); if (!got.length) return got;
  for (const f of got) Log.d.f[f.id] = 1; Log.save(); return got;
}
function stepFeats(dt) {
  const S = G.S, p = S.p; if (p.o2 < 5) S.stats.gasp = 1; else if (S.stats.gasp && p.o2 > 25) { S.stats.gasp = 0; S.stats.thin = 1; }
  G.featT = (G.featT ?? 1) - dt; if (G.featT > 0) return; G.featT = 1; const got = checkFeats(); if (!got.length) return; SFX.play('feat');
  if (got.length > 2) UI.toast(`${got.length} conquistas liberadas pelo seu progresso. Veja na pausa.`); else for (const f of got) UI.toast(`Conquista: ${f.n}`, ART.icon[f.ic]);
}
// uma morte fica anotada no jogo salvo, que é de onde a partida continua
function noteDeath() { const s = Save.read(); if (s && G.S && s.seed === G.S.seed) { s.deaths = (s.deaths ?? 0) + 1; Save.write(s); } }
function noteDiff(id) { const k = Object.keys(DIFFS); if (k.indexOf(id) < k.indexOf(G.S.easiest)) G.S.easiest = id; }

// ---------- finais ----------
const endingNow = () => { const a = sitesFound() === SITES.length, m = allMarks(); return a && m ? 'todos' : m ? 'sinal' : a ? 'aurora' : 'casa'; };
const canStay = () => allFixed() && allMarks() && net().roots.some((r) => powered(r) && r.count.abrigo && r.count.estufa && r.count.gerador && r.count.solar >= 2);
function finish(id) { G.ending = id; const L = Log.get(); G.newEnd = !L.e[id]; L.e[id] = 1; Log.save(); G.newFeats = checkFeats(id !== 'ficar'); UI.end(); }
function stay() {
  if (!canStay() || !inShip()) { SFX.play('no'); return; } if (G.cut) endCut(); UI.close(); save(); SFX.drill(false); SFX.play('site');
  Object.assign(G, { mode: 'end', lt: 0, event: null, meteors: [], place: null }); finish('ficar');
}
function goOn() { UI.close(); document.body.classList.add('playing'); Object.assign(G, { mode: 'play', fade: 1.2, saveT: 5 }); G.keys.clear(); }
function endPanel() {
  const S = G.S, e = ENDS.find((q) => q.id === G.ending), d = dayNum(), km = (S.stats.dist * 3 / 1000).toFixed(1).replace('.', ','), feats = G.newFeats || [];
  return `<div class="home fim"><small>Final ${endCount()} de ${ENDS.length}${G.newEnd ? '' : ' (repetido)'}</small><h1>${e.n}</h1><p>${e.t}</p>
    <p class="nums">${d} ${d > 1 ? 'dias' : 'dia'} na Lua, ${S.stats.mined} materiais recolhidos, ${S.stats.built} ${S.stats.built === 1 ? 'construção' : 'construções'} e ${km} km percorridos. Dificuldade: ${diff().n.toLowerCase()}.</p>
    ${feats.length ? `<div class="chips">${feats.map((f) => `<span class="chip ok"><img src="${ART.icon[f.ic]}" alt="">Conquista: <b>${f.n}</b></span>`).join('')}</div>` : ''}
    <nav>${G.ending === 'ficar' ? '<button class="go" data-act="goon" data-focus>Continuar jogando</button><button data-act="menu">Voltar ao menu</button>' : '<button class="go" data-act="menu" data-focus>Voltar ao menu</button><button data-act="continue">Voltar para antes de decolar</button>'}<button data-act="feats">Conquistas e finais</button></nav></div>`;
}
function featPanel() {
  const L = Log.get(), back = G.mode === 'play' ? ['open', 'pause'] : G.mode === 'end' ? ['endback', ''] : ['menu', ''];
  return `<section class="panel wide feats" role="dialog" aria-label="Conquistas e finais"><header><h2>Conquistas e finais</h2><span>${featCount()} de ${FEATS.length} conquistas, ${endCount()} de ${ENDS.length} finais</span><button class="x" data-act="${back[0]}" data-id="${back[1]}" data-focus>Voltar</button></header>
    <ul class="grid">${FEATS.map((f) => `<li class="${L.f[f.id] ? 'on' : ''}"><img src="${ART.icon[f.ic]}" alt=""><div><h3>${f.n}</h3><p>${f.d}</p></div>${L.f[f.id] ? '<em>Feita</em>' : ''}</li>`).join('')}</ul>
    <h4>Finais</h4><ul class="grid ends">${ENDS.map((e) => `<li class="${L.e[e.id] ? 'on' : ''}"><div><h3>${L.e[e.id] ? e.n : 'Final ainda não visto'}</h3><p>${e.hint}</p></div></li>`).join('')}</ul></section>`;
}

// ---------- cenas ----------
const petAt = (x) => ({ pet: 1, drone: 1, s: 'pet', x, z: 1, wx: 0.2, wy: -1, up: true });
// luzes deixadas para trás na decolagem: locais da Aurora em azul, batidas do sinal em verde
function departLights(ctx, w, h, t, k, gy, u, ex, ey, E) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (G.ending === 'aurora' || G.ending === 'todos') [0.08, 0.2, 0.42, 0.55, 0.9].forEach((x, i) => { const y = gy + h * (0.13 + (i * 0.37 % 0.12)), a = smooth(i * 0.45, i * 0.45 + 0.8, k) * (0.75 + 0.25 * Math.sin(t * 2 + i * 1.7)); FX.glow(ctx, w * x, y, 70 * u, '#6fbcff', 0.5 * a, 0.5); FX.glow(ctx, w * x, y - 6 * u, 24 * u, '#c4e6ff', a); });
  if (G.ending === 'sinal' || G.ending === 'todos') {
    const x0 = w * 0.47, y0 = gy + h * 0.16, x1 = ex - E * 0.2, y1 = ey + E * 0.12; FX.glow(ctx, x0, y0, 90 * u, LIME, 0.5, 0.5);
    for (let i = 0; i < 16; i++) { const q = ((k - beatAt(i)) / 4.4) % 1.25; if (k < beatAt(i) || q > 1) continue; const s = Math.sin(q * Math.PI), x = lerp(x0, x1, q), y = lerp(y0, y1, q) - s * h * 0.05; FX.glow(ctx, x, y, lerp(26, 9, q) * u, LIME, 0.9 * Math.min(1, s * 2.5)); ell(ctx, x, y, lerp(3.2, 1, q) * u, lerp(3.2, 1, q) * u, '#f4ffd8'); }
    const r = Math.max(0, Math.sin((k - 5) * 2.4)) * smooth(5, 6, k); FX.glow(ctx, x1, y1, 34 * u, '#ffe9b0', r); // alguém responde
  }
  ctx.restore();
}
// final "ficar": a base acesa, o astronauta olhando a Terra e chamados chegando do espaço
function stayScene(ctx, w, h, t, k, u, ex, ey, E) {
  const put = (sp, x, y, z) => { ctx.save(); ctx.translate(w * x, h * y); ctx.scale(z * u, z * u); blitShadow(ctx, sp, 0, 0, 0.7); blit(ctx, sp, 0, 0); ctx.restore(); }, P = (x, y) => [w * x, h * y];
  const tube = (a, b) => { const q = []; for (let i = 0; i <= 14; i++) { const v = i / 14; q.push([lerp(a[0], b[0], v), lerp(a[1], b[1], v) + Math.sin(v * Math.PI) * 7 * u]); } paintPipe(ctx, q); };
  put(ART.shipSprite(FULL_SHIP), 0.92, 0.79, 0.86); tube(P(0.6, 0.835), P(0.7, 0.85)); tube(P(0.7, 0.85), P(0.83, 0.9)); tube(P(0.7, 0.85), P(0.57, 0.92)); tube(P(0.83, 0.9), P(0.94, 0.92));
  put(ART.struct.solar, 0.555, 0.815, 1.05); put(ART.struct.solar, 0.61, 0.835, 1.1); put(ART.struct.central, 0.7, 0.855, 1.25); put(ART.struct.abrigo, 0.83, 0.915, 1.3); put(ART.struct.estufa, 0.57, 0.935, 1.3); put(ART.struct.gerador, 0.945, 0.93, 1.3);
  put(ART.astroSprite({ fx: 0.2, fy: -0.98, walk: 0, moving: false, t, up: G.S.up }), 0.655, 0.985, 1.5); const d = petAt(3); ctx.save(); ctx.translate(w * 0.655 - 50 * u, h * 0.985); ctx.scale(1.6 * u, 1.6 * u); droneShadow(ctx, d, 0, 0, 0.7); drawDrone(ctx, d, 0, 0); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, c, a] of [[0.7, 0.8, 90, '#ffcf7a', 0.4], [0.81, 0.89, 120, '#ff9a3a', 0.4], [0.57, 0.91, 120, '#e070d8', 0.4], [0.92, 0.6, 60, '#ffb050', 0.35]]) FX.glow(ctx, w * x, h * y, r * u, c, a * (0.9 + 0.1 * Math.sin(t * 1.3 + x * 40)));
  const top = [w * 0.7, h * 0.855 - 94 * u]; for (let j = 0; j < 4; j++) { const q = ((k * 0.16 + j * 0.27) % 1.1), sx = w * [0.44, 0.98, 0.56, 0.9][j], sy = h * [0.05, 0.12, -0.02, 0.02][j]; if (q > 1 || k < 1.5) continue; for (let i = 0; i < 3; i++) { const v = clamp(q - i * 0.03, 0, 1); FX.glow(ctx, lerp(sx, top[0], v), lerp(sy, top[1], v), 13 * u, LIME, 0.7 * Math.sin(v * Math.PI)); } }
  FX.glow(ctx, top[0], top[1], 46 * u, LIME, 0.35 + 0.25 * Math.sin(t * 3)); ctx.restore();
  const f = 1 - smooth(0, 1.6, k); if (f > 0) { ctx.fillStyle = `rgba(5,6,10,${f})`; ctx.fillRect(0, 0, w, h); }
}
