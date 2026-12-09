// Player progress (coins, unlocks, levels, loadout). Persisted through the platform's storage,
// so it is localStorage today and CrazyGames cloud data on CrazyGames, with no game code changes.
import { TEAMS, SLEIGHS } from "./catalog.js";

const KEY = "sleigh-profile";
const DEF = { coins:0, owned:{teams:["dasher"],sleighs:["classic"]}, levels:{}, equip:{teams:"dasher",sleighs:"classic"}, races:0, wins:0, char:0 };

export function normProfile(p){p=p||{};const o=p.owned||{},e=p.equip||{};
 const c=p.career||{};const out={career:{races:+c.races||0,wins:+c.wins||0,delivered:+c.delivered||0,hits:+c.hits||0,streak:+c.streak||0,best:+c.best||0,bw:Object.assign({},c.bw||{})},tut:!!p.tut,nudged:Object.assign({},p.nudged||{}),xp:Math.max(0,Math.floor(+p.xp||0)),cos:{paint:p.cos?.paint||"default",trail:p.cos?.trail||"default",owned:Array.isArray(p.cos?.owned)?p.cos.owned:[]},daily:p.daily&&Array.isArray(p.daily.list)?p.daily:{date:"",list:[]},advent:{year:+p.advent?.year||0,opened:Array.isArray(p.advent?.opened)?p.advent.opened.filter(n=>n>=1&&n<=24):[]},coins:Math.max(0,Math.floor(+p.coins||0)),races:+p.races||0,wins:+p.wins||0,char:((+p.char||0)%4+4)%4,
  owned:{teams:[...new Set(["dasher",...(o.teams||[])])].filter(id=>TEAMS.some(t=>t.id===id)),sleighs:[...new Set(["classic",...(o.sleighs||[])])].filter(id=>SLEIGHS.some(t=>t.id===id))},
  levels:Object.assign({},p.levels||{}),equip:{teams:e.teams||"dasher",sleighs:e.sleighs||"classic"}};
 if(!out.owned.teams.includes(out.equip.teams))out.equip.teams="dasher";if(!out.owned.sleighs.includes(out.equip.sleighs))out.equip.sleighs="classic";return out}

export const profile = normProfile(DEF);
let storage = null;
const listeners = new Set();
export const onProfileChange = (fn) => listeners.add(fn);

export async function loadProfile(platform){
 storage = platform.storage;
 const saved = await storage.get(KEY);
 Object.assign(profile, normProfile(saved));
 listeners.forEach(fn=>fn(profile));
}
export function saveProfile(){
 if(storage) storage.set(KEY, JSON.parse(JSON.stringify(profile)));
 listeners.forEach(fn=>fn(profile));
}
// The loadout the sim needs: equipped team/sleigh and their levels.
export function myLoadout(){const eq=profile.equip;return{team:eq.teams,sleigh:eq.sleighs,tl:profile.levels[eq.teams]||1,sl:profile.levels[eq.sleighs]||1}}
