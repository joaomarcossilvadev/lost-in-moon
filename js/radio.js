'use strict';
// Pedidos pelo rádio: tarefas curtas com prazo e recompensa, depois que a energia da nave volta.
// Até o sinal estranho ser respondido, a voz é uma gravação repetida por um satélite; depois, é a Terra ao vivo.
// S.radio = { n: pedidos cumpridos, next: hora do próximo, last: últimos ids, req: pedido atual ou null }.
// req = { id, on: aceito, end: hora em que vence, pts: [[x, y, feito]] (medir), saw, miss (vigia) }

// k: envio = mandar materiais da nave; medir = ficar nos pontos marcados; vigia = passar a noite longe da nave
// min = pedidos já cumpridos para ele aparecer; t = gravação; v = ao vivo; far e d em tiles (1 tile = 3 m)
const REQS = [
  { id: 'destrocos', k: 'envio', n: 'Amostra de destroços', min: 0, cost: { sucata: 6 }, give: { cilindro: 1, racao: 1 },
    t: 'Aurora, precisamos analisar o metal que ficou exposto ao vácuo. Coloquem um pouco de sucata na cápsula de envio.', v: 'Queremos entender por que sua nave falhou. Mande um pouco dos destroços.' },
  { id: 'ferro', k: 'envio', n: 'Ferro lunar', min: 0, cost: { ferro: 8 }, give: { kit: 1, bateria: 1 },
    t: 'Aurora, os engenheiros querem testar o ferro daí antes de mandar a próxima equipe. Oito unidades bastam.', v: 'Estamos planejando a próxima missão. Se o ferro daí for bom, vamos precisar levar menos peso.' },
  { id: 'gelo', k: 'envio', n: 'Gelo antigo', min: 1, cost: { gelo: 5 }, give: { cilindro: 2, silicio: 3 },
    t: 'Aurora, o gelo do planalto pode ter bilhões de anos. Mandem uma amostra antes que ela derreta.', v: 'O laboratório inteiro está esperando por esse gelo. Mande assim que puder.' },
  { id: 'silicio', k: 'envio', n: 'Silício puro', min: 2, cost: { silicio: 8 }, give: { titanio: 2, bateria: 1 },
    t: 'Aurora, queremos saber se dá para fabricar painéis solares aí mesmo. Precisamos de silício.', v: 'Com o silício daí, a próxima base pode fabricar os próprios painéis. Precisamos de uma amostra.' },
  { id: 'liga', k: 'envio', n: 'Liga resistente', min: 4, cost: { titanio: 2, ferro: 8 }, give: { cristal: 2, kit: 2 },
    t: 'Aurora, o casco da próxima nave vai usar metal da Lua. Mandem titânio e ferro para o teste.', v: 'O casco da próxima nave vai levar metal que você recolheu. Mande titânio e ferro.' },
  { id: 'solo', k: 'medir', n: 'Temperatura do solo', min: 0, pts: 1, d: [11, 16], give: { cilindro: 1, bateria: 1 },
    t: 'Aurora, falta uma leitura de temperatura perto do local de pouso. Fiquem parados no ponto até o aparelho terminar.', v: 'Nosso mapa de temperatura tem um buraco bem perto de você. Consegue fazer a leitura?' },
  { id: 'poeira', k: 'medir', n: 'Poeira em suspensão', min: 1, pts: 1, d: [19, 27], give: { titanio: 2, racao: 1 },
    t: 'Aurora, vimos uma nuvem de poeira que não deveria existir. Meçam no ponto marcado.', v: 'Os telescópios viram poeira subindo aí. Vá até o ponto e meça para nós.' },
  { id: 'tremores', k: 'medir', n: 'Origem dos tremores', min: 2, pts: 2, d: [17, 28], give: { titanio: 2, kit: 1 },
    t: 'Aurora, com duas leituras conseguimos achar a origem dos tremores. A ordem não importa.', v: 'Os tremores aí estão ficando mais fortes. Duas leituras nos ajudam a prever os próximos.' },
  { id: 'gravidade', k: 'medir', n: 'Mapa de gravidade', min: 4, pts: 3, d: [27, 42], give: { titanio: 3, cilindro: 2 },
    t: 'Aurora, este é o pedido mais longo: três leituras longe da base. Vão de carro, se puderem.', v: 'Com três leituras longe da nave, calculamos sua rota de volta com mais precisão.' },
  { id: 'vigilia', k: 'vigia', n: 'Noite do lado de fora', min: 1, far: 10, give: { titanio: 2, kit: 1 },
    t: 'Aurora, precisamos saber se alguém aguenta uma noite longe da nave. Levem baterias.', v: 'Queremos saber se um abrigo pequeno basta para uma noite. Só você pode nos dizer.' },
  { id: 'horizonte', k: 'vigia', n: 'Noite no horizonte', min: 3, far: 20, give: { cristal: 1, titanio: 3 },
    t: 'Aurora, desta vez queremos uma noite inteira bem longe da nave. Montem um abrigo antes de escurecer.', v: 'Mais uma noite fora, agora bem mais longe. Estaremos na linha até amanhecer.' },
];
const RADIO = { first: 12, gap: [70, 120], open: CYCLE, days: 1.5, r: 1.7, secs: 4, col: '#ffe45c' };

