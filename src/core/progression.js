// Return loop: XP + player level, three daily challenges, the Advent calendar, and cosmetics.
// Cosmetics never change speed: they are for showing off. All state lives in the profile.
import { profile, saveProfile } from "./profile.js";
import { TEAMS, SLEIGHS } from "./catalog.js";

// ---------- cosmetics ----------
export const PAINTS = [
  { id: "default", name: "Team colour", color: null },
  { id: "candy", name: "Candy Cane", color: "#ff4d6d", lv: 2 },
  { id: "mint", name: "Mint Frost", color: "#3fd6b0", lv: 4 },
  { id: "gold", name: "Solid Gold", color: "#ffc93c", lv: 8 },
  { id: "midnight", name: "Midnight", color: "#3a3f8f", lv: 12 },
  { id: "aurora", name: "Aurora", color: "#9a6bff", advent: 12 },
  { id: "snow", name: "Fresh Snow", color: "#eef4ff", advent: 24 },
  { id: "royal", name: "Royal Velvet", color: "#c2185b", lv: 16 },
  { id: "brick", name: "Old Town Brick", color: "#b5452f", ach: { stat: "bw.town", n: 1, text: "Win a race in Old Town" } },
  { id: "evergreen", name: "Evergreen", color: "#2f9e57", ach: { stat: "bw.forest", n: 1, text: "Win a race in Snowy Forest" } },
  { id: "glacier", name: "Glacier", color: "#7fd3ff", ach: { stat: "bw.lake", n: 1, text: "Win a race on Frozen Lake" } },
  { id: "coal", name: "Lump of Coal", color: "#2b2b33", ach: { stat: "hits", n: 50, text: "Hit rivals 50 times in total" } },
];
export const TRAILS = [
  { id: "default", name: "Tinsel", colors: null },
  { id: "frost", name: "Frost", colors: ["#9fe7ff", "#ffffff"], lv: 3 },
  { id: "holly", name: "Holly", colors: ["#3be07a", "#ff3b3b"], lv: 6 },
  { id: "rainbow", name: "Rainbow Lights", colors: ["#ff4d5e", "#ffcf4a", "#3be07a", "#4dc3ff"], lv: 10 },
  { id: "starlight", name: "Starlight", colors: ["#fff3b0", "#ffffff"], advent: 6 },
  { id: "ember", name: "Yule Ember", colors: ["#ff8c1a", "#ff3b3b"], advent: 18 },
  { id: "northern", name: "Northern Lights", colors: ["#3be0b0", "#9a6bff", "#4dc3ff"], lv: 14 },
  { id: "hot", name: "Hot Streak", colors: ["#ff5e3a", "#ffd23a"], ach: { stat: "best", n: 3, text: "Win 3 races in a row" } },
  { id: "postal", name: "Special Delivery", colors: ["#ff4d6d", "#ffffff", "#3be07a"], ach: { stat: "delivered", n: 300, text: "Deliver 300 presents in total" } },
  { id: "champion", name: "Champion Gold", colors: ["#ffd700", "#fff6c0"], ach: { stat: "wins", n: 25, text: "Win 25 races" } },
];
// ---------- career: achievements + rank ----------
const careerStat = (k) => k.startsWith("bw.") ? profile.career.bw[k.slice(3)] || 0 : profile.career[k] || 0;
export const achProgress = (item) => Math.min(careerStat(item.ach.stat), item.ach.n);
export const RANKS = [
  { wins: 0, name: "Rookie Elf" }, { wins: 3, name: "Sleigh Hand" }, { wins: 10, name: "Reindeer Wrangler" },
  { wins: 25, name: "Chimney Ace" }, { wins: 50, name: "Night Flyer" }, { wins: 100, name: "North Pole Legend" },
];
export function rankOf(wins = profile.career.wins) {
  let i = 0; while (i + 1 < RANKS.length && wins >= RANKS[i + 1].wins) i++;
  return { ...RANKS[i], next: RANKS[i + 1] || null };
}
export function cosmeticUnlocked(item) {
  if (!item.lv && !item.advent && !item.ach) return true;
  if (item.lv) return levelOf(profile.xp).level >= item.lv;
  return profile.cos.owned.includes(item.id); // advent + achievement cosmetics are kept forever
}
// What other players see: sent with lobby info and race lineups.
export function myCosmetics() {
  const p = PAINTS.find((x) => x.id === profile.cos.paint && cosmeticUnlocked(x));
  const t = TRAILS.find((x) => x.id === profile.cos.trail && cosmeticUnlocked(x));
  return { paint: p?.color || null, trail: t?.colors || null, lv: levelOf(profile.xp).level };
}

