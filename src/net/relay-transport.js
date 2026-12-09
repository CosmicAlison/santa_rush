// Transport for our own lightweight WebSocket relay (server/server.js).
// See transport.js for the interface.
//
// Resilience:
// - connect() keeps retrying for up to WAKE_MS, so a sleeping server (Render free plan) has time
//   to wake up. It emits "status" ("connecting" | "waking") so the UI can say what's happening.
// - If the socket drops while we're in a room, we quietly reconnect and resume the same seat
//   (the server holds it for ~10s). Only if that fails do we emit "disconnect".
import { Emitter } from "./transport.js";

const WAKE_MS = 60000;      // how long connect() keeps trying a cold server
const RESUME_MS = 9000;     // how long we try to get our seat back after a drop
const TRY_TIMEOUT_MS = 6000;

export class RelayTransport extends Emitter {
  id = "relay";
  myId = null;
  ws = null;
  #secret = null;
  #user = null;
  #pending = null;
  #closing = false;

  constructor(url) {
    super(); this.url = url;
    // closing the tab: tell the server right away so others don't wait out the grace period
    addEventListener("pagehide", () => { this.#closing = true; this.#raw({ t: "bye" }); });
  }

  // One attempt: open a socket and wait for "welcome".
  #open(resume) {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.url); } catch (e) { return reject(e); }
      let done = false;
      const fail = (e) => { if (done) return; done = true; clearTimeout(t); try { ws.close(); } catch {} reject(e); };
      const t = setTimeout(() => fail(new Error("timeout")), TRY_TIMEOUT_MS);
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", uid: this.#user.id, name: this.#user.name, resume }));
      ws.onerror = () => fail(new Error("Could not reach the game server"));
      ws.onclose = () => { if (!done) fail(new Error("closed")); else if (this.ws === ws) this.#dropped(); };
      ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.t === "welcome" && !done) {
          done = true; clearTimeout(t);
          this.ws = ws; this.myId = m.id; this.#secret = m.secret;
          return resolve(m);
        }
        if (this.ws === ws) this.#onMessage(m);
      };
    });
  }

  async connect(user, wakeMs = WAKE_MS) {
    this.#user = user;
    const until = Date.now() + wakeMs;
    let wait = 800, tries = 0;
    for (;;) {
      this.emit("status", tries ? "waking" : "connecting");
      try { await this.#open(null); this.emit("status", "online"); return; }
      catch (e) {
        if (Date.now() + wait > until) { this.emit("status", "offline"); throw new Error("Could not reach the game server"); }
        tries++;
        await new Promise((r) => setTimeout(r, wait)); wait = Math.min(wait * 1.6, 5000);
      }
    }
  }

  // Socket closed after we were connected: try to resume our seat before giving up.
  async #dropped() {
    const id = this.myId, secret = this.#secret;
    this.ws = null;
    if (this.#closing || !id) { this.myId = null; this.emit("disconnect"); return; }
    this.emit("status", "reconnecting");
    const until = Date.now() + RESUME_MS;
    while (Date.now() < until) {
      try {
        const w = await this.#open({ id, secret });
        if (w.resumed) { this.emit("status", "online"); return; }
        // seat was gone (we weren't in a room, or grace expired): we're connected but fresh
        this.emit("status", "online"); this.emit("left", { reason: "disconnected" }); return;
      } catch { await new Promise((r) => setTimeout(r, 1000)); }
    }
    this.myId = null; this.emit("status", "offline"); this.emit("disconnect");
  }

  #onMessage(m) {
    switch (m.t) {
      case "room": this.#settle(null); this.emit("room", m.room); break;
      case "begin": this.emit("begin"); break;
      case "msg": this.emit("message", { from: m.from, data: m.data }); break;
      case "left": this.emit("left", { reason: m.reason }); break;
      case "error": this.#settle(new Error(m.message)); this.emit("error", { message: m.message }); break;
    }
  }
  get connected() { return this.ws?.readyState === 1; }

  // Requests that wait for the first room snapshot (or an error) before resolving.
  #request(msg) {
    return new Promise((resolve, reject) => { this.#pending = { resolve, reject }; this.#raw(msg); });
  }
  #settle(err) {
    const p = this.#pending; if (!p) return; this.#pending = null;
    err ? p.reject(err) : p.resolve();
  }
  #raw(msg) { if (this.connected) this.ws.send(JSON.stringify(msg)); }

  quickMatch() { return this.#request({ t: "quick" }); }
  createRoom({ fill = true } = {}) { return this.#request({ t: "create", fill }); }
  joinRoom(code) { return this.#request({ t: "join", code: String(code).toUpperCase().trim() }); }
  async leaveRoom() { this.#raw({ t: "leave" }); }
  setMyInfo(info) { this.#raw({ t: "info", info }); }
  setFill(fill) { this.#raw({ t: "fill", fill }); }
  startMatch() { this.#raw({ t: "start" }); }
  backToLobby() { this.#raw({ t: "reset" }); }
  send(data, to) { this.#raw({ t: "msg", data, to }); }
}
