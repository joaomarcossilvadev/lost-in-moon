'use strict';
// Simulação da partida.

const G = {
  mode: 'title', // title | play | dead | launch | end
  S: null, W: null, panel: null, place: null,
  keys: new Set(), mouse: false, target: null, prog: 0,
  t: 0, cam: { x: 0, y: 0, z: 1.4, shake: 0 },
  parts: [], floats: [], prints: [], scars: [], meteors: [], rings: [], flashes: [], tracks: [], event: null,
  anim: {}, walk: 0, moving: false, drilling: false, byHand: false, loud: 0, rustT: 0, safe: false, saveT: 0, lowT: 0, lowLv: 0, was: {}, lt: 0, fade: 0,
};

const diff = () => DIFFS[G.S.diff];
const maxO2 = () => (G.S.up.tanque ? 160 : 100);
const maxEn = () => (G.S.up.ions ? 160 : 100);
const cap = () => (G.S.up.mochila ? CFG.bigCap : CFG.baseCap);
const load = () => RAW.reduce((n, k) => n + (G.S.inv[k] || 0), 0);
const inShip = () => dist(G.S.p.x, G.S.p.y, MID, MID) < CFG.shipRange;
const nearStruct = (id, r) => G.S.structs.find((s) => s.id === id && dist(s.x, s.y, G.S.p.x, G.S.p.y) < r);
const have = (id) => (G.S.inv[id] || 0) + (trunkNear() ? G.S.rover.bag[id] || 0 : 0) + ((depot() || {})[id] || 0);
// tudo o que o jogador tem, mesmo longe: mochila, baú, depósitos das bases e sobras de partidas antigas
const owned = (id) => G.S.structs.reduce((n, s) => n + ((s.store || {})[id] || 0), (G.S.inv[id] || 0) + (roverUp('r_bau') ? G.S.rover.bag[id] || 0 : 0) + (G.S.store[id] || 0));
const canPay = (cost) => Object.keys(cost).every((k) => have(k) >= cost[k]);
// custo de cada sistema na partida atual: muda com a dificuldade; partidas antigas (sem S.ship) ficam com o custo de quando começaram
for (const s of SYSTEMS) {
  const base = s.cost, memo = {}, make = (m) => Object.fromEntries(Object.entries(base).map(([k, n]) => [k, n > 1 ? Math.round(n * m) : n]));
  Object.defineProperty(s, 'cost', { get() { const S = G.S; if (!S) return base; if (!(S.ship >= 2)) return s.old; return memo[S.diff] || (memo[S.diff] = make(diff().ship)); } });
}
// Consertos aos poucos: S.fed[sistema] guarda o que já foi colocado nele, porque a mochila não leva tudo de uma vez
const fedOf = (s, k) => (G.S.fed[s.id] || {})[k] || 0;
const leftOf = (s) => Object.fromEntries(Object.entries(s.cost).map(([k, n]) => [k, Math.max(0, n - fedOf(s, k))]));
const canFeed = (s) => { const L = leftOf(s); return !G.S.sys[s.id] && !(s.needs && !G.S.sys[s.needs]) && (canPay(L) || Object.keys(L).some((k) => L[k] > 0 && have(k) > 0)); };
// A Lua fica mais perigosa com os dias e, nas partidas novas (ship 3), também a cada conserto: vale o que estiver mais adiantado.
// Assim quem joga rápido não termina antes de o perigo chegar. Vai de 0 a 1 (até 1,25 nas novas; o Fácil sobe menos).
const heat = () => {
  const S = G.S, d = clamp((dayNum() - 1) / 7, 0, 1); if (!(S.ship >= 3)) return S.ship === 2 ? d : 0;
  return Math.max(d, SYSTEMS.filter((s) => S.sys[s.id]).length / 6) * (S.diff === 'facil' ? 0.7 : 1.25);
};
const allFixed = () => SYSTEMS.every((s) => G.S.sys[s.id]);
const dayNum = () => Math.floor(G.S.time / CYCLE) + 1;
const facing = () => { const p = G.S.p; return [(p.fx + p.fy) * Math.SQRT1_2, (p.fy - p.fx) * Math.SQRT1_2]; };
const isUp = (n) => { if (ruinHid(n)) return false; const t = G.S.taken[n.id]; return !t || t < G.S.time; };

function pay(cost) {
  for (const k in cost) {
    let need = cost[k];
    for (const o of [G.S.inv, trunkNear() ? G.S.rover.bag : null, depot()]) { if (!o) continue; const q = Math.min(need, o[k] || 0); if (q > 0) { o[k] -= q; need -= q; } }
  }
}
function floatTxt(txt, col, x, y) { G.floats.push({ txt, col, x: x ?? G.S.p.x, y: y ?? G.S.p.y, t: 0, k: G.floats.length % 4 }); }
function give(id, n) {
  if (ITEMS[id].raw) n = Math.min(n, room());
  if (n <= 0) return 0;
  const b = ITEMS[id].raw && G.S.riding ? Math.min(n, trunkFree()) : 0; if (b > 0) G.S.rover.bag[id] = (G.S.rover.bag[id] || 0) + b; // no carro, enche o baú primeiro
  G.S.inv[id] = (G.S.inv[id] || 0) + n - b; floatTxt(`+${n} ${ITEMS[id].n}`, ITEMS[id].col); return n;
}
function burst(x, y, n, o) {
  const h = G.W.terrain.h(x, y);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = Math.random() * (o.spd || 1);
    G.parts.push({ x, y, h: h + (o.h || 0), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: (0.4 + Math.random()) * (o.up || 1.2), t: 0, life: (o.life || 1.2) * (0.6 + Math.random() * 0.6), r: (o.r || 1.8) * (0.5 + Math.random()), col: o.cols[(Math.random() * o.cols.length) | 0], glow: o.glow, kind: o.kind, spin: (Math.random() - 0.5) * 14 });
  }
  if (G.parts.length > 700) G.parts.splice(0, G.parts.length - 700);
}
const SPARK = ['#fff3d0', '#ffd27a', '#ff9a4d'];
function flash(x, y, r, life, col) { G.flashes.push({ x, y, r, life, col, t: 0 }); }
const dustUp = (x, y, n, o) => burst(x, y, n, { cols: DUST, kind: 'puff', r: 3, ...o });
const DUST = ['#8d8b8a', '#b5b0a6', '#6a6a72'];

