'use strict';
// Mapa grande: relevo da região, lugares já vistos e uma marca do jogador, que aparece no radar.
// S.seen = 30 números, um por faixa do mapa; cada bit é um quadrado (4x4 tiles no mapa antigo) já visto.
// S.flag = { x, y, go } ou null; go = 1 depois que o jogador se afastou, para a marca sumir só na chegada.

const FOG = { get cell() { return MAP / this.n; }, n: 30, r: 10, far: 14, start: 14 }; // far = alcance com a navegação consertada
const FLAG = { reach: 2.6, col: '#ff4a5e' };
const MAP_TXT = { ship: 'Nave', flag: 'Sua marca', rover: 'Carro lunar', struct: 'Construções', part: 'Peças da nave', site: 'Missão Aurora', cave: 'Cavernas', sig: 'Sinal estranho', read: 'Medição' };

// ---------- área vista ----------
const seenOk = (a) => Array.isArray(a) && a.length === FOG.n && a.every((v) => Number.isInteger(v) && v >= 0 && v < 2 ** FOG.n);
const flagOk = (f, big = BIG) => f === null || (!!f && typeof f === 'object' && Number.isFinite(f.x) && Number.isFinite(f.y) && dist(f.x, f.y, SIZES[big].map / 2, SIZES[big].map / 2) <= SIZES[big].r);
const isSeen = (x, y) => !!((G.S.seen[Math.floor(y / FOG.cell)] >> Math.floor(x / FOG.cell)) & 1);
function reveal(a, x, y, r) {
  const C = FOG.cell, lo = (v) => Math.max(0, Math.floor((v - r) / C)), hi = (v) => Math.min(FOG.n - 1, Math.floor((v + r) / C));
  for (let j = lo(y); j <= hi(y); j++) for (let i = lo(x); i <= hi(x); i++) if (dist((i + 0.5) * C, (j + 0.5) * C, x, y) < r) a[j] |= 1 << i;
}
// jogo salvo antes do mapa existir: o que foi recolhido, visitado ou construído mostra por onde o jogador passou
function seenFrom(S) {
  const a = new Array(FOG.n).fill(0), at = (o) => reveal(a, o.x, o.y, FOG.r); reveal(a, MID, MID, FOG.start);
  for (const n of G.SW.nodes) if (S.taken[n.id] || (n.site != null && S.sites[SITES[n.site].id]) || (n.cave != null && S.caves[n.cave]) || (n.mark != null && n.mark < S.marks)) at(n);
  for (const s of S.structs) at(s); if (S.rover) at(S.rover); if (S.cave == null) at(S.p); return a;
}
function explored() {
  let n = 0, t = 0; const C = FOG.cell;
  for (let j = 0; j < FOG.n; j++) for (let i = 0; i < FOG.n; i++) if (dist((i + 0.5) * C, (j + 0.5) * C, MID, MID) < PLAY_R) { t++; if ((G.S.seen[j] >> i) & 1) n++; } return n / t;
}
function stepMap(dt) {
  const S = G.S, p = S.p; G.mapT = (G.mapT || 0) - dt; if (G.mapT > 0 || inCave()) return; G.mapT = 0.25;
  reveal(S.seen, p.x, p.y, S.sys.nav ? FOG.far : FOG.r);
  if (!S.mapTip && !tutOn() && !G.event && dist(p.x, p.y, MID, MID) > 16) { S.mapTip = 1; UI.toast('Aperte M para ver o mapa da região.'); }
  const f = S.flag; if (!f) return; const d = dist(f.x, f.y, p.x, p.y);
  if (d > FLAG.reach + 1.5) f.go = 1; else if (f.go && d < FLAG.reach) { S.flag = null; SFX.play('get'); UI.toast('Você chegou à marca.'); }
}