const newRadio = () => ({ n: 0, next: 0, last: [], req: null });
const reqOf = (id) => REQS.find((r) => r.id === id);
const radioOn = () => !!G.S.sys.energia, radioLive = () => allMarks();
const reqNow = () => { const q = G.S.radio.req; return q && q.on ? q : null; };
// confere um registro que veio do jogo salvo ou de um arquivo
function radioOk(R) {
  if (!R || typeof R !== 'object' || !Number.isFinite(R.n) || !Number.isFinite(R.next) || !Array.isArray(R.last) || !R.last.every(reqOf)) return false;
  // os pontos de medição só existem depois que o pedido é aceito
  const q = R.req; if (q === null) return true; if (!q || typeof q !== 'object') return false; const r = reqOf(q.id); if (!r || !Number.isFinite(q.end)) return false;
  return r.k !== 'medir' || !q.on || (Array.isArray(q.pts) && q.pts.length === r.pts && q.pts.every((c) => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite)));
}

// ---------- andamento ----------
function offerReq() {
  const S = G.S, R = S.radio, was = R.last.length ? reqOf(R.last[R.last.length - 1]).k : ''; const can = REQS.filter((r) => R.n >= r.min && !Object.keys(r.cost || {}).some(tooHard)); // só pede o que a broca atual quebra
  let pool = can.filter((r) => !R.last.includes(r.id)); if (!pool.length) pool = can.filter((r) => r.id !== R.last[R.last.length - 1]); // no começo há poucos tipos: só não repete o último
  const other = pool.filter((r) => r.k !== was); if (other.length) pool = other; const r = pool[(Math.random() * pool.length) | 0];
  R.last = [...R.last, r.id].slice(-3); R.req = { id: r.id, on: 0, end: S.time + RADIO.open };
  SFX.play('radio'); UI.toast(`Chamado no rádio: ${r.n}. Aperte T para ouvir.`);
}
// pontos de medição com espaço livre em volta, longe de pedras, crateras de gelo e construções
function reqSpots(r) {
  const S = G.S, all = [...G.SW.nodes, ...S.extra, ...S.structs.map((s) => ({ x: s.x, y: s.y, r: STRUCTS[s.id].r }))], base = Math.random() * TAU, pts = [];
  for (let i = 0; i < r.pts; i++) { const o = roomySpot(all, 1, r.d, base + i * 0.9, Math.random, G.SW.iceCraters); all.push({ ...o, r: 4 }); pts.push([o.x, o.y, 0]); }
  return pts;
}
const darkNow = () => nightAt(G.S.time) > 0.25; // o mesmo ponto em que já dá para dormir
function acceptReq() {
  const S = G.S, q = S.radio.req; if (!q || q.on) return; const r = reqOf(q.id); q.on = 1; q.end = S.time + CYCLE * RADIO.days; G.read = null;
  if (r.k === 'medir') q.pts = reqSpots(r);
  if (r.k === 'vigia') { q.saw = q.miss = darkNow() ? 1 : 0; q.end = (Math.floor(S.time / CYCLE) + 2 + q.saw) * CYCLE + 3; } // sempre cabem duas noites inteiras, ou uma se aceitar no fim da madrugada
  SFX.play('get');
}
function dropReq(msg) {
  const S = G.S, R = S.radio; R.req = null; R.next = S.time + lerp(...RADIO.gap, Math.random()); G.read = null; if (msg) UI.toast(msg);
}
function finishReq() {
  const S = G.S, R = S.radio, r = reqOf(R.req.id); R.n++; for (const k in r.give) S.inv[k] = (S.inv[k] || 0) + r.give[k]; // recompensa entra mesmo com a mochila cheia
  dropReq(); SFX.play('site'); UI.toast(`Pedido cumprido: ${Object.entries(r.give).map(([k, n]) => `+${n} ${ITEMS[k].n}`).join(', ')}`, ART.icon[Object.keys(r.give)[0]]);
}
function sendReq() {
  const q = reqNow(), r = q && reqOf(q.id); if (!r || r.k !== 'envio' || !inShip() || !canPay(r.cost)) { SFX.play('no'); return false; }
  pay(r.cost); finishReq(); return true;
}
function stepRadio(dt) {
  const S = G.S, p = S.p, R = S.radio, q = R.req; if (!radioOn()) return;
  if (!q) {
    if (!R.next) { R.next = S.time + RADIO.first; return; }
    if (S.time >= R.next && !G.event && !G.cut && !G.hunted && !inCave() && !tutOn()) offerReq(); return;
  }
  if (!q.on) { if (S.time > q.end) dropReq(); return; } // ninguém respondeu: o chamado se perde sem aviso
  const r = reqOf(q.id);
  if (r.k === 'medir') {
    const i = inCave() ? -1 : q.pts.findIndex((c) => !c[2] && dist(c[0], c[1], p.x, p.y) < RADIO.r);
    if (i < 0) { if (G.read && (G.read.t -= dt * 2) <= 0) G.read = null; }
    else {
      if (!G.read || G.read.i !== i) G.read = { i, t: 0 }; const a = Math.floor(G.read.t * 2); G.read.t += dt; if (Math.floor(G.read.t * 2) !== a) SFX.tone(900 + G.read.t * 160, 900 + G.read.t * 160, 0.06, 0.07, 'square');
      if (G.read.t >= RADIO.secs) {
        const c = q.pts[i]; c[2] = 1; G.read = null; flash(c[0], c[1], 170, 0.8, RADIO.col); const left = q.pts.filter((o) => !o[2]).length;
        if (!left) { finishReq(); return; } SFX.play('get'); UI.toast(left > 1 ? `Leitura feita. Faltam ${left}.` : 'Leitura feita. Falta 1.');
      }
    }
  } else if (r.k === 'vigia') {
    const out = inCave() || dist(p.x, p.y, MID, MID) > r.far;
    if (darkNow()) { q.saw = 1; if (!out && !q.miss && nightAt(S.time) > 0.6) { q.miss = 1; UI.toast('Você está perto demais da nave. Esta noite não conta.'); } }
    else if (q.saw) { const ok = !q.miss && out; q.saw = q.miss = 0; if (ok) { finishReq(); return; } }
  }
  if (S.time > q.end) { SFX.play('no'); dropReq('O prazo do pedido acabou. Outro chamado vai chegar.'); }
}