function hurt(n, cause) {
  const p = G.S.p; if (G.mode !== 'play') return;
  p.hp -= n * diff().dmg * armour(cause); if (p.hp > 0) { if (['meteoro', 'pedra', 'fenda', 'garra', 'bote', 'chifre'].includes(cause) && Math.random() < 0.4) setFault(); return; }
  G.brd = G.fuel = null; if (G.S.riding) leaveRover(true); if (G.cut) endCut();
  p.hp = 0; G.mode = 'dead'; noteDeath(); G.drilling = false; SFX.drill(false); SFX.play('hurt'); G.place = null; UI.dead(cause);
}

function save(show) {
  if (Save.write(G.S)) { G.noSave = false; if (show) UI.saved(); } else if (!G.noSave) { G.noSave = true; UI.toast('Não foi possível salvar. O armazenamento do navegador está cheio ou bloqueado.'); }
}

function startGame(state) {
  state.big = state.big ? 1 : 0; state.sites = state.sites || {}; if (state.rover) { state.rover.up = state.rover.up || {}; state.rover.bag = state.rover.bag || {}; }
  for (let i = BITS.length - 1, has = 0; i > 0; i--) { has = has || state.up[BITS[i].id]; if (has) state.up[BITS[i].id] = 1; } // partidas de antes de um nível existir ganham as brocas de baixo
  if (!DIFFS[state.diff]) state.diff = 'normal'; state.caves = state.caves || {}; state.ruin = state.ruin || { a: 0, b: 0, met: 0 }; state.cracks = state.cracks || []; if (!FAULTS[state.fault]) state.fault = null; state.wear = state.wear ?? state.time + 150; state.marks = state.marks || 0; state.off = state.off || {}; state.fed = state.fed || {}; state.store = state.store || {}; state.deaths = state.deaths ?? 1; state.easiest = state.easiest ?? state.diff; state.tut = state.tut ?? -1; state.tips = state.tips || {}; state.made = state.made || {}; state.pins = (state.pins || []).filter((k) => RECIPES.some((r) => r.id === k)); if (!radioOk(state.radio)) state.radio = newRadio(); loadWorld(state); if (!seenOk(state.seen)) state.seen = seenFrom(state); if (!flagOk(state.flag)) state.flag = null; const found = loadFarm(state); loadRegions(state); state.extra = state.extra.filter((n) => n.type !== 'ferro' && !DEEP.includes(n.type)); // minérios que terremotos e meteoros deixavam na superfície
  // jogo antigo: mortes desconhecidas
  Object.assign(G, { S: state, mode: 'play', panel: null, place: null, target: null, prog: 0, parts: [], floats: [], prints: [], scars: [], meteors: [], flares: [], life: null, night: null, pack: null, gun: null, gunT: 0, fire: false, ruin: null, stone: false, rings: [], flashes: [], tracks: [], anim: {}, event: null, quake: null, quakeIn: 20, cut: null, brd: null, fuel: null, airV: null, vel: null, pace: 0, stepF: 1, stepS: 0, auto: null, stayOut: false, idleT: 0, fix: 0, fixing: false, featT: 1.5, ending: null, tip: null, tutT: 0, tutAim: null, read: null, mapT: 0, safe: true, saveT: 0, lowT: 0, lowLv: 0, was: {}, lt: 0, fade: 1 });
  startMystery(); G.keys.clear(); G.mouse = false; document.getElementById('toasts').replaceChildren(); if (found) UI.toast('Havia sementes da missão Aurora embaixo de uma construção. Plante na estufa.');
  for (const n of G.SW.nodes) if (n.decor && !SITE_ART[n.type] && n.mark == null && state.structs.some((s) => dist(s.x, s.y, n.x, n.y) < STRUCTS[s.id].r + n.r + 0.2)) state.taken[n.id] = FOREVER;
  const p = state.p; G.cam.x = isoX(p.x, p.y); G.cam.y = isoY(p.x, p.y, G.W.terrain.h(p.x, p.y));
}

