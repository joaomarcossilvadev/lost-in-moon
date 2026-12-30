'use strict';
// Tutorial guiado, dicas na hora certa e guia de consulta.
// S.tut = passo atual do tutorial; TUT.length = terminou ou pulou (as dicas continuam); -1 = jogo sem tutorial nem dicas.
// S.tips = dicas já mostradas; S.made = suprimentos já fabricados.

const nearNode = (type) => { const p = G.S.p; let b = null, bd = 1e9; for (const n of [...G.W.nodes, ...G.S.extra]) if (n.type === type && isUp(n)) { const d = dist(n.x, n.y, p.x, p.y); if (d < bd) { bd = d; b = n; } } return b; };
const count = (id, n) => `${Math.min(owned(id), n)} de ${n}`;
// ok = quando o passo está cumprido; at = lugar para onde a seta aponta; hud = parte da tela que fica em destaque
const TUT = [
  { id: 'andar', n: 'Dê alguns passos', d: 'Ande com <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>.', ok: (S) => S.stats.dist > 3 },
  { id: 'salto', n: 'Salte', d: 'Aperte <kbd>Espaço</kbd>. A gravidade é fraca, então dá para passar por cima de pedras e buracos.', ok: (S) => S.p.z > 0.05 || S.sys.vida },
  { id: 'sucata', n: 'Recolha sucata', d: () => `Siga a seta até os destroços e segure <kbd>E</kbd>. Você tem ${count('sucata', 4)}.`, ok: (S) => S.sys.vida || owned('sucata') >= 4, at: () => nearNode('sucata') },
  { id: 'ferro', n: 'Minere ferro', d: () => `O ferro fica nas pedras alaranjadas. Segure <kbd>E</kbd> perto de uma. Você tem ${count('ferro', 2)}.`, ok: (S) => S.sys.vida || owned('ferro') >= 2, at: () => nearNode('ferro') },
  { id: 'filtro', n: 'Busque o filtro de CO₂', d: 'Ele caiu numa cratera e é o sinal laranja mais perto no radar, no canto direito.', ok: (S) => S.sys.vida || owned('filtro') > 0, at: () => nearNode('filtro'), hud: 'radar' },
  { id: 'voltar', n: 'Volte para a nave', d: 'Perto dela, seu traje enche de ar.', ok: (S) => S.sys.vida || inShip(), at: () => SHIP_AT },
  { id: 'consertar', n: 'Conserte o suporte de vida', d: 'Aperte <kbd>E</kbd> na nave e escolha Consertar. Com ele, a nave enche seu tanque sem limite.', ok: (S) => S.sys.vida, at: () => SHIP_AT },
  { id: 'guardar', n: 'Guarde os materiais', d: () => `A mochila leva só ${cap()}. No painel da nave, use Guardar tudo. O que fica lá também vale para fabricar.`, ok: () => load() === 0, at: () => SHIP_AT },
  { id: 'fabricar', n: 'Fabrique um cilindro de O₂', d: () => (canPay(RECIPES[0].cost) ? 'Você já tem tudo. Aperte <kbd>C</kbd> e fabrique o cilindro.' : `Ele pede 2 gelos e 1 ferro. O gelo é azul. Você tem ${count('gelo', 2)} e ${count('ferro', 1)}. O que está na nave só vale perto dela.`), ok: (S) => S.made && S.made.cilindro, at: () => (canPay(RECIPES[0].cost) ? null : owned('gelo') < 2 ? nearNode('gelo') : owned('ferro') < 1 ? nearNode('ferro') : SHIP_AT) },
  { id: 'fim', n: 'Agora é com você', d: 'Use o cilindro com <kbd>1</kbd> quando o ar baixar longe da nave. O próximo conserto aparece sempre no quadro acima, e o Guia fica na pausa.', ok: () => G.tutT > 14 },
];

// dicas de uma vez só, no momento em que servem. Só uma por vez; a de ar tem prioridade e aponta a nave. now = aparece até no meio do tutorial
const TIPS = [
  { id: 'ar', now: 1, n: 'O ar está acabando', d: () => (G.S.inv.cilindro ? 'Volte para a nave ou aperte <kbd>1</kbd> para usar um cilindro.' : 'Volte para a nave agora. A seta mostra o caminho.'), when: (p) => p.o2 < 45 && !inShip() && !inCave(), at: () => SHIP_AT, until: (p) => p.o2 > 60 },
  { id: 'reserva', now: 1, n: 'O ar da nave está acabando', d: 'Era só uma reserva de emergência. Conserte o suporte de vida para ter ar sem limite.', when: (p, S) => !S.sys.vida && S.reserve < 130 && inShip() },
  { id: 'energia', n: 'A energia está baixa', d: 'Sem energia, o frio fere você. Recarregue perto da nave de dia, ou use uma bateria com <kbd>2</kbd>.', when: (p) => p.en < 35 },
  { id: 'fome', n: 'Hora de comer', d: 'Aperte <kbd>3</kbd> para comer uma ração. Caixas pelo mapa trazem mais, e a estufa produz com o tempo.', when: (p) => p.food < 45 },
  { id: 'saude', n: 'Você está ferido', d: 'A saúde volta aos poucos com ar, energia e comida. Um kit médico, com <kbd>4</kbd>, cura na hora.', when: (p) => p.hp < 60 },
  { id: 'mochila', n: 'Mochila quase cheia', d: 'Guarde os materiais na nave. A mochila reforçada, em Fabricar, leva bem mais.', when: () => room() <= 3 },
  { id: 'noite', n: 'A noite vem aí', d: 'O frio gasta mais energia, e fica difícil enxergar. Fique perto da nave. Com o casco consertado ou um abrigo, dá para dormir até amanhecer.', when: () => !inCave() && G.S.time % CYCLE > 128 },
  { id: 'base', n: 'Suas construções podem se ligar', d: 'Uma Central da base, em Fabricar, une as que estão por perto e divide energia e ar entre elas.', when: (p, S) => S.structs.filter((s) => canLink(s.id)).length >= 2 && !S.structs.some((s) => s.id === 'central') },
];
const TIP_LEN = 11;
const tutOn = () => G.S.tut >= 0 && G.S.tut < TUT.length;
const tutStep = () => (tutOn() ? TUT[G.S.tut] : null);

