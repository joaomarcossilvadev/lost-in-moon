'use strict';
// Partidas salvas: três espaços no navegador e cópia em arquivo.
// O primeiro espaço usa a mesma chave de quando só havia uma partida, então o jogo antigo é a Partida 1.

const SLOTS = 3;
const Save = {
  slot: 0, // partida em uso
  key: (i) => 'lost-in-moon-save' + (i ? '-' + (i + 1) : ''),
  raw(i) { try { return localStorage.getItem(this.key(i)); } catch { return null; } },
  // null = vazia; { bad: true } = há algo guardado, mas não dá para ler (não é apagado sozinho)
  peek(i) { const t = this.raw(i); if (t === null) return null; try { const s = JSON.parse(t); return s && s.v === 1 && s.p ? s : { bad: true }; } catch { return { bad: true }; } },
  good(i) { const s = this.peek(i); return s && !s.bad ? s : null; },
  read() { return this.good(this.slot); },
  write(s, i) { try { s.at = Date.now(); localStorage.setItem(this.key(i ?? this.slot), JSON.stringify(s)); Cloud.touch(); return true; } catch { return false; } },
  clear(i) { try { localStorage.removeItem(this.key(i)); Cloud.touch(); } catch { /* armazenamento indisponível */ } },
  all() { return Array.from({ length: SLOTS }, (_, i) => this.peek(i)); },
  free() { return this.all().indexOf(null); },
  // partida jogada por último, ou -1
  last() { let b = -1, t = -1; this.all().forEach((s, i) => { if (s && !s.bad && (s.at || 0) > t) { t = s.at || 0; b = i; } }); return b; },
  toLast() { const i = this.last(); if (i >= 0) this.slot = i; return this.read(); },

  // ---------- arquivo ----------
  file(i) {
    const s = this.good(i); if (!s) return { name: `lost-in-moon-partida-${i + 1}-ilegivel.txt`, text: this.raw(i) || '' };
    return { name: `lost-in-moon-partida-${i + 1}-dia-${saveDay(s)}.json`, text: JSON.stringify({ jogo: 'lost-in-moon', partida: s, feitos: Log.get() }) };
  },
  download(i) {
    const f = this.file(i), a = document.createElement('a'), u = URL.createObjectURL(new Blob([f.text], { type: 'application/json' }));
    a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000);
  },
  // O arquivo pode vir de qualquer lugar: só passam números, sim/não e nomes simples, que não viram código na tela
  clean(v, deep) {
    if (deep > 8) throw 0; if (v === null || typeof v === 'boolean') return v; if (typeof v === 'number') return v;
    if (typeof v === 'string') { if (!/^[\w-]{0,40}$/.test(v)) throw 0; return v; }
    if (Array.isArray(v)) return v.map((q) => this.clean(q, deep + 1));
    const o = {}; for (const k of Object.keys(v)) { if (!/^[\w-]{1,40}$/.test(k) || k === '__proto__') throw 0; o[k] = this.clean(v[k], deep + 1); } return o;
  },
  // devolve { state, feitos } ou { err }
  parse(text) {
    const err = { err: 'Este arquivo não é uma cópia do Lost in Moon ou está danificado.' };
    try {
      const d = JSON.parse(text); if (!d || d.jogo !== 'lost-in-moon' || !d.partida) return err; if (d.partida.v > 1) return { err: 'Esta cópia é de uma versão mais nova do jogo. Atualize a página e tente de novo.' };
      const s = this.clean(d.partida, 0), num = (o, ks) => ks.every((k) => Number.isFinite(o[k])), obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), nums = (o) => obj(o) && Object.values(o).every(Number.isFinite);
      if (s.v !== 1 || !num(s, ['seed', 'time']) || s.time < 0 || !obj(s.p) || !num(s.p, ['x', 'y', 'hp', 'o2', 'en', 'food'])) return err;
      const b = newState(s.seed, DIFFS[s.diff] ? s.diff : 'normal'), r = { ...b, tut: -1, ...s, big: s.big ? 1 : 0, diff: b.diff, ship: s.ship === 2 || s.ship === 3 ? s.ship : 1, p: { ...b.p, ...s.p } };
      for (const k of ['evt', 'stats']) { if (!nums(s[k] || {})) return err; r[k] = { ...b[k], ...s[k] }; }
      if (!nums(r.inv) || !nums(r.store) || !['sys', 'up', 'taken', 'sites', 'caves', 'off', 'tips', 'made', 'regs', 'fed'].every((k) => obj(r[k])) || !['structs', 'extra', 'cracks', 'pins'].every((k) => Array.isArray(r[k]))) return err;
      if (!num(r, ['nid', 'reserve', 'dust', 'marks', 'wear', 'hull']) || !r.structs.every((q) => obj(q) && Object.hasOwn(STRUCTS, q.id) && num(q, ['x', 'y']) && (q.store === undefined || nums(q.store)) && (q.dmg === undefined || Number.isFinite(q.dmg)) && farmOk(q)) || !r.extra.every((q) => obj(q) && Object.hasOwn(NODES, q.type) && num(q, ['id', 'x', 'y', 'r']))) return err;
      if (!r.cracks.every((q) => obj(q) && Array.isArray(q.pts) && q.pts.every((c) => Array.isArray(c) && c.length > 1 && c.every(Number.isFinite)))) return err;
      if (r.rover && (!obj(r.rover) || !num(r.rover, ['x', 'y', 'a', 'bat']) || !nums(r.rover.bag || {}))) return err; if (r.cave !== null && !CAVES[r.cave]) return err;
      if (!worksOk(r.jobs, r.wip) || !radioOk(r.radio) || (r.seen !== null && !seenOk(r.seen)) || !flagOk(r.flag, r.big) || !seedsOk(r.seeds) || !regsOk(r.regs) || !ruinOk(r.ruin) || !Object.values(r.fed).every(nums)) return err;
      return { state: r, feitos: obj(d.feitos) ? d.feitos : {} };
    } catch { return err; }
  },
  // guarda a cópia no primeiro espaço vazio e soma as conquistas que vieram com ela
  restore(text) {
    const i = this.free(); if (i < 0) return { err: 'As três partidas estão ocupadas. Apague uma antes.' }; const q = this.parse(text); if (q.err) return q;
    if (!this.write(q.state, i)) return { err: 'Não foi possível guardar. O armazenamento do navegador está cheio ou bloqueado.' };
    const L = Log.get(); for (const [k, list] of [['f', FEATS], ['e', ENDS]]) for (const { id } of list) if (q.feitos[k] && q.feitos[k][id]) L[k][id] = 1; Log.save(); return { slot: i };
  },
  pick(done) {
    const n = document.createElement('input'); n.type = 'file'; n.accept = '.json,application/json';
    n.addEventListener('change', () => { const f = n.files[0]; if (!f) return; if (f.size > 3e6) { done({ err: 'Este arquivo é grande demais para ser uma cópia do jogo.' }); return; } f.text().then((t) => done(this.restore(t)), () => done({ err: 'Não foi possível ler o arquivo.' })); }); n.click();
  },
};
const saveDay = (s) => Math.floor(s.time / CYCLE) + 1;
const saveName = (i) => `Partida ${i + 1}`;
const saveDate = (s) => { if (!s.at) return ''; const d = new Date(s.at), p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`; };

// ---------- tela ----------
// ask = partida esperando a confirmação para apagar; msg = resultado da última ação; swap = escolhendo onde começar um jogo novo
const SaveUI = { ask: -1, msg: '', bad: false, swap: false };
function savesPanel() {
  const U = SaveUI, all = Save.all(), full = !all.includes(null), b = (act, i, txt, cls) => `<button data-act="${act}" data-id="${i}" class="${cls || ''}">${txt}</button>`;
  const cards = all.map((s, i) => {
    if (!s) return `<li class="slot vazia"><div><h3>${saveName(i)}</h3><p>Vazia</p></div><div class="acts">${b('newin', i, 'Novo jogo')}</div></li>`;
    if (U.ask === i) return `<li class="slot"><div><h3>Apagar a ${saveName(i)}?</h3><p>Não dá para desfazer. Se quiser, guarde uma cópia antes.</p></div><div class="acts">${b('delyes', i, 'Apagar', 'del')}${b('delno', i, 'Cancelar')}</div></li>`;
    if (s.bad) return `<li class="slot"><div><h3>${saveName(i)}</h3><p class="warn">Não foi possível ler esta partida.</p></div><div class="acts">${b('copy', i, 'Guardar cópia')}${b('del', i, 'Apagar')}</div></li>`;
    const n = SYSTEMS.filter((q) => s.sys && s.sys[q.id]).length, info = `<div><h3>${saveName(i)}: dia ${saveDay(s)}</h3><div class="pips" role="img" aria-label="Nave: ${n} de ${SYSTEMS.length} sistemas">${SYSTEMS.map((q) => `<i class="${s.sys && s.sys[q.id] ? 'on' : ''}"></i>`).join('')}</div><p>${(DIFFS[s.diff] || DIFFS.normal).n}${s.at ? ', salva em ' + saveDate(s) : ''}</p></div>`;
    return `<li class="slot">${info}<div class="acts">${U.swap ? b('newin', i, 'Substituir') : b('load', i, 'Jogar', 'go') + b('copy', i, 'Guardar cópia') + b('del', i, 'Apagar')}</div></li>`;
  }).join('');
  return `<section class="panel saves" role="dialog" aria-label="Partidas salvas"><header><h2>${U.swap ? 'Onde começar o jogo novo?' : 'Partidas salvas'}</h2><button class="x" data-act="menu" data-focus>Voltar</button></header>${U.swap ? '<p>As três partidas estão ocupadas. Escolha uma para substituir.</p>' : ''}${U.msg ? `<p class="note ${U.bad ? 'warn' : ''}" role="status">${U.msg}</p>` : ''}<ul class="slots">${cards}</ul>${U.swap ? '' : cloudBox()}
    ${U.swap ? '' : `<footer><button data-act="restore" ${full ? 'disabled' : ''}>Abrir cópia de um arquivo</button></footer><p class="hint">${full ? 'Para abrir uma cópia, apague uma partida antes.' : Cloud.linked() ? 'As partidas ficam neste navegador e na sua conta Google.' : 'As partidas ficam só neste navegador. Guarde uma cópia para não perder o jogo ou para continuar em outro aparelho.'}</p>`}</section>`;
}
// ações da tela; devolve false quando não é com ela
function savesAct(a, id) {
  const U = SaveUI, i = +id, draw = (msg, bad) => { U.msg = msg || ''; U.bad = !!bad; UI.show(savesPanel(), 'clear'); };
  switch (a) {
    case 'saves': U.ask = -1; U.swap = false; if (Cloud.on()) Cloud.load().catch(() => {}); draw(); return true;
    case 'new': { U.ask = -1; const f = Save.free(); if (f < 0) { U.swap = true; draw(); } else { UI.into = f; UI.show(UI.diff(), 'clear'); } return true; }
    case 'newin': UI.into = i; UI.show(UI.diff(), 'clear'); return true;
    case 'load': { const s = Save.good(i); if (s) { Save.slot = i; UI.boot(s); } else draw('Não foi possível abrir esta partida.', true); return true; }
    case 'copy': Save.download(i); draw(`Cópia da ${saveName(i)} enviada para os downloads.`); return true;
    case 'del': U.ask = i; draw(); return true;
    case 'delno': U.ask = -1; draw(); return true;
    case 'delyes': if (U.ask !== i) return true; U.ask = -1; Save.clear(i); draw(`${saveName(i)} apagada.`); return true;
    case 'restore': Save.pick((r) => { if (G.mode === 'title') draw(r.err || `Cópia aberta na ${saveName(r.slot)}.`, !!r.err); }); return true;
  }
  return false;
}
