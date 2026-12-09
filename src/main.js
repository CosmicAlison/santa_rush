// Boot + screen flow. Wires together: platform (storage, user, invites), profile, game, online session, UI.
import { createPlatform } from "./platform/index.js";
import { THEMES } from "./core/themes.js";
import { painter } from "./core/painter.js";
import { CHARS, TEAMS, SLEIGHS, botLoadout, fakeNames } from "./core/catalog.js";
import { profile, loadProfile, saveProfile, onProfileChange, myLoadout } from "./core/profile.js";
import { ensureAudio, SFX, isMuted, toggleMute, setPortalMute } from "./core/audio.js";
import { initGame, startMatch, netIn, peerLeft, leaveMatch, getState, awayStart, awayEnd, setPaused, tutorialAssist, hintInfo } from "./game/game.js";
import { OnlineSession } from "./net/session.js";
import { Tutorial } from "./game/tutorial.js";
import { myCosmetics, fakeCosmetics, applyRace } from "./core/progression.js";
import { renderProgress, openAdvent } from "./ui/progress.js";
import { startHints, stopHints } from "./ui/hints.js";
import { track, setContext, startPlaytime } from "./core/analytics.js";
import { settings, setSetting, loadSettings } from "./core/settings.js";
import { trackCardsHTML, paintTrackCards } from "./ui/trackcards.js";
import { pickBiome } from "./core/biomes.js";
import { UPG } from "./core/catalog.js";
import { openShop, closeShop, shopOpen } from "./ui/shop.js";
import { renderLobby } from "./ui/lobby.js";
import { renderResults } from "./ui/results.js";
import { $, show, banner, esc } from "./ui/dom.js";

track("load_start");
const platform = await createPlatform();
platform.loadingStart();
setContext({ platform: platform.id || platform.constructor.name }); track("platform_ready", { partner: new URLSearchParams(location.search).get("partner") || "" });
const user = await platform.getUser();
await loadProfile(platform);
await loadSettings(platform.storage);
track("profile_loaded", { new_player: !profile.tut && !profile.races && !profile.career.races });

let screen = "start"; // start | lobby | race | results
let lastResults = null;
const go = (s) => { screen = s; document.body.dataset.screen = s; ["loading", "tutdone", "away", "start", "lobby", "results", "shop", "welcome", "advent", "settings", "progress", "santa", "tracks"].forEach((id) => show(id, id === s)); };
const err = (msg) => { $("starterr").textContent = msg || ""; };
// loading / error screen: used while connecting and for anything that goes wrong
function loading(msg, sub = "", buttons = [], fail = false) {
  $("loadspin").hidden = fail;
  $("loadmsg").innerHTML = `<b>${esc(msg)}</b>` + (fail ? "" : '<span class="dots"></span>');
  $("loadsub").textContent = sub;
  const box = $("loadbtns"); box.innerHTML = "";
  buttons.forEach(([label, fn, ghost]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (ghost) b.className = "ghost"; b.onclick = fn; box.appendChild(b); });
  go("loading");
}
let attempt = 0; // bumps on every connection try, so a cancelled or stale one is ignored
let myTrack = "random"; // friends-room track, only used when I'm the host
const myInfo = () => ({ char: profile.char, lo: myLoadout(), ...myCosmetics(), track: myTrack });

initGame($("c"), {
  onBanner: banner,
  tutAllow: () => (tut ? tut.allow() : []),
  onTutorialTick: (player, keys) => { if (tut) { tut.prime(player); tut.tick(player, keys); } },
  onRaceStart: () => platform.gameplayStart(),
  onRaceEnd: (res) => { stopHints(); platform.gameplayStop(); if (res.winner.you) platform.happyTime(); res.prog = applyRace(res.stats); track("race_end", { place: res.stats.place, delivered: res.stats.delivered, hits: res.stats.hits, online: !!res.online, biome: res.stats.biome, race_no: profile.races }); lastResults = res; showResults(); },
});

