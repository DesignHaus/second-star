// Parchment panels and buttons that exist inside the 3D world.
import * as THREE from 'three';
export const FONT = '"IM Fell English SC", "IM Fell English", Georgia, serif';
export const BODY = '"IM Fell English", Georgia, serif';
function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
export function wrap(x, t, w) { const o = []; for (const para of t.split('\n')) { let l = ''; for (const k of para.split(' ')) { if (x.measureText(l + k).width > w && l) { o.push(l.trim()); l = ''; } l += k + ' '; } o.push(l.trim()); } return o; }
export function parchment(x, w, h, r = 26) {
  x.clearRect(0, 0, w, h); rr(x, 6, 6, w - 12, h - 12, r); const g = x.createRadialGradient(w / 2, h / 2, h * .1, w / 2, h / 2, w * .62); g.addColorStop(0, '#f8e9c6'); g.addColorStop(.75, '#ecd39c'); g.addColorStop(1, '#cfa662'); x.fillStyle = g; x.fill();
  x.save(); x.clip(); x.globalAlpha = .05; for (let i = 0; i < 240; i++) { x.fillStyle = i % 2 ? '#6b3f12' : '#fff7de'; const s = 4 + Math.random() * 50; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, s, s * .3, Math.random() * 3, 0, 7); x.fill(); } x.restore();
  x.lineWidth = 5; x.strokeStyle = '#8a5a1e'; rr(x, 6, 6, w - 12, h - 12, r); x.stroke(); x.lineWidth = 1.6; rr(x, 17, 17, w - 34, h - 34, r - 8); x.stroke();
}
export class Panel {
  constructor(wm, hm, px, draw) { this.c = document.createElement('canvas'); this.c.width = px; this.c.height = Math.round(px * hm / wm); this.x = this.c.getContext('2d'); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, fog: false, toneMapped: false, side: THREE.DoubleSide })); this.mesh.renderOrder = 8; this.w = wm; this.h = hm; if (draw) this.draw(draw); }
  draw(f) { f(this.x, this.c.width, this.c.height); this.t.needsUpdate = true; return this; }
}
export function star(x, cx, cy, R, fill, stroke = '#6b3f12') { x.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? R * .42 : R, a = k * Math.PI / 5; x[k ? 'lineTo' : 'moveTo'](cx + r * Math.sin(a), cy - r * Math.cos(a)); } x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } x.lineWidth = R * .1; x.strokeStyle = stroke; x.lineJoin = 'round'; x.stroke(); }
export class Button extends Panel {
  constructor(label, cb, wm = .56, hm = .135) { super(wm, hm, 640); this.cb = cb; this.label = label; this.hot = 0; this.paint(); this.mesh.userData.btn = this; this.out = true; }
  paint() { this.draw((x, w, h) => { x.clearRect(0, 0, w, h); rr(x, 8, 8, w - 16, h - 16, h / 2.4); const g = x.createLinearGradient(0, 0, 0, h); if (this.hot) { g.addColorStop(0, '#fff2bd'); g.addColorStop(1, '#f2b43a'); } else { g.addColorStop(0, '#f7d57a'); g.addColorStop(.5, '#dc9c2c'); g.addColorStop(1, '#a9660f'); } x.fillStyle = g; x.fill(); x.lineWidth = 6; x.strokeStyle = '#5a300a'; x.stroke(); x.lineWidth = 2; x.strokeStyle = 'rgba(255,248,214,.9)'; rr(x, 18, 18, w - 36, h - 36, h / 2.9); x.stroke(); let s = h * .40; do { x.font = `${s}px ${FONT}`; s -= 2; } while (x.measureText(this.label).width > w - 90); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#3a1b04'; x.fillText(this.label, w / 2, h * .53); }); }
  setHot(h) { if (h !== this.hot) { this.hot = h; this.paint(); this.mesh.scale.setScalar(h ? 1.06 : 1); } }
}
