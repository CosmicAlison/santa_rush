// Sound: sample files when present (assets/audio, see manifest.json), synth fallback otherwise.
// Music: a looping track file if provided, else a "Jingle Bells" (public domain, 1857) chiptune.
import { settings, onSettings } from "./settings.js";
let ac=null,muted=false,userMuted=false,portalMuted=false,sfxGain=null,musGain=null;
const buffers={};
export const isMuted=()=>muted;
function applyVol(){if(sfxGain)sfxGain.gain.value=muted?0:settings.sfx;if(musGain)musGain.gain.value=muted?0:settings.music*.3}
onSettings(applyVol);
export function ensureAudio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();sfxGain=ac.createGain();sfxGain.connect(ac.destination);musGain=ac.createGain();musGain.connect(ac.destination);applyVol();loadSamples()}catch(e){}}if(ac&&ac.state==="suspended"&&!document.hidden)ac.resume();startMusic()}
export function toggleMute(){userMuted=!userMuted;muted=userMuted||portalMuted;applyVol()}
// the portal (CrazyGames muteAudio) overrides the in-game toggle: it can never be un-muted while this is on
export function setPortalMute(v){portalMuted=!!v;muted=userMuted||portalMuted;applyVol()}
// Optional sample files: assets/audio/manifest.json = { "pickup": "pickup.ogg", "music": "music.ogg", ... }
// Any SFX name listed there plays the file instead of the synth version.
async function loadSamples(){try{const r=await fetch("assets/audio/manifest.json");if(!r.ok)return;const man=await r.json();
 await Promise.all(Object.entries(man).map(async([k,file])=>{try{const files=Array.isArray(file)?file:[file];buffers[k]=await Promise.all(files.map(async fl=>ac.decodeAudioData(await (await fetch("assets/audio/"+fl)).arrayBuffer())))}catch(e){console.warn("audio",k,e)}}));
 samplesReady=true;if(musicOn&&!musicSrc){if(buffers.music)playMusicFile();else startChip()}}catch(e){samplesReady=true;if(musicOn)startChip()}}
function play(name,{vol=1,rate=1}={}){const list=buffers[name];if(!list||!ac)return false;const b=list[Math.floor(Math.random()*list.length)];const s=ac.createBufferSource(),gn=ac.createGain();s.buffer=b;s.playbackRate.value=rate*(.96+Math.random()*.08);gn.gain.value=vol;s.connect(gn).connect(sfxGain);s.start();return true}
export function tone(f,d=.1,type="square",v=.06,slide=0,delay=0){if(muted||!ac)return;const t=ac.currentTime+delay,o=ac.createOscillator(),gn=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(40,f+slide),t+d);gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(sfxGain);o.start(t);o.stop(t+d+.02)}
let samplesReady=false,musicOn=false,musicSrc=null,stopChip=false,mNext=0,mIdx=0,bNext=0,bIdx=0,chipTimer=null;
const MEL=[[76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],[77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],[76,1],[74,1],[74,1],[76,1],[74,2],[79,2],
 [76,1],[76,1],[76,2],[76,1],[76,1],[76,2],[76,1],[79,1],[72,1.5],[74,.5],[76,4],[77,1],[77,1],[77,1.5],[77,.5],[77,1],[76,1],[76,1],[76,.5],[76,.5],[79,1],[79,1],[77,1],[74,1],[72,4]];
const BASS=[48,48,48,48,53,48,50,55,48,48,48,48,53,48,55,48],SPB=60/168,mtof=m=>440*Math.pow(2,(m-69)/12);
function mSched(){if(!ac)return;const ahead=ac.currentTime+.3;
 while(mNext<ahead){const[m,b]=MEL[mIdx];mNote(mtof(m),mNext,b*SPB*.85,"square",.035);mNext+=b*SPB;mIdx=(mIdx+1)%MEL.length}
 while(bNext<ahead){const rt=BASS[bIdx];mNote(mtof(rt),bNext,SPB*1.8,"triangle",.09);mNote(mtof(rt+7),bNext+2*SPB,SPB*1.8,"triangle",.08);for(let q=0;q<4;q++)mNote(2600,bNext+q*SPB,.04,"square",.008);bNext+=4*SPB;bIdx=(bIdx+1)%BASS.length}}
function mNote(f,t,d,type,v){const o=ac.createOscillator(),gn=ac.createGain();o.type=type;o.frequency.value=f;gn.gain.setValueAtTime(v,t);gn.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gn).connect(musGain);o.start(t);o.stop(t+d+.02)}
// Soft background bed: low-pass to take the edge off, then a slow fade-in.
function playMusicFile(){const s=ac.createBufferSource();s.buffer=buffers.music[0];s.loop=true;const lp=ac.createBiquadFilter();lp.type="lowpass";lp.frequency.value=2600;const f=ac.createGain();f.gain.setValueAtTime(0,ac.currentTime);f.gain.linearRampToValueAtTime(1,ac.currentTime+4);s.connect(lp).connect(f).connect(musGain);s.start();musicSrc=s;clearInterval(chipTimer)}
// Wait for the manifest before choosing: no synth tune while the music file loads.
function startMusic(){if(!ac||musicOn)return;musicOn=true;if(!samplesReady)return;if(buffers.music)return playMusicFile();startChip()}
function startChip(){if(chipTimer)return;mNext=bNext=ac.currentTime+.15;chipTimer=setInterval(()=>{if(!stopChip)mSched()},60)}
// Each effect tries its sample first, then falls back to the synth sound.
const SYN={
 pickup:()=>{tone(880,.07);tone(1320,.09,"square",.05,0,.06)},
 deliver:()=>[784,988,1175,1568].forEach((f,i)=>tone(f,.12,"triangle",.08,0,i*.07)),
 crash:()=>{tone(180,.25,"sawtooth",.08,-120);tone(90,.3,"square",.05,-40,.05)},
 item:()=>{tone(520,.06);tone(660,.06,"square",.05,0,.06);tone(880,.1,"square",.05,0,.12)},
 throw:()=>tone(400,.15,"triangle",.07,300),
 boost:()=>tone(300,.4,"sawtooth",.05,900),
 count:()=>tone(660,.15,"square",.06),
 go:()=>tone(1320,.35,"square",.07),
 bell:()=>{tone(1568,.2,"triangle",.05);tone(2093,.25,"triangle",.04,0,.05)},
 hitme:()=>tone(240,.2,"square",.07,-150),
 ready:()=>[1568,2093,2637].forEach((f,i)=>tone(f,.18,"triangle",.06,0,i*.07)),
 jingle:()=>{tone(300,.5,"sawtooth",.05,1100);[2093,2637,3136,2637].forEach((f,i)=>tone(f,.12,"triangle",.045,0,.05+i*.08))},
 join:()=>{tone(660,.08,"triangle",.06);tone(990,.1,"triangle",.06,0,.08)},
 finish:()=>[523,659,784,1047,784,1047].forEach((f,i)=>tone(f,.16,"square",.06,0,i*.11))};
export const SFX=new Proxy(SYN,{get:(o,k)=>()=>{if(muted||!ac)return;if(!play(k))o[k]?.()}});
// Silence everything while the tab is hidden or minimised; pick up where it left off on return.
document.addEventListener("visibilitychange",()=>{if(!ac)return;if(document.hidden)ac.suspend();else ac.resume()});
