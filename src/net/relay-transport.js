// Transport for our own lightweight WebSocket relay (server/server.js).
// Good for development and for self-hosting; see transport.js for the interface.
import { Emitter } from "./transport.js";

export class RelayTransport extends Emitter {
  id = "relay";
  myId = null;
  ws = null;
  #pending = null;

  constructor(url) { super(); this.url = url; }

  connect(user) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      const t = setTimeout(() => reject(new Error("Could not reach the game server")), 8000);
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", uid: user.id, name: user.name }));
      ws.onerror = () => { clearTimeout(t); reject(new Error("Could not reach the game server")); };
      ws.onclose = () => { this.myId = null; this.emit("disconnect"); };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        switch (m.t) {
          case "welcome": this.myId = m.id; clearTimeout(t); resolve(); break;
          case "room": this.#settle(null); this.emit("room", m.room); break;
          case "begin": this.emit("begin"); break;
          case "msg": this.emit("message", { from: m.from, data: m.data }); break;
          case "left": this.emit("left", { reason: m.reason }); break;
          case "error": this.#settle(new Error(m.message)); this.emit("error", { message: m.message }); break;
        }
      };
    });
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
