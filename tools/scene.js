// Shared painted scene for store assets: covers (marketing.html) and the trailer (trailer.js).
import { painter } from "../src/core/painter.js";
import { THEMES } from "../src/core/themes.js";
import { themed } from "../src/core/biomes.js";

export const THEME = themed(THEMES.day, "town");
export const RED = THEME.players[0];
export const GOLD_TRAIL = ["#ffd700", "#fff6c0"];

// Each format: low-res art size, output scale, hero size and title layout.
export const FORMATS = {
  // The sleigh is a fixed 125x37 art pixels, so a smaller art canvas = a bigger hero.
  landscape: { w: 320, h: 180, hx: 0.5, hy: 0.5, title: ["SLEIGH RACE"], ty: 0.2, ts: 0.085 },
  portrait:  { w: 200, h: 300, hx: 0.5, hy: 0.5, title: ["SLEIGH", "RACE"], ty: 0.13, ts: 0.12 },
  square:    { w: 180, h: 180, hx: 0.5, hy: 0.6, title: ["SLEIGH", "RACE"], ty: 0.14, ts: 0.105 },
  videoL:    { w: 320, h: 180, hx: 0.5, hy: 0.5, title: ["SLEIGH RACE"], ty: 0.2, ts: 0.085 },
  videoP:    { w: 216, h: 324, hx: 0.5, hy: 0.5, title: ["SLEIGH", "RACE"], ty: 0.13, ts: 0.12 },
};

// fixed rooftop row (seeded) so covers are identical every run
function rooftops(W) {
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const out = []; let x = -20;
  while (x < W * 6) { // tower height scales with the scene
    if (r() < 0.12) { out.push({ x, w: 20, h: Math.round(W > 250 ? 60 : 70), tower: true }); x += 24 + 40 + r() * 50; continue; }
    const w = Math.round(50 + r() * 40), h = Math.round(18 + r() * 16);
    out.push({ x, w, h, chim: r() < 0.8 ? Math.round(6 + r() * (w - 22)) : null }); x += w + Math.round(30 + r() * 60);
  }
  return out;
}

export const snow = Array.from({ length: 90 }, (_, i) => ({ x: (i * 97.13) % 1, y: (i * 53.71) % 1, s: 0.4 + ((i * 7) % 5) / 6, d: (i * 31) % 100 }));

// Paint one frame. cam = world scroll (px), t = frame counter, titleA = title opacity.
export function frame(fmt, out, cam, t, titleA) {
  const F = FORMATS[fmt], W = F.w, H = F.h;
  const art = frame.art?.[fmt] || ((frame.art ||= {})[fmt] = Object.assign(document.createElement("canvas"), { width: W, height: H }));
  const ctx = art.getContext("2d");
  const g = painter(ctx, THEME, W, H), houses = frame.houses?.[fmt] || ((frame.houses ||= {})[fmt] = rooftops(W));
  g.sky(); g.clouds(cam * 0.3, t); g.hills(cam); g.trees(cam);
  for (const h of houses) {
    const sx = Math.round(h.x - cam % (W * 4)); if (sx < -140 || sx > W + 20) continue;
    if (h.tower) g.tower(sx, h.w, h.h, t);
    else g.house(sx, h.w, h.h, { chim: h.chim, wish: false, done: new Set(), top: g.base - h.h, seed: h.x }, t);
  }
  for (const h of houses) { const sx = Math.round(h.x - cam % (W * 4)); if (h.chim == null || sx < -140 || sx > W + 20) continue; g.smoke(sx + h.chim + g.CW / 2, g.base - h.h - g.CH - 4, t + h.x); }
  g.ground();
  // hero sleigh, centred (its art spans x -45..80, y -3..34 from the draw point)
  const bob = Math.round(Math.sin(t / 22) * 2);
  g.sleigh(Math.round(W * F.hx - 17), Math.round(H * F.hy - 15) + bob, RED, t, { char: 0, trail: GOLD_TRAIL });
  // falling snow
  for (const f of snow) {
    const x = ((f.x * W - t * 0.3 * f.s - cam * 0.15 * f.s) % W + W) % W, y = ((f.y * H + t * 0.45 * f.s) % H);
    ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 0.55 + f.s * 0.3; ctx.fillRect(Math.round(x), Math.round(y), f.s > 0.9 ? 2 : 1, f.s > 0.9 ? 2 : 1); ctx.globalAlpha = 1;
  }
  // upscale crisply, then the title in a real font at full resolution
  const o = out.getContext("2d"); o.imageSmoothingEnabled = false;
  o.drawImage(art, 0, 0, out.width, out.height);
  if (titleA > 0) drawTitle(o, F, out.width, out.height, titleA);
}

export function drawTitle(o, F, OW, OH, a) {
  const size = Math.round(OH * F.ts * (OW < OH ? 0.75 : 1) * (OW === OH ? 1.2 : 1));
  o.save(); o.globalAlpha = a; o.textAlign = "center"; o.textBaseline = "middle";
  o.font = `${size}px "Press Start 2P"`; o.lineJoin = "round";
  F.title.forEach((line, i) => {
    const y = OH * F.ty + i * size * 1.3;
    o.lineWidth = size * 0.42; o.strokeStyle = "#1b1530"; o.strokeText(line, OW / 2, y + size * 0.1);
    o.fillStyle = "#1b1530"; o.fillText(line, OW / 2, y + size * 0.16);
    o.fillStyle = i === F.title.length - 1 && F.title.length > 1 ? "#ffd23a" : "#ffffff";
    if (F.title.length === 1) { // single line: SLEIGH white, RACE gold
      const [a1, b1] = line.split(" "), wA = o.measureText(a1 + " ").width, wB = o.measureText(b1).width, x0 = OW / 2 - (wA + wB) / 2;
      o.textAlign = "left"; o.fillStyle = "#ffffff"; o.fillText(a1, x0, y); o.fillStyle = "#ffd23a"; o.fillText(b1, x0 + wA, y); o.textAlign = "center";
    } else o.fillText(line, OW / 2, y);
  });
  o.restore();
}

