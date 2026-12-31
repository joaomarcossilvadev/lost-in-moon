'use strict';
// Tutorial guiado, dicas na hora certa e guia de consulta.
// S.tut = passo atual do tutorial; TUT.length = terminou ou pulou (as dicas continuam); -1 = jogo sem tutorial nem dicas.
// S.tips = dicas já mostradas; S.made = suprimentos já fabricados.

const nearNode = (type) => { const p = G.S.p; let b = null, bd = 1e9; for (const n of [...G.W.nodes, ...G.S.extra]) if (n.type === type && isUp(n)) { const d = dist(n.x, n.y, p.x, p.y); if (d < bd) { bd = d; b = n; } } return b; };
// o tutorial pede exatamente o que o primeiro conserto custa na dificuldade escolhida
const tutNeed = (k) => SYSTEMS[0].cost[k] || 0;
const tutGot = (k) => owned(k) + (G.S.sys.vida ? 0 : fedOf(SYSTEMS[0], k)); // conta o que já foi colocado na nave
const tutHas = (k) => tutGot(k) >= tutNeed(k);
const tutMiss = () => Object.keys(SYSTEMS[0].cost).find((k) => !tutHas(k));
// ok = quando o passo está cumprido; at = lugar para onde a seta aponta; bar = material que a barra do cartão conta.
// Cada passo pede uma coisa só. O que não faz falta no primeiro conserto (saltar, guardar, fabricar) virou dica, na hora em que serve.
const TUT = [
  { id: 'andar', n: 'Siga a seta laranja', d: 'Ande com <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> até os destroços.', ok: (S) => { if (S.sys.vida || owned('sucata')) return true; const n = nearNode('sucata'); return S.stats.dist > 1 && (!n || dist(n.x, n.y, S.p.x, S.p.y) < n.r + 0.95); }, at: () => nearNode('sucata') },
  { id: 'sucata', n: 'Recolha sucata', d: () => `Segure <kbd>E</kbd>${rightTip()} perto dos destroços. Depois vá aos próximos.`, bar: 'sucata', ok: (S) => S.sys.vida || tutHas('sucata'), at: () => nearNode('sucata') },
  { id: 'ferro', n: 'Quebre rochas para achar ferro', d: 'Segure <kbd>E</kbd> perto de uma rocha cinza. A maioria tem ferro dentro.', bar: 'ferro', ok: (S) => S.sys.vida || tutHas('ferro'), at: () => nearNode('pedra') },
  { id: 'filtro', n: 'Busque a peça que caiu', d: 'É o filtro de CO₂. No radar, as peças da nave são os sinais laranja.', bar: 'filtro', ok: (S) => S.sys.vida || tutHas('filtro'), at: () => nearNode('filtro') },
  { id: 'voltar', n: 'Leve tudo para a nave', d: 'Perto dela, o seu oxigênio enche.', ok: (S) => S.sys.vida || inShip(), at: () => SHIP_AT },
  { id: 'consertar', n: 'Conserte o suporte de vida', d: () => { const k = tutMiss(); return k ? `Falta ${ITEMS[k].n.toLowerCase()}: ${tutGot(k)} de ${tutNeed(k)}. Siga a seta.` : 'Aperte <kbd>E</kbd> na nave e depois o botão Consertar.'; }, ok: (S) => S.sys.vida, at: () => { const k = tutMiss(); return k ? nearNode(k === 'ferro' ? 'pedra' : k) : SHIP_AT; } },
  { id: 'fim', n: 'É assim que se joga', d: 'Faltam cinco consertos. O quadro acima mostra o que juntar para o próximo. Se esquecer algo, abra o Guia na pausa.', ok: () => G.tutT > 14 },
];