// ---------- online session ----------
let wasReconnecting = false;
const session = new OnlineSession(user, {
  onRoom: (room) => { syncPortalRoom(room); if (screen === "lobby") drawLobby(); if (room.state === "racing" && screen === "lobby") $("lobbycard").insertAdjacentHTML("beforeend", `<p class="dots">Starting</p>`); },
  onMatch: (cfg) => { ensureAudio(); beginRace(cfg); },
  onNet: (from, data) => netIn(from, data),
  onPeerLeft: (peer, hostId) => { peerLeft(peer, hostId); },
  onLeft: (reason) => {
    if (screen === "race" || screen === "results") { if (reason === "disconnected") banner("Lost connection to the server"); return; }
    go("start"); if (reason === "disconnected") err("Lost connection to the game server.");
  },
  onError: (msg) => err(msg),
  // connection state: cold-start wake-up on the start screen, quiet reconnects mid-race
  onStatus: (st) => {
    if (st === "reconnecting") banner("Connection lost, reconnecting…");
    else if (st === "online" && wasReconnecting) banner("Reconnected!");
    wasReconnecting = st === "reconnecting";
  },
});
// Tell the portal which room we are in so friends can join/invite (CrazyGames room data).
// Only private friend rooms are shareable; the room is joinable while it is not mid-race and not full.
function syncPortalRoom(room) {
  if (!room || room.public) { platform.leaveRoom(); return; }
  platform.updateRoom({ roomId: room.code, joinable: room.state !== "racing" && room.players.length < 4, inviteParams: { room: room.code } });
}
// A friend joined/invited us while the game is open: leave whatever we are doing and go to their room.
platform.onJoinRoom((code) => {
  code = String(code || "").trim();
  if (!/^[A-HJ-NP-Z2-9]{5}$/i.test(code)) return;
  if (tut) { tut.cancel(); tut = null; delete document.body.dataset.tut; }
  stopHints(); askLeave(false); try { session.leave(); } catch {} leaveMatch(); platform.gameplayStop();
  const join = () => online(() => session.joinRoom(code, myInfo()), { retry: join, onFail: () => { go("start"); banner("That room is no longer open."); } });
  join();
});
platform.onPortalMute(setPortalMute);
if (platform.isOfflineMode) { $("friends").hidden = true; $("joinform").hidden = true; } // CrazyGames app offline mode: no online features
function drawLobby() {
  if (!session.room) return;
  renderLobby(session.room, session.myId, {
    leave: () => { session.leave(); platform.leaveRoom(); go("start"); },
    setTrack: (t) => { myTrack = t; session.setMyInfo(myInfo()); },
    start: () => session.start(),
    setFill: (f) => session.setFill(f),
    inviteLink: (code) => platform.inviteLink(code),
  });
}
// Connect and open a lobby. quick=true is a public quick match: if the server can't be reached we race
// local bots instead. Friend rooms need the server, so they show an error with Retry instead.
async function online(action, { quick = false, retry, onFail } = {}) {
  const id = ++attempt; err(""); ensureAudio();
  const cancel = () => { attempt++; try { session.leave(); } catch {} go("start"); };
  track("loading_shown", { kind: quick ? "quick_match" : "friends" });
  loading(quick ? "Starting a match" : "Connecting", quick ? "Finding other Santas…" : "Reaching the game server…", [["Cancel", cancel, true]]);
  try {
    await action();
    if (id !== attempt) { try { session.leave(); } catch {} return; } // cancelled while connecting
    track("lobby_reached", { kind: quick ? "quick_match" : "friends" }); go("lobby"); drawLobby();
  } catch (e) {
    if (id !== attempt) return;
    track("connect_failed", { kind: quick ? "quick_match" : "friends" });
    if (onFail) { onFail(e); return; }
    if (quick) { practice(); return; } // no server: just start a race
    loading("Can't reach the game server", e.message || "Check your connection and try again.", [["Try again", retry || (() => go("start"))], ["Back", () => go("start"), true]], true);
  }
}
const quickMatch = () => { track("quick_match"); if (platform.isOfflineMode) return practice(); return online(() => session.quickMatch(myInfo(), 7000), { quick: true }); };
$("quick").onclick = quickMatch;
const makeRoom = () => online(() => session.createRoom(myInfo(), true), { retry: makeRoom });
$("friends").onclick = makeRoom;
$("joinform").onsubmit = (e) => { e.preventDefault(); const code = $("joincode").value.trim(); if (code) { const join = () => online(() => session.joinRoom(code, myInfo()), { retry: join }); join(); } };
onProfileChange(() => { updateWallet(); if (session.room && !session.inRace) session.setMyInfo(myInfo()); });

