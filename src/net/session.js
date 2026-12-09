// Online session: owns the transport, tracks the room, builds the match when the room begins,
// and pipes race messages between the transport and the game. UI-agnostic: talks via callbacks.
import { createTransport } from "./index.js";
import { MAX_PLAYERS } from "./transport.js";
import { botLoadout, fakeNames } from "../core/catalog.js";
import { fakeCosmetics } from "../core/progression.js";
import { pickBiome } from "../core/biomes.js";

export class OnlineSession {
  transport = null;
  room = null;
  inRace = false;
  #racePeers = [];

  // cb: { onRoom(room), onMatch(cfg), onPeerLeft(peer, hostId), onNet(from, data), onLeft(reason), onError(msg) }
  constructor(user, cb) { this.user = user; this.cb = cb; }

  get myId() { return this.transport?.myId; }
  get isHost() { return !!this.room && this.room.hostId === this.myId; }

  async ensureConnected(wakeMs) {
    if (this.transport?.connected) return;
    const t = createTransport();
    t.on("room", (room) => this.#onRoom(room));
    t.on("begin", () => { if (this.isHost) this.#hostBuildMatch(); });
    t.on("message", ({ from, data }) => {
      if (data?.k === "match") { if (!this.inRace) this.#startMatch(data.cfg); }
      else this.cb.onNet?.(from, data);
    });
    t.on("left", ({ reason }) => { if (reason === "switched") return; this.room = null; this.inRace = false; this.cb.onLeft?.(reason); });
    t.on("disconnect", () => { const had = !!this.room; this.room = null; this.inRace = false; this.transport = null; if (had) this.cb.onLeft?.("disconnected"); });
    t.on("error", ({ message }) => this.cb.onError?.(message));
    t.on("status", (st) => this.cb.onStatus?.(st));
    await t.connect(this.user, wakeMs);
    this.transport = t;
  }

  async quickMatch(info, wakeMs) { await this.ensureConnected(wakeMs); await this.transport.quickMatch(); this.setMyInfo(info); }
  async createRoom(info, fill = true) { await this.ensureConnected(); await this.transport.createRoom({ fill }); this.setMyInfo(info); }
  async joinRoom(code, info) { await this.ensureConnected(); await this.transport.joinRoom(code); this.setMyInfo(info); }
  leave() { this.transport?.leaveRoom(); this.room = null; this.inRace = false; }
  setMyInfo(info) { this.transport?.setMyInfo(info); }
  setFill(f) { this.transport?.setFill(f); }
  start() { this.transport?.startMatch(); }
  raceOver() { this.inRace = false; if (this.room && !this.room.public) this.transport?.backToLobby(); }

  #onRoom(room) {
    const prev = this.room; this.room = room;
    // a player dropped mid-race: keep their sleigh racing under host control
    if (this.inRace && prev) {
      const ids = new Set(room.players.map((p) => p.id));
      for (const p of this.#racePeers) if (!ids.has(p)) this.cb.onPeerLeft?.(p, room.hostId);
      this.#racePeers = this.#racePeers.filter((p) => ids.has(p));
      if (prev.hostId !== room.hostId) this.cb.onPeerLeft?.(null, room.hostId);
    }
    this.cb.onRoom?.(room);
  }

  // Host: turn the room into a race config and share it.
  #hostBuildMatch() {
    const room = this.room;
    const humans = room.players.slice(0, MAX_PLAYERS);
    const lineup = humans.map((p) => ({ human: true, peer: p.id, name: p.name, char: p.info.char ?? 0, lo: p.info.lo, paint: p.info.paint || null, trail: p.info.trail || null, lv: p.info.lv || 1 }));
    const fill = room.public || room.fill;
    if (fill || lineup.length < 2) {
      const gear = Math.max(1, Math.round(lineup.reduce((s, e) => s + ((e.lo?.tl || 1) + (e.lo?.sl || 1)) / 2, 0) / lineup.length));
      const free = [0, 1, 2, 3].filter((c) => !lineup.some((e) => e.char === c)).sort(() => Math.random() - 0.5);
      const names = fakeNames(MAX_PLAYERS - lineup.length, lineup.map((e) => e.name));
      while (lineup.length < MAX_PLAYERS) {
        const ch = free.length ? free.shift() : Math.floor(Math.random() * 4);
        lineup.push({ human: false, name: names.shift(), char: ch, lo: botLoadout(gear, 0.5), ...fakeCosmetics(Math.round(lineup.reduce((s, e) => s + (e.lv || 1), 0) / lineup.length)) });
      }
    }
    // same character twice: give the duplicate a spare colour
    const used = new Set();
    let spare = 4;
    for (const e of lineup) { if (used.has(e.char)) e.col = spare++; else { e.col = e.char; used.add(e.char); } }
    const order = lineup.map((_, j) => j).sort(() => Math.random() - 0.5);
    const cfg = { seed: Math.floor(Math.random() * 1e9), theme: Math.random() < 0.5 ? "day" : "night", biome: pickBiome(room.public ? null : room.players.find((p) => p.id === this.myId)?.info.track), lineup, order, hostPeer: this.myId };
    this.transport.send({ k: "match", cfg });
    this.#startMatch(cfg);
  }

  #startMatch(cfg) {
    this.inRace = true;
    this.#racePeers = cfg.lineup.filter((e) => e.human).map((e) => e.peer);
    this.cb.onMatch?.({ ...cfg, online: true, myPeer: this.myId, net: { send: (d) => this.transport?.send(d) } });
  }
}