// ---------- ações ----------
function useItem(id) {
  const { inv, p } = G.S; if (G.mode !== 'play') return;
  const fail = (m) => { SFX.play('no'); UI.toast(m); };
  if (!inv[id]) return fail(`Você não tem ${ITEMS[id].n.toLowerCase()}.`);
  if (id === 'fogo') { if (G.S.riding || G.cut) return fail('Saia para acender o sinalizador.'); return lightFlare(); }
  const [stat, amt, max, msg] = { cilindro: ['o2', 60, maxO2(), 'O tanque de oxigênio já está cheio.'], bateria: ['en', 60, maxEn(), 'A energia já está cheia.'], racao: ['food', 45, 100, 'Você está sem fome.'], kit: ['hp', 50, 100, 'Sua saúde já está cheia.'] }[id];
  if (id === 'bateria' && p.en > max - 5 && canFuel()) return void pressFuel();
  if (p[stat] > max - 5) return fail(msg);
  p[stat] = Math.min(max, p[stat] + amt); inv[id]--; SFX.play('use'); floatTxt(`+${amt} ${{ o2: 'oxigênio', en: 'energia', food: 'comida', hp: 'saúde' }[stat]}`, ITEMS[id].col);
}
function craft(id) {
  const r = RECIPES.find((q) => q.id === id);
  const no = lockOf(r) || farOf(r) || bitBefore(r); if (no) { SFX.play('no'); UI.toast(no); return; } if (r.kind === 'car') return craftCar(r);
  if (!canPay(r.cost) || G.S.up[id] || (id === 'rover' && G.S.rover)) { SFX.play('no'); return; }
  const build = r.kind === 'struct' || r.kind === 'mod'; if (build && G.S.riding) { SFX.play('no'); UI.toast('Saia do carro para construir.'); return; }
  if (build) { G.place = id; UI.close(); if (['solar', 'gerador', 'estufa', 'abrigo', 'baliza'].includes(id) && !G.S.made.obra) { G.S.made.obra = 1; UI.toast('Leve até o lugar que quiser, com os materiais na mochila.'); } return; }
  pay(r.cost); SFX.play('craft');
  if (r.kind === 'item') { give(id, r.qty || 1); G.S.made[id] = 1; }
  else { G.S.up[id] = 1; unpin(id); UI.toast(id === 'laser' ? 'Pistola a laser pronta. Segure F para atirar.' : `${r.n}: instalada n${BITS.some((b) => b.id === id) ? 'a furadeira' : 'o traje'}.`); if (id === 'tanque') G.S.p.o2 += 60; if (id === 'ions') G.S.p.en += 60; }
}
// receitas fixadas: ficam na tela com os materiais que faltam
const PIN_MAX = 3;
function unpin(id) { G.S.pins = G.S.pins.filter((k) => k !== id); }
function togglePin(id) {
  const P = G.S.pins; if (P.includes(id)) { unpin(id); SFX.play('rung'); return; }
  if (P.length >= PIN_MAX) { SFX.play('no'); UI.toast(`Dá para fixar até ${PIN_MAX} receitas. Desfixe uma antes.`); return; }
  P.push(id); SFX.play('get');
}
function craftCar(r) {
  const c = G.S.rover; if (!c || c.up[r.id] || !hasPlan(r.id) || !canWork() || !roverHome() || !canPay(r.cost)) { SFX.play('no'); return; }
  pay(r.cost); c.up[r.id] = 1; unpin(r.id); if (r.id === 'r_bateria') c.bat = roverMax(); SFX.play('craft'); UI.toast(`${r.n}: instalada no carro.`.replace('Baú de carga: instalada', 'Baú de carga: instalado'));
  burst(c.x, c.y, 26, { cols: SPARK, kind: 'spark', h: 0.7, spd: 2.6, up: 2, r: 1.5, life: 0.8 });
}
function repair(id) {
  const s = SYSTEMS.find((q) => q.id === id), S = G.S;
  if (!inShip() || !canFeed(s)) { SFX.play('no'); return; } const L = leftOf(s);
  if (!canPay(L)) { // ainda falta: coloca o que tem agora
    const F = S.fed[id] = S.fed[id] || {}, q = {}; let n = 0; for (const k in L) { q[k] = Math.min(L[k], have(k)); F[k] = (F[k] || 0) + q[k]; n += q[k]; }
    pay(q); SFX.play('craft'); burst(MID + 0.8, MID + 0.8, 14, { cols: SPARK, kind: 'spark', h: 2, spd: 2.2, up: 2, r: 1.5, life: 0.8 }); UI.toast(`${s.n}: ${n > 1 ? `${n} peças colocadas` : '1 peça colocada'}. O que falta pode vir depois.`); save(true); return;
  }
  pay(L); delete S.fed[id]; S.sys[id] = 1; SFX.play('fix'); burst(MID + 0.8, MID + 0.8, 60, { cols: SPARK, kind: 'spark', h: 3, spd: 3, up: 3.2, r: 1.7, life: 1.3 }); flash(MID, MID, 260, 0.7, '#ffd9a0');
  UI.toast(needIgn() ? 'Os seis sistemas funcionam. Falta abastecer a nave.' : allFixed() ? 'A nave está pronta. Você pode decolar.' : `${s.n}: funcionando.`);
  save(true);
}
function stash() {
  const D = depot(); let n = 0; if (D && D !== G.S.store) for (const o of [G.S.inv, trunkNear() ? G.S.rover.bag : null]) if (o) for (const k of RAW) { const q = o[k] || 0; D[k] = (D[k] || 0) + q; o[k] = 0; n += q; }
  SFX.play(n ? 'get' : 'no');
}
// Transferência no depósito da base: d = 1 pega, d = -1 guarda (as sobras da nave antiga só saem). Enche a mochila primeiro e depois o baú, se o carro estiver perto.
const carried = (id) => (G.S.inv[id] || 0) + (trunkNear() ? G.S.rover.bag[id] || 0 : 0);
const takeRoom = () => Math.max(0, cap() - load()) + (trunkNear() ? Math.max(0, trunkFree()) : 0);
const canMove = (id, d) => !!depot() && RAW.includes(id) && (d > 0 ? (depot()[id] || 0) > 0 && takeRoom() > 0 : depot() !== G.S.store && carried(id) > 0);
function moveItem(id, d) {
  const S = G.S; if (!canMove(id, d)) { SFX.play('no'); return false; }
  const D = depot(), o = d > 0 ? (load() < cap() ? S.inv : S.rover.bag) : S.inv[id] > 0 ? S.inv : S.rover.bag;
  o[id] = (o[id] || 0) + d; D[id] = (D[id] || 0) - d; SFX.play('get'); return true;
}
const canSleep = () => nightAt(G.S.time) > 0.25;
function sleep() {
  const S = G.S; if (!canSleep() || G.event) { SFX.play('no'); UI.toast(G.event ? 'Não dá para dormir durante um alerta.' : 'Você só consegue dormir à noite.'); return; }
  UI.close(); if (!G.cut) startCut(refuge() || SHIP_AT, true); else if (inside()) Object.assign(G.cut, { sleep: true, slept: 0, wait: 0 });
}
function passNight() {
  const S = G.S, was = S.time; S.time = (Math.floor(S.time / CYCLE) + 1) * CYCLE + 1;
  S.p.food = Math.max(5, S.p.food - 12); S.p.hp = Math.min(100, S.p.hp + 45);
  S.p.o2 = Math.max(S.p.o2, maxO2() * 0.7); S.p.en = Math.max(S.p.en, maxEn() * 0.7);
  farmNight(S.time - was);
  S.evt.next = Math.max(S.evt.next, S.time + 45); UI.toast(`Dia ${dayNum()}`); save(true);
}
function placeSpot() {
  const p = G.S.p, [wx, wy] = facing(), st = STRUCTS[G.place], d = st.r + 0.95, x = p.x + wx * d, y = p.y + wy * d;
  const ok = !inRuin() && !baseRule(G.place, x, y) && dist(x, y, MID, MID) > 3 + st.r && crackFree(x, y, st.r + 0.6) && ventFree(x, y, st.r + 0.8) && inBounds(x, y, inCave() ? st.r * 0.8 : 1) &&
    [...G.W.nodes, ...G.S.extra].every((n) => !isUp(n) || dist(x, y, n.x, n.y) > n.r + st.r * 0.85) &&
    G.S.structs.every((s) => dist(x, y, s.x, s.y) > STRUCTS[s.id].r + st.r + 0.15) &&
    (!G.S.rover || dist(x, y, G.S.rover.x, G.S.rover.y) > st.r + 0.8);
  return { x, y, ok };
}
function confirmPlace() {
  const s = placeSpot(), r = RECIPES.find((q) => q.id === G.place);
  if (!s.ok || !canPay(r.cost)) { SFX.play('no'); UI.toast(s.ok ? 'Faltam materiais. O depósito só vale por perto.' : baseRule(G.place, s.x, s.y) || 'Não cabe aqui. Procure um espaço livre.'); return; }
  pay(r.cost); if (G.place === 'rover') { unpin('rover'); G.S.rover = { x: s.x, y: s.y, a: 0.6, bat: 100, up: {}, bag: {} }; UI.toast('Carro lunar pronto. Chegue perto e aperte E para dirigir.'); } else { const o = { id: G.place, x: s.x, y: s.y }; G.S.structs.push(o); if (G.place === 'central') UI.toast('Central ligada. Perto dela, Fabricar mostra as estruturas e a oficina.'); else if (G.place === 'oficina') UI.toast('Oficina pronta. Perto dela, faça brocas, a pistola a laser, melhorias e o carro.'); else if (netOf(o)) UI.toast(`${STRUCTS[G.place].n}: ligado à base.`.replace(/^(Estufa|Oficina): ligado/, '$1: ligada')); } G.S.stats.built++; G.place = null; SFX.play('craft'); dustUp(s.x, s.y, 26, { spd: 2, up: 1 }); G.rings.push({ x: s.x, y: s.y, r: 1, t: 0, life: 0.6 });
}
// decolar: primeiro ele embarca, depois a nave sobe
function launch(stone) {
  if (!allFixed() || !inShip()) return; if (needIgn()) return startIgn(); G.stone = !!stone && !!G.S.ruin.met;
  UI.close(); if (G.S.p.hp > 0) save(); if (!G.cut) startCut(SHIP_AT); G.cut.launch = 1; // dá para voltar a este ponto depois do final
  G.cut.sleep = false; G.cut.wait = 0; if (G.cut.ph === 'go') G.cut.dir = 1;
}
function liftoff() {
  endCut(); Object.assign(G, { mode: 'launch', lt: 0, event: null, meteors: [], place: null }); SFX.drill(false); SFX.play('launch');
}

