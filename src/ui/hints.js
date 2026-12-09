// Light on-screen reminders during a player's first real races (reuses the tutorial prompt box).
import { $ } from "./dom.js";

const HINTS = [
  { at: 0, dur: 6500, text: `<b>Goal:</b> finish first and deliver the most presents to win!` },
  { at: 10000, dur: 6000, text: `Over a chimney? Press <kbd>Space</kbd> when the dotted line under you turns <b style="color:#3be07a">green</b>.` },
  { at: 22000, dur: 6000, text: `Grab <b>?</b> boxes, then press <kbd>E</kbd> to throw at the Santa ahead.` },
  { at: 34000, dur: 6000, text: `Bell meter full? Press <kbd>Shift</kbd> for a big boost.` },
];
let timers = [];

let poll = null, lastThrow = 0;
// full = first few races (all tips); otherwise just the goal reminder at the start of every race
export function startHints(getInfo, full = true) {
  stopHints();
  if (full && getInfo) poll = setInterval(() => {
    const i = getInfo(), tip = $("tip"), now = Date.now();
    if (!i || !i.item || !i.ahead || now - lastThrow < 22000 || !tip.hidden) return;
    lastThrow = now;
    tip.classList.add("hint"); tip.classList.remove("ok");
    $("tiptext").innerHTML = `You're holding an item! Press <kbd>E</kbd> to throw it at the racer ahead. It's great fun!`; tip.hidden = false;
    timers.push(setTimeout(() => { tip.hidden = true; }, 5500));
  }, 500);
  const tip = $("tip");
  for (const h of full ? HINTS : HINTS.slice(0, 1)) {
    timers.push(setTimeout(() => { tip.classList.add("hint"); tip.classList.remove("ok"); $("tiptext").innerHTML = h.text; tip.hidden = false; }, h.at));
    timers.push(setTimeout(() => { tip.hidden = true; }, h.at + h.dur));
  }
}
export function stopHints() {
  timers.forEach(clearTimeout); timers = []; clearInterval(poll); poll = null;
  const tip = $("tip"); if (tip.classList.contains("hint")) { tip.hidden = true; tip.classList.remove("hint"); }
}
