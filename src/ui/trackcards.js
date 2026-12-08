// Picture cards for choosing a track (practice + friends room). Each card is a little painted
// preview of the biome using the same painter as the game.
import { painter } from "../core/painter.js";
import { THEMES } from "../core/themes.js";
import { BIOMES, BIOME_IDS, themed } from "../core/biomes.js";
import { esc } from "./dom.js";

const W = 480, H = 270;
const BLURB = { town: "Rooftops and clock towers", forest: "Tall pines to weave through", lake: "Ice spires over a frozen lake" };
const cache = {};
// crop to the lower part of the scene (ground + obstacles), 16:9
const CH = 165, CW = Math.round(CH * 16 / 9), CY = H - CH;

function scene(biome) {
  if (cache[biome]) return cache[biome];
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = painter(c.getContext("2d"), themed(THEMES.day, biome), W, H);
  g.sky(); g.clouds?.(0, 0); g.hills?.(0); g.trees?.(0);
  const b = g.base, house = (x, w, h, chim) => g.house(x, w, h, { chim, wish: false, done: new Set(), top: b - h, seed: x }, 0);
  if (biome === "forest") { house(20, 90, 34, 20); g.tree(200, b, 74); g.tree(300, b, 62); house(350, 100, 30, 30); }
  else if (biome === "lake") { house(20, 70, 26, 12); g.spire(170, 18, 66, 1); g.spire(300, 16, 56, 1); house(360, 80, 22, null); }
  else { house(10, 110, 40, 30); g.tower(170, 26, 86, 30); house(230, 120, 34, 40); house(380, 90, 46, 20); }
  g.ground();
  return (cache[biome] = c);
}

export function trackCardsHTML(selected, { disabled = false } = {}) {
  return `<div class="tracks">${["random", ...BIOME_IDS].map((id) => {
    const name = id === "random" ? "Surprise me" : BIOMES[id].name, blurb = id === "random" ? "A random track each race" : BLURB[id];
    return `<button type="button" class="trackcard${selected === id ? " on" : ""}" data-track="${id}" aria-pressed="${selected === id}" ${disabled ? "disabled" : ""}>
      <canvas width="160" height="90" data-biome="${id}"></canvas><b>${esc(name)}</b><small>${esc(blurb)}</small></button>`;
  }).join("")}</div>`;
}

// Fill the card canvases inside root. "random" shows the three tracks side by side with a "?".
export function paintTrackCards(root) {
  root.querySelectorAll("canvas[data-biome]").forEach((cv) => {
    const x = cv.getContext("2d"), id = cv.dataset.biome;
    x.imageSmoothingEnabled = false;
    if (id === "random") {
      BIOME_IDS.forEach((b, i) => x.drawImage(scene(b), 60 + i * 30, CY, 95, CH, i * 160 / 3, 0, 160 / 3 + 1, 90));
      x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, 0, 160, 90);
      x.fillStyle = "#fff"; x.font = "bold 40px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("?", 80, 46);
    } else x.drawImage(scene(id), 0, CY, CW, CH, 0, 0, 160, 90);
  });
}
