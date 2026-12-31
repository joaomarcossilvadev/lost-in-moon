'use strict';
// Partidas na conta Google: uma cópia das três partidas e das conquistas na pasta reservada a aplicativos do Google Drive do jogador.
// Essa pasta só é vista por este jogo, e o jogo não enxerga mais nada do Drive. Não há servidor: o navegador fala direto com o Google.
// O arquivo é { jogo, v, slots: [{ at, s: partida } ou { at, del: 1 } ou null], feitos }.
// link.base guarda o `at` de cada espaço na última sincronização: comparando com ele dá para saber que lado mudou.

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hhmm = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; };

const Cloud = {
  // ID do cliente OAuth criado no Google Cloud (termina em .apps.googleusercontent.com). É público. Vazio = o jogo não mostra nada do Google.
  id: '1057404323775-qsbj16ecr9m6mvhb0p7b00856f66s3m2.apps.googleusercontent.com',
  SCOPE: 'https://www.googleapis.com/auth/drive.appdata', FILE: 'lost-in-moon.json', KEY: 'lost-in-moon-nuvem', PASS: 'lost-in-moon-passe', API: 'https://www.googleapis.com/', GAP: 45000,
  tok: '', exp: 0, busy: null, err: '', dirty: false, mute: false, skip: false, told: false, timer: 0, last: 0, lk: null, lib: null, copy: null, md5: '', clash: [], redo: null,
  asking: false, held: false, from: null, swap: null, ahead: false, tried: 0, read: false, // entrada em andamento; pausa aberta por ela; partida aberta e quando; partida mais nova que chegou

  on() { return !!this.id && location.protocol.startsWith('http'); },
  link() {
    if (!this.lk) { let d = null; try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch { /* registro ilegível: começa de novo */ } d = d && typeof d === 'object' ? d : {};
      this.lk = { on: d.on ? 1 : 0, who: String(d.who || ''), mail: String(d.mail || ''), file: String(d.file || ''), base: Array.from({ length: SLOTS }, (_, i) => (d.base && Number.isFinite(d.base[i]) ? d.base[i] : 0)) }; }
    return this.lk;
  },
  keep() { try { localStorage.setItem(this.KEY, JSON.stringify(this.link())); } catch { /* armazenamento indisponível */ } },
  linked() { return this.on() && !!this.link().on; },
  // O passe do Google vale cerca de uma hora. Fica neste navegador até vencer, para recarregar a página não pedir a conta de novo.
  live() {
    if (!this.read) { this.read = true; try { const q = JSON.parse(localStorage.getItem(this.PASS)); if (q && this.linked() && typeof q.t === 'string' && q.e > Date.now() && q.e < Date.now() + 7200000) { this.tok = q.t; this.exp = q.e; } else if (q) this.drop(); } catch { /* registro ilegível: pede de novo */ } }
    return !!this.tok && Date.now() < this.exp;
  },
  drop() { this.tok = ''; this.exp = 0; try { localStorage.removeItem(this.PASS); } catch { /* armazenamento indisponível */ } },

  // ---------- entrada ----------
  load() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return this.lib = this.lib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => ok(); s.onerror = () => { this.lib = null; s.remove(); no(new Error('Sem conexão com o Google.')); }; document.head.append(s); });
  },
  // abre a janela do Google; precisa vir de um clique. Se a conta já autorizou, a janela fecha sozinha
  enter() {
    return new Promise((ok, no) => {
      const O = google.accounts.oauth2, k = this.link(), fail = (m) => no(new Error(m));
      O.initTokenClient({ client_id: this.id, scope: this.SCOPE, ...(k.mail ? { login_hint: k.mail } : {}),
        callback: (r) => { if (r.error || !r.access_token) return fail('O Google não liberou o acesso.'); if (!O.hasGrantedAllScopes(r, this.SCOPE)) return fail('Falta marcar a permissão para o jogo guardar os próprios dados.'); this.tok = r.access_token; this.exp = Date.now() + (+r.expires_in || 3600) * 1000 - 60000; this.read = true; this.told = false; try { localStorage.setItem(this.PASS, JSON.stringify({ t: this.tok, e: this.exp })); } catch { /* sem guardar, só vale até fechar */ } ok(); },
        error_callback: (e) => fail(e && e.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Libere janelas deste site e tente de novo.' : 'A janela do Google foi fechada antes de terminar.') }).requestAccessToken({ prompt: '' });
    });
  },
  async connect() {
    this.err = '';
    try {
      if (!this.live()) { await this.load(); await this.enter(); }
      await this.sync(); const k = this.link(); k.on = 1; this.skip = false; this.keep();
      if (!k.who) { try { const u = (await (await this.call('drive/v3/about?fields=user(displayName,emailAddress)')).json()).user; k.who = String(u.displayName || ''); k.mail = String(u.emailAddress || ''); this.keep(); } catch { /* o nome é só um enfeite */ } }
    } catch (e) { this.err = e.message; throw e; }
  },
  // menu: com o passe ainda valendo, confere em silêncio; vencido, deixa a biblioteca pronta para o próximo clique
  peek() { if (!this.linked()) return; if (!this.live()) { this.load().catch(() => {}); return; } if (this.busy || Date.now() - Math.max(this.tried, this.last) < 60000) return; this.tried = Date.now(); this.flush(); },
  // renova o passe sem parar o jogador; precisa vir de um clique
  quiet() {
    if (this.asking) return; this.asking = true; this.held = false;
    this.connect().catch(() => { this.skip = true; UI.toast('Sem ligação com o Google. O progresso fica neste aparelho.'); }).then(() => { this.asking = false; if (this.held && G.panel === 'pause') UI.close(); this.held = false; this.fresh(); });
  },
  // a partida abriu com a janela do Google na frente: espera pausada
  wait() { if (this.asking && !document.hasFocus() && G.mode === 'play' && !G.panel) { this.held = true; UI.open('pause'); } },
  // o Google tinha a mesma partida mais adiantada e o jogador acabou de abrir a daqui: troca
  trade() { if (UI.booting) return; const s = this.swap; this.swap = null; if (!s || G.mode === 'title') return; UI.leaveQuiet(); UI.toast('Abrindo o progresso mais novo, do Google.'); UI.boot(s); },
  leave() { this.drop(); clearTimeout(this.timer); this.timer = 0; Object.assign(this, { tok: '', exp: 0, dirty: false, err: '', copy: null, md5: '', clash: [], last: 0 }); this.lk = { on: 0, who: '', mail: '', file: '', base: Array(SLOTS).fill(0) }; this.keep(); },

  // ---------- arquivo no Drive ----------
  async call(path, opt = {}) {
    let r; try { r = await fetch(this.API + path, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + this.tok } }); } catch { throw new Error('Sem conexão com o Google.'); }
    if (r.status === 401) { this.drop(); throw new Error('A entrada no Google expirou.'); }
    if (!r.ok) throw new Error(r.status === 403 ? 'O Google recusou o acesso. Tente de novo mais tarde.' : `O Google respondeu com erro ${r.status}.`);
    return r;
  },
  async pull() {
    const k = this.link(), q = await (await this.call(`drive/v3/files?spaces=appDataFolder&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id,md5Checksum)&q=${encodeURIComponent(`name='${this.FILE}'`)}`)).json(), f = q.files && q.files[0];
    if (!f || f.id !== k.file) { k.base = Array(SLOTS).fill(0); this.copy = null; k.file = f ? f.id : ''; this.keep(); } // primeira vez, outra conta ou arquivo apagado: nada em comum ainda
    if (!f) return { jogo: 'lost-in-moon', v: 1, slots: Array(SLOTS).fill(null), feitos: { f: {}, e: {} } };
    if (this.copy && this.md5 && this.md5 === f.md5Checksum) return this.copy;
    let d = null; try { d = JSON.parse(await (await this.call(`drive/v3/files/${encodeURIComponent(f.id)}?alt=media`)).text()); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
    if (d && d.v > 1) throw new Error('A cópia no Google é de uma versão mais nova do jogo. Atualize a página.');
    if (!d || d.jogo !== 'lost-in-moon' || !Array.isArray(d.slots)) throw new Error('A cópia no Google está danificada. Nada foi alterado.');
    this.md5 = f.md5Checksum || ''; return this.copy = d;
  },
  async push(d) {
    const k = this.link(), body = JSON.stringify(d); let r;
    if (k.file) r = await this.call(`upload/drive/v3/files/${encodeURIComponent(k.file)}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    else { const b = 'lim' + Math.random().toString(36).slice(2), part = (t) => `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${t}\r\n`; r = await this.call('upload/drive/v3/files?uploadType=multipart&fields=id,md5Checksum', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: part(JSON.stringify({ name: this.FILE, parents: ['appDataFolder'] })) + part(body) + `--${b}--` }); }
    const f = await r.json(); k.file = f.id; this.md5 = f.md5Checksum || ''; this.copy = d;
  },

  // ---------- sincronização ----------
  sync() { return this.busy = this.busy || this.run().finally(() => { this.busy = null; this.trade(); }); },
  async run() {
    clearTimeout(this.timer); this.timer = 0; const far = await this.pull(), k = this.link(); this.dirty = false;
    const d = { ...far, slots: Array.from({ length: SLOTS }, (_, i) => far.slots[i] || null) }, base = [...k.base], now = Date.now(); let up = false, got = false; this.clash = [];
    // daqui até o envio nada espera a rede, então a partida não muda no meio da comparação
    for (let i = 0; i < SLOTS; i++) {
      const loc = Save.peek(i), R = d.slots[i]; if ((loc && loc.bad) || (R && !Number.isFinite(R.at))) continue; // o que não dá para ler fica como está
      const s = R && !R.del ? R.s : null, A = loc ? loc.at || 1 : 0, C = R ? R.at : 0, B = k.base[i], used = (G.mode !== 'title' || !!UI.booting) && i === Save.slot, f = this.from, young = used && !!f && f.i === i && f.at === B && now - f.t < 30000;
      const send = () => { d.slots[i] = { at: A, s: loc }; base[i] = A; up = true; };
      const take = () => { if (used && !young) { if (!this.ahead) { this.ahead = true; UI.toast('No Google há um progresso mais novo desta partida. Volte ao menu para abrir.'); } return; } const q = Save.parse(JSON.stringify({ jogo: 'lost-in-moon', partida: s })); if (q.err) { this.err = `A ${saveName(i)} do Google não pôde ser aberta nesta versão.`; return; } q.state.at = C; localStorage.setItem(Save.key(i), JSON.stringify(q.state)); base[i] = k.base[i] = C; got = true; if (used) this.swap = q.state; };
      if (!loc && !s) base[i] = C;
      else if (!loc) { if (B && C === B) { d.slots[i] = { at: now, del: 1 }; base[i] = now; up = true; } else take(); }   // apagada aqui, ou nova no Google
      else if (!s) { if (R && A === B) { if (!used) { localStorage.removeItem(Save.key(i)); base[i] = k.base[i] = C; got = true; } } else send(); } // apagada em outro aparelho, ou nova aqui
      else if (A === C) base[i] = C;
      else if (A === B || (young && C !== B)) take();
      else if (C === B) send();
      else if (!used) this.clash.push({ i, loc, s, A, C }); // os dois lados mudaram: o jogador escolhe
      else if (!this.ahead) { this.ahead = true; UI.toast('Esta partida também avançou em outro aparelho. Ao voltar ao menu, escolha qual vale.'); }
    }
    const L = Log.get(), F = d.feitos && typeof d.feitos === 'object' ? d.feitos : {}; d.feitos = { ...F, f: { ...F.f }, e: { ...F.e } }; let more = false;
    for (const [g, list] of [['f', FEATS], ['e', ENDS]]) for (const { id } of list) { const a = !!L[g][id], c = !!d.feitos[g][id]; if (a && !c) { d.feitos[g][id] = 1; up = true; } if (c && !a) { L[g][id] = 1; more = true; } }
    if (more) { this.mute = true; Log.save(); this.mute = false; }
    if (got && G.mode === 'title') Save.toLast();
    try { if (up) await this.push(d); } catch (e) { this.dirty = true; throw e; }
    k.base = base; this.last = Date.now(); this.keep(); return got;
  },
  // algo foi salvo neste aparelho: manda em seguida, sem mandar toda hora
  touch() {
    if (this.mute || !this.linked()) return; this.dirty = true;
    if (!this.live()) { if (!this.told && G.mode === 'play' && !this.skip) { this.told = true; UI.toast('O Google está desconectado. Para enviar seu progresso, abra a pausa.'); } return; }
    if (!this.timer) this.timer = setTimeout(() => this.flush(), clamp(this.last + this.GAP - Date.now(), 1500, this.GAP));
  },
  // falhas daqui não atrapalham o jogo: tenta de novo na próxima vez que ele salvar
  flush() { clearTimeout(this.timer); this.timer = 0; if (this.linked() && this.live()) this.sync().then(() => { this.err = ''; }, (e) => { this.err = e.message; }).then(() => this.fresh()); },
  // refaz a tela aberta com o que mudou
  fresh() {
    if (G.panel === 'pause') return UI.render(); if (G.mode !== 'title' || UI.booting) return; const home = document.querySelector('.home nav'); if (!home && !document.querySelector('.saves .slots')) return;
    if (this.clash.length) { this.redo = () => UI.title(); UI.show(clashPanel(), 'clear'); } else if (home) UI.title(); else if (SaveUI.ask < 0 && !SaveUI.swap) UI.show(savesPanel(), 'clear');
  },
  status() { return !this.linked() ? '' : this.asking ? 'Google: conferindo sua conta…' : this.busy ? 'Google: enviando…' : this.err ? `Google: ${this.err}` : this.clash.length ? 'Google: falta escolher qual partida vale.' : this.dirty ? 'Google: falta enviar o último progresso.' : this.last ? `Google: tudo salvo às ${hhmm(this.last)}.` : 'Google: conta conectada.'; },
};

// ---------- telas ----------
const PRIVACY = '<a href="privacidade.html" target="_blank" rel="noopener">Privacidade</a>';
// caixa na tela de partidas salvas
function cloudBox() {
  if (!Cloud.on()) return ''; const k = Cloud.link();
  if (!k.on) return `<div class="gbox"><div><h3>Salvar na conta Google</h3><p>As partidas e conquistas acompanham você em qualquer aparelho. O jogo só vê os próprios dados. ${PRIVACY}</p>${Cloud.err ? `<p class="warn">${esc(Cloud.err)}</p>` : ''}</div><button class="go" data-act="gin">Entrar com Google</button></div>`;
  return `<div class="gbox"><div><h3>${k.who ? `Google: ${esc(k.who)}` : 'Conta Google conectada'}</h3><p class="${Cloud.err ? 'warn' : ''}">${esc(Cloud.status().replace('Google: ', '').replace(/^./, (c) => c.toUpperCase()))}</p></div><div class="acts"><button data-act="gin">Sincronizar</button><button data-act="gout">Desconectar</button></div></div>`;
}
// linha na pausa
const cloudPause = () => (Cloud.linked() ? `<p class="gline">${esc(Cloud.status())}${Cloud.live() ? '' : ' <button data-act="gnow">Enviar ao Google</button>'}</p>` : '');
function cloudWait() {
  UI.show(`<section class="panel small" role="dialog" aria-label="Google"><h2>${Cloud.err ? 'Não deu para sincronizar' : 'Conferindo suas partidas no Google…'}</h2><p>${Cloud.err ? esc(Cloud.err) : 'Se aparecer uma janela do Google, confirme sua conta nela.'}</p>${Cloud.err ? '<button class="go" data-act="gagain" data-focus>Tentar de novo</button>' : ''}<button data-act="gskip">Jogar sem sincronizar</button></section>`, 'clear');
}
function clashPanel() {
  const { i, loc, s } = Cloud.clash[0], card = (t, q, id) => `<li class="slot"><div><h3>${t}: dia ${saveDay(q) || '?'}</h3><p>Nave: ${SYSTEMS.filter((y) => q.sys && q.sys[y.id]).length} de ${SYSTEMS.length} sistemas, ${(DIFFS[q.diff] || DIFFS.normal).n}</p><p>Salva em ${saveDate(q)}</p></div><div class="acts"><button data-act="gpick" data-id="${id}">Ficar com esta</button></div></li>`;
  return `<section class="panel saves" role="dialog" aria-label="Escolher partida"><h2>Qual ${saveName(i)} vale?</h2><p>Ela avançou neste aparelho e também em outro. A que você não escolher será substituída.</p><ul class="slots">${card('Neste aparelho', loc, 'loc')}${card('No Google', s, 'far')}</ul>${Save.free() >= 0 ? `<footer><button data-act="gpick" data-id="both">Ficar com as duas (a deste aparelho vai para a ${saveName(Save.free())})</button></footer>` : ''}</section>`;
}
// sincroniza e depois segue com o que o jogador tinha pedido
function cloudGo(redo) {
  Cloud.redo = redo; Cloud.err = ''; cloudWait(); const mine = Cloud.turn = (Cloud.turn || 0) + 1;
  Cloud.connect().then(() => { if (mine !== Cloud.turn || G.mode !== 'title') return; if (Cloud.clash.length) UI.show(clashPanel(), 'clear'); else redo(); }, () => { if (mine === Cloud.turn && G.mode === 'title') cloudWait(); });
}
// ações do Google; devolve false quando não é com ela
function cloudAct(a, id) {
  if (!Cloud.on()) return false;
  if (a === 'gnow') { Cloud.connect().catch(() => {}).then(() => { if (G.panel === 'pause') UI.render(); }); return true; }
  if (a === 'menu' && G.mode !== 'title' && Cloud.linked() && !Cloud.live() && Cloud.dirty && !Cloud.skip) { Cloud.quiet(); return false; }
  if (G.mode !== 'title') return false;
  switch (a) {
    case 'gin': cloudGo(() => savesAct('saves')); return true;
    case 'gout': Cloud.leave(); savesAct('saves'); return true;
    case 'gagain': cloudGo(Cloud.redo || (() => UI.title())); return true;
    case 'gskip': { const go = Cloud.redo; Cloud.skip = true; Cloud.turn++; Cloud.redo = null; if (go) go(); else UI.title(); return true; }
    case 'gpick': {
      const c = Cloud.clash[0], k = Cloud.link(); if (!c) return true;
      if (id === 'both') { const j = Save.free(); if (j < 0 || !Save.write({ ...c.loc }, j)) return true; }
      k.base[c.i] = id === 'loc' ? c.C : c.A; Cloud.keep(); cloudGo(Cloud.redo || (() => UI.title())); return true; // agora só um dos lados conta como mudado
    }
    // com a conta conectada, a primeira ação do menu busca o que veio de outros aparelhos, sem fazer o jogador esperar
    case 'continue': case 'new': case 'saves': case 'load': if (Cloud.linked() && Cloud.clash.length) { Cloud.redo = () => UI.act(a, id); UI.show(clashPanel(), 'clear'); return true; } if (!Cloud.linked() || Cloud.live() || Cloud.skip || navigator.onLine === false) return false; Cloud.quiet(); return false;
  }
  return false;
}
document.addEventListener('visibilitychange', () => { if (document.hidden && Cloud.dirty) Cloud.flush(); });
