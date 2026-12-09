// Race simulation + rendering. Works offline (all racers local) and online:
//  - every client simulates its own sleigh ("local" racers) and streams its state to the room,
//  - the room host also simulates the bots,
//  - other racers are "remote": drawn from the stream with smoothing,
//  - hits are decided by the victim's own client, so nobody gets hit by a lag ghost.
// The game never touches the network directly: it gets a `net.send(data)` and receives netIn(from, data).
import { THEMES } from "../core/themes.js";
import { mix, shade, rng, clamp, overlap } from "../core/util.js";
import { painter } from "../core/painter.js";
import { CHARS, perksFor, COINS } from "../core/catalog.js";
import { tone, SFX, ensureAudio, toggleMute } from "../core/audio.js";
import { profile, saveProfile } from "../core/profile.js";
import { settings } from "../core/settings.js";
import { themed, randomBiome } from "../core/biomes.js";

export const W=480,H=270,TRACK=13500;
let trackLen=TRACK,tutorial=false;
const BOT_CHASE=40,BOT_MISS=.3; // bots chase ~40% of presents and miss ~30% of those they touch: their haul lands around 10 to 12, below a decent human
const STATE_EVERY=4; // send racer states every 4 frames (15 Hz)

let cv,ctx,hooks={};
let theme,g,bgCanvas,world,racers=[],player,state="menu",frame=0,camX=0,shake=0,flash=null,hitstop=0,confetti=[];
// Impact feedback for the local player: brief freeze, coloured screen flash, shake (all softened by "reduce motion").
function feel(kind){const rm=settings.reduceMotion;
 const F={hit:{c:"#ff3b3b",a:.35,stop:5,sh:4},crash:{c:"#ffffff",a:.45,stop:7,sh:5},bell:{c:"#ffcf4a",a:.3,stop:0,sh:3},deliver:{c:"#3be07a",a:.18,stop:0,sh:0}}[kind];
 flash={c:F.c,a:rm?F.a*.4:F.a,t:0,d:14};if(!rm){hitstop=Math.max(hitstop,F.stop);shake=Math.max(shake,F.sh)}}
function burstConfetti(){if(settings.reduceMotion)return;const cols=["#ff4d5e","#ffcf4a","#3be07a","#4dc3ff","#c07bff","#ffffff"];for(let i=0;i<140;i++)confetti.push({x:W/2+(Math.random()-.5)*60,y:H*.42,vx:(Math.random()-.5)*7,vy:-2-Math.random()*5,c:cols[i%cols.length],r:Math.random()*6,life:120+Math.random()*60})}
let match=null; // {online, myPeer, hostPeer, net}
const keys={},pressed={};
export const getState=()=>state;
// small read-only view for on-screen hints
export const hintInfo=()=>match&&player&&state==="race"?{item:player.item,ahead:racers.some(r=>r!==player&&!r.finished&&r.x>player.x+20&&r.x<player.x+300&&Math.abs(r.y-player.y)<100)}:null;
export const isOnline=()=>!!match?.online;

