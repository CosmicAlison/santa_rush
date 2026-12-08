// Multiplayer transport interface. The lobby UI and the race sync only use this shape, so
// swapping our relay server for a hosted SDK (Photon, Colyseus, PlayroomKit, Nakama...) is one adapter.
//
// Methods (all async unless noted):
//   connect(user)             user = { id, name }. Resolves once connected.
//   quickMatch()              join (or open) a public room with strangers; bots fill empty seats.
//   createRoom({ fill })      private friends room (max 3). fill = top up with bots at start.
//   joinRoom(code)            join a friend's private room by code.
//   leaveRoom()
//   setMyInfo(info)  (sync)   info visible to the room: { char, lo, ready }
//   setFill(bool)    (sync)   host only
//   startMatch()     (sync)   host only: lock room and begin
//   send(data, to?)  (sync)   relay a message to everyone in the room (or one peer id)
//   myId             (prop)   this client's peer id in the room system
//
// Events (on(name, fn)):
//   "room"     room snapshot: { code, public, hostId, fill, state: "lobby"|"countdown"|"racing",
//                               startsIn (ms, countdown only), players: [{ id, name, info }] }
//   "begin"    room locked, race starting. Host sends the match config with send().
//   "message"  ({ from, data })
//   "left"     you are no longer in a room ({ reason })
//   "error"    ({ message })
//   "disconnect"

export class Emitter {
  #h = {};
  on(ev, fn) { (this.#h[ev] ||= new Set()).add(fn); return () => this.#h[ev].delete(fn); }
  emit(ev, arg) { this.#h[ev]?.forEach((fn) => fn(arg)); }
}

export const MAX_PLAYERS = 4;
