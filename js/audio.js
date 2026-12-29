'use strict';
// Sons com WebAudio: os gravados estão em sounds.js e o resto é sintetizado na hora.

const SFX = {
  ac: null, out: null, muted: (() => { try { return localStorage.getItem('lim-mute') === '1'; } catch { return false; } })(), drillNode: null,
  start() {
    if (this.ac) { this.ac.resume(); return; }
    const AC = window.AudioContext; if (!AC) return;
    const ac = this.ac = new AC(); this.out = ac.createGain(); this.out.connect(ac.destination);
    this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    Music.init(ac, ac.destination); this.apply(); this.load();
  },
  buf: {}, lastStep: -1, LOOP: [0.8, 4.3, 0.25], // trecho contínuo da furadeira e a emenda, em segundos
  load() {
    for (const k in SOUNDS) {
      const s = atob(SOUNDS[k]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      this.ac.decodeAudioData(b.buffer, (d) => { if (k === 'furadeira') this.seam(d); this.buf[k] = d; }, () => { /* sem o som gravado, fica o sintetizado */ });
    }
  },
  // mistura o fim do trecho com o que vem antes do começo: a repetição não dá estalo
  seam(d) {
    const x = d.getChannelData(0), [a, b, f] = this.LOOP.map((v) => Math.round(v * d.sampleRate));
    for (let i = 0; i < f; i++) { const k = i / f; x[b - f + i] = x[b - f + i] * Math.sqrt(1 - k) + x[a - f + i] * Math.sqrt(k); }
  },
  clip(n, vol, at, dur, rate) {
    const d = this.buf[n]; if (!this.ac || !d) return false; const s = this.ac.createBufferSource(), g = this.ac.createGain();
    s.buffer = d; s.playbackRate.value = rate || 1; g.gain.value = vol; s.connect(g).connect(this.out); s.start(0, at || 0, dur || d.duration); return true;
  },
  // recurso acabando: 1 = aviso, 2 = crítico, 3 = no fim
  alarm(lv) { if (!this.clip('alerta' + lv, [0.75, 0.75, 0.75][lv - 1])) this.play('low'); },
  toggle() { this.muted = !this.muted; try { localStorage.setItem('lim-mute', this.muted ? '1' : '0'); } catch { /* armazenamento indisponível */ } this.apply(); },
  // volumes de 0 a 10: m = música, s = efeitos
  vol: (() => { const d = { m: 6, s: 10 }; try { const v = JSON.parse(localStorage.getItem('lim-vol')) || {}; for (const k in d) if (v[k] >= 0 && v[k] <= 10) d[k] = +v[k]; } catch { /* ajuste ilegível: usa o padrão */ } return d; })(),
  apply() { if (!this.ac) return; const t = this.ac.currentTime, on = this.muted ? 0 : 1; this.out.gain.setTargetAtTime(on * 0.6 * (this.vol.s / 10) ** 1.5, t, 0.03); Music.out.gain.setTargetAtTime(on * 0.6 * (this.vol.m / 10) ** 1.5, t, 0.05); },
  setVol(k, v) { this.vol[k] = v; if (this.muted) this.toggle(); else this.apply(); try { localStorage.setItem('lim-vol', JSON.stringify(this.vol)); } catch { /* armazenamento indisponível */ } },
  tone(f0, f1, dur, vol, type, delay) {
    if (!this.ac) return; const t = this.ac.currentTime + (delay || 0), o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur);
  },
  hiss(freq, dur, vol) {
    if (!this.ac) return; const t = this.ac.currentTime, s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  },
  play(n) {
    switch (n) {
      case 'step': { let i = (Math.random() * 7) | 0; if (i >= this.lastStep) i++; this.lastStep = i; if (!this.clip('passos', 0.95, i * 0.45, 0.4, 0.95 + Math.random() * 0.1)) this.hiss(260, 0.09, 0.16); break; } // nunca a mesma pisada duas vezes seguidas
      case 'rustle': this.hiss(1800 + Math.random() * 1800, 0.13, 0.55); this.tone(1100 + Math.random() * 900, 620, 0.08, 0.13, 'triangle', 0.02); break;
      case 'hop': this.hiss(900, 0.25, 0.08); break;
      case 'crack': this.hiss(260, 1.1, 0.8); this.tone(70, 26, 0.9, 0.4, 'triangle'); this.hiss(1800, 0.18, 0.2); break;
      case 'mark': [98, 147, 196, 294, 392].forEach((f, i) => this.tone(f, f * 1.01, 2.4, 0.1, 'sine', i * 0.12)); this.hiss(500, 1.6, 0.2); break;
      case 'drone': this.tone(880, 1320, 0.09, 0.09, 'square'); this.tone(1320, 700, 0.16, 0.09, 'square', 0.11); break;
      case 'charge': this.tone(160, 1500, 0.68, 0.09, 'sawtooth'); break;
      case 'zap': this.hiss(5200, 0.22, 0.4); this.tone(1700, 60, 0.24, 0.2, 'sawtooth'); break;
      case 'off': this.tone(620, 70, 0.6, 0.13, 'triangle'); this.hiss(1100, 0.2, 0.12); break;
      case 'feat': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.32, 0.08, 'triangle', i * 0.09)); break;
      case 'radio': this.hiss(3200, 0.5, 0.16); [988, 1245, 988, 1480].forEach((f, i) => this.tone(f, f, 0.11, 0.1, 'triangle', 0.18 + i * 0.13)); break;
      case 'wipe': this.hiss(1300, 0.35, 0.16); break;
      case 'rung': this.tone(420, 300, 0.06, 0.05, 'triangle'); this.hiss(700, 0.05, 0.07); break;
      case 'door': this.hiss(1500, 0.45, 0.16); this.tone(120, 70, 0.3, 0.12); break;
      case 'land': this.hiss(200, 0.16, 0.35); break;
      case 'get': this.tone(520, 780, 0.12, 0.14, 'triangle'); this.tone(780, 1040, 0.14, 0.1, 'triangle', 0.07); break;
      case 'use': this.hiss(2400, 0.4, 0.12); this.tone(300, 620, 0.3, 0.1); break;
      case 'craft': this.tone(330, 330, 0.1, 0.12, 'square'); this.tone(495, 495, 0.16, 0.1, 'square', 0.1); break;
      case 'fix': [262, 330, 392, 523].forEach((f, i) => this.tone(f, f, 0.5, 0.13, 'triangle', i * 0.11)); break;
      case 'cave': this.hiss(300, 1.4, 0.35); this.tone(130, 62, 1.6, 0.16); break;
      case 'quake': this.hiss(110, 3.2, 1.1); this.tone(48, 30, 3, 0.4, 'triangle'); break;
      case 'site': [196, 294, 370, 440, 587].forEach((f, i) => this.tone(f, f, 1.1, 0.09, i % 2 ? 'sine' : 'triangle', i * 0.16)); this.hiss(1400, 0.5, 0.05); break;
      case 'no': this.tone(170, 130, 0.16, 0.13, 'square'); break;
      case 'warn': this.tone(740, 740, 0.14, 0.13, 'square'); this.tone(560, 560, 0.2, 0.13, 'square', 0.18); break;
      case 'low': this.tone(980, 980, 0.07, 0.08, 'square'); break;
      case 'steam': this.hiss(2600, 1.3, 0.34); this.hiss(320, 0.9, 0.5); break;
      case 'boom': this.hiss(170, 0.9, 0.9); this.tone(90, 28, 0.7, 0.5); break;
      case 'bump': this.hiss(420, 0.22, 0.5); this.tone(150, 55, 0.2, 0.3, 'square'); break;
      case 'hurt': this.tone(220, 80, 0.25, 0.2, 'sawtooth'); break;
      case 'launch': this.hiss(420, 7, 1.2); this.tone(40, 95, 6, 0.4, 'sawtooth'); break;
    }
  },
  // motor elétrico: v de 0 a 1 muda o tom; v < 0 desliga
  motor(v) {
    if (!this.ac) return; const t = this.ac.currentTime;
    if (v < 0) { if (this.eng) { this.eng.g.gain.setTargetAtTime(0, t, 0.08); this.eng.o.stop(t + 0.5); this.eng.q.stop(t + 0.5); this.eng = null; } return; }
    if (!this.eng) {
      const o = this.ac.createOscillator(), q = this.ac.createOscillator(), f = this.ac.createBiquadFilter(), g = this.ac.createGain();
      o.type = 'sawtooth'; q.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.connect(f); q.connect(f); f.connect(g).connect(this.out); o.start(); q.start(); this.eng = { o, q, f, g };
    }
    const e = this.eng; e.o.frequency.setTargetAtTime(46 + v * 74, t, 0.07); e.q.frequency.setTargetAtTime(138 + v * 260, t, 0.07); e.f.frequency.setTargetAtTime(300 + v * 700, t, 0.1); e.g.gain.setTargetAtTime(0.035 + v * 0.06, t, 0.1);
  },
  // rate muda o tom conforme o minério
  drill(on, rate) {
    if (!this.ac) return; const t = this.ac.currentTime, n = this.drillNode, r = rate || 1, d = this.buf.furadeira;
    if (on && n) { if (n.s.playbackRate) n.s.playbackRate.setTargetAtTime(r, t, 0.05); return; }
    if (on) {
      const g = this.ac.createGain(); let s; g.connect(this.out);
      if (d) { s = this.ac.createBufferSource(); s.buffer = d; s.loop = true; [s.loopStart, s.loopEnd] = this.LOOP; s.playbackRate.value = r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.62, t + 0.03); s.connect(g); }
      else { const f = this.ac.createBiquadFilter(); s = this.ac.createOscillator(); s.type = 'sawtooth'; s.frequency.value = 88; f.type = 'lowpass'; f.frequency.value = 520; g.gain.value = 0.11; s.connect(f).connect(g); }
      s.start(); this.drillNode = { s, g, r };
    } else if (n) { // solta o gatilho: o som gravado do motor parando
      n.g.gain.setTargetAtTime(0, t, 0.025); n.s.stop(t + 0.2); this.drillNode = null; if (d && n.s.playbackRate) this.clip('furadeira', 0.62, 4.58, 0.4, n.r);
    }
  },
};
