// Device settings (not progress): volumes and comfort options. Saved through the platform's storage
// (the CrazyGames Data module on CrazyGames, localStorage elsewhere); call loadSettings(storage) once at boot.
const KEY = "sleigh-settings";
export const settings = { music: 0.6, sfx: 0.8, reduceMotion: false };
let store = null;
const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);
export async function loadSettings(storage) {
  store = storage;
  try { Object.assign(settings, (await storage.get(KEY)) || {}); } catch { /* defaults */ }
  listeners.forEach((fn) => fn(settings));
}
export function setSetting(k, v) { settings[k] = v; try { store?.set(KEY, { ...settings }); } catch { /* ignore */ } listeners.forEach((fn) => fn(settings)); }
