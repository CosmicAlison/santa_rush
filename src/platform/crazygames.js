// CrazyGames adapter (HTML5 SDK v3). Docs: https://docs.crazygames.com/sdk/
// Progress goes through SDK.data, which CrazyGames syncs to the player's account when signed in
// and falls back to local storage for guests. Check the docs for any API changes before launch.
import { BasePlatform, guestId, guestName } from "./platform.js";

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
  }

  storage = {
    get: async (key) => {
      try { return JSON.parse(this.sdk.data.getItem(key) || "null"); } catch { return null; }
    },
    set: async (key, value) => {
      try { this.sdk.data.setItem(key, JSON.stringify(value)); } catch {}
    },
  };

  async getUser() {
    try {
      const u = await this.sdk.user.getUser();
      if (u) return { id: "cg_" + (u.userId || u.username), name: u.username };
    } catch {}
    return { id: guestId(), name: guestName() };
  }

  gameplayStart() { try { this.sdk.game.gameplayStart(); } catch {} }
  gameplayStop() { try { this.sdk.game.gameplayStop(); } catch {} }
  happyTime() { try { this.sdk.game.happytime(); } catch {} }

  getInviteRoom() {
    try { return this.sdk.game.getInviteParam("room") || super.getInviteRoom(); } catch { return super.getInviteRoom(); }
  }
  inviteLink(roomCode) {
    try { return this.sdk.game.inviteLink({ room: roomCode }); } catch { return super.inviteLink(roomCode); }
  }
  showInviteButton(roomCode) { try { this.sdk.game.showInviteButton({ room: roomCode }); } catch {} }
  hideInviteButton() { try { this.sdk.game.hideInviteButton(); } catch {} }
}
