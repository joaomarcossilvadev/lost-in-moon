'use strict';
// HUD, painéis e entrada do jogador.

const $ = (id) => document.getElementById(id);
const VITALS = [['o2', 'Oxigênio', maxO2, 25], ['en', 'Energia', maxEn, 20], ['food', 'Comida', () => 100, 20], ['hp', 'Saúde', () => 100, 35]];

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
const VERSION = +new URL(document.currentScript.src).searchParams.get('v') || 0;

const UI = {
  newer: 0, asked: 0, hinted: 0, into: 0, // into = espaço em que o jogo novo vai ficar
  // pergunta ao site se já saiu uma versão mais nova que a aberta (sem internet ou direto do arquivo, não faz nada)
  checkVersion() {
    if (!location.protocol.startsWith('http') || (this.asked && Date.now() - this.asked < 60000)) return; this.asked = Date.now();
    fetch('index.html?t=' + this.asked, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => { const m = /ui\.js\?v=(\d+)/.exec(t); if (!m || +m[1] <= VERSION) return; this.newer = +m[1]; if (G.mode === 'title') { if (document.querySelector('.home nav')) this.title(); } else if (this.hinted !== this.newer) { this.hinted = this.newer; this.toast(`Saiu a versão ${this.newer}. Ela entra sozinha quando você voltar ao menu.`); } }).catch(() => { /* sem rede */ });
  },
  // Entra na versão nova sozinho, só no menu, para nunca interromper uma partida. Se a página voltar ainda antiga (cópia guardada
  // pelo navegador), espera uns minutos antes de tentar de novo, e o botão fica no menu enquanto isso. Devolve true se vai recarregar.
  UPD: 'lost-in-moon-versao',
  reload() { location.reload(); },
  update() {
    if (!this.newer || Cloud.busy || (Cloud.dirty && Cloud.live() && !Cloud.err)) return false; // primeiro termina de enviar a partida
    try { const w = JSON.parse(sessionStorage.getItem(this.UPD)); if (w && w.v === this.newer && Date.now() - w.t < 300000) return false; sessionStorage.setItem(this.UPD, JSON.stringify({ v: this.newer, t: Date.now() })); } catch { return false; }
    this.show(`<div class="home"><p>Atualizando para a versão ${this.newer}…</p></div>`, 'clear'); this.reload(); return true;
  },
  updated() { try { const w = JSON.parse(sessionStorage.getItem(this.UPD)); return !!w && w.v === VERSION && Date.now() - w.t < 120000; } catch { return false; } },
  cache: {},
  set(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } },
  // refaz os textos que citam teclas quando o jogador troca de aparelho
  retext() {
    for (const k of ['goal', 'tut', 'alert', 'fault']) delete this.cache[k];
    for (const b of document.querySelectorAll('#quick kbd, #menu kbd, #b-map kbd')) { b.dataset.k = b.dataset.k || b.textContent; b.textContent = Pad.on ? Pad.key(b.dataset.k) : b.dataset.k; }
    if (G.panel) this.render();
  },
  html(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).innerHTML = Pad.txt(v); } },

  init() {
    $('vitals').innerHTML = '<div id="fault" hidden></div>' + VITALS.map(([k, n], i) => `<div class="vital ${k}" id="v-${k}"><img src="${ART.icon[QUICK[i]]}" alt="${n}"><span>${n}</span><div class="bar"><i id="b-${k}"></i>${k === 'o2' ? '<u id="b-back" hidden title="Ar que a volta até a nave gasta"></u>' : ''}</div><b id="n-${k}"></b>${k === 'o2' ? '<em id="t-o2"></em>' : ''}</div>`).join('') + `<div class="vital rv" id="v-rv" hidden><img src="${ART.icon.rover}" alt="Carro"><span>Carro</span><div class="bar"><i id="b-rv"></i></div><b id="n-rv"></b></div>`;
    $('quick').innerHTML = QUICK.map((k, i) => `<button data-act="use" data-id="${k}" title="${ITEMS[k].n}" aria-label="Usar ${ITEMS[k].n}"><kbd>${i + 1}</kbd><img src="${ART.icon[k]}" alt=""><b id="q-${k}">0</b></button>`).join('');
    // segurar uma seta do depósito repete a transferência; o painel é refeito a cada passo, então guarda só a ação
    let hold = 0; const stop = () => { clearTimeout(hold); hold = 0; };
    document.addEventListener('pointerdown', (e) => {
      const b = e.button === 0 && e.target.closest('[data-rep]'); stop(); if (!b || b.disabled) return; const { act, id } = b.dataset, d = act === 'take' ? 1 : -1;
      const again = () => { if (!['ship', 'base'].includes(G.panel) || !canMove(id, d)) return stop(); this.act(act, id); hold = setTimeout(again, 70); }; hold = setTimeout(again, 380);
    });
    for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, stop);
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { SFX.start(); this.act(b.dataset.act, b.dataset.id); b.blur(); } });
    this.title();
  },

  chips(cost) {
    return '<span class="chips">' + Object.entries(cost).map(([k, n]) => { const h = Math.min(have(k), 99); return `<span class="chip ${h >= n ? 'ok' : ''}"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${h}/${n}</b></span>`; }).join('') + '</span>';
  },

  // oxigênio em minutos, e a marca na barra do ar que a volta até a nave gasta
  air(p) {
    const up = p.o2 > (this.o2 ?? p.o2) + 0.001, full = p.o2 >= maxO2() - 0.5; this.o2 = p.o2; const s = Math.ceil(p.o2 / airUse()), back = airBack(), w = back ? Math.min(100, Math.round(back / maxO2() * 200) / 2) : 0;
    this.set('t-o2', full ? 'Cheio' : up ? 'Enchendo' : s > 599 ? 'Sobra' : clock(s));
    if (this.cache.back !== w) { this.cache.back = w; $('b-back').hidden = !w; $('b-back').style.left = w + '%'; }
    const late = !!back && p.o2 < back * 1.15 + 3; if (this.cache.late !== late) { this.cache.late = late; $('v-o2').classList.toggle('late', late); }
  },

  hud() {
    const S = G.S, p = S.p, on = G.mode === 'play'; document.body.classList.toggle('playing', on); if (!on) return;
    for (const [k, , max, low] of VITALS) {
      const m = max(), v = Math.ceil(p[k]), w = Math.round((p[k] / m) * 200) / 2 + '%';
      this.set('n-' + k, v); if (this.cache['w' + k] !== w) { this.cache['w' + k] = w; $('b-' + k).style.width = w; }
      const l = v < low; if (this.cache['l' + k] !== l) { this.cache['l' + k] = l; $('v-' + k).classList.toggle('low', l); }
    }
    this.air(p);
    const rv = S.riding ? roverPct() : -1; if (this.cache.rv !== rv) { this.cache.rv = rv; $('v-rv').hidden = rv < 0; if (rv >= 0) { $('n-rv').textContent = rv; $('b-rv').style.width = rv + '%'; $('v-rv').classList.toggle('low', rv < 15); } }
    const arm = !!S.up.laser; if (this.cache.arm !== arm) { this.cache.arm = arm; document.body.classList.toggle('armed', arm); }
    for (const k of QUICK) { const n = S.inv[k] || 0; if (this.cache['c' + k] !== n) { this.cache['c' + k] = n; $('q-' + k).textContent = n; $('q-' + k).parentElement.classList.toggle('none', !n); } }
    const fg = !(S.inv.fogo || S.tips.fogo || S.made.fogo); if (this.cache.fg !== fg) { this.cache.fg = fg; $('q-fogo').parentElement.hidden = fg; } // só aparece depois de conhecer o sinalizador
    this.html('bag', `<span class="cap${room() <= 3 ? ' full' : ''}" title="Mochila"><img src="${ART.icon.mochila}" alt="Mochila"><b>${load()}/${cap()}</b></span>` + (trunkNear() ? `<span class="cap" title="Baú do carro"><img src="${ART.icon.r_bau}" alt="Baú"><b>${trunkLoad()}/${CFG.rover.trunk}</b></span>` : '') + baseHud() + Object.keys(ITEMS).filter((k) => !QUICK.includes(k) && S.inv[k]).map((k) => `<span title="${ITEMS[k].n}"><img src="${ART.icon[k]}" alt="${ITEMS[k].n}">${S.inv[k]}</span>`).join(''));
    this.html('clock', clockHtml());
    this.html('goal', this.goal()); this.html('pins', this.pins()); this.html('tut', tutCard()); tutHud(); worksHud(); radioHud(); mapHud(); regionHud(); Touch.hud(); const ft = faultHud(); this.html('fault', ft); $('fault').hidden = !ft;
    const e = G.event, cv = inCave(); let al = '';
    if (e && e.type === 'sismo') al = e.t < 0 ? `Terremoto lunar em ${Math.ceil(-e.t)} s|Fuja das linhas vermelhas.` : 'Terremoto lunar|Fuja das linhas vermelhas e salte as fendas.';
    else if (e) al = e.type === 'meteor' ? (e.t < 0 ? `Chuva de meteoros em ${Math.ceil(-e.t)} s|Fuja dos círculos vermelhos.` : inside() ? 'Chuva de meteoros|Você está protegido.' : 'Chuva de meteoros|Fuja dos círculos vermelhos.') : (e.t < 0 ? `Tempestade solar em ${Math.ceil(-e.t)} s|Corra para a nave ou para um abrigo.` : S.sys.casco && inShip() || nearStruct('abrigo', 2.7) || inCabin() ? 'Tempestade solar|Você está protegido.' : inShip() ? 'Tempestade solar|O casco furado só protege em parte.' : 'Tempestade solar|Procure abrigo.');
    if (!al) al = ignAlert();
    if (!al && G.hunted && inCave()) al = 'Rastejador caçando você|Fique parado ou acenda um sinalizador.';
    if (!al) al = stalkAlert();
    if (!al) al = packAlert();
    if (!al && G.hunted && G.hunted !== 'bando') al = 'Drone atrás de você|Salte na hora da descarga. Depois, desligue com E.';
    if (cv) al = G.quake && G.quake.t < CAVE.quakeLen ? 'Tremor|Fuja dos círculos vermelhos.' : e && e.t > 0 && e.type !== 'sismo' ? `${e.type === 'meteor' ? 'Chuva de meteoros' : 'Tempestade solar'} na superfície|Aqui embaixo você está protegido.` : '';
    this.html('alert', al && `${alertIco(al)}<div><b>${al.split('|')[0]}</b><span>${al.split('|')[1]}</span></div>`); $('alert').hidden = !al;
    $('vig').style.opacity = clamp(Math.max((30 - p.o2) / 30, (35 - p.hp) / 35, (12 - p.en) / 20), 0, 1).toFixed(2);
  },

  goal() {
    if (inCave()) return caveGoal() + radioSub();
    const nx = nextSite(); let sub = nx ? `<p class="sub" title="Missão Aurora: siga o losango azul no radar">${ico('gem')}<span>Aurora ${sitesFound()}/${SITES.length}</span></p>` : ''; sub = radioSub() + (ruinSub() || signalSub() || sub);
    const S = G.S, s = SYSTEMS.find((q) => !S.sys[q.id]), n = SYSTEMS.filter((q) => S.sys[q.id]).length, head = `<small class="pips" role="img" aria-label="Nave: ${n} de ${SYSTEMS.length} sistemas" title="Nave: ${n} de ${SYSTEMS.length} sistemas">${ico('ship')}${SYSTEMS.map((q) => `<i class="${S.sys[q.id] ? 'on' : ''}"></i>`).join('')}</small>`;
    if (ign()) return ignGoal(); if (needIgn()) return head + '<b>Abasteça a nave</b>' + tipRow(pic('cilindro') + pic('kit') + '<span>Leve cilindros e kits</span>') + sub;
    if (!s) return head + '<b>Entre na nave e decole</b>' + sub;
    const got = (k) => owned(k) + fedOf(s, k), miss = Object.keys(s.cost).filter((k) => got(k) < s.cost[k]), part = miss.find((k) => ITEMS[k].part);
    const rare = miss.find((k) => RARE.includes(k)), plain = miss.some((k) => k !== rare && !RARE.includes(k)); // o que só existe em um lugar ganha a dica quando o resto já está na mão
    const tip = !miss.length ? tipRow(`${ico('arrow')}${ico('ship')}<span>Leve para a nave</span>`, 'done') : part && (miss.length === 1 || part === 'filtro' || s.id === 'motor') ? tipRow(`${pic(part)}${ico('dot')}<span>Sinal laranja</span>`, 'part') : rare && (!plain || s.id === 'nav') ? tipRare(rare) : { energia: 'silicio', casco: 'titanio', comb: 'gelo' }[s.id] ? tipRare({ energia: 'silicio', casco: 'titanio', comb: 'gelo' }[s.id]) : '';
    const chips = Object.entries(s.cost).map(([k, q]) => { const h = Math.min(got(k), q); return `<span class="chip ${h >= q ? 'ok' : ''}" title="${ITEMS[k].n}"><img src="${ART.icon[k]}" alt=""><em>${ITEMS[k].n}</em><b>${h}/${q}</b></span>`; }).join('');
    return head + `<b title="Consertar">${ico('wrench')}${s.n}</b><span class="chips">${chips}</span>${tip}${sub}`;
  },

  toast(m, img) { const d = document.createElement('div'); d.textContent = Pad.txt(m); if (img) { const i = new Image(); i.src = img; i.alt = ''; d.prepend(i); d.className = 'feat'; } const t = $('toasts'); t.append(d); while (t.children.length > 3) t.firstChild.remove(); setTimeout(() => d.remove(), 3600); },
  saved() { const s = $('saved'); s.classList.remove('on'); void s.offsetWidth; s.classList.add('on'); },

  show(html, cls) { const m = $('modal'); m.className = cls || ''; m.innerHTML = Pad.txt(html); m.hidden = false; const b = m.querySelector('[data-focus]'); if (b) b.focus({ preventScroll: true }); },
  open(name) {
    if (G.mode !== 'play') return; G.panel = name; G.keys.clear(); G.mouse = G.fire = false; G.drilling = false; SFX.drill(false); if (name === 'craft' && G.tip && G.tip.q.id === 'fabricar') this.rec = 'cilindro'; this.page = -1; this.render();
  },
  close() { G.panel = null; $('modal').hidden = true; },
  render() {
    const old = $('modal').querySelector('.panel'), top = old ? old.scrollTop : 0;
    this.show({ ship: () => this.ship(), craft: () => this.craft(), pause: () => this.pause(), keys: () => this.keys(), diff: () => this.diff(), intro: introPanel, site: () => this.site(), mark: markPanel, ruin: ruinPanel, base: basePanel, farm: farmPanel, feats: featPanel, guide: guidePanel, logs: () => this.logs(), radio: radioPanel, map: mapPanel }[G.panel]()); if (G.panel === 'map') MapUI.draw(); const n = $('modal').querySelector('.panel'); if (n) n.scrollTop = top; if (G.panel === 'craft') this.layCraft();
  },

  site() {
    const { i, first } = G.log, s = SITES[i], plan = s.plan && RECIPES.find((r) => r.id === s.plan), next = nextSite();
    const got = Object.entries(s.give).map(([k, n]) => `<span class="chip"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${n}</b></span>`).join('');
    return `<section class="panel small log" role="dialog" aria-label="${s.n}"><h2>${s.n}</h2><div class="diary"><b>${s.day}</b>${s.log.map((t) => `<p>${t}</p>`).join('')}</div>
      ${plan ? `<div class="plan"><img src="${ART.icon[plan.id]}" alt=""><div><h3>Projeto: ${plan.n}</h3><p>${plan.d}. ${G.S.rover ? 'Instale na oficina da base.' : 'Construa o carro lunar na oficina para usar.'}</p></div></div>` : ''}
      ${first ? `<div class="chips got">${got}</div><p>${next ? 'O diário indica outro local. O sinal já está no radar.' : 'Você encontrou todos os locais da Aurora. Os diários voltam com você para a Terra.'}</p>` : ''}
      <button class="go" data-act="close" data-focus>Fechar</button></section>`;
  },
  logs() {
    const done = SITES.filter(siteDone);
    return `<section class="panel" role="dialog" aria-label="Diários"><header><h2>Diários</h2><span>Aurora: ${done.length} de ${SITES.length}</span><button class="x" data-act="close" data-focus>Fechar</button></header>${done.map((s) => `<div class="diary"><h3>${s.n}</h3><b>${s.day}</b>${s.log.map((t) => `<p>${t}</p>`).join('')}</div>`).join('') || '<p>Nada da Aurora por enquanto. Conserte o suporte de vida e siga o losango azul no radar.</p>'}${MARKS.slice(0, G.S.marks).map((m) => `<div class="diary sig"><h3>${m.n}</h3>${m.log.map((t) => `<p>${t}</p>`).join('')}</div>`).join('')}${G.S.ruin.met ? `<div class="diary sig"><h3>O Construtor</h3>${RUIN_LOG.map((t) => `<p>${t}</p>`).join('')}</div>` : ''}</section>`;
  },

  ship() {
    const S = G.S, done = SYSTEMS.filter((s) => S.sys[s.id]).length;
    const rows = SYSTEMS.map((s) => {
      const ok = S.sys[s.id], lock = s.needs && !S.sys[s.needs];
      if (ok && s.id === 'energia' && S.dust > 0.12) return `<li><div><h3>${s.n}</h3><p>Painéis com ${Math.round(S.dust * 100)}% de poeira. A recarga está mais lenta.</p></div><button data-act="wipe">Limpar</button></li>`;
      return `<li class="${ok ? 'done' : ''}"><div><h3>${s.n}</h3><p>${lock ? 'Conserte a energia antes.' : s.fx}</p>${ok ? '' : this.parts(s)}</div>${ok ? '<em>Funcionando</em>' : `<button data-act="repair" data-id="${s.id}" ${canFeed(s) ? '' : 'disabled'}>${canFeed(s) && !canPay(leftOf(s)) ? 'Colocar peças' : 'Consertar'}</button>`}</li>`;
    }).join('');
    const sleepNote = !S.sys.casco ? 'Conserte o casco para dormir aqui.' : canSleep() ? 'Recupera saúde e pula a noite.' : 'Disponível à noite.';
    return `<section class="panel" role="dialog" aria-label="Nave"><header><h2>Nave</h2><span>${done} de ${SYSTEMS.length} sistemas funcionando</span><button class="x" data-act="close" aria-label="Fechar">Fechar</button></header>
      <div class="cols"><ul class="list">${rows}</ul><aside>${oldStash() ? this.depot(S.store, 'Nave', true) : ''}
      ${S.hull > 0 ? `<h4>Estragos</h4><p class="warn">Meteoros danificaram ${Math.round(S.hull)}% da nave. ${S.sys.vida ? 'A recarga está mais lenta. ' : ''}Saia do painel e segure R perto dela, com a chave inglesa.</p>` : ''}
      ${S.sys.vida ? '' : `<h4>O₂ de emergência</h4><p>Restam ${Math.round(S.reserve)} unidades. Depois disso, só consertando o suporte de vida.</p>`}
      <h4>Descanso</h4><p>${sleepNote}</p><button data-act="sleep" ${S.sys.casco && canSleep() ? '' : 'disabled'}>Dormir até amanhecer</button>
      ${radioShip()}
      </aside></div>${allFixed() ? '<footer>' + (ign() ? '<button disabled>Abastecendo: cuide das válvulas lá fora</button>' : needIgn() ? '<button class="go" data-act="launch" data-focus>Abastecer a nave</button>' : '<button class="go" data-act="launch" data-focus>Decolar para a Terra</button>') + (S.ruin.met && !needIgn() ? '<button data-act="launch" data-id="pedra">Decolar levando a pedra viva</button>' : '') + (canStay() ? '<button data-act="stay">Ficar na Lua e cuidar da base</button>' : '') + '</footer>' : ''}</section>`;
  },
  // peças de um sistema: já colocadas / total e, em verde, quantas você tem agora para colocar
  parts(s) {
    const L = leftOf(s);
    return '<span class="chips">' + Object.entries(s.cost).map(([k, n]) => { const add = Math.min(have(k), L[k]); return `<span class="chip ${add >= L[k] ? 'ok' : ''}"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n} <b>${n - L[k]}/${n}</b>${add ? `<u title="Você tem agora">+${add}</u>` : ''}</span>`; }).join('') + '</span>';
  },
  // tabela de materiais do depósito da base; old = sobras do depósito que a nave tinha, só para retirar
  depot(D, place, old) {
    const n0 = load() + (trunkNear() ? trunkLoad() : 0);
    const mv = (k, d, txt) => `<button data-act="${d > 0 ? 'take' : 'put'}" data-id="${k}" data-rep aria-label="${txt} ${ITEMS[k].n}" title="${txt} ${ITEMS[k].n}" ${canMove(k, d) ? '' : 'disabled'}>${d > 0 ? '→' : '←'}</button>`;
    const store = RAW.filter((k) => (old ? D[k] > 0 : !RARE.includes(k) || D[k] || carried(k))).map((k) => `<tr><th scope="row"><img src="${ART.icon[k]}" alt="">${ITEMS[k].n}</th><td>${D[k] || 0}</td><td>${old ? '' : mv(k, -1, 'Guardar')}${mv(k, 1, 'Pegar')}</td><td>${carried(k)}</td></tr>`).join('');
    const spare = takeRoom(), any = RAW.some((k) => D[k] > 0);
    return `<h4>${old ? 'Sobras na nave' : 'Depósito'}</h4>${old ? '<p>A nave não guarda mais materiais. Use ou retire o que ficou aqui.</p>' : ''}<table class="depot"><thead><tr><th scope="col">Material</th><th scope="col">${place}</th><td></td><th scope="col">Você</th></tr></thead><tbody>${store}</tbody></table>
      <p>${spare ? (spare > 1 ? `Cabem mais ${spare}.` : 'Cabe mais 1.') : trunkNear() ? 'Mochila e baú cheios.' : 'Mochila cheia.'}${any && spare ? ' Segure a seta para levar vários.' : ''}</p>${old ? '' : `<button data-act="stash" ${n0 ? '' : 'disabled'}>Guardar tudo (${n0})</button>`}`;
  },

  // ---------- fabricar: grade de ícones; clicar numa receita mostra os detalhes ao lado ----------
  rec: null,
  PIN: '<svg class="pin" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1h6v1.6l-1 .7v3.4l2.3 2V10H8.8v4.2L8 15.6l-.8-1.4V10H3.7V8.7l2.3-2V3.3l-1-.7z"/></svg>',
  LOCK: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2H13v7.5H3V7zm1.8 0h3.4V5a1.7 1.7 0 0 0-3.4 0z"/></svg>',
  // situação da receita: own = já tem, ok = dá para fazer agora, why = o que impede além dos materiais
  recState(r) {
    const S = G.S, c = S.rover, own = r.kind === 'car' ? !!c && !!c.up[r.id] : r.id === 'rover' ? !!c : !!S.up[r.id];
    const why = own ? '' : lockOf(r) || farOf(r) || bitBefore(r) || (r.kind !== 'car' ? '' : !c ? 'Construa o carro lunar antes.' : roverHome() ? '' : 'Traga o carro para perto da oficina.') || (['struct', 'mod'].includes(r.kind) || S.jobs.length < JOB_MAX ? '' : 'A fila está cheia. Espere um item ficar pronto.');
    const busy = !own && r.kind !== 'item' && making(r.id); return { own, busy, why: busy ? '' : why, ok: !own && !busy && !why && canPay(r.cost) };
  },
  craft() {
    const S = G.S, known = (r) => r.kind !== 'car' || hasPlan(r.id), all = RECIPES.filter((r) => known(r) && canHere(r));
    const sel = RECIPES.find((r) => r.id === this.rec && known(r) && (canHere(r) || S.pins.includes(r.id))) || all.find((r) => this.recState(r).ok) || all[0]; this.rec = sel.id;
    const tile = (r) => {
      const q = this.recState(r), pin = S.pins.includes(r.id);
      return `<button class="rec${r === sel ? ' cur' : ''}${q.own || q.busy ? ' own' : q.ok ? ' can' : ''}" data-act="rec" data-id="${r.id}" aria-pressed="${r === sel}" aria-label="${r.n}${q.own ? ', pronto' : q.ok ? ', dá para fazer agora' : ''}${pin ? ', fixada' : ''}">${pin ? this.PIN : ''}${q.own ? '' : `<u class="secs">${secsOf(r.id)} s</u>`}<img src="${ART.icon[r.id]}" alt=""><b>${r.n}</b><span class="mini">${q.own ? '<i class="ok">✓</i>' : q.busy ? `<i class="wait">${ico('clock')}</i>` : Object.entries(r.cost).map(([k, n]) => `<i class="${have(k) >= n ? 'ok' : ''}"><img src="${ART.icon[k]}" alt="">${n}</i>`).join('')}</span></button>`;
    };
    const arrow = (key, d, n) => `<button class="flip${d > 0 ? ' next' : ''}" data-act="flip" data-id="${key}:${d}" aria-label="${n}">${this.ARROW}</button>`;
    const group = (key, title, pick) => `<div class="grp" data-g="${key}"><h4>${title}<small class="pg"></small></h4><div class="row">${arrow(key, -1, 'Anteriores')}<div class="recs">${RECIPES.filter(pick).map((r) => (known(r) ? tile(r) : '<div class="rec lock" title="O projeto está num local da missão Aurora"><span>?</span><b>Projeto perdido</b></div>')).join('')}</div>${arrow(key, 1, 'Próximas')}</div></div>`;
    const note = (txt) => `<div class="grp locked">${this.LOCK}<p>${txt}</p></div>`;
    // só aparece o que dá para fazer onde o jogador está; o resto vira um aviso curto de onde ir
    const bit = (r) => BITS.some((b) => b.id === r.id), C = hasCentral(), W = canWork(), B = C && !!nearBase();
    const shop = W ? group('arma', `Arma e brocas <small>nível ${bitLv()}</small>`, (r) => r.id === 'laser' || bit(r)) + group('traje', 'Melhorias do traje', (r) => r.kind === 'up' && r.id !== 'laser' && !bit(r)) + group('carro', 'Carro lunar', (r) => r.id === 'rover' || r.kind === 'car') : '';
    const site = B ? group('base', 'Base', (r) => r.id === 'central' || r.kind === 'mod') + group('estr', 'Estruturas', (r) => r.kind === 'struct' && r.id !== 'central' && r.id !== 'rover') : C ? '' : group('base', 'Base', (r) => r.id === 'central');
    const notes = (B ? '' : C ? note('<b>Estruturas:</b> só aparecem perto da base.') : note('Construa a <b>Central da base</b> para liberar as estruturas.')) + (W ? '' : hasShop() ? note(`<b>Brocas, laser, melhorias e carro:</b> ${SHOP_FAR()[0].toLowerCase() + SHOP_FAR().slice(1)}`) : note('Construa uma <b>oficina</b> na base para fazer brocas, a pistola a laser, melhorias e o carro.'));
    const groups = shop + group('itens', 'Itens e ferramentas', (r) => r.kind === 'item' || r.kind === 'tool') + site + notes;
    const q = this.recState(sel), pin = S.pins.includes(sel.id), verb = sel.kind === 'struct' || sel.kind === 'mod' ? 'Construir' : sel.kind === 'item' || sel.kind === 'tool' ? 'Fabricar' : 'Instalar';
    const need = Object.entries(sel.cost).map(([k, n]) => { const h = Math.min(have(k), 99); return `<li class="${h >= n ? 'ok' : ''}"><img src="${ART.icon[k]}" alt=""><b>${h}/${n}</b><span>${ITEMS[k].n}</span></li>`; }).join('');
    const where = Object.keys(sel.cost).find((k) => have(k) < sel.cost[k] && (k === 'gelo' || RARE.includes(k))); // onde achar o que falta
    const stock = RAW.filter((k) => !RARE.includes(k) || have(k)).map((k) => `<span title="${ITEMS[k].n}"><img src="${ART.icon[k]}" alt="${ITEMS[k].n}">${have(k)}</span>`).join('');
    return `<section class="panel wide fab" role="dialog" aria-label="Fabricar"><header><h2>Fabricar</h2><div class="stock">${stock}</div><button class="x" data-act="close">Fechar</button></header>
      <div class="craft"><div class="pages">${groups}</div>
      <aside class="recipe"><img src="${ART.icon[sel.id]}" alt=""><h3>${sel.n}</h3><p>${sel.d}</p>${q.own ? '<em>✓ Pronto</em>' : q.busy ? `<em class="wait">${ico('clock')} Sendo feito</em>` : `<ul class="need">${need}</ul>${q.why ? `<p class="warn">${q.why}</p>` : where ? `<p class="where">${rareTip(where)}</p>` : ''}<button class="go" data-act="craft" data-id="${sel.id}" ${q.ok ? '' : 'disabled'}>${verb}<small>${ico('clock')}${secsOf(sel.id)} s</small></button><button data-act="pin" data-id="${sel.id}" class="${pin ? 'on' : ''}" aria-pressed="${pin}">${this.PIN}${pin ? 'Desfixar' : 'Fixar na tela'}</button>`}</aside><div class="foot"><div id="fila" aria-label="Fila de fabricação">${this.cache.fila = queueHtml()}</div><div class="sect"><button data-act="sect" data-id="-1" aria-label="Categorias anteriores">${this.ARROW}</button><div class="dots"></div><button data-act="sect" data-id="1" aria-label="Próximas categorias">${this.ARROW}</button></div></div></div></section>`;
  },
  ARROW: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4.5 8 12l7.5 7.5"/></svg>',
  // Cada categoria é uma fileira com as próprias setas. at = em que parte de cada fileira o jogador está; cat = a fileira das setas do teclado.
  // Fileiras que não cabem na altura vão para outra página de categorias (page; -1 = a da receita escolhida). Nada rola.
  page: -1, book: [], rows: {}, at: {}, cat: '',
  layCraft() {
    const m = $('modal'), P = m.querySelector('.pages'); if (!P) return; const panel = m.querySelector('.panel'), craft = m.querySelector('.craft'), aside = m.querySelector('.recipe'), foot = m.querySelector('.foot');
    const box = getComputedStyle(panel), max = /px$/.test(box.maxHeight) ? Math.min(parseFloat(box.maxHeight), innerHeight) : panel.offsetHeight, z = panel.offsetHeight ? panel.getBoundingClientRect().height / panel.offsetHeight : 1;
    const H = Math.floor(max - (craft.getBoundingClientRect().top - panel.getBoundingClientRect().top) / z - foot.offsetHeight - parseFloat(box.paddingBottom) - 8), gap = parseFloat(getComputedStyle(P).rowGap) || 0;
    const cut = (cols) => {
      P.style.height = ''; P.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`; P.classList.toggle('two', cols > 1); this.rows = {}; for (const e of P.querySelectorAll('.grp, .rec')) e.hidden = false;
      for (const g of P.querySelectorAll('.grp[data-g]')) {
        const R = g.querySelector('.recs'), tiles = R.children; R.style.height = R.style.gridTemplateColumns = ''; const n = Math.max(1, Math.floor((R.clientWidth + 6) / ((cols > 1 ? 68 : Touch.on ? 78 : 88) + 6)));
        R.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`; R.style.height = Math.max(...[...tiles].map((t) => t.offsetHeight)) + 'px'; this.rows[g.dataset.g] = { n, pages: Math.ceil(tiles.length / n) };
      }
      const pages = [[]], hs = [0]; let line = [], y = 0;
      const put = () => { if (!line.length) return; const h = Math.max(...line.map((g) => g.offsetHeight)); if (y && y + gap + h > H) { pages.push([]); hs.push(0); y = 0; } y += (y ? gap : 0) + h; pages[pages.length - 1].push(...line); hs[hs.length - 1] = y; line = []; };
      for (const g of P.children) { if (!g.dataset.g) { put(); line = [g]; put(); continue; } line.push(g); if (line.length === cols) put(); } put(); return [pages, hs];
    };
    let [pages, hs] = cut(1); if (pages.length > 1 && P.clientWidth >= 440) { const q = cut(2); [pages, hs] = q[0].length < pages.length ? q : cut(1); }
    this.book = pages; P.style.height = Math.min(H, Math.max(...hs, aside.offsetHeight - foot.offsetHeight - 8)) + 'px';
    if (this.page < 0) { // ao abrir, a receita escolhida aparece
      const t = [...P.querySelectorAll('.rec')].find((e) => e.dataset.id === this.rec), g = t && t.closest('.grp'); this.page = g ? Math.max(0, pages.findIndex((q) => q.includes(g))) : 0;
      if (g) { this.cat = g.dataset.g; this.at[this.cat] = Math.floor([...t.parentNode.children].indexOf(t) / this.rows[this.cat].n); }
    }
    this.showPage();
  },
  showPage() {
    const m = $('modal'), n = this.book.length; this.page = clamp(this.page, 0, n - 1); const cur = this.book[this.page], cats = cur.filter((g) => g.dataset.g); if (cats.length && !cats.some((g) => g.dataset.g === this.cat)) this.cat = cats[0].dataset.g;
    for (const g of m.querySelectorAll('.grp')) {
      g.hidden = !cur.includes(g); const k = g.dataset.g; if (!k) continue; const r = this.rows[k], i = this.at[k] = clamp(this.at[k] || 0, 0, r.pages - 1);
      [...g.querySelector('.recs').children].forEach((t, j) => { t.hidden = Math.floor(j / r.n) !== i; }); const [a, b] = g.querySelectorAll('.flip'); a.disabled = i === 0; b.disabled = i === r.pages - 1;
      g.querySelector('.pg').textContent = r.pages > 1 ? `${i + 1}/${r.pages}` : ''; g.classList.toggle('on', k === this.cat);
    }
    const s = m.querySelector('.sect'), [a, b] = s.querySelectorAll('button'); s.hidden = n < 2; a.disabled = this.page === 0; b.disabled = this.page === n - 1; m.querySelector('.dots').innerHTML = this.book.map((_, i) => `<i class="${i === this.page ? 'on' : ''}"></i>`).join('');
  },
  // passa uma fileira para o lado; sem dizer qual, a do botão escolhido no controle ou a marcada
  flip(d, key) {
    if (G.panel !== 'craft') return; const f = Pad.on && Pad.el && Pad.el.closest && Pad.el.closest('.grp[data-g]'), k = key || (f ? f.dataset.g : this.cat), r = this.rows[k]; if (!r) return;
    this.cat = k; const was = this.at[k] || 0; this.at[k] = clamp(was + d, 0, r.pages - 1); if (this.at[k] !== was) SFX.play('rung'); this.showPage();
  },
  // troca a página de categorias
  sect(d) { if (G.panel !== 'craft') return; const was = this.page; this.page = clamp(was + d, 0, this.book.length - 1); if (this.page !== was) { SFX.play('rung'); this.showPage(); } },
  // marca a categoria de cima ou de baixo
  pickCat(d) { const L = this.book.flat().filter((g) => g.dataset.g), i = clamp(L.findIndex((g) => g.dataset.g === this.cat) + d, 0, L.length - 1); if (!L[i]) return; this.cat = L[i].dataset.g; this.page = this.book.findIndex((q) => q.includes(L[i])); this.showPage(); },
  // receitas fixadas, embaixo do radar; clicar abre a receita
  pins() {
    return G.S.pins.map((id) => {
      const r = RECIPES.find((q) => q.id === id), got = (k) => Math.max(have(k), owned(k)), ok = Object.keys(r.cost).every((k) => got(k) >= r.cost[k]);
      return `<button class="${ok ? 'ok' : ''}" data-act="seerec" data-id="${id}" title="${r.n}" aria-label="${r.n}, receita fixada"><img src="${ART.icon[id]}" alt="">${Object.entries(r.cost).map(([k, n]) => `<span class="${got(k) >= n ? 'ok' : ''}"><img src="${ART.icon[k]}" alt="${ITEMS[k].n}">${Math.min(got(k), n)}/${n}</span>`).join('')}</button>`;
    }).join('');
  },

  KEYS: '<dl class="keys"><dt>W A S D</dt><dd>Andar</dd><dt>E</dt><dd>Interagir (segure para minerar)</dd><dt>Mouse</dt><dd>Mover a câmera e olhar em volta</dd><dt>Botão direito</dt><dd>Interagir, extrair (segure) e construir</dd><dt>Botão esquerdo</dt><dd>Atirar com a pistola a laser (segure)</dd><dt>Roda</dt><dd>Aproximar e afastar</dd><dt>Espaço</dt><dd>Saltar. No carro com broca, segure para minerar</dd><dt>F</dt><dd>Atirar com mira automática</dd><dt>R</dt><dd>Consertar o traje, a nave e as construções (segure). Junto do carro, pôr uma bateria nele</dd><dt>C</dt><dd>Fabricar e construir</dd><dt>T</dt><dd>Rádio</dd><dt>M</dt><dd>Mapa</dd><dt>1 a 4</dt><dd>Usar suprimentos</dd><dt>5</dt><dd>Acender sinalizador</dd><dt>Esc</dt><dd>Pausar</dd></dl>',
  // cartões de dificuldade: no menu começam um jogo novo; na pausa trocam a da partida atual
  diff() {
    const play = G.mode === 'play', cur = play ? G.S.diff : 'normal', s = play ? null : Save.peek(this.into);
    const cards = Object.entries(DIFFS).map(([k, v]) => `<button data-act="${play ? 'setdiff' : 'start'}" data-id="${k}" class="${k === cur ? 'cur' : ''}" ${k === cur ? 'data-focus' : ''}><b>${v.n}${play && k === cur ? ' <em>atual</em>' : ''}</b><span>${v.d}</span></button>`).join('');
    return `<section class="panel small" role="dialog" aria-label="Dificuldade"><h2>${play ? 'Dificuldade' : 'Novo jogo'}</h2>${s ? `<p class="warn">Escolher uma dificuldade apaga a ${saveName(this.into)}${s.bad ? '' : ` (dia ${saveDay(s)})`}.</p>` : ''}<div class="diffs">${cards}</div>${play ? '<p>A troca vale a partir de agora.</p>' : '<p>Você pode trocar depois, na pausa.</p>'}<button data-act="${play ? 'open' : 'menu'}" data-id="pause">Voltar</button></section>`;
  },
  keys() { return `<section class="panel cmds" role="dialog" aria-label="Comandos"><h2>${Touch.on ? 'Comandos do toque' : Pad.on ? 'Comandos do controle' : 'Teclado e mouse'}</h2>${Touch.on ? Touch.help() : Pad.on ? Pad.help() : this.KEYS}<button class="go" data-act="open" data-id="pause" data-focus>Voltar</button></section>`; },
  pause() {
    return `<section class="panel small pausa" role="dialog" aria-label="Pausa"><h2>Pausa</h2><p>O jogo salva sozinho quando você está na nave ou em um abrigo.</p>${cloudPause()}<button class="go" data-act="close" data-focus>Continuar</button><div class="vols">${[['m', 'Música'], ['s', 'Efeitos']].map(([k, n]) => `<label>${n}<input type="range" min="0" max="10" step="1" value="${SFX.vol[k]}" data-vol="${k}"></label>`).join('')}<button data-act="mute">${SFX.muted ? 'Ligar o som' : 'Desligar o som'}</button></div><div class="duo"><button data-act="guide">Guia</button><button data-act="open" data-id="keys">Comandos</button><button data-act="open" data-id="diff">Dificuldade: ${DIFFS[G.S.diff].n}</button><button data-act="open" data-id="logs">Diários e mensagens (${sitesFound() + G.S.marks})</button><button data-act="feats">Conquistas (${featCount()} de ${FEATS.length})</button><button data-act="gfx">Imagem: ${Quality.NAMES[Quality.pref]}</button>${canFull() ? '<button data-act="full">Tela cheia</button>' : ''}${tutOn() ? '<button data-act="skiptut">Pular tutorial</button>' : ''}</div><button data-act="menu">Sair para o menu</button></section>`;
  },
  title() {
    document.body.classList.remove('playing'); G.mode = 'title'; if (this.update()) return; this.checkVersion(); Cloud.peek(); if (G.SW) G.W = G.SW; const s = Save.read() || Save.toLast(), many = Save.all().some((q) => q);
    this.show(`<div class="home"><h1>Lost in<br>Moon</h1><p>Sobreviva na Lua. Conserte a nave. Volte para casa.</p><nav>${this.newer ? `<button class="go" data-act="update">Atualizar o jogo (versão ${this.newer})</button>` : ''}${s ? `<button class="go" data-act="continue" data-focus>Continuar (dia ${saveDay(s)}${s.diff && s.diff !== 'normal' ? ', ' + DIFFS[s.diff].n.toLowerCase() : ''})</button>` : ''}<button class="${s ? '' : 'go'}" data-act="new">Novo jogo</button><button data-act="saves">${many ? 'Partidas salvas' : 'Abrir partida salva'}</button>${Cloud.on() && !Cloud.linked() ? '<button data-act="gin">Entrar com Google</button>' : ''}<button data-act="guide">Guia</button><button data-act="feats">Conquistas e finais</button>${canFull() ? '<button data-act="full">Tela cheia</button>' : ''}</nav><small>Versão ${VERSION}${this.updated() ? ', atualizada agora' : ''}${Cloud.on() ? `. ${PRIVACY}` : ''}${Cloud.linked() ? `<br>${esc(Cloud.status())}` : ''}</small></div>`, 'clear');
  },
  dead(cause) {
    document.body.classList.remove('playing');
    setTimeout(() => { if (G.mode === 'dead') this.show(`<section class="panel small" role="dialog" aria-label="Fim"><h2>Você não resistiu</h2><p>${DEATHS[cause]} Você chegou ao dia ${dayNum()}.</p><button class="go" data-act="continue" data-focus>Voltar ao último ponto salvo</button><button data-act="menu">Sair para o menu</button></section>`); }, 2400);
  },
  end() {
    document.body.classList.remove('playing'); setTimeout(() => { if (G.mode === 'end' && $('modal').hidden) this.show(endPanel(), 'clear'); }, G.ending === 'ficar' ? 3500 : 6500);
  },

  boot(state, intro) {
    this.show('<div class="home"><p>Preparando a superfície da Lua…</p></div>', 'clear');
    this.booting = true; Cloud.from = state.at ? { i: Save.slot, at: state.at, t: Date.now() } : null;
    setTimeout(() => {
      this.booting = false; if (Cloud.swap) { state = Cloud.swap; Cloud.swap = null; } try { startGame(state); } catch (e) { console.error(e); this.title(); this.toast('Não foi possível abrir esta partida.'); return; }
      this.close(); if (intro) { save(); this.open('intro'); } else Cloud.wait();
    }, 60);
  },
  leaveQuiet() { this.close(); SFX.drill(false); document.body.classList.remove('playing'); G.mode = 'title'; },
  leaveGame() { if (G.mode === 'play' && G.S && inShip()) save(); this.close(); SFX.drill(false); document.body.classList.remove('playing'); G.mode = 'title'; },
  act(a, id) {
    if (cloudAct(a, id)) return; if (G.mode === 'title' && savesAct(a, id)) return; if (G.mode === 'play' && radioAct(a)) return;
    switch (a) {
      case 'start': { const seed = Save.all().some((q) => q) ? (Math.random() * 1e9) | 0 : G.W.seed; Save.slot = this.into; this.boot(newState(seed, id), true); return; }
      case 'setdiff': G.S.diff = id; noteDiff(id); SFX.play('craft'); this.open('pause'); return;
      case 'continue': { const s = Save.read(); if (s) this.boot(s); else this.title(); return; }
      case 'menu': this.leaveGame(); this.title(); if (Cloud.dirty) Cloud.flush(); return;
      case 'close': this.close(); return;
      case 'feats': if (G.mode === 'play') this.open('feats'); else this.show(featPanel(), G.mode === 'end' ? '' : 'clear'); return;
      case 'guide': if (G.mode === 'play') this.open('guide'); else this.show(guidePanel(), 'clear'); return;
      case 'full': fullScreen(); return;
      case 'update': location.reload(); return;
      case 'skiptut': skipTut(); break;
      case 'notut': G.S.tut = -1; save(); this.close(); return;
      case 'endback': this.show(endPanel(), 'clear'); return;
      case 'stay': stay(); return;
      case 'goon': goOn(); return;
      case 'map': if (G.mode === 'play' && !G.panel) openMap(); return;
      case 'unflag': MapUI.unset(); return;
      case 'radio': if (G.mode === 'play' && !G.panel) openRadio(); return;
      case 'open': this.open(id); return;
      case 'use': useItem(id); return;
      case 'repair': repair(id); break;
      case 'craft': craft(id); break;
      case 'rec': this.rec = id; break;
      case 'flip': { const [k, d] = id.split(':'); this.flip(+d, k); return; }
      case 'sect': this.sect(+id); return;
      case 'pin': togglePin(id); break;
      case 'seerec': if (G.mode !== 'play' || G.panel) return; this.rec = id; this.open('craft'); return;
      case 'stash': stash(); break;
      case 'wipe': wipe(G.S, MID, MID, 5); break;
      case 'take': moveItem(id, 1); break;
      case 'put': moveItem(id, -1); break;
      case 'plant': plant(id); break;
      case 'uproot': uproot(); break;
      case 'sleep': sleep(); return;
      case 'launch': launch(id === 'pedra'); return;
      case 'mute': SFX.toggle(); break;
      case 'gfx': Quality.cycle(); break;
    }
    if (G.panel) this.render();
  },
};

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.code; if (G.mode !== 'play') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && !G.panel) e.preventDefault();
  if (G.panel === 'map' && MapUI.key(e)) return;
  if (e.repeat) return; SFX.start(); if (G.panel === 'craft' && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(c)) return UI.flip(c === 'ArrowLeft' || c === 'KeyA' ? -1 : 1);
  if (G.panel === 'craft' && ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(c)) return UI.pickCat(c === 'ArrowUp' || c === 'KeyW' ? -1 : 1);
  if (G.panel === 'keys' && c === 'Escape') return UI.open('pause');
  if (G.panel) { if (c === 'Escape' || (c === 'KeyC' && G.panel === 'craft') || (c === 'KeyT' && G.panel === 'radio') || (c === 'KeyM' && G.panel === 'map') || (c === 'KeyE' && (G.panel === 'ship' || ['site', 'mark', 'base', 'farm'].includes(G.panel)))) UI.close(); return; }
  G.keys.add(c);
  if (c === 'Escape') { if (G.place) G.place = null; else UI.open('pause'); }
  else if (c === 'KeyC') UI.open('craft');
  else if (c === 'KeyT') openRadio();
  else if (c === 'KeyM') openMap();
  else if (c === 'KeyF') gunHint();
  else if (c === 'KeyR') pressFuel();
  else if (c === 'KeyE') pressInteract();
  else if (c === 'Space') hop();
  else if (/^Digit[1-5]$/.test(c)) useItem(QUICK[+c[5] - 1]);
});
addEventListener('keyup', (e) => G.keys.delete(e.code));
addEventListener('blur', () => { G.keys.clear(); G.mouse = G.fire = false; if (G.mode === 'play' && !G.panel) { Cloud.held = Cloud.asking; UI.open('pause'); } });
let wheelT = 0; addEventListener('wheel', (e) => { if (G.panel !== 'craft' || performance.now() - wheelT < 220 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 8) return; wheelT = performance.now(); const d = (e.deltaY || e.deltaX) > 0 ? 1 : -1, g = e.target.closest && e.target.closest('.grp[data-g]'); if (g) UI.flip(d, g.dataset.g); else UI.sect(d); }, { passive: true });
addEventListener('resize', () => { if (G.panel === 'craft') UI.layCraft(); });
setInterval(() => { if (!document.hidden) UI.checkVersion(); }, 300000); // o jogo aberto por muito tempo também descobre versões novas
document.addEventListener('visibilitychange', () => { if (!document.hidden && G.mode) UI.checkVersion(); });
addEventListener('pointerdown', () => SFX.start()); // o navegador só libera som depois do primeiro clique
addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.vol; if (!k) return; SFX.start(); SFX.setVol(k, +e.target.value); const b = document.querySelector('.vols button'); if (b) b.textContent = 'Desligar o som'; });
addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.vol === 's') SFX.play('get'); });