// ---------- interação ----------
function findTarget() {
  const p = G.S.p, [wx, wy] = facing(); let best = null, bs = 1e9;
  const test = (kind, o, r, reach, last = 0) => {
    const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy); if (d - r > reach) return;
    const s = d - r - 0.45 * (dx * wx + dy * wy) / (d || 1) + last; if (s < bs) { bs = s; best = { kind, o }; }
  };
  if (ign()) { for (const v of leaks(G.ign)) test('valve', v, 0.35, 1.05); if (best) return best; } // vazamento tem prioridade sobre o que estiver ao lado
  for (const n of G.W.nodes) if (NODES[n.type] && isUp(n)) { if (n.type === 'pedra') test('node', n, n.r, 0.85, 3); else test('node', n, n.r, 0.85, tooHard(n.type) ? 1.5 : 0); } // rocha comum só quando não há mais nada por perto
  for (const n of G.S.extra) if (isUp(n)) test('node', n, n.r, 0.85);
  for (const s of G.S.structs) if (s.id !== 'baliza' && (s.id !== 'solar' || s.dust > 0.12)) test('struct', s, STRUCTS[s.id].r, 1.1);
  for (const n of G.W.nodes) if (n.site != null) test('site', n, n.r, 1); else if ((n.cave != null && isUp(n)) || n.exit) test('cave', n, n.r, 1); else if (n.rk) test('ruin', n, n.r, 1);
  for (const n of G.W.nodes) if (n.mark != null && !G.markFx && n.mark <= G.S.marks && dayNum() >= 2) test('mark', n, n.r, 1);
  if (!inCave() && !allMarks()) for (const d of G.drones) if (d.up && (droneFree(d) || d.s === 'sleep')) test('drone', d, 0.35, 0.95);
  if (G.S.rover) test('rover', G.S.rover, 0.6, 0.95);
  test('ship', { x: MID, y: MID }, 1.6, 1.4);
  return best;
}
function targetLabel(tg) {
  if (tg.kind === 'rover') return `Dirigir o carro (${roverPct()}%)`;
  if (tg.kind === 'mark') return markDone(tg.o) ? `${MARKS[tg.o.mark].n}: ouvir de novo` : signalOn() ? 'Tocar na pedra' : 'A pedra está em silêncio até a noite';
  if (tg.kind === 'drone') return tg.o.s === 'sleep' ? 'Drone fechado, recarregando ao sol' : 'Desligar o drone';
  if (tg.kind === 'ruin') return ruinLabel(tg.o);
  if (tg.kind === 'cave') return tg.o.exit ? 'Subir para a superfície' : `Descer: ${CAVES[tg.o.cave].n}`;
  if (tg.kind === 'site') return siteDone(siteOf(tg.o)) ? `${siteOf(tg.o).n}: reler o diário` : `Investigar: ${siteOf(tg.o).n}`;
  if (tg.kind === 'ship' && needShelter()) return 'Entrar na nave e se proteger';
  if (tg.kind === 'valve') return 'Segure para fechar a válvula';
  if (tg.kind === 'ship') return needIgn() ? (ign() ? 'Abrir a nave' : 'Abrir a nave e abastecer') : allFixed() ? 'Abrir a nave e decolar' : 'Abrir a nave';
  if (tg.kind === 'node' && tooHard(tg.o.type)) return `${ITEMS[tg.o.type].n}: precisa da ${bitFor(tg.o.type).n}`;
  if (tg.kind === 'node') return isOre(tg.o) && room() <= 0 ? (G.S.riding && roverUp('r_bau') ? 'Baú e mochila cheios' : 'Mochila cheia') : NODES[tg.o.type].verb;
  const s = tg.o; if (MODS.includes(s.id)) return s.id === 'oficina' ? (powered(netOf(s)) ? 'Usar a oficina' : 'Oficina sem energia') : 'Abrir a base';
  if (s.id === 'solar') return `Limpar o painel (${Math.round(s.dust * 100)}% de poeira)`;
  if (s.id === 'gerador') return `Colocar gelo (reserva de O₂: ${Math.round(s.o2 || 0)})`;
  if (s.id === 'estufa') return farmLabel(s);
  return needShelter() && !inCave() ? 'Entrar no abrigo e se proteger' : canSleep() ? 'Dormir até amanhecer' : 'Abrigo: aqui você está protegido';
}
function pressInteract() {
  if (G.mode !== 'play' || G.panel) return;
  if (G.cut) { if (inside() && !G.cut.sleep) { if (G.cut.ship) UI.open('ship'); else { G.stayOut = !!G.event; G.cut.dir = -1; SFX.play('door'); } } return; }
  if (boarding()) return; if (G.S.riding) return getOff();
  if (G.place && !(G.target && G.target.kind === 'cave')) return confirmPlace(); // com uma construção na mão ainda dá para entrar e sair das cavernas
  const tg = G.target; if (!tg || tg.kind === 'valve') return;
  if (tg.kind === 'rover') return boardCar();
  if (tg.kind === 'site') return visitSite(tg.o);
  if (tg.kind === 'mark') return touchMark(tg.o);
  if (tg.kind === 'drone') return switchOff(tg.o);
  if (tg.kind === 'ruin') return touchRuin(tg.o);
  if (tg.kind === 'cave') return tg.o.exit ? exitCave() : enterCave(tg.o);
  if (tg.kind === 'ship') return needShelter() ? startCut(SHIP_AT) : UI.open('ship');
  if (tg.kind !== 'struct') return;
  const s = tg.o, inv = G.S.inv; if (MODS.includes(s.id)) return UI.open(s.id === 'oficina' && powered(netOf(s)) ? 'craft' : 'base');
  if (s.id === 'solar') return wipe(s, s.x, s.y, 1.1);
  if (s.id === 'gerador') {
    if (!inv.gelo) { SFX.play('no'); UI.toast('Você precisa de gelo na mochila.'); }
    else if ((s.o2 || 0) > 240) { SFX.play('no'); UI.toast('A reserva do gerador está cheia.'); }
    else { inv.gelo--; s.o2 = (s.o2 || 0) + 80; SFX.play('use'); }
  } else if (s.id === 'estufa') useFarm(s);
  else if (s.id === 'abrigo') { if (needShelter() && !inCave()) startCut(s); else sleep(); }
}
const isOre = (n) => n.type === 'pedra' || n.type === 'meteorito' || !!(ITEMS[n.type] && ITEMS[n.type].raw);
function finishNode(n) {
  const S = G.S, d = NODES[n.type];
  if (n.type === 'caixa') { give('racao', 2); give(['cilindro', 'bateria', 'kit'][n.id % 3], 1); give('sucata', 2); }
  else if (n.type === 'semente') openSeed(n);
  else if (n.type === 'pedra') { const q = Math.random() < ROCK.iron + diff().give * 0.15 ? give('ferro', (lerp(ROCK.give[0], ROCK.give[1] + 1, Math.random()) | 0) + petBonus() + regionBonus(n)) : 0; S.stats.mined += q; if (!q) floatTxt('Só poeira', '#a9a7a3'); }
  else if (n.type === 'meteorito') S.stats.mined += give(METEOR.ore[(Math.random() * METEOR.ore.length) | 0], lerp(METEOR.give[0], METEOR.give[1] + 1, Math.random()) | 0);
  else if (d.part) { give(n.type, 1); UI.toast(`${ITEMS[n.type].n}: recuperado. Leve para a nave.`); SFX.play('fix'); }
  else { const b = diff().give, q = d.give[0] + ((Math.random() * (d.give[1] - d.give[0] + 1)) | 0); S.stats.mined += give(n.type, Math.max(1, b < 0 ? q - (Math.random() < -b ? 1 : 0) : q + b) + petBonus() + regionBonus(n)); }
  S.taken[n.id] = d.part || n.type === 'caixa' || n.type === 'semente' || n.id >= 100000 ? FOREVER : S.time + CFG.respawn * diff().respawn;
  if (n.id >= 100000) S.extra = S.extra.filter((e) => e !== n);
  burst(n.x, n.y, 16, { cols: [ITEMS[n.type] ? ITEMS[n.type].col : '#ff7a2f', '#6a6a72'], kind: 'chip', h: 0.5, r: 4, spd: 1.9, up: 2.1, life: 1.5 }); dustUp(n.x, n.y, 12, { spd: 1.3 }); flash(n.x, n.y, 60, 0.35, ITEMS[n.type] ? ITEMS[n.type].col : '#ffc070'); SFX.play('get');
}

