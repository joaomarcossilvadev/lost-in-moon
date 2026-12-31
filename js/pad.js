'use strict';
// Controle de videogame (Gamepad API). O controle assume quando é usado; teclado ou mouse devolvem os textos normais.
// Botões do padrão: 0 baixo, 1 direita, 2 esquerda, 3 cima, 4 L1/LB, 5 R1/RB, 7 R2/RT, 8 Select, 9 Start, 11 alavanca direita, 12 a 15 direcional.

const PAD_NAMES = {
  xbox: { A: 'A', B: 'B', X: 'X', Y: 'Y', L: 'LB', R: 'RB', Z: 'RT', V: 'View', S: 'Start' },
  sony: { A: '✕', B: '○', X: '□', Y: '△', L: 'L1', R: 'R1', Z: 'R2', V: 'Share', S: 'Options' },
  nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X', L: 'L', R: 'R', Z: 'ZR', V: '−', S: '+' },
};
const PAD_KEY = { E: 'X', Espaço: 'A', C: 'Y', R: 'L', T: 'R', M: 'V', F: 'Z', Esc: 'S' }, PAD_DIR = { 1: '↑', 2: '→', 3: '↓', 4: '←', 5: 'R3' };
const PAD_HOLD = [[0, 'Space'], [2, 'KeyE'], [4, 'KeyR'], [7, 'KeyF']], PAD_DEAD = 0.22;

// direção pedida pelo jogador, de teclado ou alavanca; o tamanho vai de 0 a 1
function steerIn() {
  const k = G.keys, x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
  return x || y || !G.stick ? [x, y] : G.stick;
}

