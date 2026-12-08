// Device settings (not progress): volumes and comfort options. Kept in localStorage on purpose,
// so they stay with the computer rather than the account.
const KEY = "sleigh-settings";
export const settings = Object.assign({ music: 0.6, sfx: 0.8, reduceMotion: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })());
const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);
export function setSetting(k, v) { settings[k] = v; try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {} listeners.forEach((fn) => fn(settings)); }