// new players get a few on-screen reminders in their first two races
function beginRace(cfg) { track("race_start", { online: !!cfg.online, race_no: profile.races + 1 }); go("race"); startMatch(cfg); if (!profile.tut) { profile.tut = true; saveProfile(); } // any real race means they know the basics
  startHints(hintInfo, profile.races < 3); }

// ---------- offline practice (all bots run locally) ----------
function practice(track = "random") {
  ensureAudio();
  const lo = myLoadout();
  const gear = Math.round((lo.tl + lo.sl) / 2), perkChance = Math.min(1, (profile.owned.teams.length + profile.owned.sleighs.length - 2) / 4);
  const names = fakeNames(3, [user.name]);
  const others = [0, 1, 2, 3].filter((c) => c !== profile.char).sort(() => Math.random() - 0.5).slice(0, 3);
  const lineup = [{ human: true, peer: "me", name: user.name, char: profile.char, lo, ...myCosmetics() },
    ...others.map((ch, j) => ({ human: false, name: names[j], char: ch, lo: botLoadout(gear, perkChance), ...fakeCosmetics(myCosmetics().lv) }))];
  beginRace({ seed: Math.floor(Math.random() * 1e9), theme: Math.random() < 0.5 ? "day" : "night", biome: pickBiome(track), lineup,
    order: [0, 1, 2, 3].sort(() => Math.random() - 0.5), online: false, myPeer: "me", hostPeer: "me" });
}
// practice: pick a track first (handy for track-specific daily challenges)
$("practice").onclick = () => go("tracks");
$("trackbtns").innerHTML = trackCardsHTML(null); paintTrackCards($("trackbtns"));
$("trackbtns").onclick = (e) => { const t = e.target.closest("[data-track]")?.dataset.track; if (t) practice(t); };
// track challenges in the progress screen link straight to a practice ride there
$("prog").addEventListener("click", (e) => { const t = e.target.closest("[data-track]")?.dataset.track; if (t) practice(t); });

// ---------- tutorial: a guided ride, then straight into a filled quick match ----------
let tut = null;
function startTutorial() {
  ensureAudio(); go("race"); platform.gameplayStart(); document.body.dataset.tut = "1"; track("tutorial_start");
  const [rival] = fakeNames(1, [user.name]);
  const rch = (profile.char + 1 + Math.floor(Math.random() * 3)) % 4;
  startMatch({ seed: 7 + Math.floor(Math.random() * 1000), theme: "day", tutorial: true, online: false, myPeer: "me", hostPeer: "me", order: [1, 2],
    lineup: [{ human: true, peer: "me", name: user.name, char: profile.char, lo: myLoadout(), ...myCosmetics() },
      { human: false, name: rival, char: rch, lo: { team: "dasher", sleigh: "classic", tl: 1, sl: 1 } }] });
  let lastStep = 0;
  tut = new Tutorial(tutorialAssist, async (skipped) => {
    track(skipped ? "tutorial_skip" : "tutorial_complete", { step: lastStep }); tut = null; delete document.body.dataset.tut; profile.tut = true; saveProfile(); leaveMatch(); platform.gameplayStop();
    await new Promise((r) => setTimeout(r, 0)); // let the game step that finished the tutorial unwind first
    quickMatch(); // straight into finding a race, no extra confirm screen
  }, (n) => { lastStep = n; track("tutorial_step", { step: n }); });
  tut.begin();
}
$("tutdone-go").onclick = () => quickMatch();
$("tutgo").onclick = () => { if (desktop) toggleFullscreen(true); startTutorial(); };
$("tutagain").onclick = startTutorial;

