// Scripted first ride. The sleigh sits still until you press forward, and every step teaches exactly
// one thing: the matching key flashes on screen, only that action works, and the step completes
// when the player does it. The last card explains how to win.
// The race engine runs in tutorial mode (long track, one easy rival, sleigh only moves while → is held,
// no crashes); this module watches the player, shows prompts and reports allowed actions via allow().
import { $, show } from "../ui/dom.js";

const STEPS = [
  { text: `Press <kbd>→</kbd> or <kbd>D</kbd> to fly forward. Let go and you slow down.`, keys: [["→", "D"]], allow: ["acc"],
    start: (p, c) => { c.n = 0; }, done: (p, c, k) => { if (k.acc) c.n++; return c.n > 50; } },
  { text: `Press <kbd>W</kbd> / <kbd>S</kbd> (or <kbd>↑</kbd> / <kbd>↓</kbd>) to fly up and down.`, keys: [["W", "↑"], ["S", "↓"]], allow: ["acc", "up", "down"],
    start: (p, c) => { c.up = 0; c.down = 0; }, done: (p, c, k) => { if (k.up) c.up++; if (k.down) c.down++; return c.up > 12 && c.down > 12; } },
  { text: `Press <kbd>A</kbd> or <kbd>←</kbd> to brake.`, keys: [["A", "←"]], allow: ["acc", "up", "down", "brake"],
    start: (p, c) => { c.n = 0; }, done: (p, c, k) => { if (k.brake) c.n++; return c.n > 12; } },
  { text: `A gift! Hold <kbd>→</kbd> and fly into it.`, keys: [["→", "D"]], allow: ["acc", "up", "down", "brake"], assist: "gift",
    start: (p, c) => { c.n = p.pickups || 0; }, done: (p, c) => (p.pickups || 0) > c.n },
  { text: `Hold <kbd>→</kbd> to fly to the chimney. The sleigh will stop right over it.`, keys: [["→", "D"]],
    swap: { when: (k) => k.parked, text: `Perfect! Now press <kbd>Space</kbd> to drop the gift down the chimney. The dotted line is <b style="color:#3be07a">green</b> because it will land.`, keys: [["SPACE"]] }, allow: ["acc", "up", "down", "brake", "drop"], assist: "chimney",
    start: (p, c) => { c.n = p.delivered; }, done: (p, c) => p.delivered > c.n, after: "Delivered! Deliveries score points." },
  { text: `Press <kbd>E</kbd> to throw coal at your rival. The <b style="color:#ff5e6a">red dotted line</b> shows where it goes.`, keys: [["E", "Z"]], allow: ["acc", "up", "down", "brake", "drop", "item"],
    start: (p, c) => { c.n = p.itemsUsed || 0; if (!p.item) p.item = "coal"; }, done: (p, c) => (p.itemsUsed || 0) > c.n },
  { text: `Press <kbd>Shift</kbd> to boost. The bell meter (bottom right) fills as you skim rooftops, and it's full now.`, keys: [["SHIFT", "X"]], allow: ["acc", "up", "down", "brake", "drop", "item", "jingle"],
    start: (p, c) => { c.n = p.jingles || 0; p.meter = 1; }, done: (p, c) => (p.jingles || 0) > c.n },
  { text: `<b>How to win:</b> most points wins. Finishing 1st / 2nd / 3rd earns <b>10 / 5 / 2</b> points, plus <b>1 point</b> for every 2 presents you deliver. So grab gifts, drop them down chimneys, and race for the finish.`,
    keys: [], allow: ["acc", "up", "down", "brake", "drop", "item", "jingle"], finale: true, button: "Start racing" },
];

export class Tutorial {
  // assist(kind): puts a gift / chimney within easy reach. onDone(): the last step finished, or the player skipped.
  constructor(assist, onDone, onStep) { this.onStep = onStep; this.assist = assist; this.onDone = onDone; this.i = -1; this.ctx = {}; this.gap = 0; this.n = 0; this.finished = false; this.clicked = false; }

  begin() {
    show("tip", true);
    $("tipskip").onclick = () => this.finish(true);
    this.#next(null);
  }
  // which actions the player may use right now (everything not yet taught is blocked)
  allow() { return this.finished ? [] : STEPS[Math.max(0, this.i)].allow; }
  // player left the race mid-tutorial: hide the prompts without starting the follow-up match
  cancel() { this.finished = true; show("tip", false); show("keyflash", false); }
  tick(player, keys) {
    if (this.finished) return;
    const s = STEPS[this.i];
    if (this.gap > 0) { if (--this.gap === 0) this.#next(player); return; }
    if (s.button) { $("tipgo").disabled = false; if (this.clicked) this.finish(); return; }
    if (s.assist && ++this.n % 20 === 0) this.assist(s.assist);
    if (s.swap && !this.swapped && s.swap.when(keys)) { this.swapped = true; $("tiptext").innerHTML = `<div class="tipline">${s.swap.text}</div>`; this.#keys(s.swap.keys); }
    if (s.done(player, this.ctx, keys)) {
      $("tiptext").innerHTML = `<div class="tipline">✅ ${s.after || "Nice!"}</div>`;
      $("tip").classList.add("ok"); show("keyflash", false);
      this.gap = 55;
    }
  }
  #next(player) {
    this.i++; this.ctx = {}; this.n = 0;
    if (this.i >= STEPS.length) return this.finish();
    const s = STEPS[this.i];
    $("tip").classList.remove("ok"); this.onStep?.(this.i + 1);
    $("tipstep").textContent = s.finale ? "ALMOST THERE" : `STEP ${this.i + 1} / ${STEPS.length - 1}`;
    $("tiptext").innerHTML = `<div class="tipline">${s.text}</div>` + (s.button ? `<button id="tipgo" disabled>${s.button}</button>` : "");
    if (s.button) $("tipgo").onclick = () => { this.clicked = true; };
    this.swapped = false; this.#keys(s.keys);
    if (player) { s.start?.(player, this.ctx); if (s.assist) this.assist(s.assist); this.pending = false; } else this.pending = true;
  }
  #keys(keys) {
    $("keyflash").innerHTML = keys.map((grp) => grp.map((k) => `<span class="cap${k.length > 2 ? " wide" : ""}">${k}</span>`).join('<i>or</i>')).join("");
    show("keyflash", keys.length > 0);
  }
  // first step's start() needs the player: it arrives with the first tick
  prime(player) { if (this.pending) { const s = STEPS[this.i]; s.start?.(player, this.ctx); if (s.assist) this.assist(s.assist); this.pending = false; } }
  finish(skipped = false) {
    if (this.finished) return;
    this.finished = true; show("tip", false); show("keyflash", false); this.onDone(skipped);
  }
}
