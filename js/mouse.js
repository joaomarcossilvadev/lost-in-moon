'use strict';
// Mouse: a câmera acompanha o cursor, o astronauta parado olha para ele, o botão direito extrai, interage e constrói,
// e o esquerdo atira. Só vale quando o mouse é o aparelho em uso: no toque e no controle nada disto entra.

const MOUSE = { lookX: 0.19, lookY: 0.13, dead: 0.1, face: 3, reach: 6 };
const mouseLive = () => !!G.mouseOn && !Touch.on && !Pad.on;
// mexeu há pouco: depois disso ele para de virar sozinho, para não atrapalhar quem joga só no teclado
const mouseFresh = () => mouseLive() && (G.t - (G.mouseT ?? -99) < MOUSE.face || G.mouse || !!G.place);

// ponto do chão embaixo do cursor, contando a altura do terreno
function groundAt() {
  const X = (G.mx - View.ox) / G.cam.z / TW, Y = (G.my - View.oy) / G.cam.z, T = G.W.terrain; let h = 0, x = 0, y = 0;
  for (let i = 0; i < 6; i++) { const s = (Y + h * HZ) / TH; x = (s + X) / 2; y = (s - X) / 2; h = T.h(x, y); } return { x, y };
}
// o cursor está em cima do desenho do objeto? H = altura dele na tela
function hoverOn(o, r, H) {
  const X = (G.mx - View.ox) / G.cam.z - isoX(o.x, o.y), Y = (G.my - View.oy) / G.cam.z - isoY(o.x, o.y, G.W.terrain.h(o.x, o.y)); return Math.abs(X) < r * 45 + 10 && Y < r * 23 + 10 && Y > -H;
}
const HOVER_H = { ship: 200, struct: 90, rover: 60, cave: 90, site: 110, mark: 110, ruin: 90, drone: 90 };

const fireTip = () => (mouseLive() ? 'Segure o botão esquerdo do mouse para atirar.' : 'Segure F para atirar.');
const rightTip = () => (mouseLive() ? ' ou o botão direito do mouse' : '');

// ---------- câmera ----------
// desvio da câmera em pixels do mundo; devagar, com uma folga no centro da tela
const Look = {
  x: 0, y: 0,
  step(dt, w, h, Z, still) {
    let a = 0, b = 0; if (G.panel) return [this.x, this.y];
    if (!still && mouseLive() && G.mouseIn !== false) { const f = (v) => { const q = Math.min(1, Math.abs(v)); return Math.sign(v) * Math.max(0, q - MOUSE.dead) / (1 - MOUSE.dead); }; a = f((G.mx - w / 2) / (w / 2)) * MOUSE.lookX * w / Z; b = f((G.my - h / 2) / (h / 2)) * MOUSE.lookY * h / Z; }
    const q = 1 - Math.exp(-dt * 3.5); this.x += (a - this.x) * q; this.y += (b - this.y) * q; return [this.x, this.y];
  },
};
// parado, o astronauta olha para o cursor
function lookAtMouse(p, dt) {
  if (!mouseFresh() || G.drilling || G.fixing || p.z > 0) return; const m = groundAt(), dx = m.x - p.x, dy = m.y - p.y, sx = dx - dy, sy = dx + dy, l = Math.hypot(sx, sy); if (l > 0.5) turnTo(p, sx / l, sy / l, 1 - Math.exp(-dt * 12));
}

// ---------- botões ----------
function mouseDown(e) {
  if (Touch.on || (e.button !== 0 && e.button !== 2)) return; SFX.start(); G.mx = e.clientX; G.my = e.clientY; if (G.mode !== 'play' || G.panel) return; G.mouseOn = true; G.mouseT = G.t;
  if (G.place && e.button === 0) { UI.toast('Use o botão direito para construir.'); return; } // o esquerdo só atira
  if (G.place) { G.target = findTarget(); if (G.target && G.target.kind !== 'cave') G.target = null; pressInteract(); return; }
  if (e.button === 2) { G.mouse = true; if (!G.S.riding && !G.cut && !boarding()) G.target = findTarget(); if (!G.S.riding) pressInteract(); return; }
  if (G.S.up.laser) { G.fire = true; gunHint(); return; }
  if (!G.S.tips.botao && !G.S.riding) { G.S.tips.botao = 1; UI.toast('Use o botão direito para extrair, interagir e construir. O esquerdo atira, quando você tiver a pistola.'); }
}
function initMouse(cv) {
  cv.addEventListener('mousedown', mouseDown);
  addEventListener('contextmenu', (e) => { if (G.mode === 'play') e.preventDefault(); }); // o botão direito é do jogo, mesmo quando solta em cima de um quadro
  addEventListener('mouseup', (e) => { if (e.button === 2) G.mouse = false; else if (e.button === 0) G.fire = false; });
  addEventListener('mousemove', (e) => { G.mx = e.clientX; G.my = e.clientY; G.mouseIn = true; if (!Touch.on) { G.mouseOn = true; G.mouseT = G.t; } });
  document.documentElement.addEventListener('mouseleave', () => { G.mouseIn = false; });
}

// ---------- desenho ----------
// mouse em miniatura com o botão direito aceso, ao lado da tecla
function drawMouseKey(ctx, x, y) {
  ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#f4f1ea'; ctx.fillStyle = '#ff7a2f'; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.arcTo(x + 7, y - 9, x + 7, y - 2, 7); ctx.lineTo(x + 7, y - 1); ctx.lineTo(x, y - 1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.roundRect(x - 7, y - 9, 14, 19, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 1); ctx.moveTo(x - 7, y - 1); ctx.lineTo(x + 7, y - 1); ctx.stroke(); ctx.restore();
}