// dicas de uma vez só, no momento em que servem. Só uma por vez; a de ar tem prioridade e aponta a nave. now = aparece até no meio do tutorial
const TIPS = [
  { id: 'ar', now: 1, n: 'O ar está acabando', d: () => (G.S.inv.cilindro ? 'Volte para a nave ou aperte <kbd>1</kbd> para usar um cilindro.' : 'Volte para a nave agora. A seta mostra o caminho.'), when: (p) => p.o2 < 45 && !inShip() && !inCave(), at: () => SHIP_AT, until: (p) => p.o2 > 60 },
  { id: 'reserva', now: 1, n: 'O ar da nave está acabando', d: 'Era só uma reserva de emergência. Conserte o suporte de vida para ter ar sem limite.', when: (p, S) => !S.sys.vida && S.reserve < 130 && inShip() },
  { id: 'central', n: 'Monte uma base', d: 'Junte ferro e sucata para a Central da base, em Fabricar. Ela libera as estruturas e a oficina.', when: (p, S) => S.sys.vida && !hasCentral() && !inCave() },
  { id: 'chave', n: 'Conserte os estragos', d: () => (G.S.up.chave ? 'Um meteoro acertou a nave ou uma construção. Chegue perto e segure <kbd>R</kbd>.' : 'Um meteoro acertou a nave ou uma construção. Faça a chave inglesa em Fabricar e, perto do estrago, segure <kbd>R</kbd>.'), when: () => !inCave() && hurtOnes().length > 0 },
  { id: 'gelo', n: 'Onde há gelo', d: () => `Cilindros de ar levam gelo. ${rareTip('gelo')}`, when: (p, S) => S.sys.vida && !owned('gelo') && !S.regs.geada && !inCave() },
  { id: 'pecas', n: 'Conserte aos poucos', d: 'Na nave, você pode colocar as peças que já tem em um sistema e trazer o resto depois.', when: (p, S) => S.sys.vida && !allFixed() && inShip() && SYSTEMS.some((s) => canFeed(s) && !canPay(leftOf(s))) },
  { id: 'oficina', n: 'Construa uma oficina', d: 'Perto da Central, abra Fabricar. Na oficina saem as brocas, a pistola a laser, as melhorias do traje e o carro lunar.', when: () => hasCentral() && !hasShop() },
  { id: 'laser', n: 'Faça uma arma', d: 'Aliens saem do chão na superfície, de dia e de noite. Na oficina, faça a pistola a laser.', when: (p, S) => hasShop() && !S.up.laser },
  { id: 'broca', n: 'Troque a broca', d: 'A broca de aço só quebra rocha e gelo. Na oficina, faça a Broca de ferro para minerar o silício das cavernas.', when: () => hasShop() && bitLv() < 2 },
  { id: 'fabricar', n: 'Leve ar de reserva', d: 'Você já pode fazer um cilindro de O₂: aperte <kbd>C</kbd>. Longe da nave, use com <kbd>1</kbd>.', when: (p, S) => S.sys.vida && !S.made.cilindro && !inCave() && canPay(RECIPES[0].cost) },
  { id: 'salto', n: 'Salte os obstáculos', d: 'Aperte <kbd>Espaço</kbd>. A gravidade é fraca, então dá para passar por cima de pedras e buracos.', when: (p, S) => S.sys.vida && !S.riding && !inCave() && !inShip() && dist(p.x, p.y, MID, MID) > 9 },
  { id: 'energia', n: 'A energia está baixa', d: 'Sem energia, o frio fere você. Recarregue perto da nave de dia, ou use uma bateria com <kbd>2</kbd>.', when: (p) => p.en < 35 },
  { id: 'fome', n: 'Hora de comer', d: 'Aperte <kbd>3</kbd> para comer uma ração. Caixas pelo mapa trazem mais, e a estufa produz com o tempo.', when: (p) => p.food < 45 },
  { id: 'saude', n: 'Você está ferido', d: 'A saúde volta aos poucos com ar, energia e comida. Um kit médico, com <kbd>4</kbd>, cura na hora.', when: (p) => p.hp < 60 },
  { id: 'mochila', n: 'Mochila quase cheia', d: () => (hasCentral() ? 'Coloque peças na nave ou guarde num depósito da base. Na oficina, a mochila reforçada leva bem mais.' : 'Coloque peças nos consertos da nave. Com a Central da base, você pode construir um depósito.'), when: () => room() <= 3 },
  { id: 'noite', n: 'A noite vem aí', d: 'O frio gasta mais energia, e há coisas que só saem no escuro. Fique perto da luz da nave. Com o casco consertado ou um abrigo, dá para dormir até amanhecer.', when: () => !inCave() && G.S.time % CYCLE > 128 },
];
const TIP_LEN = 11, TIP_GAP = 14; // segundos que uma dica fica, e o descanso até a próxima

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
  if (c) { c.t += dt; if (c.q.until ? c.q.until(p) || inShip() : c.t > TIP_LEN) G.tip = null; else if (c.q.id !== 'ar' && !S.tips.ar && TIPS[0].when(p, S)) G.tip = null; else return; G.tipT = TIP_GAP; }
  G.tipT = Math.max(0, (G.tipT || 0) - dt);
  if (G.cut || G.event) return; const q = TIPS.find((k) => !S.tips[k.id] && (k.now || (!tutOn() && !G.tipT)) && k.when(p, S)); if (q) { S.tips[q.id] = 1; G.tip = { q, t: 0 }; }
}
function skipTut() { const S = G.S; if (tutOn()) { S.tut = TUT.length; Log.get().tut = 1; Log.save(); } G.tip = null; }

