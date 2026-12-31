'use strict';
// Comandos por toque: alavanca que nasce onde o dedo encosta, à esquerda, e botões à direita.
// O toque assume quando é usado; teclado, mouse ou controle devolvem a tela normal.

const TOUCH_KEY = { E: 'Ação', Espaço: 'Saltar', C: 'Fabricar', R: 'Consertar', T: 'Rádio', M: 'Mapa', F: 'Laser', Esc: 'Pausar', 1: 'Cilindro', 2: 'Bateria', 3: 'Ração', 4: 'Kit', 5: 'Sinalizador' };
const TOUCH_R = 52; // distância do dedo até a velocidade máxima, em pixels

const Touch = {
  goal: '', till: 0, on: false, phone: false, turn: false, id: null, ox: 0, oy: 0, pinch: null, pts: new Map(),
  key(k) { return k === 'Espaço' && G.S && G.S.riding ? 'Broca' : TOUCH_KEY[k] || k; },
  txt(s) {
    if (!s) return s;
    return s.replace('Aperte M para', 'Toque no radar para').replace('Ande com <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>', 'Arraste o dedo no lado esquerdo da tela').replace('sem descer: segure Espaço', 'sem descer: segure Broca')
      .replace(/<kbd>(E|R|C|T|M|F|Espaço|Esc|[1-5])<\/kbd>/g, (_, k) => `<kbd>${this.key(k)}</kbd>`).replace(/(^|[^A-Za-zÀ-ú])(Aperte|aperte|Segure|segure|com) (E|R|C|T|M|F|Espaço)(?![A-Za-zÀ-ú])/g, (_, a, b, k) => `${a}${b} ${this.key(k)}`)
      .replace('Aponte com WASD', 'Aponte com o dedo esquerdo').replace(' (Esc cancela)', '');
  },
  help: () => `<dl class="keys"><dt>Lado esquerdo</dt><dd>Arraste para andar e dirigir</dd><dt>Ação</dt><dd>Interagir (segure para minerar)</dd><dt>Saltar</dt><dd>Passar por cima de pedras e fendas</dd><dt>Laser</dt><dd>Segure para atirar. A mira escolhe o alien</dd><dt>Pôr bateria</dt><dd>Aparece junto do carro, se você tiver uma</dd><dt>Radar</dt><dd>Toque nele para abrir o mapa</dd><dt>Objetivo e mochila</dt><dd>Toque para ver os detalhes</dd><dt>Dois dedos</dt><dd>Aproximar e afastar</dd></dl>`,

  init() {
    const H = document.createElement('div'); H.id = 'touch';
    H.innerHTML = '<div id="stick" hidden><i></i></div><button data-t="KeyR" id="t-fix" hidden>Consertar</button><button data-t="cancel" id="t-cancel" hidden>Cancelar</button><button data-t="KeyF" id="t-fire" hidden>Laser</button><button data-t="Space" id="t-jump">Saltar</button><button data-t="KeyE" id="t-act">Ação</button>'; $('hud').append(H);
    for (const b of H.querySelectorAll('button')) {
      const k = b.dataset.t, up = () => { b.classList.remove('hold'); G.keys.delete(k); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); if (G.mode !== 'play' || G.panel) return; b.classList.add('hold'); try { b.setPointerCapture(e.pointerId); } catch { /* toque já solto */ }
        if (k === 'cancel') { G.place = null; return; } G.keys.add(k); if (k === 'KeyE') pressInteract(); else if (k === 'Space') hop(); else if (k === 'KeyF') gunHint(); else if (k === 'KeyR') pressFuel();
      });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up);
    }
    // objetivo e mochila ficam recolhidos; um toque abre e fecha
    for (const id of ['goal', 'bag']) $(id).addEventListener('click', () => { if (!this.on) return; $(id).classList.toggle('open'); if (id === 'goal') this.till = 0; });
    const N = document.createElement('div'); N.id = 'turn'; N.setAttribute('role', 'alert'); N.innerHTML = '<i></i><h2>Vire o celular</h2><p>Lost in Moon é jogado com a tela deitada.</p><button class="go" hidden>Virar a tela</button><small>Se a tela não virar, desligue o bloqueio de rotação do aparelho.</small>'; document.body.append(N);
    const nb = N.querySelector('button'); nb.hidden = !(document.fullscreenEnabled && screen.orientation && screen.orientation.lock); nb.addEventListener('click', layDown); addEventListener('resize', () => this.check());
    const cv = View.cv, end = (e) => { this.pts.delete(e.pointerId); if (this.pts.size < 2) this.pinch = null; if (e.pointerId === this.id) this.drop(); };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return; e.preventDefault(); this.pts.set(e.pointerId, [e.clientX, e.clientY]); if (G.mode !== 'play' || G.panel) return;
      if (this.id === null && e.clientX < View.w * 0.5) { this.id = e.pointerId; this.ox = clamp(e.clientX, 62, View.w); this.oy = clamp(e.clientY, 62, View.h - 62); const s = $('stick'); s.hidden = false; s.style.transform = `translate(${this.ox}px, ${this.oy}px)`; this.pull(e); }
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerId === this.id) this.pull(e); if (!this.pts.has(e.pointerId)) return; this.pts.set(e.pointerId, [e.clientX, e.clientY]);
      const q = [...this.pts].filter(([id]) => id !== this.id).map(([, v]) => v); if (q.length < 2) { this.pinch = null; return; } // dois dedos fora da alavanca: zoom
      const d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (this.pinch) View.zoomUser = clamp(View.zoomUser * d / this.pinch, 0.7, 1.5); this.pinch = d;
    });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, end);
    // qualquer toque na tela liga os comandos; tecla ou mouse desligam
    addEventListener('pointerdown', (e) => this.set(e.pointerType === 'touch'), true); addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.set(false); }); addEventListener('keydown', () => this.set(false), true);
    addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); }); addEventListener('pointerup', () => SFX.start()); // no celular o som só é liberado ao soltar o dedo
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && !G.panel) { Cloud.held = Cloud.asking; UI.open('pause'); } });
    this.phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; if (this.phone) this.set(true); this.check();
  },
  // o jogo só roda deitado: com o aparelho em pé, tudo para e o aviso cobre a tela
  check() {
    const up = (this.on || this.phone) && matchMedia('(orientation: portrait)').matches; if (up === this.turn) return; this.turn = up; document.body.classList.toggle('turn', up);
    if (up) { this.drop(); if (G.mode === 'play' && !G.panel) UI.open('pause'); }
  },
  pull(e) {
    let x = e.clientX - this.ox, y = e.clientY - this.oy; const m = Math.hypot(x, y), k = clamp((m / TOUCH_R - 0.14) / 0.86, 0, 1), f = m > TOUCH_R ? TOUCH_R / m : 1; $('stick').firstChild.style.transform = `translate(${x * f}px, ${y * f}px)`;
    G.stick = k && G.mode === 'play' && !G.panel ? [x / m * k, y / m * k] : null;
  },
  drop() { this.id = null; G.stick = null; $('stick').hidden = true; },
  set(on) {
    if (this.on === on) return; if (on) Pad.set(false); this.on = on; document.body.classList.toggle('touch', on); if (!on) { this.drop(); for (const k of ['KeyE', 'Space', 'KeyR', 'KeyF']) G.keys.delete(k); }
    if (on) $('left').prepend($('vitals')); else $('left').after($('vitals')); // no celular tudo fica numa coluna só
    this.check(); View.resize(); UI.retext(); if (G.mode === 'title' && document.querySelector('.home nav')) UI.title();
  },
  // chamado a cada quadro: mostra só os botões que servem agora
  hud() {
    if (!this.on) return; const S = G.S, r = S.riding, set = (id, v) => { const e = $(id); if (e.hidden === v) e.hidden = !v; };
    const fuel = canFuel(), fx = $('t-fix'), mend = mendAt(), ft = fuel ? 'Pôr bateria' : 'Consertar'; if (fx.textContent !== ft) fx.textContent = ft; set('t-fix', fuel || !!mend || (!!S.fault && !G.place)); set('t-cancel', !!G.place); set('t-fire', !!S.up.laser && !r && !G.place); set('t-jump', !r || roverUp('r_broca')); const j = $('t-jump'), n = r ? 'Broca' : 'Saltar'; if (j.textContent !== n) j.textContent = n;
    const g = $('goal'), b = g.querySelector('b'), q = b ? b.textContent : ''; if (q !== this.goal) { this.goal = q; this.till = G.t + 7; g.classList.add('open'); } else if (this.till && G.t > this.till) { this.till = 0; g.classList.remove('open'); } // objetivo novo: abre sozinho por uns segundos
    const live = !!(G.target || G.place || r || (G.cut && inside())); $('t-act').classList.toggle('idle', !live); if (this.id !== null && (G.panel || G.mode !== 'play')) this.drop();
  },
};
// nome da tecla no aparelho que está em uso
const keyName = (k) => (Touch.on ? Touch.key(k) : Pad.on ? Pad.key(k) : k);
const canFull = () => Touch.on && !!document.fullscreenEnabled;
function fullScreen() {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  layDown();
}
// tela cheia e travada deitada; alguns aparelhos não deixam travar, e aí vale o aviso de virar
async function layDown() {
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch { /* sem suporte */ }
}