// ---------- results ----------
function showResults() {
  const res = lastResults;
  let buttons;
  if (res.online && session.room && !session.room.public) buttons = [
    { id: "r-lobby", label: "Back to lobby (Enter)", onClick: () => { session.raceOver(); leaveMatch(); go("lobby"); drawLobby(); } },
    { id: "r-shop", label: "🔧 Workshop", ghost: true, onClick: () => openShop("results") }];
  else if (res.online) buttons = [
    { id: "r-again", label: "Find another race (Enter)", onClick: () => { session.leave(); leaveMatch(); quickMatch(); } },
    { id: "r-menu", label: "Menu", ghost: true, onClick: () => { session.leave(); leaveMatch(); go("start"); } },
    { id: "r-shop", label: "🔧 Workshop", ghost: true, onClick: () => openShop("results") }];
  else buttons = [
    { id: "r-again", label: "Race again (Enter)", onClick: practice },
    { id: "r-menu", label: "Menu", ghost: true, onClick: () => { leaveMatch(); go("start"); } },
    { id: "r-shop", label: "🔧 Workshop", ghost: true, onClick: () => openShop("results") }];
  // Workshop nudge: point new players at upgrades, and anyone who can afford one
  const aff = affordable(), nkey = aff && `${aff.it.id}:${aff.own ? profile.levels[aff.it.id] || 1 : 0}`;
  const fresh = !!aff && !profile.nudged[nkey]; // each upgrade is suggested once, then left alone
  let nudge = "";
  if (fresh) nudge = `<div class="nudge hot">🎉 You can afford ${aff.own ? "a level-up for" : ""} <b>${esc(aff.it.name)}</b> (${aff.cost} 🪙)! <button id="r-nudge">🔧 Upgrade now</button></div>`;
  else if (profile.races <= 3) nudge = `<div class="nudge">🪙 Save coins to buy faster reindeer and better sleighs in the Workshop. The first upgrades cost about 160 coins.</div>`;
  const pg = res.prog;
  const rewards = pg ? `<div class="rewards"><span>+${pg.xp} XP</span>${pg.coins ? `<span>+${pg.coins} 🪙 bonus</span>` : ""}${pg.levelUp ? `<span class="lvup">⭐ Level up! Lv ${pg.levelUp}</span>` : ""}${pg.rankUp ? `<span class="lvup">🏅 New rank: ${esc(pg.rankUp)}</span>` : ""}${pg.streak >= 2 ? `<span>🔥 ${pg.streak} wins in a row</span>` : ""}${pg.unlocked.map((u) => `<span>🔓 ${esc(u)}</span>`).join("")}${pg.challenges.map((c) => `<span>✅ ${esc(c)}</span>`).join("")}</div>` : "";
  renderResults(res, buttons, rewards + nudge);
  if (fresh) {
    profile.nudged[nkey] = true; saveProfile();
    // clicking it opens the Workshop with the suggested upgrade in view; the prompt is then gone for good
    track("upgrade_nudge_shown", { item: aff.it.id });
    $("r-nudge").onclick = () => { track("upgrade_nudge_click", { item: aff.it.id }); document.querySelector(".nudge")?.remove(); openShop("results", { id: aff.it.id }); };
  }
  go("results"); updateWallet();
}