// ---------- lugares ----------
function mapItems() {
  const S = G.S, out = [], add = (k, o, n, more) => { if (dist(o.x, o.y, MID, MID) <= PLAY_R + 1) out.push({ k, x: o.x, y: o.y, n, ...more }); }, nx = nextSite(), sig = signalOn() && S.sigTip;
  for (const n of [...G.SW.nodes, ...S.extra]) {
    const N = NODES[n.type], vis = isSeen(n.x, n.y);
    if (N && N.part) { if (isUp(n)) add('part', n, ITEMS[n.type].n); }
    else if (N && n.type !== 'pedra') { if (vis && isUp(n)) { const q = ITEMS[n.type] || N; add('ore', n, q.n, { col: q.col, big: !!q.reg }); } }
  }
  for (const n of G.SW.nodes) {
    const vis = isSeen(n.x, n.y);
    if (n.cave === RUIN) { if (isUp(n)) add('sig', n, S.caves[RUIN] ? CAVES[RUIN].n : 'Passagem aberta pelas pedras', { dim: !!S.ruin.met }); }
    else if (n.cave != null) { const d = !!S.caves[n.cave]; if (d || vis) add('cave', n, d ? CAVES[n.cave].n : 'Caverna não visitada', { dim: d }); }
    else if (n.site != null) { const s = siteOf(n), d = siteDone(s); if (d || vis || s === nx) add('site', n, d ? s.n : 'Local da missão Aurora', { dim: d }); }
    else if (n.mark != null) { const d = markDone(n); if (d || (sig && n.mark === S.marks)) add('sig', n, d ? MARKS[n.mark].n : 'Sinal estranho', { dim: d }); }
  }
  for (const s of S.structs) add('struct', s, (RECIPES.find((r) => r.id === s.id) || { n: 'Construção' }).n);
  if (S.rover && !S.riding) add('rover', S.rover, 'Carro lunar');
  const q = reqNow(); if (q && q.pts) for (const c of q.pts) if (!c[2]) add('read', { x: c[0], y: c[1] }, 'Ponto de medição');
  add('ship', SHIP_AT, 'Nave'); if (S.flag) add('flag', S.flag, 'Sua marca'); return out;
}
// na caverna, o mapa mostra a entrada por onde o jogador desceu
const mapMe = () => (inCave() ? G.SW.nodes.find((n) => n.cave === G.S.cave) : G.S.p);

const MAP_ICON = {
  ore: (g, o) => { if (o.big) return poly(g, [[0, -4.2], [4.2, 0], [0, 4.2], [-4.2, 0]], o.col, '#0b0d14', 1.2); g.fillStyle = o.col; g.fillRect(-1.6, -1.6, 3.2, 3.2); },
  struct: (g) => { g.fillStyle = '#0b0d14'; g.fillRect(-4, -4, 8, 8); g.fillStyle = '#74f29a'; g.fillRect(-2.8, -2.8, 5.6, 5.6); },
  part: (g) => { ell(g, 0, 0, 6.2, 6.2, '#0b0d14'); ell(g, 0, 0, 5, 5, '#ff7a2f'); ell(g, 0, 0, 2.2, 2.2, '#fff'); },
  cave: (g, o) => { g.beginPath(); g.moveTo(-5.5, 4.5); g.lineTo(-5.5, 0); g.arc(0, 0, 5.5, Math.PI, 0); g.lineTo(5.5, 4.5); g.closePath(); g.fillStyle = o.dim ? '#b06a94' : '#ff7ac0'; g.fill(); g.strokeStyle = '#0b0d14'; g.lineWidth = 1.2; g.stroke(); ell(g, 0, 1.8, 2.4, 2.7, '#0b0d14'); },
  site: (g, o) => { const q = o.dim ? 5 : 6.5; poly(g, [[0, -q], [q, 0], [0, q], [-q, 0]], o.dim ? '#5f8dba' : '#6fbcff', '#0b0d14', 1.2); if (!o.dim) ell(g, 0, 0, 1.9, 1.9, '#fff'); },
  sig: (g, o) => { ell(g, 0, 0, 6, 6, '#0b0d14'); g.strokeStyle = o.dim ? '#86a84a' : LIME; g.lineWidth = 1.7; g.beginPath(); g.arc(0, 0, 4.6, 0, TAU); g.stroke(); ell(g, 0, 0, 1.9, 1.9, o.dim ? '#86a84a' : LIME); },
  rover: (g) => { rrect(g, -6.5, -4.5, 13, 9, 2, '#0b0d14'); rrect(g, -5.3, -3.3, 10.6, 6.6, 1.4, '#f2c14e'); },
  read: (g) => { for (const [w, c] of [[4, '#0b0d14'], [1.9, RADIO.col]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, 4.2, 0, TAU); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(u * 2.4, v * 2.4); g.lineTo(u * 7.4, v * 7.4); } g.stroke(); } },
  ship: (g) => poly(g, [[0, -7.5], [6.4, 6], [-6.4, 6]], '#f4f1ea', '#0b0d14', 1.5),
  flag: (g) => { line(g, [[0, 1], [0, -14]], '#0b0d14', 4); poly(g, [[0, -14.5], [10.5, -10.5], [0, -6]], FLAG.col, '#0b0d14', 1.5); line(g, [[0, 1], [0, -14]], '#fff', 1.7); ell(g, 0, 1, 2, 2, '#fff'); },
};
const iconCache = {};
function mapIcon(k) {
  if (iconCache[k]) return iconCache[k]; const c = makeCanvas(48, 48), g = c.getContext('2d'); g.translate(k === 'flag' ? 17 : 24, k === 'flag' ? 37 : 24); g.scale(2.3, 2.3); MAP_ICON[k](g, {}); return (iconCache[k] = c.toDataURL());
}
// ícone usado no guia e nas conquistas
ART.initMap = function () {
  const c = makeCanvas(96, 96), g = c.getContext('2d'); ell(g, 48, 48, 40, 40, '#7d7b7c'); for (const [x, y, r] of [[32, 38, 9], [58, 62, 12], [66, 34, 6], [36, 66, 5]]) { ell(g, x, y, r, r, '#55545c'); ell(g, x + 1.5, y + 1.5, r * 0.78, r * 0.78, '#66656b'); }
  g.lineWidth = 5; g.strokeStyle = '#ff7a2f'; g.beginPath(); g.arc(48, 48, 40, 0, TAU); g.stroke(); g.translate(44, 60); g.scale(2.7, 2.7); MAP_ICON.flag(g); ART.icon.mapa = c.toDataURL();
};

