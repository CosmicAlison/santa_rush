// Characters and Workshop catalogue (reindeer teams + sleighs) and the perk maths.
export const CHARS=[{name:"Santa Claus",team:"Reindeer"},{name:"Grandma Claus",team:"Corgis"},{name:"Beach Santa",team:"Snorkel dolphin"},{name:"Tiny Santa",team:"Huge moose"}];

export const TEAMS=[
 {id:"dasher",name:"Dasher's Starters",icon:"🦌",color:"#c98a4a",price:0,perk:"Balanced: no perks, no drawbacks"},
 {id:"comet",name:"Comet's Crew",icon:"☄️",color:"#ff8c3a",price:180,perk:"Top speed +6 / 10 / 14%",cost:"Climbs 15% slower"},
 {id:"blitzen",name:"Blitzen Brothers",icon:"⚡",color:"#ffcf4a",price:160,perk:"Slipstream boost behind another sleigh +50 / 90 / 140%",cost:"Half the boost from flying high"},
 {id:"rudolph",name:"Rudolph & Co.",icon:"🔴",color:"#ff4d5e",price:200,perk:"Wider pickup range: grabs presents and ? boxes from 20 / 35 / 50 px away",cost:"Top speed −3%"},
 {id:"yak",name:"Sherpa Yaks",icon:"🐃",color:"#8a6a5a",price:220,perk:"A heavy sack slows you 50 / 65 / 80% less",cost:"Top speed −3%"}];
export const SLEIGHS=[
 {id:"classic",name:"Old Faithful",price:0,perk:"Balanced: no perks, no drawbacks"},
 {id:"rocket",name:"Rocket Sled",price:200,perk:"Bell meter fills 25 / 40 / 55% faster",cost:"Slides more when steering"},
 {id:"cargo",name:"Cargo Sleigh",price:180,perk:"Holds 10 / 11 / 12 presents (normally 8), and the weight slows you 25 / 35 / 45% less",cost:"Sinks faster"},
 {id:"ginger",name:"Gingerbread Glider",price:160,perk:"Chimney drops land from further away (target 40 / 70 / 100% wider)",cost:"Crashes stun you longer"},
 {id:"armour",name:"Armoured Sleigh",price:240,perk:"Blocks your first crash or hit. Lv2: crashes stun you less. Lv3: the shield grows back once",cost:"Builds speed more slowly"}];
export const UPG=[0,200,350];

// Coin rewards (kept here so balancing lives in one place).
export const COINS={place:[100,60,35,20],perDelivery:3,perAward:15};

export function perksFor(lo){const p={spd:1,climb:1,draft:.6,jet:.6,magnet:0,weight:1,meterMul:1,drift:.88,cap:8,sinkAdd:0,grace:1,stunAdd:0,accel:1,shieldStart:false,regrow:0,crashCut:0};const tl=lo.tl||1,sl=lo.sl||1;
 switch(lo.team){case"comet":p.spd+=[.06,.10,.14][tl-1];p.climb=.85;break;case"blitzen":p.draft=.6*(1+[.5,.9,1.4][tl-1]);p.jet=.3;break;case"rudolph":p.magnet=[20,35,50][tl-1];p.spd-=.03;break;case"yak":p.weight=1-[.5,.65,.8][tl-1];p.spd-=.03;break}
 switch(lo.sleigh){case"rocket":p.meterMul=1+[.25,.4,.55][sl-1];p.drift=.93;break;case"cargo":p.cap=[10,11,12][sl-1];p.weight*=1-[.25,.35,.45][sl-1];p.sinkAdd=.012;break;case"ginger":p.grace=1+[.4,.7,1][sl-1];p.stunAdd=14;break;case"armour":p.shieldStart=true;p.accel=.72;if(sl>=2)p.crashCut=8;if(sl>=3)p.regrow=1;break}
 return p}

// Random loadout for auto-filled seats, matched to a gear level (1-3) with a chance of perk gear.
export function botLoadout(gear,perkChance){
 const pick=(list,base)=>Math.random()<perkChance?list[1+Math.floor(Math.random()*(list.length-1))].id:base;
 return{team:pick(TEAMS,"dasher"),sleigh:pick(SLEIGHS,"classic"),tl:gear,sl:gear}}

// Made-up player names for auto-filled seats, unique within a race and never clashing with real players.
const FIRST=["Liam","Mia","Noah","Ava","Ethan","Zoe","Lucas","Ella","Owen","Nina","Jake","Sara","Leo","Maya","Finn","Ruby","Max","Tess","Cole","Ivy","Alex","Jess","Ryan","Kira","Dan","Lola","Theo","Hana","Eli","Chloe","Sam","Priya","Luis","Anna","Omar","Jade","Mateo","Yuki","Ines","Kofi","Sven","Aiko","Dmitri","Fatima","Rafa","Lena","Tomas","Noor","Bruno","Elif","Arjun","Mei","Paolo","Zainab","Hugo","Sofia"];
const NICK=["shadowfox","pixelpunk","nightowl","burritoking","toastmaster","mr_wobbles","captainsalt","drift_king","lazyotter","bluemoon","ghostpepper","turbo_taco","quietstorm","pancake","noodlebowl","skyfall","velvetcrow","bigmike","chillbill","rocketraccoon","sleepyfox","thundercat","zerocool","mintchip","coffeeaddict","paperplane","wildcard","nova","echo_7","ironbeard","cosmicduck","tinyhands","greenlight","dustybunny","starlord99","oddball","kingkong","rainyday","lunarwolf","jellybean"];
const rnd=a=>a[Math.floor(Math.random()*a.length)],LET="ABCDEFGHJKLMNPRSTW",num=()=>Math.floor(Math.random()*99),yr=()=>1996+Math.floor(Math.random()*15);
const cap=w=>w[0].toUpperCase()+w.slice(1);
// plausible player handles in lots of different shapes (nothing themed, so they don't read as computer players)
const STYLES=[
 ()=>rnd(FIRST)+num(),()=>rnd(FIRST)+"_"+LET[Math.floor(Math.random()*LET.length)],()=>"x"+rnd(FIRST)+"x",
 ()=>rnd(FIRST).toLowerCase()+yr(),()=>rnd(FIRST).toLowerCase()+"."+LET[Math.floor(Math.random()*LET.length)].toLowerCase()+num(),
 ()=>rnd(FIRST)+"Plays",()=>rnd(NICK),()=>rnd(NICK)+num(),()=>cap(rnd(NICK)),()=>rnd(NICK)+"_"+rnd(["x","xo","gg","tv","yt","fr","jr"]),
 ()=>rnd(["its","im","real","the","not"])+rnd(FIRST),()=>rnd(FIRST).toUpperCase()+yr(),()=>rnd(FIRST)+rnd(FIRST).slice(0,3)+num(),
 ()=>rnd(NICK).replace(/[aeiou]/,c=>({a:"4",e:"3",i:"1",o:"0",u:"u"}[c])),()=>rnd(FIRST).toLowerCase()+"_"+rnd(NICK).slice(0,5)];
export function fakeNames(n,taken=[]){const used=new Set(taken.map(s=>s.toLowerCase())),out=[];
 while(out.length<n){const nm=rnd(STYLES)().slice(0,14);
  if(!used.has(nm.toLowerCase())){used.add(nm.toLowerCase());out.push(nm)}}return out}
