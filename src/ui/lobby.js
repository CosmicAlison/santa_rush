// Lobby screen for quick match (strangers) and friends rooms (code + invite link, up to 4, bot fill on/off).
import { trackCardsHTML, paintTrackCards } from "./trackcards.js";
import { THEMES } from "../core/themes.js";
import { painter } from "../core/painter.js";
import { CHARS, TEAMS, SLEIGHS } from "../core/catalog.js";
import { MAX_PLAYERS } from "../net/transport.js";
import { $, esc } from "./dom.js";

// actions: { leave(), start(), setFill(bool), setTrack(id), inviteLink(code), copy(text) }
export function renderLobby(room, myId, actions) {
  const card = $("lobbycard");
  const host = room.hostId === myId;
  const n = room.players.length;
  const fill = room.public || room.fill;
  const slots = [];
  for (let i = 0; i < MAX_PLAYERS; i++) {
    const p = room.players[i];
    if (p) {
      const t = TEAMS.find((x) => x.id === p.info.lo?.team), s = SLEIGHS.find((x) => x.id === p.info.lo?.sleigh);
      slots.push(`<div class="slot full"><canvas data-char="${p.info.char ?? 0}" data-sl="${p.info.lo?.sleigh || "classic"}" width="72" height="40"></canvas>
        <div><b>${esc(p.name)}<span class="lvtag">Lv${p.info.lv || 1}</span>${p.id === myId ? " (you)" : ""}${p.id === room.hostId ? " 👑" : ""}</b><small>${CHARS[p.info.char ?? 0].name}${t ? " · " + t.icon : ""}${s ? " · " + esc(s.name) : ""}</small></div></div>`);
    } else slots.push(`<div class="slot"><div><b>Open seat</b><small>${fill ? (room.public ? "Searching for a Santa" : "Filled automatically at start") : "Waiting for a friend"}</small></div></div>`);
  }
  let head, body, buttons;
  if (room.public) {
    head = `<h2>Quick match</h2>`;
    const secs = room.startsIn != null ? Math.ceil(room.startsIn / 1000) : null;
    body = room.state === "countdown"
      ? `<p>Found ${n}/${MAX_PLAYERS} Santas. Starting in <b id="cd">${secs}</b>s.</p>`
      : `<p class="dots">Looking for other Santas (${n}/${MAX_PLAYERS})</p>`;
    buttons = `<button class="ghost" id="lb-leave">Leave</button>`;
  } else {
    head = `<div class="shophead"><h2>Friends room</h2><span class="codebox"><small>Room code</small><span class="code" title="Friends type this code on the start screen to join">${room.code}</span></span></div>`;
    body = `<p>Send friends the invite link, or tell them the room code to type into <b>Join friend</b> on the start screen. Up to ${MAX_PLAYERS} Santas.</p>
      <div class="row" style="margin-bottom:12px"><button class="ghost" id="lb-copy">🔗 Copy invite link</button></div>
      <div class="tracklabel">🗺️ Track${host ? "" : " <small>(the host picks)</small>"}</div>${trackCardsHTML(room.players.find((p) => p.id === room.hostId)?.info.track || "random", { disabled: !host })}
      <label class="toggle"><input type="checkbox" id="lb-fill" ${room.fill ? "checked" : ""} ${host ? "" : "disabled"}> Auto-fill empty seats</label>`;
    buttons = host
      ? `<button id="lb-start" ${n < 2 && !room.fill ? "disabled" : ""}>Start race</button><button class="ghost" id="lb-leave">Leave</button>`
      : `<span class="dots" style="align-self:center;font-weight:800">Waiting for the host to start</span><button class="ghost" id="lb-leave">Leave</button>`;
  }
  card.innerHTML = `${head}${body}<div class="slots">${slots.join("")}</div>
    ${!room.public && host && n < 2 && !room.fill ? `<p style="font-size:13px">Turn on auto-fill or wait for a friend to start.</p>` : ""}
    <div class="row">${buttons}</div>`;
  card.querySelectorAll("canvas[data-char]").forEach((cv) => {
    const ch = +cv.dataset.char, pg = painter(cv.getContext("2d"), THEMES.day, 72, 40);
    pg.R(0, 0, 72, 40, "#cfeff2"); pg.sleigh(-4, 6, THEMES.day.players[ch], 8, { char: ch, sl: cv.dataset.sl, sack: 2 });
  });
  $("lb-leave").onclick = actions.leave;
  if ($("lb-start")) $("lb-start").onclick = actions.start;
  paintTrackCards(card);
  card.querySelector(".tracks")?.addEventListener("click", (e) => { const t = e.target.closest("[data-track]"); if (t && !t.disabled) actions.setTrack(t.dataset.track); });
  if ($("lb-fill")) $("lb-fill").onchange = (e) => actions.setFill(e.target.checked);
  if ($("lb-copy")) $("lb-copy").onclick = async (e) => {
    const link = actions.inviteLink(room.code);
    try { await navigator.clipboard.writeText(link); e.target.textContent = "✅ Link copied"; }
    catch { prompt("Copy this invite link:", link); }
  };
  // live countdown between server snapshots
  if (room.state === "countdown" && room.startsIn != null) {
    const end = Date.now() + room.startsIn;
    clearInterval(renderLobby.t);
    renderLobby.t = setInterval(() => { const el = $("cd"); if (!el) return clearInterval(renderLobby.t); el.textContent = Math.max(0, Math.ceil((end - Date.now()) / 1000)); }, 250);
  }
}