// ---------- desenho ----------
// relevo visto de cima, em coordenadas do mapa; calculado uma vez por mundo
function mapTerrain(T) {
  if (T.mapCv) return T.mapCv; const cv = T.mapCv = makeCanvas(GN, GN), g = cv.getContext('2d'), img = g.createImageData(GN, GN), d = img.data;
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const k = j * GN + i, o = k * 4, q = (clamp(T.L[k], 0, 1) * 255 | 0) * 3, c = ((j >> 2) * TN + (i >> 2)) * 3, ic = T.I[k];
    const cold = Math.max(0, ic), hot = Math.max(0, -ic); d[o] = Math.min(255, RAMP[q] * T.C[c]) * (1 - cold * 0.5) + 150 * hot; d[o + 1] = Math.min(255, RAMP[q + 1] * T.C[c + 1] + 30 * cold + 50 * hot); d[o + 2] = Math.min(255, RAMP[q + 2] * T.C[c + 2] + 80 * cold); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); return cv;
}
const MapUI = {
  info: '', cur: null, s: 1, c: 0,
  px(o) { const dx = o.x - MID, dy = o.y - MID; return [this.c + (dx - dy) * Math.SQRT1_2 * this.s, this.c + (dx + dy) * Math.SQRT1_2 * this.s]; }, // mesma orientação do radar e da tela
  tile(X, Y) { const u = (X - this.c) / this.s, v = (Y - this.c) / this.s; return { x: MID + (u + v) * Math.SQRT1_2, y: MID + (v - u) * Math.SQRT1_2 }; },
  draw() {
    const cv = $('map'); if (!cv || !cv.clientWidth) return; const N = cv.clientWidth, k = Math.min(2, devicePixelRatio || 1), W = Math.round(N * k), S = G.S; if (cv.width !== W) cv.width = cv.height = W;
    const g = cv.getContext('2d'), R = N / 2 - 6, s = this.s = R / PLAY_R; this.c = N / 2; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, N, N); g.lineCap = g.lineJoin = 'round';
    g.save(); g.beginPath(); g.arc(N / 2, N / 2, R, 0, TAU); g.fillStyle = '#0b0d14'; g.fill(); g.clip();
    const q = s * Math.SQRT1_2, H = MAP / 2; g.save(); g.transform(q, q, -q, q, N / 2, N / 2); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(mapTerrain(G.SW.terrain), -H, -H, MAP, MAP);
    const f = makeCanvas(FOG.n, FOG.n), fg = f.getContext('2d'), im = fg.createImageData(FOG.n, FOG.n);
    for (let j = 0; j < FOG.n; j++) for (let i = 0; i < FOG.n; i++) { const o = (j * FOG.n + i) * 4; im.data[o] = 11; im.data[o + 1] = 13; im.data[o + 2] = 20; im.data[o + 3] = (S.seen[j] >> i) & 1 ? 0 : 232; }
    fg.putImageData(im, 0, 0); g.drawImage(f, -H, -H, MAP, MAP); g.restore();
    for (const c of S.cracks) if (c.open) { g.beginPath(); c.pts.forEach(([x, y], i) => { const a = this.px({ x, y }); i ? g.lineTo(...a) : g.moveTo(...a); }); g.strokeStyle = '#d9694a'; g.lineWidth = 1.6; g.stroke(); }
    g.restore(); g.beginPath(); g.arc(N / 2, N / 2, R, 0, TAU); g.strokeStyle = 'rgba(255,122,47,.75)'; g.lineWidth = 2; g.stroke();
    const z = N < 420 ? 1 : 1.35, put = (fn, o, e) => { const [x, y] = this.px(o); g.save(); g.translate(x, y); g.scale(z, z); fn(g, e || o); g.restore(); };
    regionNames(g, (o) => this.px(o), N); this.items = mapItems(); for (const o of this.items) put(MAP_ICON[o.k], o);
    const me = mapMe(), p = S.p, a = inCave() ? -Math.PI / 2 : Math.atan2(p.fy, p.fx); put((h) => { h.strokeStyle = 'rgba(127,212,232,.85)'; h.lineWidth = 1.6; h.beginPath(); h.arc(0, 0, 11, 0, TAU); h.stroke(); h.rotate(a); poly(h, [[8, 0], [-5, -5.4], [-2, 0], [-5, 5.4]], '#7fd4e8', '#0b0d14', 1.4); }, me);
    if (this.cur) put((h) => { for (const [w, c] of [[4.5, '#0b0d14'], [2, '#fff']]) { h.strokeStyle = c; h.lineWidth = w; h.beginPath(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { h.moveTo(u * 5, v * 5); h.lineTo(u * 13, v * 13); } h.stroke(); } }, this.cur);
    // escala: 1 tile = 3 m
    const L = 100 / 3 * s; g.font = '600 13px Bahnschrift, "Segoe UI", sans-serif'; g.fillStyle = '#c3c7d2'; g.textAlign = 'left'; g.fillText('100 m', 4, N - 12); line(g, [[4, N - 5], [4 + L, N - 5]], '#c3c7d2', 2);
    $('map-info').textContent = this.info || this.help();
  },
  help: () => (Pad.on ? `Mova a mira com a alavanca. ${PAD_NAMES[Pad.kind].A} põe a marca.` : Touch.on ? 'Toque num ponto para pôr sua marca.' : 'Clique num ponto para pôr sua marca.'),
  near(o) { let best = null, bd = (Touch.on ? 20 : 13) / this.s; for (const q of this.items || []) { const d = dist(q.x, q.y, o.x, o.y) + (q.k === 'ore' ? 4 / this.s : 0); if (d < bd) { bd = d; best = q; } } return best; }, // minério só ganha se não houver lugar por perto
  text(o) { const q = this.near(o), me = mapMe(), r = regionOf(G.SW.terrain, o.x, o.y); return `${q ? q.n : isSeen(o.x, o.y) ? (r && G.S.regs[r] ? REGIONS[r].n : 'Ponto livre') : 'Área não explorada'}, ${Math.round(dist(o.x, o.y, me.x, me.y) * 3)} m`; },
  hover(o) { this.info = dist(o.x, o.y, MID, MID) > PLAY_R ? '' : this.text(o); $('map-info').textContent = this.info || this.help(); },
  // põe a marca; em cima da marca atual, tira
  set(o) {
    if (dist(o.x, o.y, MID, MID) > PLAY_R) return; const q = this.near(o), S = G.S;
    if (q && q.k === 'flag') { this.unset(); return; }
    const at = q || o, me = mapMe(); if (dist(at.x, at.y, me.x, me.y) < FLAG.reach) { SFX.play('no'); this.info = 'Você já está aí.'; this.draw(); return; }
    this.info = `Marca: ${this.text(at)}`; S.flag = { x: at.x, y: at.y, go: 0 }; SFX.play('get'); UI.render();
  },
  unset() { if (!G.S.flag) return; G.S.flag = null; this.info = 'Marca retirada.'; SFX.play('rung'); UI.render(); },
  move(X, Y) { const c = this.cur || { ...(G.S.flag || mapMe()) }, a = this.px(c), o = this.tile(a[0] + X * this.s, a[1] + Y * this.s), d = dist(o.x, o.y, MID, MID), k = d > PLAY_R - 0.5 ? (PLAY_R - 0.5) / d : 1; this.cur = { x: MID + (o.x - MID) * k, y: MID + (o.y - MID) * k }; this.info = this.text(this.cur); this.draw(); },
  // teclado: setas ou WASD movem a mira, Enter ou E marca
  key(e) {
    const c = e.code, d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[c];
    if (d) { e.preventDefault(); this.move(d[0] * 1.5, d[1] * 1.5); return true; }
    if (e.repeat) return true; if ((c === 'Enter' && e.target.tagName !== 'BUTTON') || c === 'KeyE') { if (this.cur) this.set(this.cur); return true; }
    if (c === 'Delete' || c === 'Backspace') { this.unset(); return true; } return false;
  },
  pad(dt, held, hit, L) {
    const x = (held(15) ? 1 : 0) - (held(14) ? 1 : 0) || (L ? L[0] : 0), y = (held(13) ? 1 : 0) - (held(12) ? 1 : 0) || (L ? L[1] : 0); if (x || y) this.move(x * 34 * dt, y * 34 * dt);
    if (hit(0)) { if (this.cur) this.set(this.cur); } else if (hit(2)) this.unset(); else if (hit(1) || hit(8) || hit(9)) UI.close();
  },
};
function openMap() { MapUI.info = ''; MapUI.cur = null; UI.open('map'); }
function mapPanel() {
  const S = G.S, has = new Set(mapItems().map((o) => o.k)), keys = Object.keys(MAP_TXT).filter((k) => has.has(k)), ores = RAW.filter((k) => (ITEMS[k].reg ? S.regs[ITEMS[k].reg] : k !== 'ferro' && !DEEP.includes(k))); // ferro e cristais das cavernas não têm lugar no mapa
  return `<section class="panel mapa" role="dialog" aria-label="Mapa"><canvas id="map" tabindex="0" data-focus aria-label="Mapa da região. Setas movem a mira e Enter põe a marca."></canvas>
    <aside><header><h2>Mapa</h2><button class="x" data-act="close">Fechar</button></header><p id="map-info" role="status"></p>${S.flag ? '<button data-act="unflag">Tirar a marca</button>' : ''}
    <ul class="legend">${keys.map((k) => `<li><img src="${mapIcon(k)}" alt="">${MAP_TXT[k]}</li>`).join('')}</ul><ul class="legend ores">${ores.map((k) => `<li><i class="${ITEMS[k].reg ? 'dia' : ''}" style="background:${ITEMS[k].col}"></i>${ITEMS[k].n}</li>`).join('')}<li><i style="background:#fff"></i>Caixa</li><li><i style="background:${NODES.semente.col}"></i>Semente</li></ul>
    <p>${Math.floor(explored() * 100)}% da região explorada.${inCave() ? ' Você está na caverna: a seta mostra a entrada.' : ''}</p></aside></section>`;
}
function mapHud() {
  const f = G.S.flag, v = f && !inCave() ? `${Math.round(dist(f.x, f.y, G.S.p.x, G.S.p.y) * 3)} m` : ''; if (UI.cache.flag === v) return; UI.cache.flag = v; const e = $('flag'); e.hidden = !v; e.innerHTML = v && ico('flag') + v;
}
const flagHere = () => (G.S.flag && !inCave() ? G.S.flag : null);
function mapRadar(g, edge) { const f = flagHere(); if (f) edge(f, (x, y) => { g.save(); g.translate(x, y + 3); g.scale(0.85, 0.85); MAP_ICON.flag(g); g.restore(); }); }
function mapGround(ctx, at, seen, t) {
  const f = flagHere(); if (!f) return; const [x, y] = at(f); if (!seen([x, y], 120)) return; const w = Math.sin(t * 2.4) * 2.5;
  ell(ctx, x + 9, y + 3, 15, 4.5, 'rgba(8,9,15,.5)'); line(ctx, [[x, y], [x, y - 62]], '#0b0d14', 6); line(ctx, [[x, y], [x, y - 62]], '#e9e6df', 3); poly(ctx, [[x + 1, y - 62], [x + 32, y - 52 + w], [x + 1, y - 40]], FLAG.col, '#0b0d14', 2);
}
function mapGlow(ctx, at, seen, night) { const f = flagHere(); if (!f || night < 0.05) return; const [x, y] = at(f); if (seen([x, y], 120)) FX.glow(ctx, x + 12, y - 50, 46, FLAG.col, 0.55 * night); }

document.addEventListener('click', (e) => { if (e.target.id !== 'map') return; const r = e.target.getBoundingClientRect(); MapUI.cur = null; MapUI.set(MapUI.tile(e.clientX - r.left, e.clientY - r.top)); });
document.addEventListener('pointermove', (e) => { if (e.target.id !== 'map' || e.pointerType === 'touch') return; const r = e.target.getBoundingClientRect(); MapUI.hover(MapUI.tile(e.clientX - r.left, e.clientY - r.top)); });
addEventListener('resize', () => { if (G.panel === 'map') MapUI.draw(); });