// ---------- eventos ----------
function shielded(x, y) {
  if (dist(x, y, MID, MID) < (G.S.sys.casco ? 4.4 : 2)) return true;
  return G.S.structs.some((s) => s.id === 'abrigo' && dist(x, y, s.x, s.y) < 3.2);
}
function stepEvent(dt) {
  const S = G.S, p = S.p, cave = inCave(); if (cave) { if (!inRuin()) stepCave(dt); } else hintCave();
  if (!G.event) {
    if (S.time < S.evt.next) return;
    const c = S.time % CYCLE, k = S.evt.n % 3, solar = k === 1 && dayNum() >= 2 && c < CFG.dayLen - 50, sismo = k === 2 && dayNum() >= 2;
    G.event = { type: solar ? 'solar' : sismo ? 'sismo' : 'meteor', t: solar ? -14 : -7, end: solar ? 16 : sismo ? 11 : 14, next: 0 }; SFX.play('warn');
    if (heat() > 0.4 && !S.tips.heat) { S.tips.heat = 1; UI.toast(`Os alertas estão mais fortes e mais frequentes a cada ${S.ship >= 3 ? 'conserto' : 'dia'}.`); }
  }
  const e = G.event, was = e.t; e.t += dt;
  if (was < 0 && Math.floor(was) !== Math.floor(e.t) && Math.floor(e.t) % 2 === 0) SFX.play('warn');
  if (e.type === 'sismo' && e.t > 0 && e.t < e.end) { if (was <= 0) { SFX.play('quake'); addDust(p.x, p.y, 99, 0.3); } stepQuake(e, dt); }
  if (e.type === 'meteor' && e.t > 0 && e.t < e.end) {
    e.next -= dt;
    if (e.next <= 0 && !cave) {
      e.next = (0.35 + Math.random() * 0.35) * (1 - 0.35 * heat());
      const a = Math.random() * TAU, d = Math.random() * 8.5, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (!shielded(x, y) && dist(x, y, MID, MID) < PLAY_R + 3) G.meteors.push({ x, y, t: 1.7, r: 1 + Math.random() * 0.5 });
    }
  }
  if (e.type === 'solar' && e.t > 0 && e.t < e.end) {
    const safe = nearStruct('abrigo', 2.7) || (inShip() && S.sys.casco) || inCabin() || cave;
    if (!safe) hurt((inShip() ? 1.2 : 4) * (1 + 0.4 * heat()) * dt, 'radiacao');
  }
  if (e.t >= e.end) { G.event = null; S.evt.n++; S.evt.next = S.time + lerp(CFG.eventGap[0], CFG.eventGap[1], Math.random()) * diff().gap * (1 - 0.4 * heat()); }
}
function stepMeteors(dt) {
  const S = G.S, p = S.p;
  for (const m of G.meteors) {
    m.t -= dt; if (m.t > 0) continue; if (m.rock) { landRock(m); continue; }
    const d = dist(m.x, m.y, p.x, p.y); SFX.play('boom', clamp(1.1 - d / 22, 0.25, 1)); G.cam.shake = Math.max(G.cam.shake, clamp(13 - d, 2, 12));
    dustUp(m.x, m.y, 26, { spd: 3, up: 2.6, r: 4.4, life: 2 }); burst(m.x, m.y, 20, { cols: ['#8d8b8a', '#4a4a54', '#b5b0a6'], kind: 'chip', spd: 3.6, up: 3.4, r: 3.6, life: 2 }); burst(m.x, m.y, 34, { cols: SPARK, kind: 'spark', spd: 5.5, up: 3.6, r: 2, life: 0.9 });
    addDust(m.x, m.y, 5, 0.2); flash(m.x, m.y, 230, 0.5); G.rings.push({ x: m.x, y: m.y, r: m.r * 1.3, t: 0, life: 0.7 });
    G.scars.push({ x: m.x, y: m.y, r: m.r * 0.75, t: 0 }); if (G.scars.length > 40) G.scars.shift();
    if (d < m.r + 0.25 && !(inShip() && S.sys.casco) && !covered()) { hurt(30, 'meteoro'); SFX.play('hurt'); }
    S.stats.met = (S.stats.met || 0) + 1; // se o décimo cair em lugar ocupado, o próximo deixa o meteorito
    if (S.stats.met >= METEOR.each && S.extra.length < 25 && d > 1.4 && G.W.nodes.every((n) => dist(n.x, n.y, m.x, m.y) > Math.max(1.1, n.r + 0.6)) && S.structs.every((s) => dist(s.x, s.y, m.x, m.y) > 1.8)) {
      S.stats.met = 0; S.extra.push({ id: S.nid++, type: 'meteorito', x: m.x, y: m.y, v: (Math.random() * 28) | 0, r: NODES.meteorito.r });
    }
  }
  G.meteors = G.meteors.filter((m) => m.t > 0);
}

