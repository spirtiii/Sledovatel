import { arena, check, clean, cmd, fill, note, over, player, set, until, wait, Y } from "./lib.js";
import { go, halt, form } from "../motion.js";
import { gaits } from "../poses.js";
import { spawn, state, rest, today } from "../run.js";
import { scene } from "../stagecraft.js";
import { bathe, molten } from "../lava.js";
import { pursue } from "../pursuit.js";

// Ladders, vines, walls, holes one block high, water, lava, blows. climb:ladder+hole or nothing for all.
const trait = (e, n) => Number(e.getProperty("echo:" + n) ?? 0);
const W = (x, z, y = Y) => ({ x: x + 0.5, y, z: z + 0.5 });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function trip(name, from, to, o = {}) {
  const e = over().spawnEntity("echo:witness", from), used = {}; form(e, o.form ?? 3);
  let s = "go", last = e.location, jump = 0, inside = 0, high = -99;
  const n = await until(() => {
    const a = e.location; jump = Math.max(jump, Math.hypot(a.x - last.x, a.y - last.y, a.z - last.z)); last = a; high = Math.max(high, a.y - Y);
    const b = over().getBlock({ x: Math.floor(a.x), y: Math.floor(a.y + 0.3), z: Math.floor(a.z) }); if (b && /stone$|planks/.test(b.typeId)) inside++;
    const k = gaits[trait(e, "gait")]; used[k] = (used[k] ?? 0) + 1;
    s = go(e, to, 0.85, { climb: 20, squeeze: true }); return s !== "go";
  }, 700, 4);
  check(name, s === "here" && !inside && jump < 1.6 && (!o.by || o.by.some((k) => used[k] > 1)), { s, at: e.location, to, inside, jump, used });
  note(name + " " + n + " ticks, highest " + high.toFixed(1) + " " + JSON.stringify(used)); halt(e); e.remove();
}
const cases = {
  async ladder() {
    fill(-20, Y, 5, -12, Y + 7, 9, "stone"); fill(-16, Y, 4, -16, Y + 7, 4, 'ladder ["facing_direction"=2]'); await wait(4);
    await trip("up a ladder", W(-16, -2), W(-16, 7, Y + 8), { by: ["climb"] });
    await trip("down a ladder", W(-16, 7, Y + 8), W(-16, -2), { by: ["climb"] });
  },
  async vine() {
    fill(-6, Y, 5, 2, Y + 9, 9, "stone"); fill(-2, Y, 4, -2, Y + 9, 4, 'vine ["vine_direction_bits"=1]'); await wait(4);
    await trip("up a vine", W(-2, -2), W(-2, 7, Y + 10), { by: ["climb"] });
  },
  async wall() {
    // Somebody has built himself up: a column of twelve blocks.
    fill(12, Y, 6, 13, Y + 11, 7, "stone"); await wait(4);
    await trip("up a column", W(12, -2), W(12, 6, Y + 12), { by: ["climb"] });
    await trip("up a column, crawler", W(12, -2), W(12, 6, Y + 12), { by: ["wall"], form: 1 });
  },
  async hole() {
    for (const [x, y] of [[-20, 0], [0, 1]]) { fill(x - 5, Y, -14, x + 5, Y + 4, -6, "stone"); fill(x - 4, Y, -13, x + 4, Y + 3, -7, "air"); set(x, Y + y, -6, "air"); }
    fill(16, Y, -14, 24, Y + 3, -6, "stone"); fill(20, Y, -14, 20, Y, -6, "air"); fill(20, Y, -10, 24, Y, -10, "air"); await wait(4);
    fill(25, Y, -12, 28, Y + 3, -8, "stone"); fill(25, Y, -11, 27, Y + 2, -9, "air"); fill(29, Y, -14, 32, Y + 3, -6, "stone"); fill(30, Y, -14, 30, Y + 1, -6, "air"); await wait(4);
    await trip("through a hole at the floor", W(-20, 0), W(-20, -10), { by: ["belly"] });
    await trip("through a window", W(0, 0), W(0, -10), { by: ["belly"] });
    await trip("a tunnel with a turn", W(20, 0), W(26, -10), { by: ["belly"] });
    await trip("a passage 1 by 2 on foot", W(30, 0), W(30, -17));
  },
  async swim() {
    fill(-30, Y, 14, 30, Y, 14, "stone"); fill(-30, Y - 2, 15, 30, Y - 1, 26, "water"); fill(-30, Y, 14, 30, Y, 14, "air"); await wait(4);
    await trip("across the water", W(0, 11), W(0, 30), { by: ["swim"] });
  },
  async lava() {
    const p = player(0.5, Y, 12.5), r = state(p); r.m.quiet = true; r.m.fled = true; r.m.started = today() - 9; await wait(10);
    fill(-3, Y - 3, -3, 3, Y - 1, 3, "stone"); fill(-2, Y - 2, -2, 2, Y - 1, 2, "lava"); await wait(6);
    const e = spawn(p, r, 0, W(0, -5), "event", 200), log = []; const c = scene(p, r), pit = molten(over(), W(0, -3), p.location);
    check("he sees the lava on the way", !!pit, pit);
    r.play = { id: "test", g: (function* () { yield* bathe(c, e, p, pit); yield 1; yield* pursue(c, e); })(), wake: 0, end: r.now + 600 };
    let low = 99, back = 0, near = 99;
    for (let n = 0; n < 160 && r.mode !== "idle" && e.isValid; n++) { const a = e.location, k = trait(e, "pose"); if (log[log.length - 1] !== k) log.push(k); low = Math.min(low, a.y - Y); if (low < -1.5 && a.y >= Y - 0.1 && !back) back = n; if (back) near = Math.min(near, flat(a, p.location)); if (p.getComponent("minecraft:health").currentValue < 20) break; await wait(4); }
    check("goes under and climbs out", low < -1.5 && back, { low, back, log });
    check("runs after the player afterwards", near < 3, { near }); note("lava: out after " + back / 5 + " s, nearest " + near.toFixed(1)); rest(r);
  },
  async tough() {
    const p = player(0.5, Y, 0.5), r = state(p); r.m.quiet = true; await wait(10); const e = spawn(p, r, 0, W(0, 2), "event", 200), h = () => e.getComponent("minecraft:health").currentValue;
    r.play = { id: "test", g: (function* () { for (;;) yield 1; })(), wake: 0, end: r.now + 600 };
    const full = h(); check("four thousand", full === 4000, full);
    p.lookAtLocation({ x: 0.5, y: Y + 1.2, z: 2.5 }); await wait(4); p.attackEntity(e); await wait(12);
    check("a blow is felt", h() < full && h() > full - 60, h()); const was = h(), at = e.location;
    e.applyDamage(500, { cause: "lava" }); e.applyDamage(500, { cause: "fall" }); await wait(12); check("lava and falls do nothing", h() === was, h()); check("a blow does not move him", flat(at, e.location) < 0.6, e.location); rest(r);
  },
};
export default async function (arg) {
  await arena(40);
  for (const k of arg ? arg.split("+") : Object.keys(cases)) { note(k); try { await cases[k](); } catch (x) { check(k, false, String(x) + x.stack); } clean(); cmd("kill @e[type=echo:witness]"); await wait(4); }
}
