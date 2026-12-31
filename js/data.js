'use strict';
// Todos os números de balanceamento e textos de conteúdo ficam aqui.

const CFG = {
  walkSpeed: 3.5,
  // carro lunar: velocidades em tiles/s, consumo em bateria/s (a bateria vai de 0 a 100)
  // turn = giro em rad/s [parado, no máximo]; coast = freada ao soltar, brake = ao inverter; grav = queda, mais forte que a de quem está a pé
  rover: { speed: 7.2, limp: 2.2, accel: 9, coast: 11, brake: 18, turn: [8.5, 5], grip: 14, airGrip: 3.5, grav: 7, r: 0.5, drain: 1.1, lights: 0.15,
    bigBat: 220, trunk: 40, drill: 2.4, drillBat: 1.6, reach: 1.9, cabinO2: 0.4, home: 8, turbo: 1.35 },
  dayLen: 150, nightLen: 70,        // segundos
  o2Drain: 0.9, enDrain: 0.38, foodDrain: 0.16,
  nightCold: 0.55, iceCold: 0.35, regionCold: 0.45, drillEnergy: 1.0, hopEnergy: 0.7,
  baseCap: 24, bigCap: 44,          // capacidade da mochila (só materiais)
  shipRange: 3.4,
  shipReserve: 350,                 // O₂ de emergência antes de consertar o suporte de vida
  respawn: 660,
  firstEvent: 100, eventGap: [75, 125],
};
const CYCLE = CFG.dayLen + CFG.nightLen;

// Dificuldade: multiplicadores sobre CFG. drain = consumo do traje, dmg = todo dano, gap = tempo entre alertas e tremores,
// respawn = tempo para um minério voltar, give = bônus por jazida (negativo = chance de vir um a menos), ship = quantidade que a nave pede. inv, reserve e first só valem no início.
const DIFFS = {
  facil:   { n: 'Fácil', d: 'Ar, energia e comida duram mais. Alertas são raros, cada jazida rende mais e a nave pede menos materiais.', air: 'pouco menos de três minutos',
    ship: 0.75, drain: 0.65, dmg: 0.6, gap: 1.6, respawn: 0.6, give: 1, first: 170, reserve: 600, inv: { cilindro: 2, bateria: 2, racao: 3, kit: 1 } },
  normal:  { n: 'Normal', d: 'A nave pede materiais das três regiões e das cavernas, e os alertas pioram a cada conserto.', air: 'pouco mais de um minuto e meio',
    ship: 1, drain: 1.1, dmg: 1.15, gap: 1, respawn: 1, give: 0, first: CFG.firstEvent, reserve: CFG.shipReserve, inv: { cilindro: 1, bateria: 1, racao: 2 } },
  dificil: { n: 'Difícil', d: 'Tudo acaba mais rápido, os alertas são frequentes, cada jazida pode render menos e a nave pede mais materiais.', air: 'pouco mais de um minuto',
    ship: 1.3, drain: 1.4, dmg: 1.5, gap: 0.6, respawn: 1.5, give: -0.4, first: 80, reserve: 220, inv: { cilindro: 1, racao: 1 } },
};

const ITEMS = {
  sucata:   { n: 'Sucata',   raw: 1, col: '#b9bec9' },
  ferro:    { n: 'Ferro',    raw: 1, col: '#e07a45' },
  silicio:  { n: 'Silício',  raw: 1, col: '#56d6a8' },
  titanio:  { n: 'Titânio',  raw: 1, col: '#a596ff' }, // só existe nas cavernas
  gelo:     { n: 'Gelo',     raw: 1, col: '#a9e4ff', reg: 'geada' }, // reg = só existe nessa região (js/regions.js)
  cristal:  { n: 'Cristal de hélio', raw: 1, col: '#ff7ac0' }, // só existe nas cavernas
  azul:      { n: 'Gelo azul', raw: 1, col: '#5f8dff', reg: 'geada' },
  obsidiana: { n: 'Obsidiana', raw: 1, col: '#f0646e', reg: 'fumo' },
  vidro:     { n: 'Vidro lunar', raw: 1, col: '#ffc75a', reg: 'poeira' },
  cilindro: { n: 'Cilindro de O₂', col: '#7fd4e8' },
  bateria:  { n: 'Bateria',  col: '#f2c14e' },
  racao:    { n: 'Ração',    col: '#9ccf6a' },
  kit:      { n: 'Kit médico', col: '#ff6b4a' },
  fogo:     { n: 'Sinalizador', col: '#ff8a6a' }, // luz e calor contra as criaturas das cavernas (js/creatures.js)
  filtro:   { n: 'Filtro de CO₂', part: 1, col: '#ff9a4d' },
  modnav:   { n: 'Módulo de navegação', part: 1, col: '#ff9a4d' },
  bico:     { n: 'Bico do motor', part: 1, col: '#ff9a4d' },
};
const RAW = Object.keys(ITEMS).filter((k) => ITEMS[k].raw);
const DEEP = ['silicio', 'titanio', 'cristal']; // só nas cavernas
const RARE = RAW.filter((k) => DEEP.includes(k) || (ITEMS[k].reg && k !== 'gelo')); // só aparecem nas listas depois de encontrados
const QUICK = ['cilindro', 'bateria', 'racao', 'kit', 'fogo'];

