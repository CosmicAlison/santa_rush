// Local/browser platform: progress lives in localStorage. Used for development and self-hosting.
import { BasePlatform } from "./platform.js";

export class LocalPlatform extends BasePlatform {
  id = "local";
  storage = {
    get: async (key) => {
      try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
    },
    set: async (key, value) => {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
  };
}