// Qualidade da imagem. No automático, mede os quadros a cada segundo e, se estiver lento, desce um nível.
// Cada nível é [pixels por ponto da tela, realce de luz, modo leve]. Primeiro vem o modo leve; embaçar é o último recurso.
const Quality = {
  LEVELS: [[2, 1, 0], [1.5, 1, 0], [1, 1, 0], [1, 0, 1], [0.75, 0, 1]], NAMES: { auto: 'automática', nitida: 'nítida', rapida: 'rápida' },
  pref: 'auto', lv: 0, max: 2, bloom: 1, sum: 0, n: 0, wait: 0, last: 0, from: 0, done: false, good: false, told: false,
  init() { // começa um nível acima do que serviu da última vez, para a lentidão passageira não virar permanente
    localStorage.removeItem('lim-qual'); const p = localStorage.getItem('lim-gfx'); this.pref = this.NAMES[p] ? p : 'auto'; this.from = clamp((+localStorage.getItem('lim-nivel') || 0) - 1, 0, this.LEVELS.length - 1); this.apply();
  },
  apply() { const d = Math.min(2, devicePixelRatio || 1); this.sum = this.n = this.last = 0; this.done = this.good = false; if (this.pref === 'auto') this.set(this.from); else this.use(this.pref === 'nitida' ? [d, 0, 1] : [d / 2, 0, 1]); },
  cycle() { const k = Object.keys(this.NAMES); this.pref = k[(k.indexOf(this.pref) + 1) % k.length]; this.save('lim-gfx', this.pref); this.from = 0; this.apply(); },
  set(lv) { this.lv = lv; this.use(this.LEVELS[lv]); },
  use([max, bloom, lite]) { this.max = max; this.bloom = bloom; this.wait = 500; Lite.set(!!lite); if (View.cv) View.resize(); },
  next() { const d = devicePixelRatio || 1, eq = (a, b) => Math.min(a[0], d) === Math.min(b[0], d) && a[1] === b[1] && a[2] === b[2]; let i = this.lv + 1; while (i < this.LEVELS.length && eq(this.LEVELS[i], this.LEVELS[this.lv])) i++; return i; }, // pula níveis iguais nesta tela
  frame(ms) {
    if (this.pref !== 'auto' || this.done || G.mode !== 'play' || G.panel || document.hidden || ms > 1000) { this.sum = this.n = 0; return; }
    if (this.wait > 0) { this.wait -= ms; return; } // logo depois da troca as imagens ainda estão sendo guardadas
    this.sum += ms; if (++this.n < 6 || this.sum < 1000) return; const avg = this.sum / this.n, was = this.last; this.sum = this.n = 0; this.last = 0;
    // aparelho travado em 30 quadros: baixar a qualidade não adianta, então volta a nitidez
    if (was && avg > was * 0.96 && avg < 36) { this.done = true; this.set(this.from); this.save('lim-nivel', 0); return; }
    const i = this.next(), blur = i < this.LEVELS.length && this.LEVELS[i][0] < 1; // só embaça abaixo de ~19 quadros por segundo
    if (avg <= (blur ? 52 : 22) || i >= this.LEVELS.length) { if (!this.good) { this.good = true; this.save('lim-nivel', this.lv); } return; } // este nível serviu: na próxima vez tenta um acima
    this.last = avg; this.set(i); this.save('lim-nivel', i);
    if (!this.told && this.software()) { this.told = true; UI.toast('Seu navegador está sem aceleração gráfica. Ligue-a nas configurações dele para o jogo ficar mais fluido.'); }
  },
  save(k, v) { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } },
  software() { const g = document.createElement('canvas').getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info'); return !g || !!x && /basic render|swiftshader|llvmpipe|software/i.test(g.getParameter(x.UNMASKED_RENDERER_WEBGL)); },
};
