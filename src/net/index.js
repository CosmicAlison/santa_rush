// Picks the multiplayer backend. Today: our relay server. Add adapters here for hosted SDKs.
// Override the server with ?server=wss://your-host/ws
import { RelayTransport } from "./relay-transport.js";

// Production game server (Render). The game page is on Cloudflare, so it can't use its own host.
// Set this to your Render service, e.g. "wss://sleigh-race.onrender.com/ws".
export const PROD_SERVER_URL = "wss://vps-2c882af7.vps.ovh.us/ws";
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

export function createTransport() {
  const q = new URLSearchParams(location.search);
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const url = q.get("server") || window.SLEIGH_SERVER_URL || (!isLocal && PROD_SERVER_URL) || (location.host ? `${proto}//${location.host}/ws` : "ws://localhost:8787/ws");
  return new RelayTransport(url);
}