const Pad = {
  on: false, kind: 'xbox', idx: -1, prev: [], stale: new Set(), held: {}, menu: null, mode: null, el: null, nav: 0, navT: 0, repT: 0, shake: 0, hp: 100,
  live: () => document.hasFocus(), // outra janela na frente: ignora o controle
  key(k) { const n = PAD_NAMES[this.kind]; return PAD_DIR[k] || (PAD_KEY[k] ? n[PAD_KEY[k]] : k); },
  // troca as teclas citadas nos textos pelos botões do controle
  txt(s) {
    if (Touch.on) return Touch.txt(s); if (!this.on || !s) return s;
    return s.replace('<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>', 'a alavanca esquerda').replace(/<kbd>(E|R|C|T|M|F|Espaço|Esc|[1-5])<\/kbd>/g, (_, k) => `<kbd>${this.key(k)}</kbd>`)
      .replace(/(^|[^A-Za-zÀ-ú])(Aperte|aperte|Segure|segure|com) (E|R|C|T|M|F|Espaço)(?![A-Za-zÀ-ú])/g, (_, a, b, k) => `${a}${b} ${this.key(k)}`).replace('Aponte com WASD', 'Aponte com a alavanca').replace('Esc cancela', `${PAD_NAMES[this.kind].B} cancela`);
  },
  help() {
    const n = PAD_NAMES[this.kind], row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    return `<dl class="keys">${row('Alavanca esquerda', 'Andar e dirigir')}${row(n.X, 'Interagir (segure para minerar)')}${row(n.A, 'Saltar. No carro com broca, segure para minerar')}${row(n.Z, 'Atirar com a pistola a laser')}${row(n.L, 'Consertar o traje, a nave e as construções (segure). Junto do carro, pôr uma bateria nele')}${row(n.Y, 'Fabricar')}${row(n.R, 'Rádio')}${row(n.V, 'Mapa')}${row('Direcional', 'Usar suprimentos')}${row('Alavanca direita', 'Aproximar e afastar. Aperte para acender sinalizador')}</dl>`;
  },
  set(on) {
    if (this.on === on) return; if (on) Touch.set(false); this.on = on; document.body.classList.toggle('pad', on); if (!on) this.release(); UI.retext();
  },
  release() { G.stick = null; for (const [i, c] of PAD_HOLD) if (this.held[i]) G.keys.delete(c); this.held = {}; this.nav = 0; },
  rumble(v, ms) { const a = this.pad && this.pad.vibrationActuator; if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, v), weakMagnitude: Math.min(1, v * 0.7) }).catch(() => {}); },

  tick(dt) {
    const all = this.live() && navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [], down = (p) => p.buttons.map((b) => b.pressed || b.value > 0.5);
    const busy = (p) => down(p).some((v) => v) || Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > 0.45, g = all.find((p) => p.index === this.idx && busy(p)) || all.find(busy) || all.find((p) => p.index === this.idx);
    if (!g) { if (this.pad) this.release(); this.pad = null; this.prev = []; return; }
    if (g.index !== this.idx || !this.pad) { this.idx = g.index; const id = g.id.toLowerCase(), was = this.kind; this.kind = /054c|sony|dualshock|dualsense|playstation/.test(id) ? 'sony' : /057e|nintendo|joy-con|switch/.test(id) ? 'nintendo' : 'xbox'; if (this.on && was !== this.kind) { this.on = false; this.set(true); } }
    this.pad = g; const now = down(g), prev = this.prev, menu = !document.getElementById('modal').hidden; this.prev = now;
    if (!this.on) { if (!busy(g)) return; this.set(true); SFX.start(); }
    // ao trocar entre jogo e painel, um botão ainda apertado só volta a valer depois de solto
    if (menu !== this.menu || G.mode !== this.mode) { this.menu = menu; this.mode = G.mode; this.release(); this.stale = new Set(now.map((v, i) => (v && prev[i] ? i : -1))); }
    for (const i of this.stale) if (!now[i]) this.stale.delete(i);
    const held = (i) => !!now[i] && !this.stale.has(i), hit = (i) => held(i) && !prev[i], cut = (a, b) => { const x = g.axes[a] || 0, y = g.axes[b] || 0, m = Math.hypot(x, y), k = clamp((m - PAD_DEAD) / (0.92 - PAD_DEAD), 0, 1); return k ? [x / m * k, y / m * k] : null; };
    if (now.some((v, i) => v && !prev[i])) SFX.start();
    if (menu) this.menus(dt, held, hit, cut(0, 1), cut(2, 3)); else if (G.mode === 'play') this.plays(dt, held, hit, cut(0, 1), cut(2, 3));
  },

  plays(dt, held, hit, L, R) {
    const p = G.S.p; if (this.shake + 2 < G.cam.shake) this.rumble(G.cam.shake / 12, 140 + G.cam.shake * 18); else if (this.hp - p.hp > 5) this.rumble(0.8, 220); this.shake = G.cam.shake; this.hp = p.hp;
    G.stick = L; if (R && Math.abs(R[1]) > 0.3) View.zoomUser = clamp(View.zoomUser * (1 - R[1] * dt * 0.9), 0.7, 1.5);
    for (const [i, c] of PAD_HOLD) { const v = held(i); if (v) G.keys.add(c); else if (this.held[i]) G.keys.delete(c); this.held[i] = v; }
    [12, 15, 13, 14].forEach((b, i) => { if (hit(b)) useItem(QUICK[i]); }); if (hit(11)) useItem('fogo'); if (hit(7)) gunHint(); if (hit(4)) pressFuel();
    if (hit(1)) G.place = null; else if (hit(0)) { if (G.place) confirmPlace(); else hop(); } else if (hit(2)) pressInteract();
    else if (hit(3)) UI.open('craft'); else if (hit(5)) openRadio(); else if (hit(9)) { if (G.place) G.place = null; else UI.open('pause'); } else if (hit(8)) openMap();
  },

  // ---------- painéis ----------
  list: () => [...document.getElementById('modal').querySelectorAll('button:not(:disabled), input')].filter((e) => e.getClientRects().length),
  tag: (e) => [e.dataset.act, e.dataset.id, e.dataset.vol].join('|'),
  focus(e) { if (this.el) this.el.classList.remove('sel'); this.el = e; if (!e) return; e.classList.add('sel'); this.key0 = this.tag(e); this.panel = G.panel; e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); this.at = [r.x + r.width / 2, r.y + r.height / 2]; },
  menus(dt, held, hit, L, R) {
    if (G.panel === 'map') { this.el = null; MapUI.pad(dt, held, hit, L); return; }
    if (G.panel === 'craft' && (hit(4) || hit(5))) UI.flip(hit(4) ? -1 : 1);
    const all = this.list(), modal = document.getElementById('modal'); if (R) { const p = modal.querySelector('.panel'); if (p) p.scrollTop += R[1] * dt * 900; }
    // o painel é refeito a cada ação: volta ao mesmo botão ou, se ele sumiu, ao mais próximo
    if (!all.includes(this.el)) {
      const same = this.el && G.panel && G.panel === this.panel, mid = (e) => { const r = e.getBoundingClientRect(); return Math.hypot(r.x + r.width / 2 - this.at[0], r.y + r.height / 2 - this.at[1]); };
      this.focus(same ? all.find((e) => this.tag(e) === this.key0) || all.slice().sort((a, b) => mid(a) - mid(b))[0] : all.find((e) => e.hasAttribute('data-focus')) || all[0]);
    } else if (document.activeElement !== this.el) this.focus(this.el);
    const el = this.el; if (!el) return;
    const d = held(12) ? 1 : held(13) ? 2 : held(14) ? 3 : held(15) ? 4 : L && Math.hypot(...L) > 0.45 ? (Math.abs(L[1]) >= Math.abs(L[0]) ? (L[1] < 0 ? 1 : 2) : L[0] < 0 ? 3 : 4) : 0;
    if (d !== this.nav) { this.nav = d; this.navT = 0.36; if (d) this.move(el, d, all); } else if (d && (this.navT -= dt) <= 0) { this.navT = 0.11; this.move(el, d, all); }
    if (hit(0)) { this.repT = 0.38; this.rep = el.dataset.rep != null ? this.key0 : ''; if (el.tagName === 'BUTTON') el.click(); } // segurar repete as setas do depósito
    else if (held(0) && this.rep && this.rep === this.key0 && (this.repT -= dt) <= 0) { this.repT = 0.07; el.click(); }
    else if (hit(8) && G.panel === 'guide') UI.close();
    else if (hit(1) || (hit(9) && G.panel === 'pause') || (hit(3) && G.panel === 'craft')) this.back(modal);
  },
  back(m) {
    const b = m.querySelector('.x') || m.querySelector('.panel [data-act="open"][data-id="pause"]') || (G.mode === 'title' && m.querySelector('.panel [data-act="menu"]'));
    if (b) b.click(); else if (['pause', 'site', 'mark', 'ruin', 'base'].includes(G.panel)) UI.close();
  },
  move(el, d, all) {
    if (el.type === 'range' && d > 2) { const v = clamp(+el.value + (d === 4 ? 1 : -1), 0, 10); if (v !== +el.value) { el.value = v; for (const k of ['input', 'change']) el.dispatchEvent(new Event(k, { bubbles: true })); return; } if (d === 3) return; }
    const a = el.getBoundingClientRect(), vert = d < 3, sg = d === 1 || d === 3 ? -1 : 1; let best = null, bs = 1e9;
    for (const e of all) {
      if (e === el) continue; const b = e.getBoundingClientRect(), go = vert ? (b.y + b.height / 2 - a.y - a.height / 2) * sg : (b.x + b.width / 2 - a.x - a.width / 2) * sg; if (go < 6) continue;
      const gap = vert ? Math.max(0, b.left - a.right, a.left - b.right) : Math.max(0, b.top - a.bottom, a.top - b.bottom), off = vert ? Math.abs(b.x + b.width / 2 - a.x - a.width / 2) : Math.abs(b.y + b.height / 2 - a.y - a.height / 2), s = go + gap * 3 + off * 0.25; if (s < bs) { bs = s; best = e; }
    }
    if (best) this.focus(best);
  },
};
for (const k of ['keydown', 'pointerdown', 'wheel']) addEventListener(k, () => Pad.set(false), true);
addEventListener('mousemove', (e) => { if (Pad.on && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) Pad.set(false); });
addEventListener('gamepadconnected', () => UI.toast('Controle conectado.'));
addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index !== Pad.idx || !Pad.on) return; Pad.set(false); UI.toast('Controle desconectado.'); if (G.mode === 'play' && !G.panel) UI.open('pause'); });
