// Dev/self-host server: serves the game files and runs a tiny room relay on /ws.
// Rooms hold up to 4 players. Quick match puts strangers together; friends use private room codes.
// The server is not authoritative: clients simulate their own sleigh and the room host runs the bots.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { WebSocketServer } from "ws";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +process.env.PORT || 8787;
const MAX = 4;
const QUICK_WAIT_MS = 5000; // public rooms start this long after the first player joins; empty seats are auto-filled
// ---- production safety ----
const HEARTBEAT_MS = 4000;   // ping every 4s; a socket that misses one ping is dropped (silent drops caught in <=8s)
const GRACE_MS = 10000;      // a dropped player (not the host) keeps their seat this long and can resume
const MAX_MSG_BYTES = 16 * 1024;
const RATE = { perSec: 60, burst: 120, kickAt: 400 }; // state streams at 15/s, so 60/s is generous
// Comma-separated list of allowed page origins, e.g. "https://sleigh.pages.dev,https://*.crazygames.com".
// Unset = allow any (local dev).
const ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean);
const esc = (x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
const originOk = (o) => !ORIGINS.length || ORIGINS.some((a) => a === o || (a.includes("*") && new RegExp("^" + a.split("*").map(esc).join("[a-z0-9-]+") + "$", "i").test(o || "")));

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
  if (p === "/") p = "/index.html";
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || file.includes(`${path.sep}server${path.sep}`) || file.includes("node_modules")) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_MSG_BYTES,
  verifyClient: ({ origin }, done) => (originOk(origin) ? done(true) : done(false, 403, "Origin not allowed")) });
const peers = new Map(); // id -> client, for resuming after a dropped connection
const rooms = new Map(); // code -> room
let nextPeer = 1;

const send = (c, msg) => { if (c.ws && c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };
function code() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s; do { s = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(""); } while (rooms.has(s));
  return s;
}
function snapshot(r) {
  return { code: r.code, public: r.public, hostId: r.hostId, fill: r.fill, state: r.state,
    startsIn: r.startAt ? Math.max(0, r.startAt - Date.now()) : null,
    players: r.players.map((c) => ({ id: c.id, name: c.name, info: c.info || {}, away: !!c.away })) };
}
const broadcast = (r) => r.players.forEach((c) => send(c, { t: "room", room: snapshot(r) }));

function makeRoom(isPublic, fill) {
  const r = { code: code(), public: isPublic, fill, state: "lobby", players: [], hostId: null, timer: null, startAt: null };
  rooms.set(r.code, r); return r;
}
function join(c, r) {
  leave(c, "switched");
  r.players.push(c); c.room = r;
  if (!r.hostId) r.hostId = c.id;
  if (r.public) scheduleQuick(r);
  broadcast(r);
}
function leave(c, reason = "left") {
  clearTimeout(c.graceTimer); c.away = false;
  const r = c.room; if (!r) return;
  r.players = r.players.filter((p) => p !== c); c.room = null;
  send(c, { t: "left", reason });
  if (!r.players.length) { clearTimeout(r.timer); rooms.delete(r.code); return; }
  if (r.hostId === c.id) r.hostId = r.players[0].id; // host migration: next player runs the bots
  if (r.public && r.state === "countdown" && r.players.length < 1) { clearTimeout(r.timer); r.state = "lobby"; r.startAt = null; }
  broadcast(r);
}
function scheduleQuick(r) {
  if (r.state === "racing") return;
  if (r.players.length >= MAX) return begin(r);
  if (r.players.length >= 1 && r.state === "lobby") {
    r.state = "countdown"; r.startAt = Date.now() + QUICK_WAIT_MS;
    r.timer = setTimeout(() => begin(r), QUICK_WAIT_MS);
  }
}
function begin(r) {
  clearTimeout(r.timer); r.state = "racing"; r.startAt = null;
  broadcast(r);
  r.players.forEach((c) => send(c, { t: "begin" }));
}

