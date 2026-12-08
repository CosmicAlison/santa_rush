// Dev/self-host server: serves the game files and runs a tiny room relay on /ws.
// Rooms hold up to 4 players. Quick match puts strangers together; friends use private room codes.
// The server is not authoritative: clients simulate their own sleigh and the room host runs the bots.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = +process.env.PORT || 8787;
const MAX = 4;
const QUICK_WAIT_MS = 5000; // public rooms start this long after the first player joins; empty seats are auto-filled

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || file.includes(`${path.sep}server${path.sep}`) || file.includes("node_modules")) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(buf);
  });
});

const wss = new WebSocketServer({ server, path: "/ws" });
const rooms = new Map(); // code -> room
let nextPeer = 1;

const send = (c, msg) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };
function code() {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s; do { s = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(""); } while (rooms.has(s));
  return s;
}
function snapshot(r) {
  return { code: r.code, public: r.public, hostId: r.hostId, fill: r.fill, state: r.state,
    startsIn: r.startAt ? Math.max(0, r.startAt - Date.now()) : null,
    players: r.players.map((c) => ({ id: c.id, name: c.name, info: c.info || {} })) };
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

wss.on("connection", (ws) => {
  const c = { ws, id: "p" + nextPeer++, name: "Santa", uid: null, room: null, info: {} };
  ws.on("message", (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const r = c.room;
    switch (m.t) {
      case "hello":
        c.name = String(m.name || "Santa").slice(0, 20); c.uid = String(m.uid || "").slice(0, 40);
        send(c, { t: "welcome", id: c.id }); break;
      case "quick": {
        let room = [...rooms.values()].find((x) => x.public && x.state !== "racing" && x.players.length < MAX);
        join(c, room || makeRoom(true, true)); break;
      }
      case "create": join(c, makeRoom(false, m.fill !== false)); break;
      case "join": {
        const room = rooms.get(String(m.code || "").toUpperCase());
        if (!room) return send(c, { t: "error", message: "No room with that code" });
        if (room.state === "racing") return send(c, { t: "error", message: "That race already started. Try again when it ends." });
        if (room.players.length >= MAX) return send(c, { t: "error", message: "That room is full (4/4)" });
        join(c, room); break;
      }
      case "leave": leave(c); break;
      case "info": if (r) { c.info = m.info || {}; broadcast(r); } break;
      case "fill": if (r && r.hostId === c.id && !r.public) { r.fill = !!m.fill; broadcast(r); } break;
      case "start": if (r && r.hostId === c.id && r.state !== "racing") begin(r); break;
      case "reset": // race over: private rooms go back to their lobby
        if (r && r.state === "racing") { r.state = "lobby"; if (r.public) scheduleQuick(r); broadcast(r); } break;
      case "msg":
        if (!r) return;
        for (const p of r.players) if (p !== c && (!m.to || m.to === p.id)) send(p, { t: "msg", from: c.id, data: m.data });
        break;
    }
  });
  ws.on("close", () => leave(c, "disconnected"));
});

server.listen(PORT, () => console.log(`Sleigh Race running at http://localhost:${PORT}`));
