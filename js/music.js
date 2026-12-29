'use strict';
// Trilha ambiente gerada na hora com WebAudio. Cada situação é uma faixa com volume próprio; trocar de situação cruza os volumes.
// Todas as faixas usam as notas de sol maior / mi menor, o mesmo tom do sinal estranho (sol, si, ré), para nada desafinar junto.

// beat = segundos por tempo; len = tempos por acorde; pads = acordes (notas MIDI); mel = frases possíveis em cada acorde: [tempo, nota]
// sing = chance de tocar a frase; cut = brilho do acorde; x = camada extra (dedilhado perto de casa, percussão no perigo)
const TRACKS = {
  tema: {
    beat: 0.8, len: 8, vol: 1, pad: 0.05, cut: 900, sing: 0.95, voice: 'felt', note: 0.13, x: 'arp',
    pads: [[43, 55, 62, 71], [42, 57, 62, 69], [40, 55, 59, 67], [48, 55, 64, 67], [43, 55, 62, 71], [42, 57, 62, 69], [48, 55, 64, 67], [43, 50, 59, 67]],
    mel: [[[[0, 74], [3, 71], [4, 74], [6, 79]]], [[[0, 78], [3, 74], [4, 69]]], [[[0, 71], [2, 74], [3, 76], [6, 74]]], [[[0, 72], [1.5, 71], [3, 67], [6, 69]]], [[[0, 74], [3, 71], [4, 74], [6, 83]]], [[[0, 81], [3, 78], [4, 74]]], [[[0, 76], [2, 74], [4, 72], [6, 71]]], [[[0, 71], [2, 69], [4, 67]]]],
  },
  dia: {
    beat: 0.75, len: 8, vol: 1, pad: 0.045, cut: 820, sing: 0.6, voice: 'felt', note: 0.11, x: 'arp',
    pads: [[43, 50, 59, 66], [40, 47, 55, 66], [48, 55, 64, 71], [50, 57, 64, 67]],
    mel: [[[[0, 74], [1.5, 71], [3, 69], [4, 67]], [[0, 71], [2, 74], [3.5, 78]]], [[[0, 71], [1.5, 67], [3, 66], [4.5, 64]], [[1, 76], [2.5, 74], [4, 71]]], [[[0, 76], [2, 74], [3, 71], [4.5, 67]], [[1, 64], [2, 67], [3, 71], [5, 74]]], [[[0, 69], [1.5, 71], [3, 69], [5, 66]], [[1, 74], [3, 69], [4, 67]]]],
  },
  noite: {
    beat: 1, len: 8, vol: 1, pad: 0.05, cut: 520, sing: 0.55, voice: 'bell', note: 0.06, x: 'arp',
    pads: [[40, 52, 59, 66], [48, 55, 59, 64], [45, 52, 60, 71], [47, 54, 57, 62]],
    mel: [[[[1, 83], [2.5, 78], [4, 76]], [[2, 79], [5, 78]]], [[[1, 79], [3, 76], [4.5, 71]], [[3, 83]]], [[[0.5, 76], [2, 72], [4, 71]], [[2, 81], [3.5, 79]]], [[[1, 78], [3, 74], [5, 71]], [[4, 74]]]],
  },
  caverna: { beat: 1.2, len: 9, vol: 1, pad: 0.075, cut: 340, sing: 0, note: 0.05, pads: [[40, 47, 52], [40, 47, 54], [40, 48, 52], [40, 45, 52]], drip: [76, 79, 83, 86, 88, 91] },
  perigo: { beat: 0.3, len: 16, vol: 1, pad: 0.05, cut: 620, sing: 0, note: 0.15, x: 'drum', pads: [[40, 47, 52], [41, 48, 53], [40, 47, 52], [43, 47, 54]], beats: [0, 3, 6, 8, 11, 14] },
};
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const Music = {
  ac: null, now: null, look: 0.6,
  init(ac, dest) {
    this.ac = ac; this.at = 0; this.now = {}; this.tr = {};
    const G1 = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, LP = (f, to) => { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = f; q.Q.value = 0.4; q.connect(to); return q; };
    this.out = G1(0, dest); this.lid = LP(12000, this.out); this.duck = G1(1, this.lid);
    // eco de espaço aberto: ruído que some em 3 s
    const n = ac.sampleRate * 3 | 0, ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const u = i / n; l += (Math.random() * 2 - 1 - l) * lerp(0.6, 0.12, u); d[i] = l * (1 - u) ** 3; } }
    const rev = ac.createConvolver(); rev.buffer = ir; rev.connect(G1(0.9, this.duck)); this.hit = ac.createBuffer(1, ac.sampleRate * 0.08 | 0, ac.sampleRate); const h = this.hit.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = (Math.random() * 2 - 1) * (1 - i / h.length) ** 3;
    for (const [k, T] of Object.entries(TRACKS)) {
      const g = G1(0, this.duck); g.connect(G1(k === 'caverna' ? 0.75 : 0.4, rev)); const pads = LP(T.cut, g), lfo = ac.createOscillator(), d = G1(T.cut * 0.3, pads.frequency); lfo.frequency.value = 0.045 + Math.random() * 0.02; lfo.connect(d); lfo.start();
      this.tr[k] = { T, k, g, pads, x: G1(0, g), i: 0, next: 0, on: false, sing: true };
    }
  },
  // um oscilador com volume que sobe em a, segura e some em r segundos
  osc(to, type, f, t, dur, vol, a, r, cents) {
    const o = this.ac.createOscillator(), g = this.ac.createGain(); o.type = type; o.frequency.value = f; if (cents) o.detune.value = cents; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a);
    if (dur > a) g.gain.setValueAtTime(vol, t + dur); g.gain.setTargetAtTime(0, t + Math.max(a, dur), r / 4); o.connect(g).connect(to); o.start(t); o.stop(t + Math.max(a, dur) + r * 1.6);
  },
  felt(to, m, t, v) { const f = hz(m); this.osc(to, 'triangle', f, t, 0, v, 0.014, 2.4); this.osc(to, 'sine', f * 2, t, 0, v * 0.25, 0.008, 1); },
  bell(to, m, t, v) { const f = hz(m); this.osc(to, 'sine', f, t, 0, v, 0.01, 4); this.osc(to, 'sine', f * 2.01, t, 0, v * 0.35, 0.006, 2.2); this.osc(to, 'sine', f * 3.93, t, 0, v * 0.12, 0.004, 0.7); },
  bar(r) {
    const { T, g, x } = r, t = r.next, n = T.pads.length, k = r.i % n, D = T.beat * T.len, ch = T.pads[k];
    if (k === 0) r.sing = (r.i / n | 0) % 3 !== 2; // de três em três voltas a melodia descansa
    ch.forEach((m, i) => { const f = hz(m), v = T.pad * (i ? 1 : 1.25); this.osc(r.pads, 'sawtooth', f, t, D, v * 0.55, Math.min(2.6, D * 0.4), 3.2, 5); this.osc(r.pads, 'triangle', f, t, D, v, Math.min(2.2, D * 0.35), 3.2, -5); });
    const late = () => Math.random() * 0.025; // mão humana: nada cai exatamente no tempo
    if (T.mel && r.sing && Math.random() < T.sing) { const q = T.mel[k]; for (const [b, m] of q[Math.random() * q.length | 0]) this[T.voice](g, m, t + b * T.beat + late(), T.note * (0.75 + Math.random() * 0.25)); }
    if (T.x === 'arp') { const up = [0, 2, 1, 3, 2, 1, 3, 2].map((i) => ch[i] + (ch[i] < 60 ? 12 : 0)); for (let b = 0; b < T.len; b++) this.felt(x, up[b % 8], t + b * T.beat + late(), T.note * (b % 4 ? 0.26 : 0.36)); }
    if (T.drip) for (let i = 1 + (Math.random() * 3 | 0); i > 0; i--) { const s = t + Math.random() * D, m = T.drip[Math.random() * T.drip.length | 0]; for (let e = 0; e < 4; e++) this.osc(g, 'sine', hz(m), s + e * 0.42, 0, T.note * 0.5 ** e, 0.004, 0.5); }
    if (T.beats) for (let b = 0; b < T.len; b++) {
      const s = t + b * T.beat, hard = T.beats.includes(b); this.osc(r.pads, 'sawtooth', hz(ch[0]), s, 0, T.note * (hard ? 1 : 0.45), 0.01, 0.35); if (hard) this.osc(g, 'sine', hz(ch[0] + 12), s, 0, T.note * 0.5, 0.008, 0.4);
      if (hard) this.osc(x, 'sine', 62, s, 0, 0.3, 0.004, 0.32); if (b % 2) { const q = this.ac.createBufferSource(), v = this.ac.createGain(); q.buffer = this.hit; v.gain.value = 0.05; q.connect(v).connect(x); q.start(s); } if (b % 8 === 4) this.osc(x, 'triangle', hz(ch[1] + 24), s, 0, 0.05, 0.01, 0.9);
    }
    r.i++; r.next = t + D;
  },
  // m = { nome da faixa: volume }, x = volume da camada extra; troca suave, mais rápida quando o perigo chega
  mix(m, x, t) {
    for (const r of Object.values(this.tr)) {
      const v = (m[r.k] || 0) * r.T.vol, w = v ? x : 0; if (v !== r.v) { r.g.gain.setTargetAtTime(v, t, r.k === 'perigo' ? (v ? 0.35 : 1.6) : m.perigo ? 0.6 : 1.8); r.v = v; } if (w !== r.w) { r.x.gain.setTargetAtTime(w, t, r.k === 'perigo' ? 0.4 : 1.5); r.w = w; }
      if (v && !r.on && r.next < t) { r.next = t + 0.06; r.i = 0; } r.on = !!v;
    }
  },
  fill(until) { for (const r of Object.values(this.tr)) while (r.on && r.next < until) this.bar(r); },
  // situação do jogo: [faixa, volume, camada extra]. A música recua enquanto o sinal estranho toca, para ele ser ouvido
  mood() {
    const S = G.S; if (G.mode === 'title' || !S) return ['tema', 0.8, 0]; if (G.mode === 'end') return ['tema', 1, 1]; if (G.mode === 'launch') return G.lt > 2.5 ? ['tema', 1, 1] : ['', 0, 0]; if (G.mode !== 'play') return ['', 0, 0];
    const e = G.event, p = S.p, cave = inCave(), safe = !cave && (inShip() || !!nearStruct('abrigo', 2.7)); let d = G.hunted ? 1 : e && (!cave || e.type === 'sismo') ? (e.t < 0 ? 0.6 : 1) : 0; if (safe && !G.hunted) d *= 0.5;
    if (d) return ['perigo', 0.55 + 0.45 * d, d >= 1 ? 1 : 0]; if (cave) return ['caverna', 1, 0];
    this.dark = nightAt(S.time) > (this.dark ? 0.4 : 0.6); return [this.dark ? 'noite' : 'dia', signalOn() && !allMarks() && G.sigT < 5 ? 0.4 : 1, safe || powered(nearBase()) ? 1 : 0];
  },
  tick() {
    const ac = this.ac; if (!ac || ac.state !== 'running') return; const t = ac.currentTime; if (t < this.at) return; this.at = t + 0.15;
    for (const r of Object.values(this.tr)) if (r.on && r.next < t) r.next = t + 0.06; // a aba ficou parada: retoma daqui
    const [k, v, x] = this.mood(); this.mix(k ? { [k]: v } : {}, x, t); this.fill(t + this.look);
    const shut = G.mode === 'play' && !!G.panel; if (shut !== this.shut) { this.shut = shut; this.lid.frequency.setTargetAtTime(shut ? 900 : 12000, t, 0.25); this.duck.gain.setTargetAtTime(shut ? 0.7 : 1, t, 0.25); }
  },
};
