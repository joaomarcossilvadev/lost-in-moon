'use strict';
// Missão Aurora: cinco locais abandonados, com diários, suprimentos e projetos para o carro lunar.
// Textos, prêmios e distâncias ficam todos aqui. S.sites guarda os locais já investigados.

const SITES = [
  { id: 'acampamento', type: 's_acampamento', n: 'Acampamento Aurora', d: [17, 22], r: 1.45, plan: 'r_bau', give: { racao: 2, cilindro: 1 },
    day: 'Dia 3, Inês, geóloga', log: [
      'Terminamos o acampamento antes de anoitecer. Somos três: Helena no comando, Davi nas máquinas e eu nas rochas. A Terra perdeu nosso sinal no pouso e ninguém respondeu até agora. Davi jura que é só a antena.',
      'Ele cansou de carregar minhas pedras nas costas e desenhou um baú para o carro. Falei que cabia mais uma caixa. Ele fingiu que não ouviu.'] },
  { id: 'perfuratriz', type: 's_perfuratriz', n: 'Torre de perfuração', d: [25, 31], r: 1.35, plan: 'r_broca', give: { bateria: 1, kit: 1 },
    day: 'Dia 11, Davi, mecânico', log: [
      'A broca desceu doze metros e voltou com gelo. Helena refez a conta três vezes: separando o gelo dá para fazer combustível. Pela primeira vez alguém falou em voltar para casa sem baixar a voz.',
      'Vou montar uma broca menor na frente do carro. Assim ninguém precisa descer a cada pedra.'] },
  { id: 'caminhao', type: 's_caminhao', n: 'Caminhão atolado', d: [31, 37], r: 1.4, plan: 'r_bateria', give: { cilindro: 2, racao: 1 },
    day: 'Dia 19, Inês, geóloga', log: [
      'O caminhão morreu longe de tudo, com a bateria congelada. Voltamos a pé, quatro horas, dividindo dois cilindros entre três pessoas. Davi não disse uma palavra no caminho.',
      'Hoje cedo achei o desenho na mesa: uma bateria com o dobro do tamanho. Em cima ele escreveu "nunca mais" e sublinhou duas vezes.'] },
  { id: 'antena', type: 's_antena', n: 'Antena de longo alcance', d: [37, 43], r: 1.25, plan: 'r_cabine', give: { bateria: 2, kit: 1 },
    day: 'Dia 27, Davi, mecânico', log: [
      'A tempestade solar chegou sem aviso enquanto eu consertava a antena. Fiquei nove horas trancado na cabine do guindaste. O vidro blindado segurou tudo. Se eu tivesse ido de carro aberto, este diário acabava aqui.',
      'A antena voltou a funcionar e a Terra respondeu: não existe nave de resgate. Helena desligou o rádio, olhou para nós e perguntou quanto gelo faltava.'] },
  { id: 'plataforma', type: 's_plataforma', n: 'Plataforma de retorno', d: [43, 48], r: 1.5, give: { titanio: 4, gelo: 6, kit: 1 },
    day: 'Dia 41, Helena, comandante', log: [
      'Os tanques estão cheios. A nave só levanta o nosso peso, então fica tudo aqui: as ferramentas, as amostras da Inês e o titânio que sobrou.',
      'Se você está lendo isto, também precisa voltar para casa. O combustível sai do gelo e a conta está certa, eu conferi. Leve o que quiser. Boa viagem.'] },
];
const siteOf = (n) => SITES[n.site], siteDone = (s) => !!(G.S.sites && G.S.sites[s.id]), sitesFound = () => SITES.filter(siteDone).length;
const planFor = (id) => SITES.find((s) => s.plan === id), hasPlan = (id) => { const s = planFor(id); return !s || siteDone(s); };
// O próximo sinal só aparece depois do suporte de vida, quando dá para ir longe com segurança.
const nextSite = () => (G.S.sys.vida || sitesFound() ? SITES.find((s) => !siteDone(s)) : null);