export function initGame(canvas,h){cv=canvas;ctx=cv.getContext("2d");hooks=h||{};
 addEventListener("keydown",e=>{const k=e.key.toLowerCase();if(!keys[k])pressed[k]=true;keys[k]=true;
  if(state!=="menu"&&[" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k))e.preventDefault();
  if(k==="m"&&!/INPUT|TEXTAREA/.test(document.activeElement?.tagName))toggleMute()});
 addEventListener("keyup",e=>{keys[e.key.toLowerCase()]=false});
 addEventListener("blur",()=>{for(const k in keys)keys[k]=false});
 menuScene();requestAnimationFrame(loop)}
const down=(...ks)=>ks.some(k=>keys[k]);const hit=(...ks)=>ks.some(k=>pressed[k]);

function setTheme(id,biome="town"){theme=themed(THEMES[id],biome);g=painter(ctx,theme,W,H);bgCanvas=document.createElement("canvas");bgCanvas.width=W;bgCanvas.height=H;painter(bgCanvas.getContext("2d"),theme,W,H).sky()}

function buildWorld(seed){
 const r=rng(seed),base=g.base,houses=[],presents=[],boxes=[],geese=[],kites=[];
 const bio=theme.biome;let x=700;while(x<trackLen-150){
  const roll=r(),obs=(bio==="forest"&&roll<.35)?"pine":(bio==="lake"&&roll<.3)?"spire":(bio==="town"&&roll<.1&&!tutorial)?"tower":null;
  if(obs){const h=Math.round(obs==="pine"?58+r()*22:obs==="tower"?74+r()*18:50+r()*24),w=obs==="pine"?Math.round(h*.62):obs==="tower"?Math.round(22+r()*6):Math.round(14+r()*8);houses.push({x,w,h,chim:null,wish:false,done:new Set(),kind:obs,top:base-h,seed:Math.floor(r()*1e6)});x+=w+Math.round(90+r()*170);continue}
  const tall=bio==="town"&&r()<.05,small=bio==="lake";const w=Math.round(small?60+r()*40:70+r()*60),h=Math.round(tall?56+r()*10:small?20+r()*16:24+r()*24);
  const chim=r()<.78?Math.round(8+r()*(w-g.CW-16)):null;houses.push({x,w,h,chim,wish:chim!=null,done:new Set(),door:r()<.5,top:base-h,seed:Math.floor(r()*1e6)});x+=w+Math.round(70+r()*170)}
 const roofAt=x=>{let y=base;for(const h of houses){if(x>=h.x-4&&x<=h.x+h.w+4)y=Math.min(y,h.top-g.ST);if(h.chim!=null&&x>=h.x+h.chim-3&&x<=h.x+h.chim+g.CW+3)y=Math.min(y,h.top-g.CH-3)}return y};
 for(let px=500;px<trackLen-300;px+=260+r()*220){const roof=roofAt(px);const low=r()<.62;const y=clamp(low?roof-36-r()*28:70+r()*70,40,roof-30);presents.push({x:px,y,id:presents.length,taken:new Set()})}
 for(let bx=1200;bx<trackLen-600;bx+=1300+r()*400){[60,125,190].forEach(yy=>{const y=Math.min(yy,roofAt(bx+8)-28);boxes.push({x:bx,y,taken:{}})})}
 for(let gx=3500;gx<trackLen-1500;gx+=3500+r()*2000)geese.push({x:gx,y:50+r()*90,seen:new Set()});
 for(let kx=5500;kx<trackLen-1500;kx+=5000+r()*2500){const y=clamp(roofAt(kx)-70-r()*40,60,205);kites.push({x:kx,y,col:["#ff5e6a","#4dc3ff","#ffcf4a","#7dff6a"][Math.floor(r()*4)],seen:new Set()})}
 return{houses,presents,boxes,geese,kites,roofAt,traps:[],proj:[],drops:[],fx:[]};
}

// entry = { char, col, lo, name, human, peer }
function makeRacer(i,e){const lo=e.lo||{team:"dasher",sleigh:"classic",tl:1,sl:1};const p=perksFor(lo);
 return{i,char:e.char,lo,p,name:e.name||CHARS[e.char].name,human:!!e.human,peer:e.peer||null,col:e.paint||theme.players[e.col??e.char],trail:e.trail||null,lv:e.lv||1,isPlayer:false,local:true,
  x:120-(i%2)*8,y:50+i*55,vx:0,vy:0,presents:2,item:null,meter:0,stun:0,inv:0,shield:p.shieldStart,boost:0,slow:0,volley:0,dropCd:0,finished:false,place:0,finishFrame:0,delivered:0,hitsLanded:0,maxSack:2,
  bot:{targetY:50+i*55,think:0,pref:"mid",prefT:0,skill:.76+Math.random()*.08,itemT:0,coast:0}}}

// cfg = { seed, theme, lineup:[entry...], order:[slot per racer], online, myPeer, hostPeer, net }
// trailer mode (tools/trailer.js): the player sleigh drives itself, no countdown, coal from every box
let trailer=false;
// away mode: the page was hidden mid-race. The race keeps running without us (our sleigh on autopilot).
let away=false,awayAt=0,awayLast=0,awayTimer=0;
function awayStep(){const now=performance.now();let n=Math.min(Math.round((now-awayLast)*60/1000),7200);awayLast=now;
 while(n-->0&&match&&(state==="race"||state==="post"||state==="countdown"))update()}
export function awayStart(){if(away||!match||tutorial||trailer||state==="menu"||state==="results")return;away=true;player.bot.skill=.6;awayAt=awayLast=performance.now();awayTimer=setInterval(awayStep,1000)}
// returns how long we were away (ms), 0 if we weren't
export function awayEnd(){if(!away)return 0;awayStep();away=false;clearInterval(awayTimer);last=performance.now();acc=0;return performance.now()-awayAt}
export function startMatch(cfg){trailer=!!cfg.trailer;
 ensureAudio();
 // testing overrides in the URL hash, e.g. #night or #forest or #night-lake
 const hp=(location.hash||"").slice(1).split("-"),fT=hp.find(x=>THEMES[x]),fB=hp.find(x=>["town","forest","lake"].includes(x));
 setTheme(fT||cfg.theme,cfg.tutorial?"town":fB||cfg.biome||"town");
 tutorial=!!cfg.tutorial;trackLen=tutorial?60000:TRACK;
 world=buildWorld(cfg.seed);
 match={online:!!cfg.online,myPeer:cfg.myPeer,hostPeer:cfg.hostPeer,net:cfg.net||null};
 racers=cfg.lineup.map((e,i)=>makeRacer(i,e));
 for(const r of racers){r.isPlayer=r.human&&r.peer===match.myPeer;r.local=r.human?r.isPlayer:match.myPeer===match.hostPeer;if(!r.local)r.net={x:r.x,y:r.y,vx:0,vy:0}}
 player=racers.find(r=>r.isPlayer)||racers[0];
 const order=cfg.order||racers.map((_,j)=>j);racers.forEach((r,j)=>{r.y=50+order[j]*55;r.bot.targetY=r.y;if(r.net)r.net.y=r.y});
 state="countdown";frame=0;camX=settings.reduceMotion?0:900;
 if(tutorial){state="race";frame=220;player.presents=0;player.maxSack=0;tutStop=null;tutHouse=null;tutGift=null}
 if(trailer){state="race";frame=220;player.bot.skill=1;player.presents=4}
 hooks.onBanner?.(theme.biomeName+" · "+theme.name);
}
// A player left mid-race: their sleigh keeps racing, run by the (possibly new) host.
export function peerLeft(peer,hostPeer){if(!match)return;match.hostPeer=hostPeer;
 for(const r of racers){if(r.human&&r.peer===peer){r.human=false;r.peer=null}
  if(!r.human){const nowLocal=match.myPeer===hostPeer;if(nowLocal&&!r.local){delete r.net}else if(!nowLocal&&r.local)r.net={x:r.x,y:r.y,vx:r.vx,vy:r.vy};r.local=nowLocal}}}
export function leaveMatch(){paused=false;match=null;menuScene()}

// ---- networking ----
const send=(data)=>{if(match?.online&&match.net)match.net.send(data)};
const ev=(e)=>send({k:"e",e});
function sendStates(){const s=[];for(const r of racers)if(r.local){
  const flags=(r.shield?1:0)|(r.stun>0?2:0)|(r.boost>0?4:0)|(r.slow>0?8:0)|(r.inv>0?16:0)|(r.draft?32:0)|(r.finished?64:0);
  s.push([r.i,Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.vx*100)/100,Math.round(r.vy*100)/100,r.presents,flags,r.delivered,r.hitsLanded,r.finishFrame,r.maxSack])}
 if(s.length)send({k:"s",s})}
export function netIn(from,d){if(!match||!racers.length)return;
 if(d.k==="s"){for(const a of d.s){const r=racers[a[0]];if(!r||r.local)continue;const[,x,y,vx,vy,pr,f,del,hits,ff,ms]=a;
   if(!r.net)r.net={};Object.assign(r.net,{x,y,vx,vy});if(Math.abs(r.x-x)>300){r.x=x;r.y=y}
   r.vx=vx;r.vy=vy;r.presents=pr;r.shield=!!(f&1);r.stun=f&2?1:0;r.boost=f&4?1:0;r.slow=f&8?1:0;r.inv=f&16?1:0;r.draft=!!(f&32);
   if(!r.locked){r.delivered=del;r.hitsLanded=hits;r.maxSack=ms;if(f&64&&!r.finished){r.finished=true;r.finishFrame=ff}}}}
 else if(d.k==="e")applyEvent(d.e)}
function applyEvent(e){const R=i=>racers[i];
 switch(e.t){
  case"drop":world.drops.push({x:e.x,y:e.y,vx:e.vx,vy:0,owner:R(e.i),col:theme.players[(e.i+3)%6],ghost:true});break;
  case"proj":world.proj.push({type:e.type,x:e.x,y:e.y,vx:e.vx,vy:e.vy,owner:R(e.i),target:e.tg!=null?R(e.tg):null,life:e.type==="coal"?170:80});break;
  case"trap":world.traps.push({id:e.id,x:e.x,y:e.y,owner:R(e.i),age:0});break;
  case"trapDead":{const t=world.traps.find(t=>t.id===e.id);if(t){t.dead=true;addFx("poof",t.x+7,t.y+4)}break}
  case"steal":{const tg=R(e.tg),th=R(e.i);addFx("hearts",th.x+38,th.y);addFx("hearts",tg.x+38,tg.y);if(!tg.local)break;
   if(tg.isPlayer)[880,1100,1320].forEach((f,i)=>tone(f,.1,"triangle",.06,0,i*.06));
   if(tg.shield)tg.shield=false;else{const n=Math.min(e.n,tg.presents);tg.presents-=n;if(n)addFx("lose",tg.x+10,tg.y+10)}break}
  case"krampus":{const tg=R(e.tg);world.krampus={x:e.x,y:tg.y,target:tg,owner:R(e.i),life:720};if(tg.isPlayer)tone(110,.6,"sawtooth",.08,-40);break}
  case"krampusEnd":if(world.krampus){addFx("poof",world.krampus.x+25,world.krampus.y+15);world.krampus=null}break;
  case"fin":{const r=R(e.i);if(!r||r.local)break;r.finished=true;r.finishFrame=e.ff;r.delivered=e.del;r.hitsLanded=e.hits;r.maxSack=e.ms;r.locked=true;break}
  case"final":world.final=e.pl;break; // host-decided finishing order, so everyone sees the same results
  case"credit":{const r=R(e.i);if(r?.local)landed(r,R(e.v));break}
 }}

// ---- helpers ----
const hb=r=>({x:r.x+8,y:r.y+5,w:62,h:26}); // forgiving hitbox: grazing a rooftop while grabbing a present is fine
function obstaclesNear(x0,x1){const out=[];for(const h of world.houses){if(h.x>x1)break;if(h.x+h.w<x0)continue;
  if(h.kind==="pine"){out.push({x:h.x+h.w*.3,y:h.top+h.h*.15,w:h.w*.4,h:h.h*.85,house:h});continue}
  if(h.kind==="tower"){const rh=Math.round(h.w*.9);out.push({x:h.x+h.w*.3,y:h.top+2,w:h.w*.4,h:rh,house:h},{x:h.x,y:h.top+rh,w:h.w,h:h.h-rh,house:h});continue}
  if(h.kind==="spire"){out.push({x:h.x+1,y:h.top+4,w:h.w-2,h:h.h-4,house:h});continue}
  out.push({x:h.x-3,y:h.top-g.ST,w:h.w+6,h:h.h+g.ST,house:h});if(h.chim!=null)out.push({x:h.x+h.chim-2,y:h.top-g.CH-3,w:g.CW+4,h:g.CH+3,house:h,chim:true})}return out}
function rankOf(r){return racers.slice().sort((a,b)=>a.finished&&b.finished?a.finishFrame-b.finishFrame||a.i-b.i:a.finished?-1:b.finished?1:b.x-a.x).indexOf(r)}
function predictDrop(r){let x=r.x+8,y=r.y+18,vx=r.vx*.5,vy=0;
 for(let i=0;i<90;i++){vy+=.3;x+=vx;y+=vy;for(const h of world.houses){if(h.x>x+20)break;if(h.chim!=null){const cx=h.x+h.chim,ct=h.top-g.CH-3;if(x+4>=cx-24*r.p.grace&&x+4<=cx+g.CW+24*r.p.grace&&y+9>=ct-30&&y+9<=ct+20)return{x,y:ct-9,chim:h.wish&&!h.done.has(r.i)?h:null}}
   if(x+4>=h.x-3&&x+4<=h.x+h.w+3&&y+9>=h.top-g.ST)return{x,y:h.top-g.ST-9,chim:null}}if(y+9>=g.base)return{x,y:g.base-9,chim:null}}return{x,y,chim:null}}
function addFx(type,x,y,extra={}){world.fx.push({type,x,y,t:0,...extra})}
// Bell meter: fills from deliveries, near-misses and rooftop skims; full = big jingle boost on Shift.
function gainMeter(r,amt,x,y){const was=r.meter;r.meter=Math.min(1,r.meter+amt*r.p.meterMul);
 if(r.isPlayer){if(amt>=.1)addFx("bell",x,y);if(was<1&&r.meter>=1){SFX.ready();addFx("ready",r.x+38,r.y-12)}}}
let trapSeq=0;

function giveItem(r){if(trailer&&r.isPlayer){r.item="coal";return}if(tutorial){r.item=r.isPlayer?"coal":null;return}const rank=rankOf(r),n=racers.length,tier=rank===0?0:rank===n-1?3:Math.min(2,rank+1);const T=[["cookie","fruitcake","snowball","snowball"],["snowball","fruitcake","coal","mistletoe"],["coal","mistletoe","turbo","coal"],["turbo","coal","krampus","turbo"]];const l=T[tier];r.item=l[Math.floor(Math.random()*l.length)]}
function useItem(r){const it=r.item;if(!it)return;r.item=null;r.itemsUsed=(r.itemsUsed||0)+1;if(r.isPlayer)SFX.throw();
 if(it==="coal"){const tgt=racers.filter(o=>o!==r&&!o.finished&&o.x>r.x&&o.x-r.x<700).sort((a,b)=>a.x-b.x)[0];const p={type:"coal",x:r.x+60,y:r.y+10,vx:r.vx+4,vy:-2,owner:r,target:tgt,life:170};world.proj.push(p);ev({t:"proj",type:"coal",i:r.i,x:p.x,y:p.y,vx:p.vx,vy:p.vy,tg:tgt?.i})}
 else if(it==="snowball"){r.volley=3}
 else if(it==="turbo"){r.boost=Math.max(r.boost,110);if(r.isPlayer)SFX.boost()}
 else if(it==="cookie"){r.shield=true}
 else if(it==="fruitcake"){const t={id:r.i+":"+(trapSeq++),x:r.x-20,y:r.y+20,owner:r,age:0};world.traps.push(t);ev({t:"trap",id:t.id,i:r.i,x:t.x,y:t.y})}
 else if(it==="mistletoe"){const tg=racers.filter(o=>o!==r&&!o.finished&&Math.abs(o.x-r.x)<380).sort((a,b)=>(b.presents-a.presents)||(Math.abs(a.x-r.x)-Math.abs(b.x-r.x)))[0];
  if(tg){addFx("hearts",r.x+38,r.y);addFx("hearts",tg.x+38,tg.y);if(r.isPlayer||tg.isPlayer)[880,1100,1320].forEach((f,i)=>tone(f,.1,"triangle",.06,0,i*.06));
   const n=tg.shield?0:Math.min(2,tg.presents,r.p.cap-r.presents);
   if(tg.local){if(tg.shield)tg.shield=false;else{tg.presents-=n;if(n)addFx("lose",tg.x+10,tg.y+10)}}else ev({t:"steal",i:r.i,tg:tg.i,n});
   if(n){r.presents+=n;r.maxSack=Math.max(r.maxSack,r.presents);addFx("plus",r.x+10,r.y-6);r.hitsLanded++}}}
 else if(it==="krampus"){const tg=racers.filter(o=>o!==r&&!o.finished).sort((a,b)=>b.x-a.x)[0];if(tg){const x=Math.min(tg.x-420,camX-60);world.krampus={x,y:tg.y,target:tg,owner:r,life:720};ev({t:"krampus",i:r.i,tg:tg.i,x});if(tg.isPlayer||r.isPlayer)tone(110,.6,"sawtooth",.08,-40)}}}
// Only called for local racers: the victim's own client decides hits.
// the thrower sees and hears that it landed
function landed(by,victim){by.hitsLanded++;if(by.isPlayer){addFx("hitpop",(victim||by).x+30,(victim||by).y-4);tone(880,.08,"square",.06);tone(1320,.12,"square",.05,0,.07)}}
function hurt(r,kind,by){if(r.finished||!r.local)return;if(r.shield){r.shield=false;addFx("poof",r.x+38,r.y+15);if(r.isPlayer)tone(500,.15,"triangle",.06,-200);return}
 // Hits should cost real ground: an instant speed cut, then a stun or slow you can feel.
 if(kind==="coal"){r.stun=90;r.inv=100;r.vx*=.35;r.vy=-2.5;const n=Math.min(2,r.presents);r.presents-=n;if(n)addFx("lose",r.x+10,r.y+10)}
 else if(kind==="snow"){r.slow=Math.max(r.slow,100);r.vx*=.6;r.vy+=2.4}
 else if(kind==="cake"){r.slow=Math.max(r.slow,150);r.vx*=.7}
 if(by&&by!==r){if(by.local)landed(by,r);else ev({t:"credit",i:by.i,v:r.i})}if(r.isPlayer){SFX.hitme();feel("hit")}}

function botInput(r){const b=r.bot,inp={};
 if(--b.prefT<=0){b.prefT=180+Math.random()*240;const roll=Math.random();b.pref=r.presents<3?(roll<.6?"low":"mid"):(roll<.45?"high":roll<.8?"mid":"low")}
 let ty=b.pref==="high"?44:b.pref==="mid"?105:175;
 // Bots look less far ahead than a perfect driver, so they clip the odd roof or chimney.
 const look=Math.round(150+(b.skill-.8)*800),ahead=obstaclesNear(r.x,r.x+look);for(const o of ahead)if(o.x<r.x+look&&o.x+o.w>r.x)ty=Math.min(ty,o.y-44);
 if(b.pref!=="high")for(const p of world.presents){if(p.x<r.x+40||p.x>r.x+240||p.taken.has(r.i))continue;if((p.id*7+r.i*13)%100>=BOT_CHASE)continue;if(Math.abs(p.y-(r.y+15))<70){const want=p.y-14;let ok=true;for(const o of ahead)if(o.x<p.x+20&&o.x+o.w>r.x&&want+40>o.y)ok=false;if(ok)ty=want;break}}
 for(const gs of world.geese){const gx=gs.x;if(gx>r.x+30&&gx<r.x+280){for(let j=0;j<3;j++){const gy=gs.y+j*8;if(Math.abs(gy-(r.y+16))<34)ty=gy>r.y+16?Math.min(ty,gy-50):Math.max(ty,gy+24)}}}
 for(const kt of world.kites){if(kt.x>r.x+30&&kt.x<r.x+260&&Math.abs(kt.y+9-(r.y+16))<36)ty=kt.y+9>r.y+16?Math.min(ty,kt.y-46):Math.max(ty,kt.y+30)}
 b.targetY=clamp(ty,30,g.base-38);
 if(r.y>b.targetY+4)inp.up=true;else if(r.y<b.targetY-4)inp.down=true;
 // Not flat-out all race: bots ease off in short spells, and more when they lead the humans
 // by a lot (gentle rubber band so a decent run can still catch them).
 const humans=racers.filter(o=>o.human&&!o.finished&&!(o.isPlayer&&away)),lead=humans.length?r.x-Math.max(...humans.map(o=>o.x)):0;
 if(b.coast>0)b.coast--;else if(Math.random()<(lead>350?.02:.006))b.coast=40+Math.random()*80;
 inp.acc=lead<-500||b.coast<=0;
 if(r.presents>0&&r.dropCd<=0){const pd=predictDrop(r);if(pd.chim&&Math.random()<.05)inp.drop=true}
 if(r.item){b.itemT++;const ahead2=racers.filter(o=>o!==r&&!o.finished&&o.x>r.x&&o.x-r.x<450);
  if(r.item==="coal"&&ahead2.length)inp.item=true;
  else if(r.item==="krampus")inp.item=b.itemT>20;
  else if(r.item==="mistletoe"&&racers.some(o=>o!==r&&!o.finished&&Math.abs(o.x-r.x)<380&&o.presents>0))inp.item=true;
  else if(r.item==="snowball"&&ahead2.some(o=>o.x-r.x<260&&Math.abs(o.y-r.y)<26))inp.item=true;
  else if(r.item==="fruitcake"&&racers.some(o=>o!==r&&o.x<r.x&&r.x-o.x<180))inp.item=true;
  else if(r.item==="turbo"||r.item==="cookie")inp.item=b.itemT>30;
  if(b.itemT>400)inp.item=true;if(inp.item)b.itemT=0}
 if(r.meter>=1&&lead<250)inp.jingle=true;
 return inp}

// Remote racers: glide toward the latest network position (with a little extrapolation).
function stepRemote(r){const n=r.net;if(!n)return;n.x+=n.vx;n.y+=n.vy*.5;r.x+=(n.x-r.x)*.2;r.y+=(n.y-r.y)*.2}

function stepRacer(r){
 if(!r.local)return stepRemote(r);
 if(r.finished){r.vx+=(2-r.vx)*.05;r.x+=r.vx;r.vy*=.9;r.y+=r.vy;return}
 const auto=!(r.isPlayer&&!trailer&&!away); // bot, or the player's sleigh on autopilot while the tab is away
 const inp=!auto?{up:down("arrowup","w"),down:down("arrowdown","s"),acc:down("arrowright","d"),brake:down("arrowleft","a"),drop:hit(" "),item:hit("e","z"),jingle:hit("shift","x")}:botInput(r);
 if(tutorial&&r.isPlayer){if(tutStop&&r.x<tutStop.x-1)inp.drop=false;const al=hooks.tutAllow?.()||[];for(const k of["up","down","acc","brake","drop","item","jingle"])if(!al.includes(k))inp[k]=false}
 const isBot=!r.human||auto,sk=r.bot.skill*(r.human?.62:1); // an away human flies slower than a bot: leaving the tab open must never win
 let target=isBot?2.3*sk:2.3;
 if(inp.acc)target=isBot?3.0*sk:3.7;if(inp.brake)target=1.3;
 if(tutorial&&r.isPlayer){target=inp.acc?3.0:0;if(!inp.acc&&r.boost<=0)r.vx*=.5;if(r.vx<.05&&!inp.acc&&r.boost<=0)r.vx=0} // (no braking while the jingle boost is running) // tutorial: the sleigh only moves while forward is held
 // keep bots near the humans: bots far ahead ease off, bots far behind catch up
 if(isBot){const hs=racers.filter(o=>o.human&&!o.finished&&!(o.isPlayer&&away));if(hs.length){const ref=hs.reduce((s,o)=>s+o.x,0)/hs.length,gap=ref-r.x;if(gap>300)target+=Math.min(.8,(gap-300)/500);else if(gap<-300)target-=Math.min(.9,(-gap-300)/450)}}
 // comeback tailwind for humans trailing the leader
 if(!isBot){const lead=Math.max(...racers.map(o=>o.x));r.tail=lead-r.x>400;if(r.tail)target+=Math.min(.45,(lead-r.x-400)/900)}
 const pk=r.p;
 if(pk.regrow>0&&!r.shield){r.regrowT=(r.regrowT||0)+1;if(r.regrowT>600){r.shield=true;pk.regrow--;r.regrowT=0}}
 target-=r.presents*.07*pk.weight;target*=pk.spd;
 r.jet=r.y<72;if(r.jet)target+=pk.jet;
 r.draft=racers.some(o=>o!==r&&o.x-r.x>30&&o.x-r.x<230&&Math.abs(o.y-r.y)<28);if(r.draft)target+=pk.draft;
 if(r.boost>0){target=Math.max(target,r.bell>0?5.2:4.4);r.boost--}if(r.bell>0)r.bell--;
 if(r.slow>0){target*=.55;r.slow--}
 if(r.stun>0){target=1.2;r.stun--}
 r.vx+=(target-r.vx)*(r.boost>0?.08:(inp.acc&&!isBot?.07:.045)*pk.accel);
 const w=r.presents;
 if(r.stun<=0){if(inp.up)r.vy-=Math.max(.12,.34-w*.026*pk.weight)*pk.climb;if(inp.down)r.vy+=.3}
 r.vy+=.02+pk.sinkAdd+w*.012*pk.weight;r.vy*=pk.drift;r.vy=clamp(r.vy,-2.6,2.6);
 if(tutorial&&r.isPlayer&&tutStop&&r.presents>0&&r.x>=tutStop.x){r.x=tutStop.x;r.vx=0;r.y=Math.min(r.y,tutStop.y)} // parked over the chimney until the present is dropped
 if(tutorial&&r.isPlayer){r.inv=Math.max(r.inv,2);if(!inp.up&&!inp.down)r.vy*=.5} // tutorial: no crashes, no drifting
 r.x+=r.vx;r.y+=r.vy;
 if(tutorial&&!r.isPlayer&&player){r.x=player.x+170;r.vx=player.vx} // tutorial rival hangs just ahead so every attack has a visible target
 if(r.y<28){r.y=28;r.vy=0}if(r.y>g.base-36){r.y=g.base-36;r.vy=0}
 if(r.inv>0)r.inv--;if(r.dropCd>0)r.dropCd--;
 const box=hb(r);const obs=obstaclesNear(r.x-10,r.x+90);
 for(const o of obs){if(overlap(box,o)){if(r.inv>0){r.y-=2.5;continue}
   if(r.shield){r.shield=false;r.inv=40;r.vy=-3;addFx("poof",r.x+38,r.y+20);continue}
   r.stun=Math.max(5,12+pk.stunAdd-pk.crashCut);r.inv=60;r.vy=-3.2;r.vx*=.85;addFx("poof",r.x+40,r.y+28);if(r.isPlayer){SFX.crash();feel("crash")}break}
  else if(box.x<o.x+o.w&&box.x+box.w>o.x&&o.y-(box.y+box.h)>=0&&o.y-(box.y+box.h)<16){gainMeter(r,.014);if(r.isPlayer&&frame%2===0)addFx("skim",r.x+8+Math.random()*60,r.y+33+Math.random()*3)}}
 for(const gs of world.geese){if(Math.abs(gs.x-r.x)>140)continue;for(let j=0;j<3;j++){const gb={x:gs.x+j*14-10,y:gs.y+j*8-4,w:18,h:10};if(overlap(box,gb)){if(r.inv<=0){hurt(r,"snow");r.inv=40;if(r.isPlayer)tone(700,.1,"square",.05,-400)}}
   else if(!gs.seen.has(r.i)&&Math.abs(gb.x-box.x-box.w/2)<40&&(Math.abs(gb.y-box.y)<20||Math.abs(gb.y-box.y-box.h)<16)){gs.seen.add(r.i);gainMeter(r,.25,r.x+38,r.y-8);if(r.isPlayer)SFX.bell()}}}
 for(const kt of world.kites){if(Math.abs(kt.x-r.x)>140)continue;const kb={x:kt.x-7,y:kt.y,w:14,h:17};if(overlap(box,kb)){if(r.inv<=0){hurt(r,"snow");r.inv=40}}else if(!kt.seen.has(r.i)&&Math.abs(kb.x-box.x-box.w/2)<45&&Math.abs(kb.y+8-box.y-17)<34){kt.seen.add(r.i);gainMeter(r,.25,r.x+38,r.y-8);if(r.isPlayer)SFX.bell()}}
 if(tutorial&&r.isPlayer&&r.stun<=0)r.inv=0; // tutorial invulnerability must not make the sprite blink
 const m=pk.magnet,mb={x:box.x-m,y:box.y-m,w:box.w+2*m,h:box.h+2*m};
 for(const p of world.presents){if(p.taken.has(r.i)||Math.abs(p.x-r.x)>160)continue;if(overlap(mb,{x:p.x-1,y:p.y-3,w:15,h:17})){p.taken.add(r.i);if(auto&&Math.random()<(r.human?.6:BOT_MISS))continue;r.pickups=(r.pickups||0)+1;if(r.presents<pk.cap)r.presents++;r.maxSack=Math.max(r.maxSack,r.presents);if(r.isPlayer){SFX.pickup();addFx("plus",p.x,p.y-10)}}}
 for(const b of world.boxes){if(Math.abs(b.x-r.x)>100)continue;const t=b.taken[r.i];if(t!=null&&frame-t<420)continue;if(overlap(mb,{x:b.x,y:b.y,w:16,h:16})){if(!r.item){b.taken[r.i]=frame;giveItem(r);if(r.isPlayer)SFX.item()}}}
 for(const tr of world.traps){if(tr.dead||(tr.owner===r&&tr.age<90))continue;if(overlap(box,{x:tr.x,y:tr.y,w:14,h:9})){tr.dead=true;hurt(r,"cake",tr.owner);addFx("poof",tr.x+7,tr.y+4);if(tr.id)ev({t:"trapDead",id:tr.id})}}
 if(inp.drop&&r.presents>0&&r.dropCd<=0){r.presents--;r.dropCd=14;const d={x:r.x+8,y:r.y+18,vx:r.vx*.5+(isBot?(Math.random()-.5)*1.1:0),vy:0,owner:r,col:theme.players[(r.i+3)%6]};world.drops.push(d);ev({t:"drop",i:r.i,x:d.x,y:d.y,vx:d.vx});if(r.isPlayer)tone(600,.08,"triangle",.05,-200)}
 if(inp.item)useItem(r);
 if(r.volley>0&&frame%7===0){r.volley--;const stg=racers.filter(o=>o!==r&&!o.finished&&o.x>r.x&&o.x-r.x<450).sort((a,b)=>Math.abs(a.y-r.y)-Math.abs(b.y-r.y))[0];const p={type:"snow",x:r.x+70,y:r.y+14,vx:r.vx+5.5,vy:0,owner:r,target:stg,life:80};world.proj.push(p);ev({t:"proj",type:"snow",i:r.i,x:p.x,y:p.y,vx:p.vx,vy:0,tg:stg?.i});if(r.isPlayer)tone(900,.05,"square",.04,-300)}
 if(inp.jingle&&r.meter>=1){r.meter=0;r.jingles=(r.jingles||0)+1;r.boost=Math.max(r.boost,150);r.bell=150;if(r.isPlayer){SFX.jingle();feel("bell")}}
 if(r.x+46>=trackLen){r.finished=true;r.finishFrame=frame;r.locked=true;if(match?.online)ev({t:"fin",i:r.i,del:r.delivered,hits:r.hitsLanded,ms:r.maxSack,ff:frame});if(r.isPlayer){SFX.finish();burstConfetti();hooks.onPlayerFinish?.()}}
}

function stepWorld(){
 for(const gs of world.geese)gs.x-=.6;
 for(const d of world.drops){if(d.dead)continue;d.vy+=.3;d.x+=d.vx;d.y+=d.vy;const o=d.owner;
  // grace zone: a present falling near an open chimney gets pulled toward its mouth
  for(const h of world.houses){if(h.x>d.x+60)break;if(h.chim==null||h.done.has(o.i))continue;const mid=h.x+h.chim+g.CW/2,ct=h.top-g.CH-3,dx=mid-(d.x+4);
   if(Math.abs(dx)<30*o.p.grace&&d.y+9>ct-55&&d.y+9<ct+6){d.x+=dx*.28;d.vx*=.8;d.magnet=true}}
  const gz=12*o.p.grace;
  for(const h of world.houses){if(h.x>d.x+40)break;if(h.x+h.w<d.x-40)continue;
   if(h.chim!=null){const cx=h.x+h.chim,ct=h.top-g.CH-3;if(d.x+4>=cx-gz&&d.x+4<=cx+g.CW+gz&&d.y+9>=ct&&d.y+9<=ct+20){d.dead=true;
     if(h.wish&&!h.done.has(o.i)){h.done.add(o.i);addFx("sparkle",cx+g.CW/2,ct);addFx("plus1",cx+g.CW/2-6,ct-14);
      if(o.local&&!d.ghost){if(!o.finished)o.delivered++;o.boost=Math.max(o.boost,25);gainMeter(o,.25,o.x+38,o.y-8);if(o.isPlayer){SFX.deliver();feel("deliver")}}}
     else{addFx("poof",cx+g.CW/2,ct);if(o.isPlayer)tone(300,.12,"triangle",.05,-120)}break}}
   if(d.x+4>=h.x-3&&d.x+4<=h.x+h.w+3&&d.y+9>=h.top-g.ST){d.dead=true;addFx("poof",d.x+4,h.top-g.ST);break}}
  if(d.y+9>=g.base){d.dead=true;addFx("poof",d.x+4,g.base)}}
 world.drops=world.drops.filter(d=>!d.dead);
 for(const p of world.proj){p.life--;if(p.type==="coal"){if(p.target&&!p.target.finished){const ty=p.target.y+16;const[hk,hc]=homing(p.owner);p.vy+=clamp((ty-p.y)*hk,-hc,hc);p.vx=Math.max(p.vx,p.target.vx+3)}else p.vy+=.06;p.vy=clamp(p.vy,-3,3)}
  else if(p.target&&!p.target.finished&&p.owner?.human){p.vy+=clamp((p.target.y+16-p.y)*.008,-.18,.18);p.vy=clamp(p.vy,-2,2)} // a player's snowballs curve gently toward the racer they were aimed at
  p.x+=p.vx;p.y+=p.vy;
  for(const r of racers){if(r===p.owner||r.finished)continue;if(overlap(hb(r),{x:p.x-3,y:p.y-3,w:7,h:7})){p.life=0;hurt(r,p.type==="coal"?"coal":"snow",p.owner);addFx("poof",p.x,p.y);break}}
  for(const o of obstaclesNear(p.x-4,p.x+4))if(overlap(o,{x:p.x-2,y:p.y-2,w:4,h:4})){p.life=0;addFx("poof",p.x,p.y)}}
 world.proj=world.proj.filter(p=>p.life>0);
 const kr=world.krampus;if(kr){kr.life--;const tg=kr.target;
  if(tg.finished||kr.life<=0)world.krampus=null;
  else{kr.x+=Math.max(tg.vx+2.4,3.5);kr.y+=clamp(tg.y-kr.y,-2.2,2.2);
   if(tg.local&&overlap(hb(tg),{x:kr.x+6,y:kr.y,w:40,h:34})){hurt(tg,"coal",kr.owner);tg.stun+=30;if(tg.presents>0){tg.presents--}addFx("poof",tg.x+38,tg.y+15);addFx("poof",kr.x+25,kr.y+15);if(tg.isPlayer)tone(90,.5,"sawtooth",.09,-30);world.krampus=null;ev({t:"krampusEnd"})}}}
 world.traps.forEach(t=>t.age++);world.traps=world.traps.filter(t=>!t.dead&&t.age<1500);
 world.fx.forEach(f=>f.t++);world.fx=world.fx.filter(f=>f.t<40);
}

function finishRace(){state="results";
 if(world.final){for(const[i,p]of world.final){if(racers[i])racers[i].place=p}}
 if(!world.final){const ranked=racers.slice().sort((a,b)=>rankOf(a)-rankOf(b));ranked.forEach((r,j)=>r.place=j+1);
  if(match?.online&&match.myPeer===match.hostPeer)ev({t:"final",pl:racers.map(r=>[r.i,r.place])})}
 const pts=[10,5,2,0];
 const rows=racers.map(r=>({name:r.name,col:r.col,you:r.isPlayer,human:r.human,place:r.place,delivered:r.delivered,pts:(pts[r.place-1]??0)+Math.floor(r.delivered/2),r})).sort((a,b)=>b.pts-a.pts||a.place-b.place);
 const best=f=>racers.slice().sort((a,b)=>f(b)-f(a))[0];
 const aw=[["Chimney Champion",best(r=>r.delivered),r=>r.delivered],["Certified Menace",best(r=>r.hitsLanded),r=>r.hitsLanded],["Biggest Sack",best(r=>r.maxSack),r=>r.maxSack]].filter(a=>a[2](a[1])>0).map(a=>({title:a[0],name:a[1].name,you:a[1].isPlayer}));
 const cPlace=COINS.place[player.place-1]??0,cDel=player.delivered*COINS.perDelivery,cAw=aw.filter(a=>a.you).length*COINS.perAward,earned=cPlace+cDel+cAw;
 const win=rows[0];
 profile.coins+=earned;profile.races++;if(win.you)profile.wins++;saveProfile();
 hooks.onRaceEnd?.({stats:{biome:theme.biome,place:player.place,delivered:player.delivered,hits:player.hitsLanded,jingles:player.jingles||0,items:player.itemsUsed||0,maxSack:player.maxSack},rows,awards:aw,coins:{earned,cPlace,cDel,cAw},place:player.place,delivered:player.delivered,winner:win,online:match?.online});
}

function update(){
 if(hitstop>0){hitstop--;return}
 frame++;
 if(state==="countdown"){if(frame%60===1&&frame<180)SFX.count();if(frame===180){SFX.go();state="race";frame=180;hooks.onRaceStart?.()}racers.forEach(r=>{r.y+=Math.sin(frame/10+r.i)*.2;if(r.net)r.net.y=r.y});}
 else if(state==="race"||state==="post"){racers.forEach(stepRacer);stepWorld();
  if(tutorial)hooks.onTutorialTick?.(player,{acc:down("arrowright","d"),brake:down("arrowleft","a"),up:down("arrowup","w"),down:down("arrowdown","s"),parked:!!tutStop&&player.x>=tutStop.x-1});
  if(state==="race"&&player.finished){state="post";world.postT=0}
  if(state==="post"){world.postT++;const humansDone=racers.every(r=>r.finished||!r.human);
   const due=racers.every(r=>r.finished)||(humansDone&&world.postT>240)||world.postT>(match?.online?1200:240);
   // online guests wait for the host's final order (host's own limit is 1200 frames; ours is a little longer)
   const guest=match?.online&&match.myPeer!==match.hostPeer;
   if(due&&(!guest||world.final||world.postT>1500))finishRace()}}
 else if(state==="results"){racers.forEach(stepRacer);stepWorld()}
 if(match?.online&&state!=="countdown"&&frame%STATE_EVERY===0)sendStates();
 for(const k in pressed)delete pressed[k];
 const tx=player.x-150-(settings.reduceMotion?0:clamp(player.vx-2.3,0,3)*22);camX+=(tx-camX)*(state==="countdown"?.035:.07);if(shake>0)shake--;
 if(flash&&++flash.t>=flash.d)flash=null;
 for(const p of confetti){p.x+=p.vx;p.y+=p.vy;p.vy+=.12;p.vx*=.98;p.r+=.2;p.life--}confetti=confetti.filter(p=>p.life>0&&p.y<H+10);
}

// ---- rendering ----
// Red dotted path of the throw: coal is simulated with the same homing physics as the real projectile
// (so the dots follow the curve it will take); snowballs fly straight ahead.
// Homing strength: a human's coal tracks well; bots' tracks loosely so they don't chase you around the screen.
const homing=o=>o&&o.human?[.014,.3]:[.005,.12];
function aimLine(tg){const[hk,hc]=homing(player);
 g.ctx.globalAlpha=.9;
 if(player.item==="coal"){let x=player.x+60,y=player.y+10,vx=player.vx+4,vy=-2;
  for(let k=1;k<=170;k++){const tx=tg.x+tg.vx*k,ty=tg.y+16;vy=clamp(vy+clamp((ty-y)*hk,-hc,hc),-3,3);vx=Math.max(vx,tg.vx+3);x+=vx;y+=vy;
   if(k%4===0&&x-camX<W)g.R(Math.round(x-camX),Math.round(y),2,2,"#ff5e6a");
   if(Math.abs(x-(tx+38))<30&&Math.abs(y-ty)<22)break}}
 else dots(player.x+70-camX,player.y+14,Math.min(W,player.x+70+(player.vx+5.5)*80-camX),player.y+14,"#ff5e6a",.9);
 g.ctx.globalAlpha=1}
function dots(ax,ay,bx,by,c,a){const n=Math.max(1,Math.round(Math.hypot(bx-ax,by-ay)/4));g.ctx.globalAlpha=a;for(let i=1;i<n;i++){if(i%2)continue;const k=i/n;g.R(Math.round(ax+(bx-ax)*k),Math.round(ay+(by-ay)*k),2,2,c)}g.ctx.globalAlpha=1}
function render(){
 const t=frame,C=theme.c;ctx.save();if(shake&&!settings.reduceMotion)ctx.translate(Math.round((Math.random()-.5)*shake*.4),Math.round((Math.random()-.5)*shake*.4));
 ctx.drawImage(bgCanvas,0,0);g.nightSky(t);g.clouds(camX,t);g.hills(camX);g.trees(camX);
 ctx.globalAlpha=.25;const jr=rng(31);for(let i=0;i<10;i++){const y=30+jr()*40,x=((jr()*W-camX*1.4-t*2)%W+W)%W;g.R(x,y,14+jr()*12,1,"#ffffff")}ctx.globalAlpha=1;
 const x0=camX-150,x1=camX+W+20;
 for(const h of world.houses){if(h.x>x1)break;if(h.x+h.w<x0)continue;if(h.kind==="pine")g.tree(h.x-camX+h.w/2,g.base,h.h);else if(h.kind==="spire")g.spire(h.x-camX,h.w,h.h,t);else if(h.kind==="tower")g.tower(h.x-camX,h.w,h.h,t);else g.house(h.x-camX,h.w,h.h,h,t)}
 for(const h of world.houses){if(h.x>x1)break;if(h.x+h.w<x0||h.chim==null)continue;g.smoke(h.x+h.chim-camX+g.CW/2,h.top-g.CH-4,t+h.seed%50)}
 g.ground();
 const fx=trackLen-camX;if(fx>-10&&fx<W+10){for(let y=28;y<g.base;y+=4)for(let i=0;i<2;i++)g.R(fx+i*4,y,4,4,((y/4|0)+i)%2?C.ol:"#ffffff");g.R(fx-2,26,12,2,C.ol)}
 for(const kt of world.kites){const sx=kt.x-camX;if(sx<-30||sx>W+30)continue;g.kite(sx,kt.y,t,kt.col);const ry=world.roofAt(kt.x);g.ctx.globalAlpha=.6;g.line(sx,kt.y+17,sx-30,ry,C.ol);g.ctx.globalAlpha=1}
 const me=player.i;
 for(const p of world.presents){const sx=p.x-camX;if(sx<-20||sx>W+20||p.taken.has(me))continue;const b=Math.round(Math.sin(t/10+p.id)*2);{const age=p.born!=null?frame-p.born:99,pop=age<30;g.ctx.globalAlpha=pop?Math.min(1,age/8):1;g.present(sx,p.y+b-(pop?Math.round((1-age/30)*(1-age/30)*70):0),theme.players[(p.id+1)%6]);g.ctx.globalAlpha=1}if(tutorial&&sx>40&&sx<W-20)g.text("▼",sx+3,p.y+b-14+Math.round(Math.sin(t/6)*3),"#ffcf4a",2);if((t+p.id*7)%60<4){g.P(sx+1,p.y+b+1,"#ffffff");g.P(sx+7,p.y+b+6,"#ffffff")}}
 for(const b of world.boxes){const sx=b.x-camX;if(sx<-20||sx>W+20)continue;const tk=b.taken[me];g.itembox(sx,b.y,t,tk!=null&&frame-tk<420)}
 for(const tr of world.traps){const sx=tr.x-camX;if(sx>-20&&sx<W+20)g.fruitcake(sx,tr.y)}
 for(const gs of world.geese){const sx=gs.x-camX;if(sx<-60||sx>W+60)continue;for(let j=0;j<3;j++)g.goose(sx+j*14,gs.y+j*8,t+j*3)}
 if(state==="race"&&player.presents>0&&!player.finished){const pd=predictDrop(player);const sx=pd.x+4-camX,sy=pd.y+9;const c=pd.chim?"#3be07a":"#ffffff";dots(player.x+8-camX,player.y+22,sx,sy-4,c,pd.chim?.95:.4);g.ctx.globalAlpha=pd.chim?.95:.5;g.R(sx-3,sy-6,7,1,c);g.R(sx-2,sy-5,5,1,c);g.P(sx,sy-4,c);if(pd.chim&&t%20<10)g.R(sx-5,sy-9,11,1,c);g.ctx.globalAlpha=1}
 const order=racers.slice().sort((a,b)=>(a.isPlayer?1:0)-(b.isPlayer?1:0));
 for(const r of order){const sx=r.x-camX;if(sx<-90||sx>W+10)continue;if(r.inv>0&&r.stun<=0&&t%6<3)continue;
  g.sleigh(sx,r.y+Math.sin(t/14+r.i)*1.2,r.col,t,{char:r.char,sl:r.lo.sleigh,trail:r.trail,ph:r.i,you:r.isPlayer,sack:r.presents,stun:r.stun>0,shield:r.shield,boost:r.boost>0,pc1:theme.players[(r.i+2)%6],pc2:theme.players[(r.i+4)%6]});
  if(r.slow>0){g.ctx.globalAlpha=.6;g.R(sx+10,r.y+34,40,2,"#8a4a24");g.ctx.globalAlpha=1}
  if(r.bell>0){for(let k2=0;k2<3;k2++){g.ctx.globalAlpha=.8;g.R(sx-6-Math.random()*30,r.y+8+Math.random()*24,2,2,(t+k2)%4<2?C.gold:"#ffffff")}g.ctx.globalAlpha=1}
  if(r.draft&&t%4<2)g.R(sx+50+Math.random()*20,r.y+Math.random()*30,6,1,"#ffffff");
  // name tag over other human players in online races
  if(match&&!r.isPlayer){const nm=r.name.slice(0,14);ctx.font="bold 6px Nunito, Arial, sans-serif";const tw=ctx.measureText(nm).width;ctx.globalAlpha=.9;ctx.fillStyle="rgba(0,0,0,.5)";ctx.fillRect(Math.round(sx+38-tw/2-2),Math.round(r.y-9),Math.round(tw+4),8);ctx.fillStyle="#fff";ctx.fillText(nm,Math.round(sx+38-tw/2),Math.round(r.y-3));ctx.globalAlpha=1}}
 if(state==="race"&&(player.item==="coal"||player.item==="snowball")){const tg=racers.filter(o=>o!==player&&!o.finished&&o.x>player.x&&o.x-player.x<(player.item==="coal"?700:320)).sort((a,b)=>a.x-b.x)[0];
  if(tg){const sx=tg.x-camX,sy=tg.y;if(sx<W-30){const c=t%20<10?"#ff5e6a":"#ffffff",x0=sx-4,y0=sy-10,x1=sx+82,y1=sy+40;aimLine(tg);
   [[x0,y0,1,1],[x1,y0,-1,1],[x0,y1,1,-1],[x1,y1,-1,-1]].forEach(([x,y,a,b])=>{g.R(a>0?x:x-7,b>0?y:y-1,8,2,c);g.R(a>0?x:x-1,b>0?y:y-7,2,8,c)})}}}
 if(!settings.reduceMotion&&state==="race"){const sp=player.vx-2.5;if(sp>0){const n=Math.min(14,Math.round(sp*7));g.ctx.globalAlpha=Math.min(.55,.18+sp*.16);for(let i=0;i<n;i++){const y=(i*37+t*3)%(g.base-10)+4,x=((i*131-t*(18+sp*14))%(W+60)+W+60)%(W+60)-30;g.R(Math.round(x),Math.round(y),Math.round(10+sp*10),1,"#ffffff")}g.ctx.globalAlpha=1}}
 for(const d of world.drops)g.present(d.x-camX,d.y,d.col);
 if(world.krampus){const kr=world.krampus,kx=kr.x-camX;if(kx>-60)g.krampus(kx,kr.y,t);else if(kr.target.isPlayer&&t%20<12){g.text("!",8,clamp(kr.y+8,40,H-40),"#ff3b3b",4)}}
 for(const p of world.proj){const sx=p.x-camX;if(p.type==="coal"){g.coal(sx,p.y);g.ctx.globalAlpha=.4;g.circ(sx-6,p.y+1,2,"#444");g.ctx.globalAlpha=1}else g.snowball(sx,p.y)}
 for(const f of world.fx){const sx=f.x-camX,p=f.t/40;
  if(f.type==="sparkle")g.sparkle(sx,f.y,p);
  else if(f.type==="poof"){g.ctx.globalAlpha=1-p;for(let i=0;i<6;i++){const a=i*1.05;g.circ(sx+Math.cos(a)*p*14,f.y+Math.sin(a)*p*10,Math.max(1,Math.round(4-p*3)),C.snow)}g.ctx.globalAlpha=1}
  else if(f.type==="plus1"||f.type==="plus")g.text("+1",sx,f.y-p*16,f.type==="plus1"?"#3be07a":C.gold,2);
  else if(f.type==="hearts"){for(let i=0;i<3;i++){const hx=sx-10+i*10+Math.sin(f.t/4+i)*3,hy=f.y-6-p*24-i*3;g.R(hx,hy,2,2,"#ff4d8a");g.R(hx+3,hy,2,2,"#ff4d8a");g.R(hx-1,hy+1,7,2,"#ff4d8a");g.R(hx,hy+3,5,1,"#ff4d8a");g.R(hx+1,hy+4,3,1,"#ff4d8a");g.P(hx+2,hy+5,"#ff4d8a");g.P(hx,hy+1,"#ffffff")}}
  else if(f.type==="hitpop"){if(f.t<50)g.text("HIT!",sx-12,f.y-p*14,f.t%8<4?C.gold:"#ffffff",3)}
  else if(f.type==="lose")g.text("-1",sx,f.y-p*16,"#ff5e6a",2);
  else if(f.type==="near"&&f.t<30)g.text("!",sx,f.y-p*10,C.gold,2)
  else if(f.type==="bell"){const y=Math.round(f.y-p*18);g.ctx.globalAlpha=1-p*.6;g.text("+",sx-10,y-2,C.gold,2);g.ocirc(sx+2,y,3,C.gold);g.R(sx-2,y+2,9,2,C.gold);g.R(sx-2,y+2,9,1,"#fff3b0");g.P(sx+2,y+5,C.ol);g.ctx.globalAlpha=1}
  else if(f.type==="skim"){if(f.t<18){g.ctx.globalAlpha=1-f.t/18;g.R(sx-f.t*.8,f.y+f.t*.2,2,2,f.t%6<3?C.gold:"#ffffff");g.ctx.globalAlpha=1}}
  else if(f.type==="ready"){g.sparkle(sx,f.y,p);g.sparkle(sx,f.y,Math.min(1,p*1.6),"#ffffff");if(f.t<34)g.text("GO",sx-11,f.y-14-p*6,C.gold,2)}}
 if(player.boost>0&&!settings.reduceMotion){g.ctx.globalAlpha=.35;const r=rng(13);for(let i=0;i<10;i++){const len=10+r()*20,y=r()*g.base*.85+24,x=((r()*W-t*9)%W+W)%W;g.R(x,y,len,1,"#ffffff")}g.ctx.globalAlpha=1}
 const sr=rng(9);for(let i=0;i<120;i++){const sp=.3+sr()*.8;const x=((sr()*W-t*sp*.8-camX*sp*.35)%W+W)%W,y=((sr()*H+t*sp*.6)%H);const big=i%5===0;g.R(x+Math.sin(t/18+i),y,big?2:1,big?2:1,"#ffffff")}
 ctx.restore();
 if(flash){ctx.globalAlpha=flash.a*(1-flash.t/flash.d);ctx.fillStyle=flash.c;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}
 for(const p of confetti){ctx.fillStyle=p.c;const w=Math.abs(Math.cos(p.r))*3+1;ctx.fillRect(Math.round(p.x),Math.round(p.y),Math.round(w),3)}
 if(state!=="menu")hud();
}

function hud(){const C=theme.c,t=frame,s=2;
 // dizzy stars over stunned sleighs, so a coal hit is obvious from across the screen
 for(const r of racers){if(r.stun<=0||r.finished)continue;const sx=r.x-camX+38;if(sx<-20||sx>W+20)continue;for(let i=0;i<3;i++){const a=t/7+i*2.1;g.text("*",Math.round(sx+Math.cos(a)*14)-3,Math.round(r.y-8+Math.sin(a)*4),i%2?C.gold:"#ffffff",2)}}
 const rk=rankOf(player)+1,pstr=rk+(["ST","ND","RD"][rk-1]||"TH");
 g.text(pstr,8,8,C.gold,3);g.text("/"+racers.length,8+pstr.length*12+2,14,"#ffffff",s);
 const bx=W*.3,bw=W*.4,by=12;g.R(bx,by,bw,3,C.ol);g.R(bx+1,by+1,bw-2,1,mix(C.ol,"#ffffff",.45));
 for(let i=0;i<3;i++)for(let j=0;j<2;j++)g.R(bx+bw+2+i*2,by-4+j*2,2,2,(i+j)%2?C.ol:"#ffffff");g.R(bx+bw+1,by-4,1,10,C.ol);
 racers.slice().sort((a,b)=>(a.isPlayer?1:0)-(b.isPlayer?1:0)).forEach(r=>{const x=bx+clamp(r.x/trackLen,0,1)*bw;if(r.isPlayer){g.ocirc(x,by+1,4,r.col);g.R(x-2,by+2,5,2,"#ffffff");g.R(x-1,by+8,3,1,"#ffffff");g.P(x,by+9,"#ffffff")}else{g.ocirc(x,by+1,2,r.col);g.R(x-1,by+2,3,1,"#ffffff")}});
 const isz=30,ix=W-isz-8,iy=6;g.OR(ix,iy,isz,isz,"#a65a38");g.R(ix+2,iy+2,isz-4,isz-4,"#4a2418");g.R(ix+2,iy+2,isz-4,1,"#7d3d2b");g.R(ix+1,iy+1,isz-2,1,"#d98a58");g.R(ix+1,iy+isz-2,isz-2,1,"#6d3d1c");for(const[cx,cy]of[[ix+1,iy+1],[ix+isz-3,iy+1],[ix+1,iy+isz-3],[ix+isz-3,iy+isz-3]])g.R(cx,cy,2,2,C.gold);
 if(player.item)g.itemIcon(player.item,ix+isz/2,iy+isz/2,t);
 if(player.item&&t%40<20)g.text("E",ix-12,iy+10,"#ffffff",2);
 {const vx=player.vx,lit=vx>3.3?3:vx>2.8?2:vx>2.45?1:0,cx=W/2-14;for(let i=0;i<3;i++){const c=i<lit?(lit===3?"#ff9a5e":C.gold):mix(C.ol,"#ffffff",.3);for(let k=0;k<5;k++){g.R(cx+i*8+(k<3?k:4-k)*2,H-18+k*2,3,2,c)}}}
 const sy=H-24;g.grp([{e:[16,sy+7,8,7],c:C.sack}]);g.R(12,sy-1,8,2,C.gold);g.ell(19,sy+9,4,3,shade(C.sack,.8));g.text("x"+player.presents,28,sy+2,player.presents>=7?"#ff9a5e":"#ffffff",2);
 const cap=player.p.cap;for(let i=0;i<cap;i++){const f=i/cap,c=i<player.presents?(f<.35?"#3be07a":f<.7?C.gold:"#ff5e6a"):mix(C.ol,"#ffffff",.3);g.OR(56+i*7,sy+3,6,9,c)}
 if(player.tail&&state==="race"&&t%60<40)g.text("+",W/2-4,H-22,"#7fd4ff",2);
 const mw=80,mh=10,mx=W-mw-10,my=H-mh-10;g.OR(mx,my,mw,mh,mix(C.ol,"#ffffff",.25));const seg=5,sw=(mw-4)/seg;for(let i=0;i<seg;i++){if(i<player.meter*seg)g.R(mx+2+i*sw,my+2,sw-1,mh-4,i<Math.floor(player.meter*seg)?C.gold:mix(C.gold,"#ffffff",.5))}
 if(player.meter>=1&&t%20<12){g.ctx.globalAlpha=.55;g.R(mx-14,my-3,mw+17,mh+6,C.gold);g.ctx.globalAlpha=1;g.OR(mx,my,mw,mh,mix(C.ol,"#ffffff",.25));for(let i=0;i<5;i++)g.R(mx+2+i*sw,my+2,sw-1,mh-4,"#fff3b0")}
 g.ocirc(mx-7,my+mh/2+Math.round(player.meter>=1?Math.sin(t/3):0),4,C.gold);g.P(mx-7,my+mh/2+2,C.ol);if(player.meter>=1&&t%30<15)g.text("X",mx-30,my-2,"#ffffff",2);
 racers.filter(r=>!r.isPlayer).forEach(r=>{const sx=r.x-camX;const y=clamp(r.y+16,40,H-40);
  if(sx>W){const x=W-6;for(let i=0;i<6;i++)g.R(x-i,y-i,1,i*2+1,C.ol);for(let i=1;i<5;i++)g.R(x-i-1,y-i+1,1,i*2-1,r.col);const lb="+"+Math.round((r.x-player.x)/10)+"m";g.text(lb,x-12-lb.length*8,y-4,"#ffffff",2)}
  else if(sx<-80){const x=5;for(let i=0;i<6;i++)g.R(x+i,y-i,1,i*2+1,C.ol);for(let i=1;i<5;i++)g.R(x+i+1,y-i+1,1,i*2-1,r.col)}});
 if(player.jet&&state==="race"&&t%90<60)g.text("+",8,40,"#ffffff",2);
 if(state==="countdown"){const n=3-Math.floor((frame-1)/60),ph=(frame-1)%60,sz=ph<6?9:ph<12?7:6;g.text(String(n),W/2-sz*1.5,H*.38-(sz-6)*2,ph<6?C.gold:"#ffffff",sz)}
 else if(state==="race"&&frame<220)g.text("GO",W/2-24,H*.38,"#3be07a",6);
 if(state==="post"&&player.finished){const ft=world.postT||0,sz=ft<8?9:ft<16?8:7;g.text(pstr,W/2-pstr.length*sz*2,H*.36-(sz-7)*2+Math.round(Math.sin(t/8)*2),C.gold,sz)}
}

// idle menu scene: four sleighs cruising behind the menus
export function menuScene(){state="menu";match=null;tutorial=false;trackLen=TRACK;setTheme(Math.random()<.5?"day":"night",randomBiome());world=buildWorld(42);
 racers=[0,1,2].map(i=>makeRacer(i,{char:i}));player=racers[0];player.isPlayer=true}

let acc=0,last=performance.now();
// Tutorial helper: makes sure a present / a chimney that wants one is always just ahead of the player.
let tutStop=null,tutHouse=null,tutGift=null;
export function tutorialAssist(kind){
 if(!match||!tutorial||!world)return;
 const px=player.x;
 if(kind==="gift"){
  tutStop=null;
  if(tutGift&&!tutGift.taken.has(player.i))return;
  // clear other presents ahead so the tutorial gift is the only one, then pop it in with a flourish
  for(let i=world.presents.length-1;i>=0;i--){const q=world.presents[i];if(q.x>px&&q.x<px+600&&!q.taken.has(player.i))world.presents.splice(i,1)}
  const x=px+150,roof=world.roofAt(x+4),y=clamp(player.y+4,50,Math.min(roof-38,170));
  tutGift={x,y,id:world.presents.length+1000,taken:new Set(),born:frame};world.presents.push(tutGift);
  for(let k=0;k<3;k++)addFx("poof",x+6+(k-1)*8,y+2+k*3);tone(660,.09,"triangle",.06,300);tone(990,.14,"triangle",.05,200,.08);
 }else if(kind==="chimney"){
  if(player.presents<1){tutStop=null;tutorialAssist("gift");return} // wasted the present? one is always on its way
  if(tutHouse&&tutHouse.done.has(player.i)){tutStop=null;tutHouse=null}
  if(tutHouse||tutStop)return;
  const x=px+230;for(let i=world.houses.length-1;i>=0;i--){const h=world.houses[i];if(h.x<x+170&&h.x+h.w>x-80)world.houses.splice(i,1)} // clear a lot for the tutorial chimney
  const w=84,h=30;tutHouse={x,w,h,chim:30,wish:true,done:new Set(),door:true,top:g.base-h,seed:x};world.houses.push(tutHouse);world.houses.sort((a,b)=>a.x-b.x);
  tutStop={x:x+30+g.CW/2-8,y:tutHouse.top-g.CH-3-34}; // sleigh parks here: a present dropped now lands on the chimney
 }
}
// pause only freezes offline races (practice, tutorial): in an online race everyone keeps running
let paused=false;
export function setPaused(on){paused=!!on&&!!match&&!match.online&&state!=="menu"}
function tick(now){if(paused){last=now;acc=0;return}acc+=Math.min(250,now-last);last=now;
 while(acc>=1000/60){if(state==="menu"){frame++;racers.forEach(r=>{r.x+=2.8;r.y=r.bot.targetY+Math.sin(frame/30+r.i)*20});camX=player.x-140}else update();acc-=1000/60}}
function loop(now){try{tick(now);render()}catch(e){console.error(e)}requestAnimationFrame(loop)}
// Browsers pause rAF in hidden tabs; keep an online race (and the host's bots) ticking anyway.
setInterval(()=>{if(document.hidden&&match?.online&&state!=="menu")tick(performance.now())},100);