// ---------- start screen: characters + wallet ----------
const charBox = $("chars");
CHARS.forEach((c, i) => {
  const b = document.createElement("button"); b.type = "button";
  const pc = document.createElement("canvas"); pc.width = 100; pc.height = 56; b.appendChild(pc);
  b.insertAdjacentHTML("beforeend", `<b>${i + 1}. ${c.name}</b><span>${c.team}</span>`);
  b.onclick = () => chooseChar(i); charBox.appendChild(b);
  const pg = painter(pc.getContext("2d"), THEMES.day, 100, 56);
  pg.R(0, 0, 100, 56, "#cfeff2"); pg.sleigh(4, 14, THEMES.day.players[i], 12, { char: i, sack: 3, pc1: "#3fbf6a", pc2: "#4aa3ff" });
});
function chooseChar(i) { profile.char = i; saveProfile(); }
const santaChip = () => { $("chipsanta").innerHTML = `🎅 <b>${esc(CHARS[profile.char]?.name || "Santa")}</b> <small>change</small>`; };
// cheapest thing the player can buy or level up right now (null if nothing affordable)
function affordable() {
  let best = null;
  for (const [kind, list] of [["teams", TEAMS], ["sleighs", SLEIGHS]]) for (const it of list) {
    const own = profile.owned[kind].includes(it.id), lv = profile.levels[it.id] || 1;
    const cost = !own ? it.price : (it.price && lv < 3 ? UPG[lv] : null);
    if (cost != null && cost > 0 && cost <= profile.coins && (!best || cost < best.cost)) best = { it, cost, own };
  }
  return best;
}
function updateWallet() {
  renderProgress();
  $("shopdot").hidden = !affordable();
  [...charBox.children].forEach((b, j) => b.setAttribute("aria-pressed", j === profile.char)); santaChip();
  const t = TEAMS.find((x) => x.id === profile.equip.teams), s = SLEIGHS.find((x) => x.id === profile.equip.sleighs);
  document.querySelectorAll(".coins").forEach((el) => (el.textContent = "🪙 " + profile.coins));
  document.querySelectorAll(".loadout").forEach((el) => (el.textContent = t.icon + " " + t.name + (t.price ? " Lv" + (profile.levels[t.id] || 1) : "") + " · 🛷 " + s.name + (s.price ? " Lv" + (profile.levels[s.id] || 1) : "")));
  document.querySelectorAll(".who").forEach((el) => (el.innerHTML = "Playing as <b>" + esc(user.name) + "</b>"));
}
updateWallet();
$("toshop").onclick = () => openShop("start");
$("toadvent").onclick = () => { go("advent"); openAdvent(() => go("start")); };
// settings
$("s-music").value = settings.music; $("s-sfx").value = settings.sfx; $("s-rm").checked = settings.reduceMotion;
$("s-music").oninput = (e) => setSetting("music", +e.target.value);
$("s-sfx").oninput = (e) => { setSetting("sfx", +e.target.value); ensureAudio(); SFX.pickup(); };
$("s-rm").onchange = (e) => setSetting("reduceMotion", e.target.checked);
$("setbtn").onclick = () => { ensureAudio(); go("settings"); };
$("s-back").onclick = () => go("start");
// start-screen chips open focused modals instead of crowding the play screen
$("chipprog").onclick = $("chipdaily").onclick = () => go("progress");
$("chipsanta").onclick = () => go("santa");
document.querySelectorAll(".mback").forEach((b) => (b.onclick = () => go("start")));

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  if (shopOpen()) { if (k === "escape") closeShop(); return; }
  if (screen === "race" && k === "escape") { if (tut) return; askLeave(!leaveOpen()); return; }
  if (k === "enter" && screen === "tutdone") { e.preventDefault(); $("tutdone-go").click(); return; }
  if (k === "enter" && screen === "welcome") { e.preventDefault(); $("tutgo").click(); return; }
  if (k === "escape" && ["settings", "progress", "santa", "tracks"].includes(screen)) { go("start"); return; }
  if (k === "enter" && screen === "start") { e.preventDefault(); $("quick").click(); return; }
  if ((screen === "start" || screen === "santa") && ["1", "2", "3", "4"].includes(k)) chooseChar(+k - 1);
  if (k === "enter" && screen === "results" && getState() === "results") { e.preventDefault(); $("rescard").querySelector("button")?.click(); }
});

// ---------- away from the tab mid-race: the race carries on without us ----------
const AWAY_MS = 30000;
function newMatchFromAway() { try { session.leave(); } catch {} platform.leaveRoom(); leaveMatch(); quickMatch(); }
function menuFromAway() { try { session.leave(); } catch {} platform.leaveRoom(); leaveMatch(); go("start"); }
function showAway() {
  const done = screen === "results";
  $("awaymsg").textContent = done ? "Your race finished while you were gone." : "Your race is still going without you.";
  const box = $("awaybtns"); box.innerHTML = "";
  const add = (label, fn, ghost) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; if (ghost) b.className = "ghost"; b.onclick = fn; box.appendChild(b); };
  if (done) add("See results", () => go("results")); else add("Back to the race", () => go("race"));
  add("New match", newMatchFromAway, done);
  add("Menu", menuFromAway, true);
  stopHints(); platform.gameplayStop(); go("away");
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (screen === "race" && !tut) awayStart(); return; }
  const ms = awayEnd();
  if (ms > AWAY_MS && (screen === "race" || screen === "results")) showAway();
});