// ---------- passo da simulação ----------
function stepMove(dt) {
  if (G.S.riding) return stepDrive(dt);
  const S = G.S, p = S.p, T = G.W.terrain, air = p.z > 0.02, x0 = p.x, y0 = p.y, fly = p.z > 0; let dv = [0, 0, 0];
  let [ix, iy] = steerIn(); const push1 = G.auto ? 1 : clamp(Math.hypot(ix, iy), 0.3, 1); // alavanca pouco inclinada: passo lento
  if (G.auto) [ix, iy] = G.auto; // andando sozinho até a porta
  G.moving = !!(ix || iy) && !G.drilling;
  if (G.moving) {
    const l = Math.hypot(ix, iy); ix /= l; iy /= l;
    turnTo(p, ix, iy, 1 - Math.exp(-dt * (fly ? AIR.face : 16)));
    const wx = (ix + iy) * Math.SQRT1_2, wy = (iy - ix) * Math.SQRT1_2;
    const slope = (T.h(p.x + wx * 0.4, p.y + wy * 0.4) - T.h(p.x, p.y)) / 0.4;
    let v = CFG.walkSpeed * (S.up.botas ? 1.22 : 1) * clamp(1 - slope * 0.7, 0.5, 1.15);
    if (p.z > 0) v *= S.up.botas ? 1.6 : 1.35;
    if (p.en <= 0) v *= 0.7; v *= faultMul('walk') * push1 * regionWalk();
    dv = [wx, wy, v]; if (!fly) { p.x += wx * v * dt; p.y += wy * v * dt; S.stats.dist += v * dt; }
  }
  if (fly) airMove(dt, ...dv);
  // salto de baixa gravidade
  if (p.z > 0 || p.vz > 0) {
    p.vz -= 4.4 * dt; p.z += p.vz * dt;
    if (p.z <= 0) { p.z = 0; p.vz = 0; G.anim.land = 1; SFX.play('land'); dustUp(p.x, p.y, 12, { spd: 1.5, up: 0.5, life: 1 }); G.rings.push({ x: p.x, y: p.y, r: 0.45, t: 0, life: 0.45 }); }
  }
  // colisões: durante o salto dá para passar por cima das pedras
  const push = (x, y, r) => { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 0.001, m = r + 0.22; if (d < m) { p.x = x + (dx / d) * m; p.y = y + (dy / d) * m; } };
  for (const n of G.W.nodes) if (Math.abs(n.x - p.x) < 1.6 && Math.abs(n.y - p.y) < 1.6 && (p.z < 0.3 || n.tall) && isUp(n)) push(n.x, n.y, n.r);
  if (p.z < 0.3) { for (const n of S.extra) push(n.x, n.y, n.r); }
  for (const s of S.structs) push(s.x, s.y, STRUCTS[s.id].r);
  push(MID, MID, 1.55); if (S.rover) push(S.rover.x, S.rover.y, 0.62);
  crackWalk(air); const dc = dist(p.x, p.y, MID, MID);
  if (inCave()) T.keepIn(p, 0.35); else if (dc > PLAY_R) { p.x = MID + (p.x - MID) * PLAY_R / dc; p.y = MID + (p.y - MID) * PLAY_R / dc; }
  if (fly) return; if (G.moving) walkBy(p.x - x0, p.y - y0, dt); else G.pace = 0; G.vel = dt > 0 && G.moving ? [(p.x - x0) / dt, (p.y - y0) / dt] : [0, 0]; // embalo que o salto aproveita
}
function hop() {
  const p = G.S.p; if (G.mode !== 'play' || G.panel || G.cut || boarding() || G.S.riding || p.z > 0 || G.drilling || p.en <= 0) return; if (G.S.fault && FAULTS[G.S.fault].lock) { SFX.play('no'); return; }
  p.vz = G.S.up.botas ? 3.3 : 2.8; p.z = 0.001; const run = G.S.up.botas ? 1.6 : 1.35; G.airV = G.moving && G.vel ? [G.vel[0] * run, G.vel[1] * run] : [0, 0]; p.en = Math.max(0, p.en - CFG.hopEnergy); SFX.play('hop'); dustUp(p.x, p.y, 8, { spd: 1, up: 0.45, life: 0.9, r: 2.4 });
}