// A socket dropped without saying goodbye. Non-hosts keep their seat for GRACE_MS so a quick
// reconnect resumes the race; the host is replaced at once so the bots never stall.
function dropped(c) {
  c.ws = null;
  const r = c.room;
  if (!r || r.hostId === c.id || GRACE_MS <= 0) { leave(c, "disconnected"); peers.delete(c.id); return; }
  c.away = true; broadcast(r);
  c.graceTimer = setTimeout(() => { leave(c, "disconnected"); peers.delete(c.id); }, GRACE_MS);
}

function handle(c, m) {
  const r = c.room;
  switch (m.t) {
    case "quick": {
      let room = [...rooms.values()].find((x) => x.public && x.state !== "racing" && x.players.length < MAX);
      join(c, room || makeRoom(true, true)); break;
    }
    case "create": join(c, makeRoom(false, m.fill !== false)); break;
    case "join": {
      const room = rooms.get(String(m.code || "").toUpperCase());
      if (!room) return send(c, { t: "error", message: "No room with that code" });
      if (room.state === "racing") return send(c, { t: "error", message: "That race already started. Try again when it ends." });
      if (room.players.length >= MAX) return send(c, { t: "error", message: `That room is full (${MAX}/${MAX})` });
      join(c, room); break;
    }
    case "leave": case "bye": leave(c); if (m.t === "bye") peers.delete(c.id); break;
    case "info": if (r && m.info && typeof m.info === "object") { c.info = m.info; broadcast(r); } break;
    case "fill": if (r && r.hostId === c.id && !r.public) { r.fill = !!m.fill; broadcast(r); } break;
    case "start": if (r && r.hostId === c.id && r.state !== "racing") begin(r); break;
    case "reset": // race over: private rooms go back to their lobby
      if (r && r.state === "racing") { r.state = "lobby"; if (r.public) scheduleQuick(r); broadcast(r); } break;
    case "msg":
      if (!r) return;
      for (const p of r.players) if (p !== c && (!m.to || m.to === p.id)) send(p, { t: "msg", from: c.id, data: m.data });
      break;
  }
}

wss.on("connection", (ws) => {
  let c = null; // bound on "hello" (new player) or resumed
  ws.alive = true; ws.on("pong", () => (ws.alive = true));
  ws.on("error", () => ws.terminate()); // bad frames / oversized messages: drop this socket, never the server
  let tokens = RATE.burst, last = Date.now(), burstCount = 0, burstStart = last;
  ws.on("message", (raw) => {
    // token-bucket rate limit; clients that flood are disconnected
    const now = Date.now();
    tokens = Math.min(RATE.burst, tokens + ((now - last) / 1000) * RATE.perSec); last = now;
    if (now - burstStart > 1000) { burstStart = now; burstCount = 0; }
    if (++burstCount > RATE.kickAt) return ws.terminate();
    if (tokens < 1) return; tokens--;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== "object") return;
    if (m.t === "hello") {
      const old = m.resume && peers.get(String(m.resume.id));
      if (old && old.away && old.secret === m.resume.secret && old.room) { // resume a dropped seat
        clearTimeout(old.graceTimer); old.away = false; old.ws = ws; c = old;
        send(c, { t: "welcome", id: c.id, secret: c.secret, resumed: true });
        broadcast(c.room); return;
      }
      c = { ws, id: "p" + nextPeer++, secret: crypto.randomBytes(12).toString("hex"), name: "Santa", uid: null, room: null, info: {}, away: false };
      c.name = String(m.name || "Santa").slice(0, 20); c.uid = String(m.uid || "").slice(0, 40);
      peers.set(c.id, c);
      send(c, { t: "welcome", id: c.id, secret: c.secret, resumed: false }); return;
    }
    if (c && c.ws === ws) handle(c, m);
  });
  ws.on("close", () => { if (c && c.ws === ws) dropped(c); });
});

// heartbeat: browsers answer pings automatically; silent sockets are terminated (which triggers "close")
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, HEARTBEAT_MS);

wss.on("error", (e) => console.error("ws server error:", e.message));
// last line of defence: log and keep serving other rooms instead of crashing every race
process.on("uncaughtException", (e) => console.error("uncaught:", e));
process.on("unhandledRejection", (e) => console.error("unhandled rejection:", e));

server.listen(PORT, () => console.log(`Sleigh Race running at http://localhost:${PORT}`));
