// Light on-screen reminders during a player's first real races (reuses the tutorial prompt box).
import { $ } from "./dom.js";

const HINTS = [
  { at: 0, dur: 6500, text: `<b>Goal:</b> beat the other Santas to the finish. Deliveries add points too!` },
  { at: 10000, dur: 6000, text: `Over a chimney? Press <kbd>Space</kbd> when the marker under you turns <b style="color:#3be07a">green</b>.` },
  { at: 22000, dur: 6000, text: `Grab <b>?</b> boxes, then press <kbd>E</kbd> to throw at the Santa ahead.` },
  { at: 34000, dur: 6000, text: `Bell meter full? Press <kbd>Shift</kbd> for a big boost.` },
];
let timers = [];

export function startHints() {
  stopHints();
  const tip = $("tip");
  for (const h of HINTS) {
    timers.push(setTimeout(() => { tip.classList.add("hint"); tip.classList.remove("ok"); $("tiptext").innerHTML = h.text; tip.hidden = false; }, h.at));
    timers.push(setTimeout(() => { tip.hidden = true; }, h.at + h.dur));
  }
}
export function stopHints() {
  timers.forEach(clearTimeout); timers = [];
  const tip = $("tip"); if (tip.classList.contains("hint")) { tip.hidden = true; tip.classList.remove("hint"); }
}