// oxigênio gasto por segundo agora, contando dificuldade, defeitos, carro, caverna e melhorias
const airUse = () => { const S = G.S; return (S.up.manto ? 0.7 : 1) * diff().drain * faultMul('o2') * CFG.o2Drain * (inCabin() ? CFG.rover.cabinO2 : 1) * (inCave() ? CAVE.o2 : 1) * (S.up.reciclador ? 0.67 : 1); };
// oxigênio que a volta até a nave gasta; 0 perto dela e dentro das cavernas
const airBack = () => { const S = G.S, d = dist(S.p.x, S.p.y, MID, MID) - CFG.shipRange; return d < 2 || inCave() ? 0 : d / (S.riding ? CFG.rover.speed * 0.85 : CFG.walkSpeed * (S.up.botas ? 1.22 : 1) * 0.9) * airUse(); };
function stepVitals(dt) {
  const S = G.S, p = S.p, cave = inCave(), night = cave ? 1 : nightAt(S.time), ship = inShip(), ab = nearStruct('abrigo', 2.7), warm = ship || ab;
  const cabin = inCabin(), dr = diff().drain, mt = S.up.manto ? 0.7 : 1; p.o2 -= airUse() * dt; p.food -= dr * CFG.foodDrain * dt;
  let en = CFG.enDrain; if (!warm && !cabin && !cave) { en += coldMul() * (night * CFG.nightCold + (G.reg === 'geada' ? CFG.regionCold : G.W.terrain.ice(p.x, p.y) > 0.25 ? CFG.iceCold : 0)); } if (G.drilling && !S.riding && !G.byHand) en += CFG.drillEnergy;
  p.en -= dr * mt * faultMul('en') * en * dt;
  if (ship) {
    if (S.sys.vida) p.o2 += 28 * dt;
    else if (S.reserve > 0 && p.o2 < maxO2()) { const q = Math.min(20 * dt, S.reserve, maxO2() - p.o2); p.o2 += q; S.reserve -= q; }
    p.en += (S.sys.energia ? 24 * clean(S.dust) : 5 * (1 - night)) * dt;
  }
  for (const s of S.structs) {
    if (s.id === 'estufa') growFarm(s, dt);
    if (dist(s.x, s.y, p.x, p.y) > 2.8 || netOf(s)) continue; // ligado à base, tudo passa pela central
    if (s.id === 'solar') p.en += 9 * clean(s.dust) * (1 - night) * dt;
    if (s.id === 'gerador' && s.o2 > 0 && p.o2 < maxO2()) { const q = Math.min(22 * dt, s.o2, maxO2() - p.o2); p.o2 += q; s.o2 -= q; }
  }
  p.o2 = clamp(p.o2, 0, maxO2()); p.en = clamp(p.en, 0, maxEn()); p.food = clamp(p.food, 0, 100);
  if (p.o2 <= 0) hurt(9 * dt, 'o2'); if (p.en <= 0) hurt(4 * dt, 'frio'); if (p.food <= 0) hurt(1.5 * dt, 'fome');
  if (p.o2 > 0 && p.en > 0 && p.food > 20 && G.mode === 'play') p.hp = Math.min(100, p.hp + ((ship && S.sys.casco) || ab ? 5 : 0.6) * dt);
  stepAlarm(dt);

  // ponto seguro: salva sozinho na nave ou no abrigo
  const safe = !!warm; G.saveT -= dt;
  if (safe && G.saveT <= 0 && p.hp > 35 && p.o2 > 25 && !G.event) { save(!G.safe); G.saveT = 5; G.safe = true; }
  if (!safe) { G.safe = false; G.saveT = 0; }
}

// toca o aviso do recurso em pior estado; o que está enchendo não avisa
function stepAlarm(dt) {
  const p = G.S.p; let lv = 0, gap = 0;
  for (const k in ALARMS) {
    const { at, gap: g } = ALARMS[k], up = p[k] > (G.was[k] ?? p[k]), n = up ? 0 : at.filter((v) => p[k] <= v).length; G.was[k] = p[k];
    if (n > lv || (n && n === lv && g[n - 1] < gap)) { lv = n; gap = g[n - 1]; }
  }
  G.lowT -= dt; if (lv > G.lowLv) G.lowT = 0; else if (G.lowT > 0) return; // piorou: avisa na hora
  G.lowLv = lv; if (lv) { G.lowT = gap; SFX.alarm(lv); }
}

function stepParticles(dt) {
  const T = G.W.terrain;
  for (const q of G.parts) {
    q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.h += q.vh * dt; q.vh -= 2.4 * dt;
    const g = T.h(q.x, q.y); if (q.h < g) { q.h = g; q.vx = q.vy = q.vh = 0; }
  }
  G.parts = G.parts.filter((q) => q.t < q.life);
  for (const f of G.floats) f.t += dt; G.floats = G.floats.filter((f) => f.t < 1.7);
}

// Pesos de animação: mudam aos poucos para uma pose virar a outra sem saltos
function stepAnim(dt) {
  const a = G.anim, p = G.S.p, to = (k, v, r) => { a[k] = (a[k] || 0) + (v - (a[k] || 0)) * Math.min(1, dt * r); }, air = p.z > 0.02, live = G.mode === 'play' && !G.panel;
  const [vx, vy] = air && G.airV ? G.airV : [0, 0]; to('roll', clamp((vx - vy) * 0.045, -0.3, 0.3), 10); to('walk', live && G.moving && !air && G.pace > 0.05 ? 1 : 0, 16); to('plug', G.fuel && G.fuel.ph === 'go' ? 1 : 0, 9); to('climb', G.cut && G.cut.ph === 'go' && G.cut.ship && G.cut.u > 0.12 && G.cut.u < 0.7 ? 1 : 0, 12); to('air', air ? 1 : 0, 12); to('drill', G.drilling && !G.byHand ? 1 : 0, 12); to('grab', G.drilling && G.byHand ? 1 : 0, 11); to('fix', G.fixing ? 1 : 0, 10); G.gunT = Math.max(0, (G.gunT || 0) - dt); to('aim', live && G.gunT > 0 && !G.drilling && !G.S.riding && !G.cut && !boarding() ? 1 : 0, 16); to('tired', p.o2 < 22 || p.hp < 30 || p.en <= 0 ? 1 : 0, 2.5);
  a.land = Math.max(0, (a.land || 0) - dt * 4.5);
  if (G.mode === 'dead') { const was = a.dead || 0; a.dead = Math.min(1, was + dt / 1.9); if (was < 0.72 && a.dead >= 0.72) { dustUp(p.x + 0.3, p.y - 0.3, 14, { spd: 1.2, up: 0.5 }); SFX.play('land'); } } else a.dead = 0;
  for (const s of G.scars) s.t += dt; for (const k of ['rings', 'flashes']) { for (const q of G[k]) q.t += dt; G[k] = G[k].filter((q) => q.t < q.life); }
}