function stepTut(dt) {
  const S = G.S, p = S.p; if (S.tut < 0) return; G.tutT = (G.tutT || 0) + dt;
  if (tutOn()) {
    if (S.time < 300 && !G.event) S.evt.next = Math.max(S.evt.next, S.time + 25); // nenhum alerta atrapalha os primeiros passos
    let moved = 0; while (tutOn() && TUT[S.tut].ok(S)) { S.tut++; moved = 1; G.tutT = 0; }
    if (moved) { SFX.play('use'); if (!tutOn()) { Log.get().tut = 1; Log.save(); } }
  }
  if (G.panel) return; const c = G.tip;
  if (c) { c.t += dt; if (c.q.until ? c.q.until(p) || inShip() : c.t > TIP_LEN) G.tip = null; else if (c.q.id !== 'ar' && !S.tips.ar && TIPS[0].when(p, S)) G.tip = null; else return; }
  if (G.cut || G.event) return; const q = TIPS.find((k) => !S.tips[k.id] && (k.now || !tutOn()) && k.when(p, S)); if (q) { S.tips[q.id] = 1; G.tip = { q, t: 0 }; }
}
function skipTut() { const S = G.S; if (tutOn()) { S.tut = TUT.length; Log.get().tut = 1; Log.save(); } G.tip = null; }

const say = (v) => (typeof v === 'function' ? v() : v);
function tutCard() {
  if (G.S.tut < 0 || G.cut && G.cut.launch) return ''; if (G.tip) return `<div class="card tip"><b>${G.tip.q.n}</b><p>${say(G.tip.q.d)}</p></div>`;
  const s = tutStep(); return s ? `<div class="card" data-k="${s.id}"><small>Tutorial, passo ${G.S.tut + 1} de ${TUT.length}</small><b>${s.n}</b><p>${say(s.d)}</p>${s.id === 'fim' ? '' : '<button data-act="skiptut">Pular tutorial</button>'}</div>` : '';
}
// destaque do botão ou da parte da tela que o passo pede
function tutHud() { const s = tutStep(), k = s && !G.tip ? s.id : ''; if (document.body.dataset.tut !== k) document.body.dataset.tut = k; }

// seta sobre o destino; se ele está fora da tela, a seta gira em volta do jogador e mostra a distância
function tutArrow(ctx, px, py, ox, oy, Z, at, w, h) {
  const src = G.tip ? G.tip.q : tutStep(); if (!src || !src.at || inCave() || G.cut || G.place) return;
  const now = G.t; if (!G.tutAim || G.tutAim.src !== src || now - G.tutAim.t > 0.25) G.tutAim = { src, t: now, o: src.at() }; const o = G.tutAim.o; if (!o) return;
  const d = dist(o.x, o.y, G.S.p.x, G.S.p.y), ship = o === SHIP_AT; if (ship && inShip()) return; const q = at(o), x = q[0] * Z + ox, y = (q[1] - (ship ? 150 : 44)) * Z + oy, bob = Math.sin(now * 4.5) * 5, [L, T, RT, BT] = Touch.on ? [215, 56, 130, 90] : [320, 90, 210, 170];
  const tip = (x0, y0, a) => { ctx.save(); ctx.translate(x0, y0); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath(); ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,7,11,.85)'; ctx.stroke(); ctx.fillStyle = '#ff7a2f'; ctx.fill(); ctx.restore(); };
  if (x > L && x < w - RT && y > T && y < h - BT) { if (d > 1.7 || ship) tip(x, y + bob - 12, Math.PI / 2); return; }
  const a = Math.atan2(q[1] * Z + oy - py, q[0] * Z + ox - px), R = Math.min(w, h) * 0.27 + bob * 0.6, cx = px, cy = py - 24, ax = cx + Math.cos(a) * R, ay = cy + Math.sin(a) * R * 0.86; tip(ax, ay, a);
  const s = `${Math.round(d * 3)} m`; ctx.font = '600 15px Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,7,11,.85)'; const tx = ax - Math.cos(a) * 38, ty = ay - Math.sin(a) * 30; ctx.strokeText(s, tx, ty); ctx.fillStyle = '#f4f1ea'; ctx.fillText(s, tx, ty);
}