// Raridade dos minérios. Cada faixa é [distância mínima, máxima da nave, jazidas].
// Hoje elas só reservam o lugar: na superfície, titânio, silício e ferro viram rocha comum (settleOres, em world.js).
// Assim o gelo, a sucata e o resto ficam onde estavam nos jogos já salvos.
const ORE_BANDS = {
  titanio: [[21, 32, 5], [32, 42, 6], [42, 52, 7]],              // 18: o mais raro, só longe da nave
  silicio: [[11, 20, 6], [20, 32, 8], [32, 42, 8], [42, 52, 8]], // 30: intermediário
};
const METEOR = { each: 10, ore: ['ferro', 'sucata'], give: [2, 3] }; // um meteorito a cada 10 meteoros, com um material sorteado
const ROCK = { iron: 0.7, give: [1, 3] };                // chance de haver ferro numa rocha comum

// secs = tempo de coleta (quanto mais raro, mais demorado), give = [mín, máx]
// hand = pega com a mão, sem furadeira; pitch = tom da furadeira (minério duro soa mais grave)
const NODES = {
  sucata:  { verb: 'Recolher sucata', secs: 0.8, give: [2, 3], r: 0.45, hand: 1 },
  ferro:   { verb: 'Minerar ferro',   secs: 1.5, give: [2, 3], r: 0.55, pitch: 1 }, // não aparece mais no mapa: o ferro vem das rochas
  meteorito: { verb: 'Quebrar meteorito', secs: 1.8, r: 0.5, pitch: 0.88, n: 'Meteorito', col: '#ffb060' },
  silicio: { verb: 'Minerar silício', secs: 2.1, give: [2, 3], r: 0.5, pitch: 0.95 },
  titanio: { verb: 'Minerar titânio', secs: 3.3, give: [2, 3], r: 0.55, pitch: 0.84 },
  gelo:    { verb: 'Extrair gelo',    secs: 1.1, give: [2, 3], r: 0.5, pitch: 1.12 },
  cristal: { verb: 'Extrair cristal', secs: 2.7, give: [1, 2], r: 0.5, pitch: 0.9 },
  pedra:   { verb: 'Quebrar rocha',   secs: 1.6, r: 0.42, pitch: 0.92 },
  caixa:   { verb: 'Abrir caixa',     secs: 0.9, r: 0.45, hand: 1, n: 'Caixa', col: '#fff' },
  filtro:  { verb: 'Recuperar filtro de CO₂', secs: 1.2, r: 0.4, part: 1, hand: 1 },
  modnav:  { verb: 'Recuperar módulo de navegação', secs: 1.6, r: 0.5, part: 1, hand: 1 },
  bico:    { verb: 'Recuperar bico do motor', secs: 2.0, r: 0.6, part: 1, hand: 1 },
};

// Brocas da furadeira, em ordem de nível. Cada uma sai na oficina e pede a anterior. speed = quantas vezes mais rápida que a de aço.
const BITS = [
  { id: '', n: 'Broca de aço', speed: 1, col: ['#f1f2f4', '#7c8292'] },
  { id: 'broca1', n: 'Broca de ferro', speed: 1.2, col: ['#ffd9b8', '#b0572a'] },
  { id: 'broca2', n: 'Broca de silício', speed: 1.5, col: ['#c9f7e4', '#2f9c78'] },
  { id: 'broca', n: 'Broca de titânio', speed: 2, col: ['#efeaff', '#7f6be0'] },
  { id: 'broca4', n: 'Broca de hélio', speed: 2.8, col: ['#ffe3f1', '#e0488f'] },
];
// nível mínimo da broca para quebrar cada minério; o que não está aqui sai com a de aço
const HARD = { silicio: 2, titanio: 3, azul: 3, vidro: 3, cristal: 4, obsidiana: 4 };
const hardOf = (k) => HARD[k] || 1;