const say = (v) => (typeof v === 'function' ? v() : v);
const tutBar = (k) => { const n = tutNeed(k), h = Math.min(tutGot(k), n); return `<div class="count"><img src="${ART.icon[k]}" alt=""><i><i style="width:${h / n * 100}%"></i></i><b>${h} de ${n}</b></div>`; };
function tutCard() {
  if (G.S.tut < 0 || G.cut && G.cut.launch) return ''; if (G.tip) return `<div class="card tip"><b>${G.tip.q.n}</b><p>${say(G.tip.q.d)}</p></div>`;
  const s = tutStep(); return s ? `<div class="card" data-k="${s.id}"><small>${s.id === 'fim' ? 'Tutorial completo' : `Tutorial, passo ${G.S.tut + 1} de ${TUT.length - 1}`}</small><b>${s.n}</b><p>${say(s.d)}</p>${s.bar ? tutBar(s.bar) : ''}${s.id === 'fim' ? '' : '<button data-act="skiptut">Pular tutorial</button>'}</div>` : '';
}
// destaque do botão ou da parte da tela que o passo pede
// Nos primeiros passos a tela mostra só o que o passo usa: 2 = cartão e oxigênio; 1 = mais o radar; 0 = tudo.
// Se algo ficar baixo antes da hora, tudo aparece e não some mais.
function tutHud() {
  const s = tutStep(), k = s && !G.tip ? s.id : '', p = G.S.p; if (document.body.dataset.tut !== k) document.body.dataset.tut = k;
  if (p.o2 < 45 || p.en < 50 || p.food < 50 || p.hp < 75 || G.event) G.hudAll = G.S;
  const e = String(!s || s.id === 'fim' || G.hudAll === G.S ? 0 : G.S.tut < 3 ? 2 : 1); if (document.body.dataset.early !== e) document.body.dataset.early = e;
  const hide = !!s && s.id !== 'fim'; if ($('goal').hidden !== hide) $('goal').hidden = hide; // uma ordem de cada vez
}

// seta sobre o destino; se ele está fora da tela, a seta gira em volta do jogador e mostra a distância
function tutArrow(ctx, px, py, ox, oy, Z, at, w, h) {
  const src = ign() ? IGN_AIM : G.tip ? G.tip.q : tutStep(); if (!src || !src.at || inCave() || G.cut || G.place) return;
  const now = G.t; if (!G.tutAim || G.tutAim.src !== src || now - G.tutAim.t > 0.25) G.tutAim = { src, t: now, o: src.at() }; const o = G.tutAim.o; if (!o) return;
  const d = dist(o.x, o.y, G.S.p.x, G.S.p.y), ship = o === SHIP_AT; if (ship && inShip()) return; const q = at(o), x = q[0] * Z + ox, y = (q[1] - (ship ? 150 : 44)) * Z + oy, bob = Math.sin(now * 4.5) * 5, [L, T, RT, BT] = Touch.on ? [215, 56, 130, 90] : [320, 90, 210, 225];
  const tip = (x0, y0, a) => { ctx.save(); ctx.translate(x0, y0); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath(); ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,7,11,.85)'; ctx.stroke(); ctx.fillStyle = '#ff7a2f'; ctx.fill(); ctx.restore(); };
  if (x > L && x < w - RT && y > T && y < h - BT) { if (d > 1.7 || ship) tip(x, y + bob - 12, Math.PI / 2); return; }
  const a = Math.atan2(q[1] * Z + oy - py, q[0] * Z + ox - px), R = Math.min(w, h) * 0.27 + bob * 0.6, cx = px, cy = py - 24, ax = cx + Math.cos(a) * R, ay = cy + Math.sin(a) * R * 0.86; tip(ax, ay, a);
  const s = `${Math.round(d * 3)} m`; ctx.font = '600 15px Bahnschrift, "DIN Alternate", "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,7,11,.85)'; const tx = ax - Math.cos(a) * 38, ty = ay - Math.sin(a) * 30; ctx.strokeText(s, tx, ty); ctx.fillStyle = '#f4f1ea'; ctx.fillText(s, tx, ty);
}