// ---------- guia de consulta ----------
const GUIDE = [
  ['cilindro', 'Ar e energia', 'O ar acaba em cerca de dois minutos longe da nave. A energia segura o frio, que piora à noite e no gelo. Zerar qualquer um dos dois fere você.'],
  ['sucata', 'Materiais', 'Sucata e ferro ficam por perto. O silício, verde, aparece mais longe. O titânio, roxo, é o mais raro. As crateras azuis têm gelo.'],
  ['filtro', 'Nave', 'Conserte os seis sistemas para decolar. Três pedem peças que caíram longe: siga os sinais laranja no radar. O depósito da nave guarda sem limite.'],
  ['kit', 'Alertas', 'Meteoros caem nos círculos vermelhos. Na tempestade solar, entre na nave ou num abrigo. No terremoto, saia de cima das linhas vermelhas.'],
  ['mochila', 'Traje', 'Pancadas e o tempo causam defeitos. Segure R para consertar com 1 sucata, ou de graça na nave, no abrigo ou na oficina.'],
  ['abrigo', 'Construções', 'Painel solar e gerador recarregam o traje. A estufa cultiva plantas. O abrigo protege de tudo e permite dormir. Limpe a poeira dos painéis.'],
  ['central', 'Base', 'A Central liga as construções próximas e divide energia e ar. Nela você constrói acumulador, depósito e oficina.'],
  ['p_limao', 'Plantio', 'Cápsulas amarelas no radar guardam sementes. Na estufa, cada planta rende algo diferente e devolve a semente na colheita. Regar gasta gelo.'],
  ['rover', 'Carro lunar', 'Aponte para onde quer ir: ele gira, desvia de pedras grandes e contorna obstáculos. Solte para frear. Recarrega perto da nave ou de painéis solares. Depressa, salta fendas.'],
  ['r_bau', 'Missão Aurora', 'O losango azul no radar leva a cinco locais antigos. Cada um tem um diário, materiais e projetos para o carro.'],
  ['cristal', 'Cavernas', 'São os sinais rosa no radar. Lá está o cristal de hélio, mas o ar acaba mais rápido e tremores derrubam pedras.'],
  ['fogo', 'Criaturas', 'Nas cavernas, o rastejador é cego e segue o barulho, sobretudo o da furadeira. Fique parado, saia da frente do bote ou acenda um sinalizador. O enxame de luz é manso e mostra os cristais.'],
  ['farol', 'Sinal estranho', 'Aparece à noite, a partir do segundo dia. Siga os anéis verdes no radar e toque nas pedras, uma de cada vez. Depois da quarta, uma passagem se abre: é o hexágono verde.'],
  ['modnav', 'Rádio', 'Com a energia da nave funcionando, chegam pedidos com prazo e recompensa. Aperte T para ouvir. Falhar não tem castigo.'],
  ['azul', 'Regiões', 'Longe da nave há um planalto gelado, um campo de fumarolas e um mar de poeira. Cada um tem um perigo e um material para a melhoria que protege dele.'],
  ['mapa', 'Mapa', 'Aperte M para abrir. Ele guarda os lugares que você já viu. Ponha uma marca em qualquer ponto e siga a bandeira vermelha no radar.'],
  ['baliza', 'Drones', 'Patrulham à noite. A luz da nave, do abrigo, da baliza e da Central afasta. Chegue por trás e aperte E para desligar.'],
];
function guidePanel() {
  const back = G.mode === 'play' ? ['open', 'pause'] : ['menu', ''];
  return `<section class="panel wide manual" role="dialog" aria-label="Guia"><header><h2>Guia</h2><span>O que você precisa saber para sobreviver</span><button class="x" data-act="${back[0]}" data-id="${back[1]}" data-focus>Voltar</button></header>
    <ul class="grid">${GUIDE.map(([ic, n, d]) => `<li class="on"><img src="${ART.icon[ic]}" alt=""><div><h3>${n}</h3><p>${d}</p></div></li>`).join('')}</ul></section>`;
}
function introPanel() {
  const seen = Log.get().tut, a = (cls, act, txt, f) => `<button class="${cls}" data-act="${act}" ${f ? 'data-focus' : ''}>${txt}</button>`;
  return `<section class="panel small" role="dialog" aria-label="Início"><h2>O pouso falhou</h2><p>A nave está quebrada e o resgate não vem. Recolha materiais, ache as três peças que caíram longe e conserte os seis sistemas para voltar à Terra.</p><p>Alguns consertos pedem materiais que só existem nas cavernas e em regiões distantes. Os alertas pioram a cada dia.</p><p>Seu oxigênio acaba em ${diff().air} longe da nave. Fique de olho nele.</p>
    ${seen ? a('go', 'notut', 'Começar', 1) + a('', 'close', 'Começar com o tutorial') : a('go', 'close', 'Começar com o tutorial', 1) + a('', 'notut', 'Já sei jogar')}</section>`;
}
