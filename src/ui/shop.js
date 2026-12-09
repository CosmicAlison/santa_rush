// Workshop screen: buy, equip and level up reindeer teams and sleighs.
import { THEMES } from "../core/themes.js";
import { painter } from "../core/painter.js";
import { TEAMS, SLEIGHS, UPG, COINS } from "../core/catalog.js";
import { profile, saveProfile } from "../core/profile.js";
import { SFX } from "../core/audio.js";
import { $, show } from "./dom.js";
import { track } from "../core/analytics.js";
import { PAINTS, TRAILS, cosmeticUnlocked, myCosmetics, achProgress } from "../core/progression.js";

let returnTo = "start";
export const shopOpen = () => !$("shop").hidden;
let focus = null;
// focus = { id }: scroll that item into view and make its buy/upgrade button bounce
export function openShop(from, f) { returnTo = from; focus = f || null; show(from, false); show("shop", true); renderShop(); }
export function closeShop() { show("shop", false); show(returnTo, true); }

function renderShop() {
  const pr = profile, card = $("shopcard");
  const sec = (title, list, kind) => `<h3>${title}</h3><div class="items">${list.map((it) => {
    const own = pr.owned[kind].includes(it.id), lv = pr.levels[it.id] || 1, eq = pr.equip[kind] === it.id;
    let act = own ? (eq ? `<button disabled>Equipped</button>` : `<button data-a="equip" data-k="${kind}" data-id="${it.id}">Equip</button>`)
      : `<button data-a="buy" data-k="${kind}" data-id="${it.id}" ${pr.coins < it.price ? "disabled" : ""}>Buy · ${it.price} 🪙</button>`;
    if (own && it.price && lv < 3) act += `<button class="ghost" data-a="up" data-k="${kind}" data-id="${it.id}" ${pr.coins < UPG[lv] ? "disabled" : ""}>Level ${lv + 1} · ${UPG[lv]} 🪙</button>`;
    return `<div class="item${eq ? " eq" : ""}">${kind === "sleighs" ? `<canvas data-prev="${it.id}" width="110" height="44"></canvas>` : `<div class="badge" style="background:${it.color}">${it.icon}</div>`}
     <div><b>${it.name}</b>${it.price && own ? ` <span class="lv">Lv ${lv}/3</span>` : ""}<div class="perk">+ ${it.perk}</div>${it.cost ? `<div class="cost">− ${it.cost}</div>` : ""}</div><div class="acts">${act}</div></div>`;
  }).join("")}</div>`;
  card.innerHTML = `<div class="shophead"><h2>Workshop</h2><span class="coins">🪙 ${pr.coins}</span></div>
   <p>Win coins in every race (${COINS.place[0]} 🪙 for 1st place), plus extra for each present you deliver. Spend them here on faster reindeer and better sleighs. Each upgrade is good at something and weaker at something else, so pick what suits how you race.</p>
   ${sec("Reindeer teams", TEAMS, "teams")}<p style="margin-top:8px;font-size:13px">Team perks apply to whatever pulls your sleigh: corgis, dolphin or moose included.</p>${sec("Sleighs", SLEIGHS, "sleighs")}
   ${styleSec()}
   <div class="row" style="margin-top:16px"><button id="shopback">Back (Esc)</button></div>`;
  card.querySelectorAll("canvas[data-prev]").forEach((cv) => {
    const pg = painter(cv.getContext("2d"), THEMES.day, 110, 44);
    pg.R(0, 0, 110, 44, "#cfeff2"); pg.sleigh(14, 6, myCosmetics().paint || THEMES.day.players[pr.char], 8, { char: pr.char, sl: cv.dataset.prev, sack: 2, trail: myCosmetics().trail });
  });
  card.querySelectorAll("button[data-a]").forEach((b) => b.onclick = () => {
    const { a, k, id } = b.dataset, it = (k === "teams" ? TEAMS : SLEIGHS).find((x) => x.id === id);
    if (a === "buy" && pr.coins >= it.price && !pr.owned[k].includes(id)) { pr.coins -= it.price; pr.owned[k].push(id); pr.levels[id] = 1; pr.equip[k] = id; SFX.item(); track("shop_buy", { item: id }); }
    else if (a === "equip" && pr.owned[k].includes(id)) pr.equip[k] = id;
    else if (a === "up") { const lv = pr.levels[id] || 1; if (lv < 3 && pr.coins >= UPG[lv]) { pr.coins -= UPG[lv]; pr.levels[id] = lv + 1; SFX.deliver(); track("shop_upgrade", { item: id, level: lv + 1 }); } }
    saveProfile(); renderShop();
  });
  card.querySelectorAll("button[data-cos]").forEach((b) => b.onclick = () => { pr.cos[b.dataset.cos] = b.dataset.id; saveProfile(); renderShop(); });
  $("shopback").onclick = closeShop;
  if (focus) {
    const b = card.querySelector(`button[data-id="${focus.id}"][data-a="buy"]:not([disabled]), button[data-id="${focus.id}"][data-a="up"]:not([disabled])`);
    if (b) {
      const item = b.closest(".item"); b.classList.add("bounce"); item?.classList.add("spot");
      // bring the suggested upgrade into the middle of the visible area (instant, after layout settles)
      let sc = item; while (sc && !(sc.scrollHeight > sc.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
      const place = () => { if (!sc || !item) return; const a = item.getBoundingClientRect(), c = sc.getBoundingClientRect(); sc.scrollTop += a.top - c.top - (c.height - a.height) / 2; };
      place(); requestAnimationFrame(place); setTimeout(place, 150); setTimeout(place, 500);
    }
    focus = null;
  }
}

// Cosmetics: paint jobs and boost trails. Unlocked by level or Advent doors; looks only, no stats.
function styleSec() {
  const row = (kind, it, sw) => {
    const ok = cosmeticUnlocked(it), eq = profile.cos[kind] === it.id;
    const lock = it.lv ? `Reach level ${it.lv}` : it.ach ? `${it.ach.text} (${achProgress(it)}/${it.ach.n})` : `Advent calendar, day ${it.advent}`;
    return `<div class="item${eq ? " eq" : ""}${ok ? "" : " locked"}"><div class="swatch">${sw}</div><div><b>${it.name}</b><div class="perk">${ok ? "Unlocked" : "🔒 " + lock}</div></div>
      <div class="acts">${eq ? "<button disabled>Equipped</button>" : ok ? `<button data-cos="${kind}" data-id="${it.id}">Equip</button>` : ""}</div></div>`;
  };
  return `<h3>Style</h3><p style="font-size:13px">Cosmetics only change how you look to other players. Unlock more by levelling up and opening Advent doors.</p>
   <div class="items">${PAINTS.map((p) => row("paint", p, `<i style="background:${p.color || "linear-gradient(90deg,#e43b44,#2f7de1,#9b4de0,#25b062)"}"></i>`)).join("")}</div>
   <h3>Boost trails</h3><div class="items">${TRAILS.map((t) => row("trail", t, (t.colors || ["#ffc93c", "#e43b44"]).map((c) => `<i style="background:${c}"></i>`).join(""))).join("")}</div>`;
}