function frame(now) {
  const ms = now - (frame.last || now), dt = Math.min(0.25, ms / 1000); frame.last = now;
  if (innerWidth !== View.w || innerHeight !== View.h) { View.resize(); Touch.check(); } // alguns celulares avisam tarde que a tela virou
  if (Touch.turn) { requestAnimationFrame(frame); return; } Quality.frame(ms);
  for (let r = dt; r > 0.0005; r -= 0.05) step(Math.min(0.05, r)); // quadro demorado vira vários passos: o jogo não entra em câmera lenta
  View.draw(dt); if (G.S && G.mode !== 'title') UI.hud(); requestAnimationFrame(frame);
}

addEventListener('DOMContentLoaded', () => {
  const s = Save.toLast(); G.SW = G.W = makeWorld(s ? s.seed : (Math.random() * 1e9) | 0, !s || s.big ? 1 : 0);
  ART.init(); FX.init(); ART.initRover(); ART.initSites(); ART.initCaves(); ART.initMystery(); ART.initLife(); ART.initRuin(); ART.initIgn(); ART.initNight(); ART.initCombat(); ART.initMap(); ART.initFarm(); ART.initRegions(); View.init(); Quality.init(); UI.init();
  initMouse(View.cv);
  View.cv.addEventListener('wheel', (e) => { View.zoomUser = clamp(View.zoomUser * (e.deltaY > 0 ? 0.92 : 1.08), 0.7, 1.5); }, { passive: true });
  Touch.init(); requestAnimationFrame(frame);
});