function step(dt) {
  if (G.S && G.mode !== 'title') stepAnim(dt);
  SFX.motor(G.mode === 'play' && !G.panel && G.S.riding ? clamp((G.S.rover.v || 0) / CFG.rover.speed, 0, 1.35) : -1, !G.S || !G.S.riding || G.mode !== 'play');
  SFX.rumble(G.mode === 'play' && !!(G.quake || (G.event && G.event.type === 'sismo')), !!G.panel);
  Pad.tick(dt); Music.tick(); if (G.mode === 'play') stepTut(dt); G.t += dt; G.fade = Math.max(0, G.fade - dt * 0.9); G.cam.shake = Math.max(0, G.cam.shake - dt * 16);
  if (G.mode === 'play' && !G.panel) {
    const S = G.S, p = S.p; S.time += dt;
    G.target = G.cut || boarding() ? null : S.riding ? roverTarget() : findTarget(); if (G.place && G.target && G.target.kind !== 'cave') G.target = null;
    const tg = G.target, hold = (G.mouse || G.keys.has(S.riding ? 'Space' : 'KeyE')) && tg && tg.kind === 'node' && p.z <= 0 && !(gunHeld() && gunReady()) && (!S.riding || S.rover.bat > 0);
    const hard = hold && tooHard(tg.o.type), full = hold && !hard && isOre(tg.o) && room() <= 0;
    if (hard && !G.hardMsg) { UI.toast(`${ITEMS[tg.o.type].n} é duro demais. Faça a ${bitFor(tg.o.type).n} na oficina.`); SFX.play('no'); burst(lerp(p.x, tg.o.x, 0.65), lerp(p.y, tg.o.y, 0.65), 12, { cols: SPARK, kind: 'spark', h: 0.5, spd: 2.8, up: 2, r: 1.4, life: 0.4 }); }
    G.hardMsg = hard;
    if (full && !G.fullMsg) { UI.toast(S.riding && roverUp('r_bau') ? 'Baú e mochila cheios. Descarregue num depósito da base.' : hasCentral() ? 'Mochila cheia. Coloque peças na nave ou guarde num depósito da base.' : 'Mochila cheia. Coloque peças nos consertos da nave.'); SFX.play('no'); }
    G.fullMsg = full;
    G.drilling = !!hold && !full && !hard; G.byHand = G.drilling && !S.riding && !!NODES[tg.o.type].hand;
    const loud = G.drilling && !G.byHand ? (NODES[tg.o.type].pitch || 1) * (S.riding ? 0.9 : 1) : 0; if (loud !== G.loud) { G.loud = loud; SFX.drill(loud > 0, loud); }
    if (G.drilling) {
      const n = tg.o; if (G.progId !== n.id) { G.progId = n.id; G.prog = 0; }
      const sx = (n.x - p.x) - (n.y - p.y), sy = (n.x - p.x) + (n.y - p.y), l = Math.hypot(sx, sy) || 1; if (S.riding) S.rover.bat = Math.max(0, S.rover.bat - CFG.rover.drillBat * dt); else { p.fx = sx / l; p.fy = sy / l; }
      G.prog += dt / NODES[n.type].secs * (S.riding ? Math.max(CFG.rover.drill, BITS[bitLv() - 1].speed) : G.byHand ? 1 : BITS[bitLv() - 1].speed);
      if (G.byHand) { // com a mão: só revira os destroços
        if ((G.rustT -= dt) <= 0) { G.rustT = 0.2 + Math.random() * 0.08; SFX.play('rustle'); dustUp(lerp(p.x, n.x, 0.7), lerp(p.y, n.y, 0.7), 1, { spd: 0.4, up: 0.35, r: 2 }); }
      } else {
      if (Math.random() < dt * 26) burst(lerp(p.x, n.x, 0.65), lerp(p.y, n.y, 0.65), 1, { cols: [ITEMS[n.type] ? ITEMS[n.type].col : '#fff', '#ffd98a', ...DUST], h: 0.45, spd: 1.3, up: 1.4, r: 2.4, kind: 'chip', life: 0.9 });
      if (Math.random() < dt * 34) burst(lerp(p.x, n.x, 0.65), lerp(p.y, n.y, 0.65), 1, { cols: SPARK, kind: 'spark', h: 0.5, spd: 2.8, up: 2, r: 1.4, life: 0.4 });
      if (Math.random() < dt * 7) dustUp(lerp(p.x, n.x, 0.65), lerp(p.y, n.y, 0.65), 1, { spd: 0.5, up: 0.5, r: 2.6 });
      }
      if (G.prog >= 1) { G.prog = 0; G.progId = null; finishNode(n); }
    } else { G.prog = 0; G.progId = null; }
    autoShelter(dt); if (G.cut) stepCut(dt); else if (boarding()) stepBoard(dt); else stepMove(dt); stepRegion(dt); if (G.mode !== 'play') return; chargeRover(dt); pourFuel(dt); stepBase(dt); stepVitals(dt); if (G.mode === 'play') stepEvent(dt); stepCracks(); stepDust(dt); if (G.mode === 'play') stepFault(dt); if (G.mode === 'play') stepIgn(dt); if (G.mode === 'play') stepMystery(dt); if (G.mode === 'play') { stepLife(dt); stepRuin(dt); } if (G.mode === 'play') stepNight(dt); if (G.mode === 'play') stepPack(dt); if (G.mode === 'play') stepGun(dt); if (G.mode === 'play') stepRadio(dt); if (G.mode === 'play') stepMap(dt); if (G.mode === 'play') stepFeats(dt); stepMeteors(dt); stepParticles(dt);
    if (!S.sys.casco && Math.random() < dt * 0.7) burst(MID + 0.7, MID - 0.3, 9, { cols: SPARK, kind: 'spark', h: 6.6, spd: 1.8, up: 1.1, life: 0.7, r: 1.4 });
  } else if (G.mode === 'dead') stepParticles(dt);
  else if (G.mode === 'launch') {
    G.lt += dt; stepParticles(dt); G.cam.shake = G.lt < 6 ? 5 : 0;
    if (G.lt < 5) burst(MID + (Math.random() - 0.5), MID + (Math.random() - 0.5), 7, { cols: DUST, kind: 'puff', spd: 6, up: 1.1, r: 6, life: 1.8 });
    if (G.lt > 7.5) { G.mode = 'end'; G.lt = 0; finish(G.stone ? 'pedra' : endingNow()); }
  } else if (G.mode === 'end') G.lt += dt;
}