// Entram no fim da lista de objetos, com sorteio próprio, para não mudar jogos já salvos.
function addSites(nodes, seed, holes) {
  const rng = makeRng(seed ^ 0x2f6b), base = rng() * TAU;
  SITES.forEach((s, i) => nodes.push({ id: nodes.length + 1, type: s.type, ...roomySpot(nodes, s.r, s.d, base + i * 2.4, rng, holes), v: 0, r: s.r, decor: 1, tall: true, site: i }));
}
// Lugar com folga em volta, perto do ângulo pedido e entre as distâncias d[0] e d[1] da nave.
function roomySpot(nodes, r, [d0, d1], ang, rng, holes) {
  let best = null, score = -1e9; d0 = farD(d0); d1 = farD(d1);
  for (let t = 0; t < 500; t++) {
    const a = ang + (rng() - 0.5) * (0.8 + t * 0.012), d = lerp(d0, d1, rng()), x = MID + Math.cos(a) * d, y = MID + Math.sin(a) * d;
    // folga até o objeto mais próximo, medida de borda a borda; crateras grandes ficam de fora
    const gap = Math.min(...nodes.map((n) => dist(x, y, n.x, n.y) - n.r - r), ...holes.map((c) => dist(x, y, c.x, c.y) - c.r - r));
    if (gap > score) { score = gap; best = { x, y }; } if (gap > 1) break;
  }
  return best;
}

function visitSite(n) {
  const S = G.S, s = siteOf(n), first = !siteDone(s); G.log = { i: n.site, first };
  if (first) {
    S.sites[s.id] = 1; for (const k in s.give) S.inv[k] = (S.inv[k] || 0) + s.give[k]; // prêmio entra mesmo com a mochila cheia
    SFX.play('site'); flash(n.x, n.y, 170, 0.8, '#8fd0ff'); dustUp(n.x, n.y, 12, { spd: 1.4 });
  } else SFX.play('get');
  UI.open('site');
}

// ---------- melhorias do carro ----------
const roverUp = (id) => !!(G.S.rover && G.S.rover.up && G.S.rover.up[id]);
const roverMax = () => (roverUp('r_bateria') ? CFG.rover.bigBat : 100);
const roverPct = () => Math.ceil(G.S.rover.bat / roverMax() * 100);
const inCabin = () => !!G.S.riding && roverUp('r_cabine');
const roverHome = () => { const r = G.S.rover, w = r && workshop(); return !!r && (dist(r.x, r.y, MID, MID) < CFG.rover.home || (!!w && dist(r.x, r.y, w.x, w.y) < CFG.rover.home)); }; // perto da nave ou da oficina
const trunkLoad = () => (roverUp('r_bau') ? RAW.reduce((n, k) => n + (G.S.rover.bag[k] || 0), 0) : 0);
const trunkFree = () => (roverUp('r_bau') ? CFG.rover.trunk - trunkLoad() : 0);
// O baú conta como mochila quando você está no carro, ao lado dele, ou na nave com ele por perto.
const trunkNear = () => roverUp('r_bau') && (!!G.S.riding || dist(G.S.p.x, G.S.p.y, G.S.rover.x, G.S.rover.y) < 3.2 || (inShip() && roverHome()));
const room = () => Math.max(0, cap() - load()) + (G.S.riding ? Math.max(0, trunkFree()) : 0);

function fillTrunk() {
  const S = G.S; let n = 0;
  for (const k of RAW) { const q = Math.min(S.inv[k] || 0, trunkFree()); if (q > 0) { S.inv[k] -= q; S.rover.bag[k] = (S.rover.bag[k] || 0) + q; n += q; } }
  if (n) floatTxt(`${n} no baú`, '#ffb98a');
}
// Broca do carro: mira a jazida mais próxima, de preferência a da frente, com o carro parado. Ao perfurar, o carro vira para ela.
function roverTarget() {
  const S = G.S, p = S.p, r = S.rover; if (!roverUp('r_broca') || (r.v || 0) > 0.8 || p.z > 0) return null;
  const [wx, wy] = facing(); let best = null, bs = 1e9;
  for (const n of [...G.W.nodes, ...S.extra]) {
    if (!ITEMS[n.type] || !ITEMS[n.type].raw || !isUp(n)) continue; const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), k = (dx * wx + dy * wy) / (d || 1);
    if (d - n.r > CFG.rover.reach || k < -0.5) continue; const s = d - k + (tooHard(n.type) ? 1.5 : 0); if (s < bs) { bs = s; best = n; }
  }
  return best && { kind: 'node', o: best };
}