// Auto-filled racers look like real players: a believable level and sometimes a cosmetic.
export function fakeCosmetics(nearLv = 1) {
  const lv = Math.max(1, nearLv + Math.floor(Math.random() * 7) - 3);
  const paints = PAINTS.filter((x) => x.color && (x.lv || 99) <= lv), trails = TRAILS.filter((x) => x.colors && (x.lv || 99) <= lv);
  const pick = (a) => (a.length && Math.random() < 0.5 ? a[Math.floor(Math.random() * a.length)] : null);
  return { lv, paint: pick(paints)?.color || null, trail: pick(trails)?.colors || null };
}

// ---------- XP + levels ----------
export const xpForLevel = (lv) => 100 + (lv - 1) * 60; // XP needed to go from lv to lv+1
export function levelOf(xp) {
  let level = 1, rest = xp;
  while (rest >= xpForLevel(level)) { rest -= xpForLevel(level); level++; }
  return { level, into: rest, need: xpForLevel(level) };
}
const LEVEL_COINS = 50; // coins on every level-up
export function raceXp(stats) { return 40 + ([40, 20, 10, 0][stats.place - 1] ?? 0) + stats.delivered * 4 + stats.hits * 3; }

// ---------- daily challenges ----------
const POOL = [
  { id: "deliver", text: (n) => `Deliver ${n} presents`, n: [12, 18, 25], key: "delivered" },
  { id: "hits", text: (n) => `Hit rivals ${n} times`, n: [3, 5, 8], key: "hits" },
  { id: "races", text: (n) => `Finish ${n} races`, n: [2, 3, 5], key: "races" },
  { id: "top", text: (n) => `Finish 1st or 2nd ${n} times`, n: [1, 2, 3], key: "top2" },
  { id: "win", text: (n) => `Win ${n} race${n > 1 ? "s" : ""}`, n: [1, 2], key: "wins" },
  { id: "jingle", text: (n) => `Use the bell boost ${n} times`, n: [3, 5, 8], key: "jingles" },
  { id: "items", text: (n) => `Use ${n} items`, n: [5, 8, 12], key: "items" },
  { id: "winb", text: (n, b) => `Win a race in ${BN[b]}`, n: [1], key: "win_", biome: true },
  { id: "delb", text: (n, b) => `Deliver ${n} presents in ${BN[b]}`, n: [8, 12], key: "del_", biome: true },
  { id: "sack", text: (n) => `Carry ${n} presents at once`, n: [6, 8], key: "bigsack", max: true },
];
const BN = { town: "Old Town", forest: "Snowy Forest", lake: "Frozen Lake" }, BIOME_LIST = Object.keys(BN);
const REWARD = { coins: 60, xp: 60 };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function seeded(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }
export function dailies() {
  const d = today();
  if (profile.daily.date !== d) {
    const r = seeded(d), pool = POOL.slice(), list = [];
    while (list.length < 3) { const c = pool.splice(Math.floor(r() * pool.length), 1)[0]; list.push({ id: c.id, n: c.n[Math.floor(r() * c.n.length)], b: c.biome ? BIOME_LIST[Math.floor(r() * 3)] : undefined, p: 0, done: false }); if (c.biome) for (let i = pool.length - 1; i >= 0; i--) if (pool[i].biome) pool.splice(i, 1); }
    profile.daily = { date: d, list };
    saveProfile();
  }
  return profile.daily.list.map((c) => { const def = POOL.find((x) => x.id === c.id); return { ...c, text: def.text(c.n, c.b) }; });
}

