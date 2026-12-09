// Platform interface. The game only talks to the platform through this shape,
// so a new portal (CrazyGames, Poki, itch, Steam wrapper...) is one new adapter file.
//
// Every adapter must provide:
//   id                         string, e.g. "local", "crazygames"
//   init()                     async, called once before anything else
//   storage.get(key)           async -> parsed JSON value or null
//   storage.set(key, value)    async, value is any JSON-serialisable value
//   getUser()                  async -> { id, name } (a guest identity is fine)
//   gameplayStart() / gameplayStop()   tell the portal when the player is actively playing
//   happyTime()                celebrate moment (portal may show effects)
//   getInviteRoom()            room code the game was opened with (invite link), or null
//   inviteLink(roomCode)       shareable URL that opens the game into that room
//   showInviteButton(roomCode) / hideInviteButton()   portal-provided invite UI, if any
//   hasNativeInvite            true if the portal shows its own invite button

export class BasePlatform {
  id = "base";
  hasNativeInvite = false;
  isInstantMultiplayer = false; // opened by a party leader straight into a lobby (CrazyGames)
  async init() {}
  storage = {
    get: async (key) => null,
    set: async (key, value) => {},
  };
  async getUser() { return { id: guestId(), name: guestName() }; }
  gameplayStart() {}
  gameplayStop() {}
  happyTime() {}
  getInviteRoom() { return new URLSearchParams(location.search).get("room"); }
  inviteLink(roomCode) {
    const u = new URL(location.href);
    u.searchParams.set("room", roomCode);
    return u.toString();
  }
  showInviteButton(roomCode) {}
  hideInviteButton() {}
}

// A stable random guest id kept in localStorage so reconnects look like the same player.
export function guestId() {
  try {
    let id = localStorage.getItem("sleigh-guest-id");
    if (!id) { id = "g_" + Math.random().toString(36).slice(2, 10); localStorage.setItem("sleigh-guest-id", id); }
    return id;
  } catch { return "g_" + Math.random().toString(36).slice(2, 10); }
}
export function guestName() {
  try {
    let n = localStorage.getItem("sleigh-guest-name");
    if (!n) { n = "Santa" + Math.floor(1000 + Math.random() * 9000); localStorage.setItem("sleigh-guest-name", n); }
    return n;
  } catch { return "Santa" + Math.floor(1000 + Math.random() * 9000); }
}
