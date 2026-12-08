// Quick check of the relay's production safeguards. Run with the server up: node server/smoke-test.mjs
import { WebSocket } from "ws";
const URL = process.env.URL || "ws://localhost:8787/ws";
const open = () => new Promise((res, rej) => { const ws = new WebSocket(URL); ws.once("open", () => res(ws)); ws.once("error", rej); });
const next = (ws, t) => new Promise((res) => { const f = (raw) => { const m = JSON.parse(raw); if (m.t === t) { ws.off("message", f); res(m); } }; ws.on("message", f); });
const say = (ws, m) => ws.send(JSON.stringify(m));
const ok = (name, cond) => console.log((cond ? "PASS " : "FAIL ") + name);

// 1) two players in a room; B drops and resumes the same seat
const a = await open(); say(a, { t: "hello", name: "A" }); const wa = await next(a, "welcome");
say(a, { t: "create", fill: true }); const room = (await next(a, "room")).room;
const b = await open(); say(b, { t: "hello", name: "B" }); const wb = await next(b, "welcome");
say(b, { t: "join", code: room.code }); await next(b, "room");
say(a, { t: "start" }); await next(a, "begin");
b.terminate();
const away = (await next(a, "room")).room;
ok("dropped player is kept and marked away", away.players.find((p) => p.id === wb.id)?.away === true);
const b2 = await open(); say(b2, { t: "hello", name: "B", resume: { id: wb.id, secret: wb.secret } });
const w2 = await next(b2, "welcome");
ok("reconnect resumes the same seat", w2.resumed === true && w2.id === wb.id);
const back = (await next(a, "room")).room;
ok("others see them back", back.players.find((p) => p.id === wb.id)?.away === false);
say(a, { t: "msg", data: { hi: 1 } }); const relayed = await next(b2, "msg");
ok("messages reach the resumed socket", relayed.data.hi === 1);

// 2) a wrong secret can't steal a seat
b2.terminate(); await next(a, "room");
const thief = await open(); say(thief, { t: "hello", name: "X", resume: { id: wb.id, secret: "nope" } });
const wt = await next(thief, "welcome"); ok("wrong secret gets a fresh id", !wt.resumed && wt.id !== wb.id);

// 3) host drop is handled at once (no grace), so the bots never stall
const h = await open(); say(h, { t: "hello", name: "H" }); const wh = await next(h, "welcome");
say(h, { t: "create", fill: true }); const hr = (await next(h, "room")).room;
const g = await open(); say(g, { t: "hello", name: "G" }); const wg = await next(g, "welcome");
say(g, { t: "join", code: hr.code }); await next(g, "room");
h.terminate();
const after = (await next(g, "room")).room;
ok("host drop: removed at once and guest becomes host", !after.players.some((p) => p.id === wh.id) && after.hostId === wg.id);

// 4) oversized message closes the socket
const big = await open(); const closed = new Promise((res) => big.once("close", (code) => res(code)));
big.send("x".repeat(20 * 1024)); ok("oversized message rejected (close " + (await closed) + ")", true);

// 5) flooding gets disconnected
const flood = await open(); say(flood, { t: "hello", name: "F" }); await next(flood, "welcome");
const fclosed = new Promise((res) => flood.once("close", () => res(true)));
for (let i = 0; i < 600; i++) say(flood, { t: "info", info: {} });
ok("flooding client is kicked", await Promise.race([fclosed, new Promise((r) => setTimeout(() => r(false), 2000))]));

[thief, g, a].forEach((w) => w.close());
process.exit(0);