// ---------- textos ----------
const reqClock = (q) => { const s = Math.max(0, Math.ceil(q.end - G.S.time)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function reqTask(r) {
  if (r.k === 'envio') return 'Junte os materiais, leve para a nave e envie.';
  if (r.k === 'medir') return `Vá ${r.pts > 1 ? `aos ${r.pts} pontos marcados` : 'ao ponto marcado'} em amarelo no radar e fique dentro do círculo por ${RADIO.secs} segundos${r.pts > 1 ? ' em cada um' : ''}.`;
  return `Fique a mais de ${r.far * 3} m da nave do anoitecer até amanhecer. Dormir num abrigo a essa distância também vale.`;
}
function reqState(q, r) {
  const p = G.S.p;
  if (r.k === 'envio') return canPay(r.cost) && inShip() ? 'Tudo pronto para enviar.' : Object.keys(r.cost).every((k) => owned(k) >= r.cost[k]) ? 'Você já tem tudo. Leve para a nave e envie.' : Object.entries(r.cost).map(([k, n]) => `${ITEMS[k].n} ${Math.min(owned(k), n)}/${n}`).join(', ') + '.';
  if (r.k === 'medir') {
    if (G.read) return `Medindo: ${Math.min(100, Math.floor(G.read.t / RADIO.secs * 100))}%. Fique no círculo.`; const left = q.pts.filter((c) => !c[2]);
    return inCave() ? 'O ponto fica na superfície.' : `Siga a mira amarela no radar: ${Math.round(Math.min(...left.map((c) => dist(c[0], c[1], p.x, p.y))) * 0.3) * 10} m${left.length > 1 ? `, e mais ${left.length - 1}` : ''}.`;
  }
  const out = inCave() || dist(p.x, p.y, MID, MID) > r.far;
  if (!q.saw) return `Ao anoitecer, esteja a mais de ${r.far * 3} m da nave.`; return q.miss ? 'Esta noite não conta mais. Tente na próxima.' : out ? 'Fique longe da nave até amanhecer.' : `Afaste-se: mais de ${r.far * 3} m da nave.`;
}
function radioSub() {
  if (!radioOn()) return ''; const q = G.S.radio.req; if (!q) return ''; const r = reqOf(q.id);
  return `<p class="sub rad">${q.on ? `Rádio, ${reqClock(q)}: ${reqState(q, r)}` : `Chamado no rádio: ${r.n}. Aperte T para ouvir.`}</p>`;
}
const reqNeed = (r) => `<div class="chips">${Object.entries(r.cost).map(([k, n]) => { const h = Math.min(owned(k), n); return `<span class="chip ${h >= n ? 'ok' : ''}"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${h}/${n}</b></span>`; }).join('')}</div>`;
const reqGive = (r) => `<div class="chips got"><span class="lab">Recompensa</span>${Object.entries(r.give).map(([k, n]) => `<span class="chip"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${n}</b></span>`).join('')}</div>`;
function radioPanel() {
  const R = G.S.radio, q = R.req, live = radioLive(), r = q && reqOf(q.id), btn = (act, txt, cls, off) => `<button class="${cls}" data-act="${act}" ${cls ? 'data-focus' : ''} ${off ? 'disabled' : ''}>${txt}</button>`;
  const head = `<section class="panel small radio" role="dialog" aria-label="Rádio"><header><h2>Rádio</h2><button class="x" data-act="close">Fechar</button></header>`;
  if (!q) return `${head}<p>${R.n ? 'Só estática por enquanto. O próximo chamado chega em alguns minutos.' : 'Só estática por enquanto. Fique atento: um chamado pode chegar a qualquer momento.'}</p><p>${R.n === 1 ? '1 pedido cumprido.' : `${R.n} pedidos cumpridos.`}</p></section>`;
  const send = r.k === 'envio', ready = send && inShip() && canPay(r.cost);
  return `${head}<div class="diary rad"><h3>${r.n}</h3><b>${live ? 'Terra, ao vivo' : 'Gravação da Terra'}</b><p>${live ? r.v : r.t}</p></div>
    ${!live && !R.n ? '<p>Um satélite antigo ainda repete os pedidos que a Terra gravou para a missão Aurora. Quem cumpre recebe suprimentos, mas ninguém do outro lado sabe que você está aqui.</p>' : ''}
    <p>${reqTask(r)}</p>${send ? reqNeed(r) : ''}${reqGive(r)}
    ${q.on ? `<p>Prazo: ${reqClock(q)}.${send ? '' : ' ' + reqState(q, r)}</p>` : `<p>${r.k === 'vigia' ? 'Prazo: a próxima noite inteira ou a seguinte.' : `Prazo: ${Math.floor(CYCLE * RADIO.days / 60)} minutos e meio.`} Dormir também gasta o prazo. Se não der tempo, você só perde a recompensa.</p>`}
    <footer>${q.on ? (send ? btn('radsend', inShip() ? 'Enviar para a Terra' : 'Envie quando estiver na nave', 'go', !ready) : '') + btn('radno', 'Desistir do pedido', '') : btn('radyes', 'Aceitar', 'go') + btn('radno', 'Recusar', '')}</footer></section>`;
}
// atalho na tela da nave quando há materiais para enviar
function radioShip() {
  const q = reqNow(), r = q && reqOf(q.id); if (!r || r.k !== 'envio') return '';
  return `<h4>Pedido do rádio: ${r.n}</h4>${UI.chips(r.cost)}<button data-act="radsend" ${canPay(r.cost) ? '' : 'disabled'}>Enviar para a Terra</button>`;
}
function radioAct(a) {
  if (a === 'radyes') { acceptReq(); UI.close(); } else if (a === 'radno') { dropReq(); UI.close(); } else if (a === 'radsend') { if (sendReq()) UI.close(); } else return false;
  return true;
}
function openRadio() { if (!radioOn()) { SFX.play('no'); UI.toast('O rádio só funciona com a energia da nave consertada.'); return; } UI.open('radio'); }
function radioHud() {
  const v = radioOn() ? (G.S.radio.req && !G.S.radio.req.on ? 2 : 1) : 0; if (UI.cache.radio === v) return; UI.cache.radio = v;
  const b = $('b-radio'); b.hidden = !v; b.classList.toggle('new', v === 2);
}

// ---------- desenho ----------
const readPts = () => { const q = reqNow(); return q && q.pts && !inCave() ? q.pts.filter((c) => !c[2]).map((c) => ({ x: c[0], y: c[1], i: q.pts.indexOf(c) })) : []; };
function radioGround(ctx, at, seen, t) {
  for (const o of readPts()) {
    const [x, y] = at(o); if (!seen([x, y], 140)) continue; const R = RADIO.r * 45, k = G.read && G.read.i === o.i ? clamp(G.read.t / RADIO.secs, 0, 1) : 0, ring = (r, a, b, w, c) => { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.ellipse(x, y, r, r / 2, 0, a, b); ctx.stroke(); };
    ell(ctx, x, y, R, R / 2, 'rgba(255,228,92,.1)'); ring(R, 0, TAU, 4.5, 'rgba(10,11,17,.55)'); ring(R, 0, TAU, 2, 'rgba(255,228,92,.75)'); if (k) ring(R, -Math.PI / 2, -Math.PI / 2 + TAU * k, 6, RADIO.col);
    const q = (t * 0.5) % 1; ring(R * (1 - q * 0.75), 0, TAU, 1.6, `rgba(255,228,92,${q * 0.6})`); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(ctx, [[x + u * R * 0.86, y + v * R * 0.43], [x + u * R * 1.14, y + v * R * 0.57]], RADIO.col, 2.6);
  }
}
function radioGlow(ctx, at, seen, t) {
  for (const o of readPts()) { const [x, y] = at(o); if (!seen([x, y], 240)) continue; const g = ctx.createLinearGradient(0, y - 230, 0, y), a = 0.34 + 0.1 * Math.sin(t * 3); g.addColorStop(0, 'rgba(255,228,92,0)'); g.addColorStop(1, `rgba(255,228,92,${a})`); line(ctx, [[x, y], [x, y - 230]], g, 9); FX.glow(ctx, x, y, 60, RADIO.col, 0.4, 0.5); }
}
function radioRadar(g, edge) {
  for (const o of readPts()) edge(o, (x, y) => { for (const [w, c] of [[4, '#0b0d14'], [1.9, RADIO.col]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, 4.2, 0, TAU); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + u * 2.4, y + v * 2.4); g.lineTo(x + u * 7.4, y + v * 7.4); } g.stroke(); } g.lineWidth = 1; });
}
