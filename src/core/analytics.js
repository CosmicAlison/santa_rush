// PostHog product analytics over the plain HTTP capture API (no SDK or third-party script is loaded).
// Fully anonymous: nothing is stored on the player's device, there is no persistent id, no person
// profile is created, and no names, emails, room codes or save data are ever sent. The id below is
// random per page load, so a reload counts as a new anonymous visit. Skipped on localhost and when
// the browser sends Do Not Track.
const KEY = "phc_Cj6aBvQuhZD8ihZC9cwAh7iFeUgsnVxYwtiZTHTKvsDc";
const HOST = "https://us.i.posthog.com";
const GAME = "sleigh_race"; // tagged on every event: this PostHog project is shared with other games

const dev = /^(localhost|127\.|\[::1\]|.*\.local$)/.test(location.hostname);
const dnt = navigator.doNotTrack === "1";
const visit = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
try { localStorage.removeItem("sr_aid"); } catch { /* clean up the id an earlier build stored */ }
let ctx = {};

export function setContext(c) { ctx = { ...ctx, ...c }; }
export function track(event, props = {}) {
  if (dev || dnt) return;
  try {
    fetch(HOST + "/capture/", { method: "POST", keepalive: true, headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: KEY, event, distinct_id: visit, timestamp: new Date().toISOString(),
        properties: { ...ctx, ...props, game: GAME, $process_person_profile: false, $geoip_disable: true, $session_id: visit, $host: location.hostname, since_load_ms: Math.round(performance.now()) } }) }).catch(() => {});
  } catch { /* analytics must never break the game */ }
}

// Active play time: counts only seconds where a race (or the tutorial) is on screen, the tab is visible
// and the pause menu is closed. Fires playtime_1m / 5m / 10m / 20m once each per visit.
const MARKS = { 60: "playtime_1m", 300: "playtime_5m", 600: "playtime_10m", 1200: "playtime_20m" };
let active = 0;
export function startPlaytime(isActive) {
  setInterval(() => {
    if (document.hidden || !isActive()) return;
    active++;
    if (MARKS[active]) track(MARKS[active], { active_seconds: active });
  }, 1000);
}
