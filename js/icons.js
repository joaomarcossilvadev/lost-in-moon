'use strict';
// Ícones de traço da tela de jogo e as linhas curtas que os usam no lugar de frases.

const ICONS = {
  wrench: '<path d="M14.6 6.6a4.2 4.2 0 0 1 5.6-3l-2.9 2.9.4 2.1 2.1.4 2.9-2.9a4.2 4.2 0 0 1-5.8 5L8.2 19.8a2.3 2.3 0 0 1-3.3-3.3z"/>',
  sun: '<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M4.9 19.1l1.9-1.9M17.2 6.8l1.9-1.9"/>',
  moon: '<path d="M19.5 14.6A8.2 8.2 0 0 1 9.4 4.5a8.2 8.2 0 1 0 10.1 10.1z"/>',
  dusk: '<path d="M2 18h20M6 14a6 6 0 0 1 12 0M12 3v3M4 8l2 1.6M20 8l-2 1.6"/>',
  arch: '<path d="M4 20v-8a8 8 0 0 1 16 0v8h-4.5v-7a3.5 3.5 0 0 0-7 0v7z"/>',
  gem: '<path d="M12 3l8 9-8 9-8-9z"/>', ring: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/>', hex: '<path d="M7 3.6h10l5 8.4-5 8.4H7L2 12z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.8V12l3.6 2.2"/>',
  dot: '<circle cx="12" cy="12" r="4.5" fill="currentColor"/><circle cx="12" cy="12" r="9"/>',
  arrow: '<path d="M3 12h16M12.5 5.5 19 12l-6.5 6.5"/>',
  radio: '<path d="M12 11v10M8 21h8M8.5 14.5a5 5 0 1 1 7 0M5.5 17.5a9.2 9.2 0 1 1 13 0"/>',
  ship: '<path d="M12 2.5c4 3.2 5 7 5 11.5H7c0-4.5 1-8.3 5-11.5zM7 14l-3.5 5H9M17 14l3.5 5H15M10 19l2 3 2-3"/>',
  warn: '<path d="M12 3 2.5 20h19zM12 9.5V14M12 17.2v.1"/>',
  meteor: '<circle cx="8.5" cy="15.5" r="5"/><path d="M12.5 9.5 20 3M15 13l6-5M9 8l5-5"/>',
  quake: '<path d="M2 13h4l2.5-7 4 13 3-9 1.8 3H22"/>',
  drop: '<path d="M12 3c4 5 6 7.7 6 11a6 6 0 0 1-12 0c0-3.3 2-6 6-11z"/>',
  flag: '<path d="M6 21V3M6 4h11l-2.5 4L17 12H6"/>',
  air: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3"/>',
};
// deg gira o ícone: serve para a seta apontar a direção
const ico = (k, deg) => `<svg class="ico i-${k}" viewBox="0 0 24 24" aria-hidden="true"${deg == null ? '' : ` style="transform:rotate(${Math.round(deg)}deg)"`}>${ICONS[k]}</svg>`;
const pic = (id) => `<img src="${ART.icon[id]}" alt="${(ITEMS[id] || RECIPES.find((r) => r.id === id) || { n: '' }).n}">`;
const tipRow = (body, cls = '') => `<p class="tip ${cls}">${body}</p>`;
// onde achar um material raro, em ícones: o material, a direção ou o arco das cavernas, e a broca que falta
function tipRare(k) {
  const bit = tooHard(k) ? pic(bitFor(k).id) : ''; if (!ITEMS[k].reg) return tipRow(`${pic(k)}${ico('arch')}<span>Cavernas</span>${bit}`, 'cave');
  const m = regionMid(ITEMS[k].reg), dx = m.x - G.S.p.x, dy = m.y - G.S.p.y; return tipRow(`${pic(k)}${ico('arrow', Math.round(Math.atan2(dx + dy, dx - dy) / (Math.PI / 8)) * 22.5)}<span>${REGIONS[ITEMS[k].reg].n}</span>${bit}`);
}
const alertIco = (t) => ico(/solar/.test(t) ? 'sun' : /Terremoto|Tremor/.test(t) ? 'quake' : /meteoros/.test(t) ? 'meteor' : /Abastecendo|azamento/.test(t) ? 'drop' : 'warn');
function clockHtml() {
  const c = G.S.time % CYCLE, cave = inCave(), day = c < CFG.dayLen, left = Math.ceil((day ? CFG.dayLen - c : CYCLE - c) / 5) * 5, soon = day && left <= 32;
  const say = `Dia ${dayNum()}, ${cave ? 'na caverna' : day ? 'sol' : 'noite'}. ${day ? 'Noite' : 'Sol'} em ${clock(left)}`;
  return `<b title="${say}">${dayNum()}</b>${ico(cave ? 'arch' : soon ? 'dusk' : day ? 'sun' : 'moon')}<span>${clock(left)}</span>`;
}