// ---------- guia de consulta ----------
const GUIDE = [
  ['cilindro', 'Ar e energia', 'O ar acaba em cerca de dois minutos longe da nave. A energia segura o frio, que piora à noite e no gelo. Zerar qualquer um dos dois fere você.'],
  ['sucata', 'Materiais', 'Sucata fica por perto. O ferro vem das rochas comuns: quebre com a furadeira. O silício, verde, só existe nas cavernas, junto com o titânio e o hélio. O gelo fica no Planalto Gelado.'],
  ['filtro', 'Nave', 'Conserte os seis sistemas e depois abasteça a nave para decolar. Três pedem peças que caíram longe: siga os sinais laranja no radar. Coloque as peças aos poucos: o que já está na nave fica lá.'],
  ['kit', 'Alertas', 'Meteoros caem pelo mapa todo, nos círculos vermelhos, e podem acertar a nave e as construções. Na tempestade solar, entre na nave ou num abrigo. No terremoto, saia de cima das linhas vermelhas.'],
  ['chave', 'Chave inglesa', 'Conserta o que os meteoros danificam. Fabrique em qualquer lugar, chegue perto do estrago e segure R. Gasta 1 ou 2 sucatas. Com o estrago no máximo, a construção para de funcionar. A nave danificada recarrega mais devagar e não decola. Um abrigo inteiro protege o que está em volta dele.'],
  ['mochila', 'Traje', 'Pancadas e o tempo causam defeitos. Segure R para consertar com 1 sucata, ou de graça na nave, no abrigo ou na oficina.'],
  ['abrigo', 'Construções', 'Painel solar e gerador recarregam o traje. A estufa cultiva plantas. O abrigo protege de tudo e permite dormir. Limpe a poeira dos painéis.'],
  ['central', 'Base', 'Suprimentos e a primeira Central saem em qualquer lugar. Estruturas só aparecem em Fabricar perto da base, e dá para levá-las até o lugar. Brocas, pistola, melhorias e o carro, só ao lado da oficina. Tudo leva um tempo: itens e melhorias entram em uma fila de até cinco, e as construções sobem no lugar escolhido.'],
  ['broca', 'Brocas', 'A de aço quebra rocha e gelo. A de ferro, silício. A de silício, titânio, gelo azul e vidro lunar. A de titânio, cristal de hélio e obsidiana. A de hélio é a mais rápida. A broca do carro usa o mesmo nível.'],
  ['p_limao', 'Plantio', 'Cápsulas amarelas no radar guardam sementes. Na estufa, cada planta rende algo diferente e devolve a semente na colheita. Regar gasta gelo.'],
  ['rover', 'Carro lunar', 'Aponte para onde quer ir: ele gira, desvia de pedras grandes e contorna obstáculos. Solte para frear. Recarrega perto da nave ou de painéis solares, ou com uma bateria: chegue perto e aperte R. Depressa, salta fendas.'],
  ['r_bau', 'Missão Aurora', 'O losango azul no radar leva a cinco locais antigos. Cada um tem um diário, materiais e projetos para o carro.'],
  ['cristal', 'Cavernas', 'São os sinais rosa no radar. Só lá existem silício, titânio e cristal de hélio, e os dois últimos são raros. O ar acaba mais rápido e tremores derrubam pedras.'],
  ['fogo', 'Criaturas', 'Nas cavernas, o rastejador é cego e segue o barulho, sobretudo o da furadeira. Fique parado, saia da frente do bote ou acenda um sinalizador. O enxame de luz é manso e mostra os cristais.'],
  ['bando', 'Aliens', 'Saem do chão em bandos. O corredor morde de perto. O cuspidor atira ácido de longe. O cascudo investe em linha reta: desvie e atire enquanto ele está tonto. A luz da nave e da base os barra, e saltar escapa dos golpes.'],
  ['laser', 'Pistola a laser', 'Feita na oficina. Segure o botão esquerdo do mouse para mirar e atirar, ou F para a mira escolher o alvo. Ela esquenta: atire em rajadas curtas. Também derrota espreitadores e rastejadores, e derruba drones.'],
  ['espreita', 'Espreitadores', 'Saem do chão à noite e chegam pelas costas. A lanterna os segura: vire-se e mantenha a luz neles até fugirem. Não entram na luz da nave, do abrigo ou da baliza.'],
  ['farol', 'Sinal estranho', 'Aparece à noite, a partir do segundo dia. Siga os anéis verdes no radar e toque nas pedras, uma de cada vez. Depois da quarta, uma passagem se abre: é o hexágono verde.'],
  ['modnav', 'Rádio', 'Com a energia da nave funcionando, chegam pedidos com prazo e recompensa. Aperte T para ouvir. Falhar não tem castigo.'],
  ['azul', 'Regiões', 'Longe da nave há um planalto gelado, um campo de fumarolas e um mar de poeira. Cada um tem um perigo e um material próprio. O gelo fica no planalto. A obsidiana, rara, nas fumarolas.'],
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
  return `<section class="panel small" role="dialog" aria-label="Início"><h2>O pouso falhou</h2><p>O resgate não vem. Conserte os seis sistemas da nave para voltar à Terra.</p>
    <ul class="how"><li><img src="${ART.icon.sucata}" alt=""><b>Recolha</b><span>Materiais e as três peças que caíram.</span></li><li><img src="${ART.icon.cilindro}" alt=""><b>Respire</b><span>Longe da nave, seu ar dura ${diff().air}.</span></li><li><img src="${ART.icon.filtro}" alt=""><b>Conserte</b><span>Um sistema de cada vez, na nave.</span></li></ul>
    ${seen ? a('go', 'notut', 'Começar', 1) + a('', 'close', 'Começar com o tutorial') : a('go', 'close', 'Começar com o tutorial', 1) + a('', 'notut', 'Já sei jogar')}</section>`;
}
