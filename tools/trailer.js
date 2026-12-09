// Records the CrazyGames hover-preview videos: real races (the player sleigh on autopilot) cut
// with quirky title cards, in landscape 1920x1080 and portrait 1080x1620 at the same time.
//
// Run it inside the game page (http://localhost:8787/) from the browser console:
//   const t = await import("/tools/trailer.js"); await t.record();
// Each finished video is POSTed to SINK (a tiny local receiver that writes it to marketing/).
import { startMatch, leaveMatch } from "../src/game/game.js";
import { painter } from "../src/core/painter.js";
import { THEMES } from "../src/core/themes.js";
import { themed } from "../src/core/biomes.js";
import { frame as coverFrame, drawTitle, FORMATS, snow } from "./scene.js";

const SINK = "http://127.0.0.1:8795/?name=";
const FPS = 30;
const NAMES = ["Santa", "Frosty_Rider", "Merry_Snowflake", "JinglePaws"];

// Timeline in seconds. Each race starts when its card starts, so it's already moving when shown.
const SHOTS = [
  { at: 0, kind: "cover" },
  { at: 1, kind: "card", race: { biome: "town", theme: "day" }, bg: "#e43b44",
    L: ["This year, Santa", "has competition."], P: ["This year,", "Santa has", "competition."] },
  { at: 3, kind: "game" },
  { at: 7, kind: "card", race: { biome: "forest", theme: "day" }, bg: "#25b062",
    L: ["Presents go down", "chimneys. Hopefully."], P: ["Presents go", "down chimneys.", "Hopefully."] },
  { at: 9, kind: "game" },
  { at: 13, kind: "card", race: { biome: "lake", theme: "night" }, bg: "#2f7de1",
    L: ["Naughty rivals", "get coal."], P: ["Naughty", "rivals get", "coal."] },
  { at: 15, kind: "game" },
  { at: 18.4, kind: "end", L: ["4 Santas. 1 winner."], P: ["4 Santas.", "1 winner."] },
];
const LENGTH = 19.8;

function race({ biome, theme }) {
  const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  const lo = { team: "dasher", sleigh: "classic", tl: 1, sl: 1 };
  startMatch({
    seed: Math.floor(Math.random() * 1e9), theme, biome, online: false, myPeer: "me", hostPeer: "me", trailer: true, order,
    lineup: NAMES.map((name, i) => ({ human: i === 0, peer: i === 0 ? "me" : undefined, name, char: i, lo })),
  });
}