// A ordem é a sugerida pela missão, mas o jogador pode consertar em qualquer ordem.
// cost = no Normal (js/game.js ajusta pela dificuldade); old = partidas começadas antes da versão 17, que mantêm o custo antigo.
const SYSTEMS = [
  { id: 'vida', n: 'Suporte de vida', cost: { filtro: 1, sucata: 6, ferro: 4 }, old: { filtro: 1, sucata: 4, ferro: 2 },
    fx: 'A nave passa a encher seu tanque de O₂ sem limite.' },
  { id: 'energia', n: 'Energia', cost: { silicio: 10, sucata: 8, ferro: 8 }, old: { silicio: 6, sucata: 5, ferro: 4 },
    fx: 'Recarrega o traje na nave, de dia e de noite.' },
  { id: 'casco', n: 'Casco', cost: { ferro: 24, titanio: 6, obsidiana: 3 }, old: { ferro: 16, titanio: 5 },
    fx: 'Protege de meteoros e radiação. Permite dormir e curar.' },
  { id: 'nav', n: 'Navegação', cost: { modnav: 1, silicio: 16, sucata: 10, vidro: 5 }, old: { modnav: 1, silicio: 9, sucata: 6 },
    fx: 'O radar mostra recursos a longa distância.' },
  { id: 'motor', n: 'Motor', cost: { bico: 1, titanio: 8, ferro: 18, cristal: 5 }, old: { bico: 1, titanio: 7, ferro: 10 },
    fx: 'Necessário para decolar.' },
  { id: 'comb', n: 'Combustível', cost: { gelo: 32, azul: 5 }, old: { gelo: 20 }, needs: 'energia',
    fx: 'Separa o gelo em hidrogênio e oxigênio líquidos.' },
];

// Onde se fabrica (placeOf, em base.js): item e a primeira Central em qualquer lugar; struct e mod perto da base; up, car e o carro lunar na oficina
const RECIPES = [
  { id: 'cilindro', kind: 'item', n: 'Cilindro de O₂', cost: { gelo: 2, ferro: 1 }, d: '+60 de oxigênio' },
  { id: 'bateria', kind: 'item', n: 'Bateria', cost: { ferro: 2, sucata: 1 }, d: '+60 de energia' },
  { id: 'kit', kind: 'item', n: 'Kit médico', cost: { gelo: 1, sucata: 2 }, d: '+50 de saúde' },
  { id: 'fogo', kind: 'item', qty: 2, n: 'Sinalizador', cost: { ferro: 1, sucata: 2 }, d: 'Rende 2. O calor espanta criaturas' },

  { id: 'rover', kind: 'struct', n: 'Carro lunar', cost: { ferro: 10, sucata: 6, silicio: 4 }, d: 'Anda mais que o dobro da velocidade' },
  { id: 'solar', kind: 'struct', n: 'Painel solar', cost: { ferro: 3, sucata: 3 }, d: 'Recarrega o traje por perto, de dia' },
  { id: 'gerador', kind: 'struct', n: 'Gerador de O₂', cost: { ferro: 3, silicio: 2, sucata: 2 }, d: 'Cada gelo vira 80 de oxigênio' },
  { id: 'estufa', kind: 'struct', n: 'Estufa', cost: { silicio: 3, ferro: 3, gelo: 2 }, d: 'Cultiva comida, ar, energia e remédio' },
  { id: 'abrigo', kind: 'struct', n: 'Abrigo', cost: { ferro: 8, titanio: 3, sucata: 2 }, d: 'Protege, aquece e permite dormir' },
  { id: 'baliza', kind: 'struct', n: 'Baliza', cost: { ferro: 1, sucata: 1 }, d: 'Ilumina à noite e aparece no radar' },

  { id: 'laser', kind: 'up', n: 'Pistola a laser', cost: { ferro: 6, sucata: 5 }, d: 'Derrota aliens. Segure F para atirar' },
  { id: 'broca1', kind: 'up', n: 'Broca de ferro', cost: { ferro: 6, sucata: 2 }, d: 'Nível 2: quebra silício' },
  { id: 'broca2', kind: 'up', n: 'Broca de silício', cost: { silicio: 6, ferro: 4 }, d: 'Nível 3: quebra titânio, gelo azul e vidro lunar' },
  { id: 'broca', kind: 'up', n: 'Broca de titânio', cost: { titanio: 3, ferro: 4 }, d: 'Nível 4: quebra cristal de hélio e obsidiana' },
  { id: 'broca4', kind: 'up', n: 'Broca de hélio', cost: { cristal: 3, obsidiana: 1, titanio: 2 }, d: 'Nível 5: a mais rápida de todas' },
  { id: 'mochila', kind: 'up', n: 'Mochila reforçada', cost: { sucata: 6, ferro: 4 }, d: 'Carrega 44 materiais' },
  { id: 'tanque', kind: 'up', n: 'Tanque duplo', cost: { titanio: 3, ferro: 4 }, d: 'Oxigênio máximo 160' },
  { id: 'ions', kind: 'up', n: 'Bateria de íons', cost: { silicio: 4, titanio: 3 }, d: 'Energia máxima 160' },
  { id: 'botas', kind: 'up', n: 'Botas propulsoras', cost: { titanio: 3, silicio: 3 }, d: 'Anda mais rápido e salta mais longe' },
  { id: 'reciclador', kind: 'up', n: 'Reciclador de ar', cost: { cristal: 4, titanio: 2 }, d: 'Gasta um terço a menos de oxigênio' },
  { id: 'farol', kind: 'up', n: 'Lanterna potente', cost: { cristal: 3, silicio: 3 }, d: 'Ilumina bem mais longe' },
  { id: 'forro', kind: 'up', n: 'Forro térmico', cost: { azul: 5, sucata: 4 }, d: 'O frio gasta só um quarto da energia' },
  { id: 'placas', kind: 'up', n: 'Placas de obsidiana', cost: { obsidiana: 3, ferro: 6 }, d: 'Pancadas e jatos quentes ferem 40% menos' },
  { id: 'malha', kind: 'up', n: 'Malha antiestática', cost: { vidro: 5, silicio: 3 }, d: 'Barra choques e curtos e não afunda na poeira' },

  // Melhorias do carro: cada projeto está num local da missão Aurora (js/sites.js)
  { id: 'r_bau', kind: 'car', n: 'Baú de carga', cost: { sucata: 6, ferro: 6 }, d: 'O carro leva mais 40 materiais' },
  { id: 'r_broca', kind: 'car', n: 'Broca frontal', cost: { titanio: 3, ferro: 5 }, d: 'Minera sem descer: segure Espaço' },
  { id: 'r_bateria', kind: 'car', n: 'Bateria dupla', cost: { silicio: 6, sucata: 3 }, d: 'Mais que o dobro de autonomia' },
  { id: 'r_cabine', kind: 'car', n: 'Cabine blindada', cost: { titanio: 3, silicio: 5, sucata: 3 }, d: 'Barra radiação e frio, poupa O₂' },
  { id: 'r_motor', kind: 'car', n: 'Motor de hélio', cost: { cristal: 4, titanio: 2 }, d: 'O carro corre 35% mais rápido' },
];

