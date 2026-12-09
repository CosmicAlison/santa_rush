// Guided first ride: one prompt at a time, each step completes when the player actually does it.
// The race engine runs in tutorial mode (long track, one easy rival, guaranteed coal); this module
// only watches the player and shows prompts.
import { $, show } from "../ui/dom.js";

const STEPS = [
  { text: `Fly <kbd>↑</kbd> <kbd>↓</kbd> (or <kbd>W</kbd> <kbd>S</kbd>) to steer your sleigh up and down.`,
    start: (p, c) => { c.minY = p.y; c.maxY = p.y; },
    done: (p, c) => { c.minY = Math.min(c.minY, p.y); c.maxY = Math.max(c.maxY, p.y); return c.maxY - c.minY > 70; } },
  { text: `Hold <kbd>→</kbd> (or <kbd>D</kbd>) to speed up. <kbd>←</kbd> brakes.`,
    start: (p, c) => { c.fast = 0; },
    done: (p, c, keys) => { if (keys.acc) c.fast++; return c.fast > 75; } },
  { text: `Fly into the floating <b>presents</b> to fill your sack.`,
    start: (p, c) => { c.n = p.pickups || 0; },
    done: (p, c) => (p.pickups || 0) >= c.n + 2 },
  { text: `Drop presents down <b>chimneys</b> with <kbd>Space</kbd>. A dotted line shows where it will land. Over a chimney the line turns <b style="color:#3be07a">green</b>: drop!`,
    start: (p, c) => { c.n = p.delivered; if (p.presents < 2) p.presents = 3; },
    done: (p, c) => p.delivered > c.n,
    after: `Delivered! You get a little speed boost.` },
  { text: `A full sack makes you <b>heavy and slow</b>. Deliver often, or hoard for later. Your choice!`,
    timed: 300 },
  { text: `Fly through a <b>?</b> box to grab an item.`,
    done: (p) => !!p.item },
  { text: `You got <b>coal</b>! Press <kbd>E</kbd> to throw it at the rival ahead. A <b style="color:#ff5e6a">red dotted line</b> shows who it will hit.`,
    start: (p, c) => { c.n = p.itemsUsed || 0; if (!p.item) p.item = "coal"; },
    done: (p, c) => (p.itemsUsed || 0) > c.n },
  { text: `Skim rooftops and fly close past birds to fill the <b>bell meter</b> (bottom right). It's full now: press <kbd>Shift</kbd> (or <kbd>X</kbd>) to boost!`,
    start: (p, c) => { c.n = p.jingles || 0; p.meter = 1; },
    done: (p, c) => (p.jingles || 0) > c.n },
  { text: `<b>How to win:</b> most points wins. Finishing 1st / 2nd / 3rd earns <b>10 / 5 / 2</b> points, plus <b>1 point</b> for every 2 presents you deliver. Coins for upgrades come from racing too.`,
    timed: 420 },
  { text: `You're ready! Finding you a race<span class="dots"></span>`, timed: 120 },
];

const MIN_SHOW = 60, AFTER = 75;

export class Tutorial {
  // onDone(): called when the last step finishes (or the player skips)
  constructor(onDone) { this.onDone = onDone; this.i = -1; this.ctx = {}; this.t = 0; this.after = 0; this.finished = false; }

  begin() {
    show("tip", true);
    $("tipskip").onclick = () => this.finish();
    this.#next(null);
  }
  // player left the race mid-tutorial: hide the box without starting the follow-up match
  cancel() { this.finished = true; show("tip", false); }
  tick(player, keys) {
    if (this.finished) return;
    const s = STEPS[this.i];
    this.t++;
    if (this.after > 0) { if (--this.after === 0) this.#next(player); return; }
    const ok = s.timed ? this.t >= s.timed : this.t > MIN_SHOW && s.done(player, this.ctx, keys);
    if (ok) {
      if (s.timed) return this.#next(player);
      $("tiptext").innerHTML = "✅ " + (s.after || "Nice!");
      $("tip").classList.add("ok");
      this.after = AFTER;
    }
  }
  #next(player) {
    this.i++; this.t = 0; this.ctx = {};
    if (this.i >= STEPS.length) return this.finish();
    const s = STEPS[this.i];
    $("tip").classList.remove("ok");
    $("tiptext").innerHTML = s.text;
    $("tipstep").textContent = `${this.i + 1} / ${STEPS.length}`;
    if (player) s.start?.(player, this.ctx);
    else this.pendingStart = s.start;
  }
  // first step's start() needs the player, which arrives with the first tick
  prime(player) { if (this.pendingStart) { this.pendingStart(player, this.ctx); this.pendingStart = null; } }
  finish() {
    if (this.finished) return;
    this.finished = true; show("tip", false); this.onDone();
  }
}
