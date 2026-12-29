'use strict';
// Matemática, ruído e projeção isométrica.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// Um tile tem 64x32 px; TW/TH são a metade disso. HZ = px por unidade de altura.
const TW = 32, TH = 16, HZ = 20;
const isoX = (x, y) => (x - y) * TW;
const isoY = (x, y, h) => (x + y) * TH - (h || 0) * HZ;

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise2(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash3(xi, yi, seed), b = hash3(xi + 1, yi, seed);
  const c = hash3(xi, yi + 1, seed), d = hash3(xi + 1, yi + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const s = (k) => {
    const o = (zi + k) * 7919;
    return lerp(lerp(hash3(xi, yi, o), hash3(xi + 1, yi, o), fx),
      lerp(hash3(xi, yi + 1, o), hash3(xi + 1, yi + 1, o), fx), fy);
  };
  return lerp(s(0), s(1), fz);
}

function fbm2(x, y, seed, oct) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += noise2(x, y, seed + i * 101) * a; n += a; x *= 2.03; y *= 2.03; a *= 0.5; }
  return v / n;
}

function fbm3(x, y, z, oct) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { v += noise3(x, y, z) * a; n += a; x = x * 2.03 + 11; y = y * 2.03 + 5; z *= 2.03; a *= 0.5; }
  return v / n;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
