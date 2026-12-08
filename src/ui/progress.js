// Start-screen progress panel (level, XP, daily challenges) and the Advent calendar screen.
import { levelOf, rankOf, dailies, ADVENT, adventToday, canOpenToday, openToday } from "../core/progression.js";
import { profile } from "../core/profile.js";
import { SFX } from "../core/audio.js";
import { $, show, esc } from "./dom.js";

export function renderProgress() {
  const L = levelOf(profile.xp), list = dailies();
  const left = new Date(); left.setHours(24, 0, 0, 0);
  const hrs = Math.max(1, Math.ceil((left - Date.now()) / 3.6e6));
  const R = rankOf(), car = profile.career;
  $("prog").innerHTML = `
    <div class="rank"><b>🏅 ${esc(R.name)}</b>${car.streak >= 2 ? `<span class="streak">🔥 ${car.streak} win streak</span>` : ""}<small>${R.next ? `${R.next.wins - car.wins} more win${R.next.wins - car.wins > 1 ? "s" : ""} to ${esc(R.next.name)}` : "Top rank!"} · ${car.wins} wins</small></div>
    <div class="lvl"><span class="lvbadge">Lv ${L.level}</span><div class="xpbar"><i style="width:${(L.into / L.need) * 100}%"></i></div><small>${L.into}/${L.need} XP</small></div>
    <div class="dailies"><div class="dhead"><b>Daily challenges</b><small>New in ${hrs}h · 60 🪙 + 60 XP each</small></div>
    ${list.map((c) => `<div class="daily${c.done ? " done" : ""}"><span>${c.done ? "✅" : "⬜"} ${esc(c.text)}</span><small>${c.b && !c.done ? `<button class="ghost mini" data-track="${c.b}">▶ Practice there</button> ` : ""}${c.p}/${c.n}</small></div>`).join("")}</div>`;
  const left3 = list.filter((c) => !c.done).length;
  $("chipprog").innerHTML = `🏅 <b>${esc(R.name)}</b> · Lv ${L.level}${car.streak >= 2 ? ` · 🔥${car.streak}` : ""}`;
  $("chipdaily").innerHTML = left3 ? `📋 Daily challenges <b>${3 - left3}/3</b>` : "📋 Dailies all done ✅";
  const d = adventToday();
  $("toadvent").hidden = d == null;
  $("advdot").hidden = !canOpenToday();
}

export function openAdvent(back) {
  const d = adventToday();
  const card = $("adventcard");
  const draw = (reveal) => {
    card.innerHTML = `<div class="shophead"><h2>Advent calendar</h2><span class="coins">🪙 ${profile.coins}</span></div>
      <p>Open one door every day until Christmas Eve. Some doors hide cosmetics you can't get any other way!</p>
      ${reveal ? `<div class="nudge">🎁 Day ${reveal.day}: ${reveal.cos ? `you unlocked <b>${esc(reveal.cos.name)}</b>! Equip it in the Workshop.` : `+${reveal.coins} 🪙`}</div>` : ""}
      <div class="advgrid">${ADVENT.map((door) => {
        const opened = profile.advent.opened.includes(door.day), isToday = door.day === d, future = door.day > d;
        const cls = opened ? "open" : isToday ? "today" : future ? "future" : "missed";
        const inner = opened ? (door.cos ? "✨" : "🪙") : isToday ? "🎁" : future ? "" : "·";
        return `<button class="door ${cls}" data-day="${door.day}" ${isToday && !opened ? "" : "disabled"} title="${opened ? (door.cos ? door.cos.name : door.coins + " coins") : isToday ? "Open today's door" : future ? "Not yet!" : "Missed"}"><b>${door.day}</b><span>${inner}</span></button>`;
      }).join("")}</div>
      <div class="row" style="margin-top:14px"><button id="advback">Back</button></div>`;
    card.querySelector(".door.today:not([disabled])")?.addEventListener("click", () => { const r = openToday(); if (r) { SFX.deliver(); draw(r); renderProgress(); } });
    $("advback").onclick = () => { show("advent", false); back(); };
  };
  draw(null);
  show("advent", true);
}
