// CrazyGames adapter (HTML5 SDK v3). Docs: https://docs.crazygames.com/sdk/
// Progress goes through SDK.data, which CrazyGames syncs to the player's account when signed in
// and falls back to local storage for guests. Check the docs for any API changes before launch.
import { BasePlatform } from "./platform.js";

const SDK_URL = "https://sdk.crazygames.com/crazygames-sdk-v3.js";

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = () => rej(new Error("CrazyGames SDK failed to load"));
    document.head.appendChild(s);
  });
}

export class CrazyGamesPlatform extends BasePlatform {
  id = "crazygames";
  hasNativeInvite = true;
  sdk = null;

  async init() {
    if (!window.CrazyGames?.SDK) await loadScript(SDK_URL);
    this.sdk = window.CrazyGames.SDK;
    await this.sdk.init();
    try { this.isInstantMultiplayer = !!this.sdk.game.isInstantMultiplayer; } catch {}
    try { this.isOfflineMode = !!this.sdk.game.isOfflineMode; } catch {}
  }

  // The CrazyGames Data module is the only save store on this platform (per their requirements: no local
  // saves alongside it). It behaves like localStorage: guests are kept in the browser by the SDK, and when a
  // player signs in the SDK syncs/merges that data into their account. Values are JSON strings.
  storage = {
    get: async (key) => {
      try { const v = this.sdk.data.getItem(key); return v ? JSON.parse(v) : null; }
      catch (e) { console.warn("CrazyGames data read failed:", e); return null; }
    },
    set: async (key, value) => {
      try { this.sdk.data.setItem(key, JSON.stringify(value)); }
      catch (e) { console.warn("CrazyGames data write failed:", e); }
    },
  };

  async getUser() {
    try {
      const u = await this.sdk.user.getUser();
      if (u) return { id: "cg_" + (u.userId || u.username), name: u.username };
    } catch {}
    // guests: a stable id/name kept in the Data module too (no localStorage)
    let g = await this.storage.get("guest");
    if (!g || !g.id) { g = { id: "g_" + Math.random().toString(36).slice(2, 10), name: "Santa" + Math.floor(1000 + Math.random() * 9000) }; await this.storage.set("guest", g); }
    return g;
  }

  loadingStart() { try { this.sdk.game.loadingStart(); } catch {} }
  loadingStop() { try { this.sdk.game.loadingStop(); } catch {} }
  gameplayStart() { try { this.sdk.game.gameplayStart(); } catch {} }
  gameplayStop() { try { this.sdk.game.gameplayStop(); } catch {} }
  happyTime() { try { this.sdk.game.happytime(); } catch {} }

  getInviteRoom() {
    try { return this.sdk.game.getInviteParam("room") || super.getInviteRoom(); } catch { return super.getInviteRoom(); }
  }
  // Room data (replaces the deprecated invite button): lets CrazyGames show Join/Invite for this room
  updateRoom({ roomId, joinable, inviteParams }) { try { this.sdk.game.updateRoom({ roomId, isJoinable: !!joinable, inviteParams }); } catch {} }
  leaveRoom() { try { this.sdk.game.leftRoom(); } catch {} }
  // a friend joins/invites while the game is already open: no page reload, the game gets this callback
  onJoinRoom(cb) { try { this.sdk.game.addJoinRoomListener((p) => cb(p && p.room)); } catch {} }
  // the portal can force audio off (takes priority over the in-game toggle)
  onPortalMute(cb) {
    try { cb(!!this.sdk.game.settings.muteAudio); this.sdk.game.addSettingsChangeListener((s) => cb(!!(s && s.muteAudio))); } catch {}
  }
  inviteLink(roomCode) {
    try { return this.sdk.game.inviteLink({ room: roomCode }); } catch { return super.inviteLink(roomCode); }
  }
}
