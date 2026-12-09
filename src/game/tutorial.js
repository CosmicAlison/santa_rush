// Scripted first ride in 3 steps. Each step shows a short checklist; only the actions taught so far
// work, and a step completes when every item on its checklist has actually been done.
// The race engine runs in tutorial mode (long track, one easy rival, guaranteed coal); this module only
// watches the player, shows prompts and says which actions are allowed (see allow()).
import { $, show } from "../ui/dom.js";

const MOVE = ["up", "down", "acc", "brake"], ALL = [...MOVE, "drop", "item", "jingle"];
const STEPS = [
  { title: "Fly", allow: MOVE,
    items: [
      { text: `Steer: <kbd>↑</kbd> <kbd>↓</kbd> (or <kbd>W</kbd> <kbd>S</kbd>)`,
        start: (p, c) => { c.minY = p.y; c.maxY = p.y; },
        done: (p, c) => { c.minY = Math.min(c.minY, p.y); c.maxY = Math.max(c.maxY, p.y); return c.maxY - c.minY > 70; } },
      { text: `Hold <kbd>→</kbd> (or <kbd>D</kbd>): go faster`, start: (p, c) => { c.fast = 0; }, done: (p, c, k) => { if (k.acc) c.fast++; return c.fast > 70; } },
      { text: `Tap <kbd>←</kbd> (or <kbd>A</kbd>): brake`, start: (p, c) => { c.brake = 0; }, done: (p, c, k) => { if (k.brake) c.brake++; return c.brake > 8; } },
    ] },
  { title: "Gift and chimney", allow: [...MOVE, "drop"],
    items: [
      { text: `Fly into the floating <b>present</b>`, assist: "gift", start: (p, c) => { c.n = p.pickups || 0; }, done: (p, c) => (p.pickups || 0) > c.n },
      { text: `Over the chimney, press <kbd>Space</kbd> to drop it. The dotted line turns <b style="color:#3be07a">green</b> when it will land`,
        assist: "chimney", start: (p, c) => { c.n = p.delivered; }, done: (p, c) => p.delivered > c.n },
    ] },
  { title: "Attack and boost", allow: ALL,
    items: [
      { text: `<kbd>E</kbd> (or <kbd>Z</kbd>): throw coal at the rival. The <b style="color:#ff5e6a">red dotted line</b> shows its path`,
        start: (p, c) => { c.n = p.itemsUsed || 0; if (!p.item) p.item = "coal"; }, done: (p, c) => (p.itemsUsed || 0) > c.n },
      { text: `<kbd>Shift</kbd> (or <kbd>X</kbd>): boost. It needs the bell meter (bottom right), which skimming rooftops fills`,
        start: (p, c) => { c.n = p.jingles || 0; p.meter = 1; }, done: (p, c) => (p.jingles || 0) > c.n },
    ] },
  { title: "How to win", allow: ALL, items: [], finale: true,
    goal: `Most points wins. Finishing 1st / 2nd / 3rd earns <b>10 / 5 / 2</b> points, plus <b>1 point</b> for every 2 presents you deliver. So grab presents, drop them down chimneys, and race for the finish. <kbd>Esc</kbd> opens the pause menu.`,
    button: "Start racing" },
];

export class Tutorial {
  // onDone(): called when the last step finishes (or the player skips)
  constructor(assist, onDone) { this.assist = assist; this.onDone = onDone; this.n = 0; this.i = -1; this.ctx = []; this.ok = []; this.finished = false; this.clicked = false; this.gap = 0; }

  begin() {
    show("tip", true);
    $("tipskip").onclick = () => this.finish();
    this.#next(null);
  }
  // which actions the player may use right now (everything not yet taught is blocked)
  allow() { return this.finished ? [] : STEPS[Math.max(0, this.i)].allow; }
  // player left the race mid-tutorial: hide the box without starting the follow-up match
  cancel() { this.finished = true; show("tip", false); }
  tick(player, keys) {
    if (this.finished) return;
    const s = STEPS[this.i];
    if (this.gap > 0) { if (--this.gap === 0) this.#next(player); return; }
    // keep the gift / chimney the current step needs within easy reach
    if (++this.n % 20 === 0) s.items.forEach((it, j) => { if (it.assist && !this.ok[j] && (!it.needs || it.needs(player))) this.assist(it.assist); });
    let changed = false;
    s.items.forEach((it, j) => { if (!this.ok[j] && it.done(player, this.ctx[j], keys)) { this.ok[j] = true; changed = true; } });
    if (changed) this.#render();
    if (this.ok.every(Boolean)) {
      if (s.button) { if (this.clicked) this.finish(); else $("tipgo").disabled = false; }
      else this.gap = 60; // short pause on the ticked-off list, then the next step
    }
  }
  #render() {
    const s = STEPS[this.i], last = !!s.button;
    $("tiptext").innerHTML = `<div class="tiptitle">${s.title}</div><ul class="tiplist">` +
      s.items.map((it, j) => `<li class="${this.ok[j] ? "ok" : ""}"><span>${this.ok[j] ? "✅" : "⬜"}</span><div>${it.text}</div></li>`).join("") + `</ul>` +
      (last ? `<div class="tipgoal">${s.goal}</div><button id="tipgo" ${this.ok.every(Boolean) ? "" : "disabled"}>${s.button}</button>` : "");
    if (last) $("tipgo").onclick = () => { this.clicked = true; };
    $("tip").classList.toggle("ok", this.ok.every(Boolean));
  }
  #next(player) {
    this.i++;
    if (this.i >= STEPS.length) return this.finish();
    const s = STEPS[this.i];
    this.ctx = s.items.map(() => ({})); this.ok = s.items.map(() => false); this.pending = true;
    $("tipstep").textContent = STEPS[this.i].finale ? "ALMOST THERE" : `STEP ${this.i + 1} / ${STEPS.length - 1}`;
    if (player) this.prime(player);
    this.#render();
  }
  // each item's start() needs the player: it arrives with the first tick of a step
  prime(player) { if (this.pending) { STEPS[this.i].items.forEach((it, j) => it.start?.(player, this.ctx[j])); this.pending = false; } }
  finish() {
    if (this.finished) return;
    this.finished = true; show("tip", false); this.onDone();
  }
}