const STRUCTS = {
  solar:   { n: 'Painel solar', r: 0.5 },
  gerador: { n: 'Gerador de O₂', r: 0.5 },
  estufa:  { n: 'Estufa', r: 0.75 },
  abrigo:  { n: 'Abrigo', r: 1.25 },
  baliza:  { n: 'Baliza', r: 0.25 },
  rover:   { n: 'Carro lunar', r: 0.8 },
};

// Avisos de recurso acabando: valor em que começa cada nível (1 a 3) e segundos entre um toque e outro.
const ALARMS = {
  o2:   { at: [25, 12, 5], gap: [6, 3.5, 2.2] },
  en:   { at: [20, 10, 4], gap: [8, 4.5, 2.6] },
  food: { at: [20, 10, 3], gap: [16, 9, 4] },
};

// Defeitos do traje. o2/en multiplicam o consumo, walk a velocidade; lock impede de saltar
const FAULTS = {
  ar:    { n: 'Vazamento de ar', d: 'O oxigênio acaba mais rápido.', o2: 1.8 },
  curto: { n: 'Curto na bateria', d: 'A energia acaba mais rápido.', en: 2.2 },
  junta: { n: 'Junta travada', d: 'Você anda devagar e não salta.', walk: 0.65, lock: 1 },
};

const DEATHS = {
  o2: 'O oxigênio acabou.',
  frio: 'A bateria do traje zerou e o frio venceu.',
  fome: 'Você ficou tempo demais sem comer.',
  meteoro: 'Um meteoro acertou você.',
  garra: 'Um rastejador pegou você no escuro.',
  bote: 'Um espreitador saltou sobre você na noite.',
  bando: 'Um bando de aliens derrubou você.',
  acido: 'O ácido de um cuspidor corroeu o seu traje.',
  chifre: 'Um cascudo atropelou você.',
  drone: 'A descarga de um drone parou o seu traje.',
  fenda: 'O chão se abriu embaixo de você.',
  vapor: 'Um jato quente acertou você.',
  choque: 'Um redemoinho elétrico parou o seu traje.',
  pedra: 'Uma pedra caiu em você durante o tremor.',
  radiacao: 'A tempestade solar pegou você sem abrigo.',
};