// ---- title card: the hero sleigh idling on a flat colour, like a hover preview ----
const art = {};
function card(fmt, out, shot, t, local) {
  const F = FORMATS[fmt], W = F.w, H = F.h;
  const a = art[fmt] || (art[fmt] = Object.assign(document.createElement("canvas"), { width: W, height: H }));
  const ctx = a.getContext("2d"), g = painter(ctx, themed(THEMES.day, "town"), W, H);
  ctx.fillStyle = shot.bg; ctx.fillRect(0, 0, W, H);
  for (const f of snow) {
    const x = ((f.x * W - t * 0.3 * f.s) % W + W) % W, y = (f.y * H + t * 0.45 * f.s) % H;
    ctx.globalAlpha = 0.35 + f.s * 0.25; ctx.fillStyle = "#ffffff"; ctx.fillRect(Math.round(x), Math.round(y), f.s > 0.9 ? 2 : 1, f.s > 0.9 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
  const bob = Math.round(Math.sin(t / 10) * 2);
  g.sleigh(Math.round(W / 2 - 17), Math.round(H * (fmt === "videoL" ? 0.3 : 0.28)) + bob, THEMES.day.players[0], t, { char: 0, trail: ["#ffd700", "#fff6c0"] });
  const o = out.getContext("2d"); o.imageSmoothingEnabled = false; o.drawImage(a, 0, 0, out.width, out.height);
  caption(o, out.width, out.height, fmt === "videoL" ? shot.L : shot.P, fmt === "videoL" ? 0.66 : 0.62, local);
}

// caption that pops in (overshoot, then settles)
function caption(o, OW, OH, lines, ty, local) {
  const size = Math.round(Math.min(OW, OH) * (OW > OH ? 0.065 : 0.072));
  const k = Math.min(1, local / 0.25), pop = local < 0.25 ? 0.6 + 0.55 * Math.sin(k * Math.PI * 0.75) : 1;
  o.save(); o.translate(OW / 2, OH * ty); o.scale(pop, pop);
  o.textAlign = "center"; o.textBaseline = "middle"; o.font = `${size}px "Press Start 2P"`; o.lineJoin = "round";
  lines.forEach((line, i) => {
    const y = (i - (lines.length - 1) / 2) * size * 1.45;
    o.lineWidth = size * 0.45; o.strokeStyle = "#1b1530"; o.strokeText(line, 0, y + size * 0.1);
    o.fillStyle = "#1b1530"; o.fillText(line, 0, y + size * 0.16);
    o.fillStyle = i === lines.length - 1 ? "#ffd23a" : "#ffffff"; o.fillText(line, 0, y);
  });
  o.restore();
}

function gameplay(fmt, out, game) {
  const o = out.getContext("2d"); o.imageSmoothingEnabled = false;
  if (fmt === "videoL") o.drawImage(game, 0, 0, out.width, out.height);
  else o.drawImage(game, 67, 0, 180, 270, 0, 0, out.width, out.height); // 2:3 slice around the player sleigh
}

export async function record() {
  await document.fonts.load('40px "Press Start 2P"');
  const game = document.getElementById("c");
  const outs = { videoL: Object.assign(document.createElement("canvas"), { width: 1920, height: 1080 }),
                 videoP: Object.assign(document.createElement("canvas"), { width: 1080, height: 1620 }) };
  const type = "video/mp4;codecs=avc1.640028";
  const recs = Object.entries(outs).map(([fmt, c]) => {
    const st = c.captureStream(0), rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    return { fmt, c, track: st.getVideoTracks()[0], rec, parts, done };
  });
  // draw the first frame before starting so the video opens on the cover
  for (const f in outs) coverFrame(f, outs[f], 120, 40, 1);
  recs.forEach((r) => r.rec.start(1000));
  const t0 = performance.now(), total = Math.round(LENGTH * FPS);
  let cur = -1;
  for (let i = 0; i < total; i++) {
    const s = i / FPS, idx = SHOTS.findLastIndex((x) => x.at <= s), shot = SHOTS[idx], local = s - shot.at;
    if (idx !== cur) { cur = idx; if (shot.race) race(shot.race); }
    for (const f in outs) {
      if (shot.kind === "cover") coverFrame(f, outs[f], 120 + i * 1.6, 40 + i * 2, 1);
      else if (shot.kind === "card") card(f, outs[f], shot, i * 2, local);
      else if (shot.kind === "game") gameplay(f, outs[f], game);
      else { coverFrame(f, outs[f], 120 + i * 1.6, 40 + i * 2, 1); caption(outs[f].getContext("2d"), outs[f].width, outs[f].height, f === "videoL" ? shot.L : shot.P, f === "videoL" ? 0.82 : 0.84, local); }
    }
    recs.forEach((r) => r.track.requestFrame());
    const wait = t0 + ((i + 1) * 1000) / FPS - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  recs.forEach((r) => r.rec.stop());
  await Promise.all(recs.map((r) => r.done));
  leaveMatch();
  const results = [];
  for (const r of recs) {
    const blob = new Blob(r.parts, { type }), name = `preview-${r.fmt === "videoL" ? "landscape" : "portrait"}.mp4`;
    results.push(name + " " + (await (await fetch(SINK + name, { method: "POST", body: blob })).text()));
  }
  return results;
}