// ---------- leaving mid-race ----------
const leaveOpen = () => !$("leave").hidden;
const soundLabel = () => ($("leave-snd").textContent = isMuted() ? "🔇 Sound: off" : "🔊 Sound: on");
$("leave-snd").onclick = () => { toggleMute(); soundLabel(); };
function askLeave(on = true) {
  show("leave", on);
  if (on) {
    soundLabel();
    $("leavemsg").textContent = session.room ? "The race keeps going while this is open." : "The race is paused.";
    $("leave-no").focus();
  }
  setPaused(on);
}
function exitRace() {
  askLeave(false); stopHints(); platform.gameplayStop();
  if (tut) { tut.cancel(); tut = null; delete document.body.dataset.tut; }
  try { session.leave(); platform.leaveRoom(); } catch {}
  leaveMatch(); go("start");
}
$("exitbtn").onclick = () => askLeave(true);
$("leave-no").onclick = () => askLeave(false);
$("leave-yes").onclick = exitRace;

// opened from a friend's invite link: go straight into their room
const rawInvite = platform.getInviteRoom();
// real room codes are exactly 5 characters; anything else (empty, "null", leftovers from a portal test link) is not an invite
const invited = /^[A-HJ-NP-Z2-9]{5}$/i.test(String(rawInvite || "").trim()) ? String(rawInvite).trim() : null;
if (rawInvite && !invited) track("invite_ignored", { length: String(rawInvite).length });
const brandNew = !profile.tut && !profile.races && !profile.career.races;
// order matters (CrazyGames multiplayer rules): invite link > instant multiplayer > first-visit tutorial > menu.
// Players arriving through invite/instant multiplayer must not be put through onboarding.
// (?instant=1 forces the instant-multiplayer route for local testing.)
const instant = !!platform.isInstantMultiplayer || new URLSearchParams(location.search).has("instant");
const route = invited ? "invite" : instant ? "instant" : brandNew ? "tutorial" : "menu";
console.info("[boot]", { route, instant, invite: rawInvite, platform: platform.id });
track("boot_route", { route, instant, had_invite_value: !!rawInvite });
if (invited) {
  // a stale or closed invite must not trap anyone on an error screen: fall back to instant multiplayer
  // (a private lobby) if that is how they launched, else the normal first screen
  const joinInvite = () => online(() => session.joinRoom(invited, myInfo()), { retry: joinInvite, onFail: () => {
    if (instant) { makeRoom(); return; }
    if (brandNew) startTutorial(); else go("start");
    banner("That room is no longer open.");
  } });
  joinInvite();
}
else if (instant) makeRoom(); // party leader: straight into a private lobby they can invite friends to
else if (brandNew) startTutorial(); // first visit: straight into the tutorial, no Play button
else go("start");
{ const wake = () => ensureAudio(); addEventListener("pointerdown", wake, { once: true, capture: true }); addEventListener("keydown", wake, { once: true, capture: true }); }
platform.loadingStop(); track("title_shown", { screen, new_player: brandNew });
{ let sent = false; const first = () => { if (!sent) { sent = true; track("first_input"); } }; addEventListener("pointerdown", first, { once: true, capture: true }); addEventListener("keydown", first, { once: true, capture: true }); }
startPlaytime(() => screen === "race" && $("leave").hidden);

// ---------- fullscreen (desktop) ----------
const desktop = matchMedia("(pointer:fine)").matches;
function toggleFullscreen(on = !document.fullscreenElement) {
  if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen?.();
}
// On desktop we stay in fullscreen: the first click or key enters it, and any later click puts us back
// (browsers only allow it from a user action). The button / F key are the player's way out, which
// we respect until they press one of them again. CrazyGames handles fullscreen itself.
let fsOptOut = false;
$("fs").onclick = (e) => { fsOptOut = !!document.fullscreenElement; toggleFullscreen(); e.currentTarget.blur(); };
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "f" && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { fsOptOut = !!document.fullscreenElement; toggleFullscreen(); }
  else if (desktop && platform.id !== "crazygames" && !fsOptOut && !document.fullscreenElement && e.key !== "Escape") toggleFullscreen(true);
});
if (desktop && platform.id !== "crazygames") addEventListener("pointerdown", (e) => { if (!e.target.closest("#fs") && !fsOptOut && !document.fullscreenElement) toggleFullscreen(true); });

