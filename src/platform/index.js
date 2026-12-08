// Picks the platform adapter.
// CrazyGames build: load the game with ?partner=crazyGames (the URL submitted to CrazyGames).
// Also: ?platform=local|crazygames to force one while testing.
import { LocalPlatform } from "./local.js";
import { CrazyGamesPlatform } from "./crazygames.js";

const ADAPTERS = { local: LocalPlatform, crazygames: CrazyGamesPlatform };

function detect() {
  const forced = new URLSearchParams(location.search).get("platform");
  if (forced && ADAPTERS[forced]) return forced;
  const partner = (new URLSearchParams(location.search).get("partner") || "").toLowerCase();
  if (ADAPTERS[partner]) return partner;
  const host = location.hostname + " " + document.referrer;
  if (/crazygames\./.test(host)) return "crazygames";
  return "local";
}

export async function createPlatform() {
  const id = detect();
  let p = new ADAPTERS[id]();
  try { await p.init(); }
  catch (e) {
    console.warn("Platform " + id + " failed, falling back to local:", e);
    p = new LocalPlatform(); await p.init();
  }
  return p;
}