// ---------- Advent calendar (Dec 1-24) ----------
export const ADVENT = Array.from({ length: 24 }, (_, i) => {
  const day = i + 1;
  const cos = PAINTS.find((x) => x.advent === day) || TRAILS.find((x) => x.advent === day);
  return { day, coins: cos ? 0 : day === 24 ? 500 : 40 + (day % 5) * 15, cos };
});
function adventYear() { const y = new Date().getFullYear(); if (profile.advent.year !== y) { profile.advent = { year: y, opened: [] }; } }
export function adventToday() { adventYear(); const d = new Date(); return d.getMonth() === 11 && d.getDate() <= 24 ? d.getDate() : null; }
export function canOpenToday() { const d = adventToday(); return d != null && !profile.advent.opened.includes(d); }
export function openToday() {
  const d = adventToday(); if (!d || profile.advent.opened.includes(d)) return null;
  const door = ADVENT[d - 1];
  profile.advent.opened.push(d); profile.coins += door.coins; if (door.cos && !profile.cos.owned.includes(door.cos.id)) profile.cos.owned.push(door.cos.id);
  saveProfile();
  return door;
}

// ---------- after each race ----------
// stats: { place, delivered, hits, jingles, items, maxSack }. Returns what was earned, for the results screen.
export function applyRace(stats) {
  const before = levelOf(profile.xp).level;
  let xp = raceXp(stats), coins = 0;
  const done = [];
  const biome = stats.biome || "town";
  const inc = { ["win_" + biome]: stats.place === 1 ? 1 : 0, ["del_" + biome]: stats.delivered, delivered: stats.delivered, hits: stats.hits, races: 1, top2: stats.place <= 2 ? 1 : 0, wins: stats.place === 1 ? 1 : 0, jingles: stats.jingles, items: stats.items };
  for (const c of dailies().map((x) => x)) {
    const def = POOL.find((x) => x.id === c.id), stored = profile.daily.list.find((x) => x.id === c.id);
    if (stored.done) continue;
    stored.p = def.max ? Math.max(stored.p, stats.maxSack) : stored.p + (inc[def.biome ? def.key + c.b : def.key] || 0);
    if (stored.p >= stored.n) { stored.p = stored.n; stored.done = true; xp += REWARD.xp; coins += REWARD.coins; done.push(def.text(c.n, c.b)); }
  }
  // career totals, win streak, achievements
  const car = profile.career, rankBefore = rankOf().name, win = stats.place === 1;
  car.races++; car.delivered += stats.delivered; car.hits += stats.hits;
  if (win) { car.wins++; car.streak++; car.best = Math.max(car.best, car.streak); car.bw[biome] = (car.bw[biome] || 0) + 1; } else car.streak = 0;
  const earned = [...PAINTS, ...TRAILS].filter((c) => c.ach && !profile.cos.owned.includes(c.id) && careerStat(c.ach.stat) >= c.ach.n);
  earned.forEach((c) => profile.cos.owned.push(c.id));
  const rankUp = rankOf().name !== rankBefore ? rankOf().name : null;
  profile.xp += xp;
  const after = levelOf(profile.xp).level;
  const levelCoins = (after - before) * LEVEL_COINS;
  coins += levelCoins;
  // first race ever: top the wallet up to the cheapest upgrade, so one match is enough to buy something
  if (car.races === 1) coins += Math.max(0, Math.min(...[...TEAMS, ...SLEIGHS].filter((i) => i.price > 0).map((i) => i.price)) - (profile.coins + coins));
  profile.coins += coins;
  const unlocked = [...PAINTS, ...TRAILS].filter((c) => c.lv > before && c.lv <= after).map((c) => c.name).concat(earned.map((c) => c.name));
  saveProfile();
  return { xp, coins, challenges: done, streak: car.streak, rankUp, levelUp: after > before ? after : null, unlocked, level: levelOf(profile.xp) };
}
