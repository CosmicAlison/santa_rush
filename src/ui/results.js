// End-of-race results card.
import { $, esc } from "./dom.js";

const ord = (p) => p + (["st", "nd", "rd"][p - 1] || "th");

// buttons: [{ id, label, ghost, onClick }]
export function renderResults(res, buttons, extra = "") {
  const w = res.winner, c = res.coins;
  $("rescard").innerHTML = `<h2>${w.you ? "You win! 🎄" : esc(w.name) + " wins!"}</h2>
   <p>Points: 10 / 5 / 2 for finishing place, plus 1 for every 2 presents delivered.</p>
   <div class="earn"><b>+${c.earned} 🪙</b> <span>${c.cPlace} for ${ord(res.place)} place · ${c.cDel} for ${res.delivered} deliveries${c.cAw ? " · " + c.cAw + " for awards" : ""}</span> <span class="coins"></span></div>
   ${extra}
   <table><thead><tr><th>Racer</th><th>Finish</th><th class="n">Deliveries</th><th class="n">Points</th></tr></thead><tbody>${res.rows.map((x) => `<tr class="${x.you ? "you" : ""}"><td><span class="dot" style="background:${x.col}"></span>${esc(x.name)}${x.you ? " (you)" : ""}</td><td>${ord(x.place)}</td><td class="n">${x.delivered}</td><td class="n">${x.pts}</td></tr>`).join("")}</tbody></table>
   <div class="awards">${res.awards.map((a) => `<span>${a.title}: ${esc(a.name)}</span>`).join("")}</div>
   <div class="row">${buttons.map((b) => `<button id="${b.id}" ${b.ghost ? 'class="ghost"' : ""}>${b.label}</button>`).join("")}</div>`;
  buttons.forEach((b) => ($(b.id).onclick = b.onClick));
}
