import { arena, check, cmd, fill, log, note, over, player, set, until, wait, Y } from "./lib.js";
import { house } from "./replica.js";
import { rest, state, today, sessions } from "../run.js";
import { find } from "../director.js";
import { spots, portrait, packMind } from "../memory.js";
import { active } from "../motion.js";
import { stage, stages, journal } from "../story.js";
import { inside } from "../house.js";
import { world, GameMode } from "@minecraft/server";

// The real loop of the add-on, only the clock is wound: every day a morning at home, work, an evening and a night.
// argument: first-last day
export default async function (arg = "1-8") {
  globalThis.ItemStack = (await import("@minecraft/server")).ItemStack;
  const [from, to] = arg.split("-").map(Number);
  await arena(60);
  cmd("tickingarea add circle 0 180 0 4 wide");
  house(-20, -20);
  for (const [x, z] of [[4, -14], [12, -6], [14, 8], [-8, 14], [-24, 4], [6, 20], [24, 20], [-14, 25], [24, -20], [34, 2], [-30, -30]]) {
    fill(x - 2, Y + 4, z - 2, x + 2, Y + 6, z + 2, "oak_leaves");
    fill(x, Y, z, x, Y + 5, z, "oak_log");
  }
  for (let i = 0; i < 4; i++) over().spawnEntity("minecraft:" + ["sheep", "cow", "pig", "sheep"][i], { x: 3 + i * 2, y: Y, z: 9 });
  world.setAbsoluteTime(24000 * 100 + 200);
  const p = player(0.5, Y, 0.5, GameMode.Survival), r = state(p), m = r.m, k = r.k;
  await wait(10);
  m.long = true;
  m.hard = 0;
  m.started = today() - from + 1;
  if (from > 6) { k.trust = 45; k.anger = 20; }
  const seen = {}, states = {}, wrong = [];
  let lastMode = "", hunts = 0, worst = 0, asked = 0, nights = 0;
  const track = () => {
    const n = today() - m.started + 1, id = r.mode === "event" ? "event:" + r.play?.id : r.mode;
    if (id !== lastMode && r.mode !== "idle") seen[id] = (seen[id] ?? 0) + 1;
    lastMode = id;
    states[k.state] = (states[k.state] ?? 0) + 1;
    if (r.ask) asked = 1;
    if (n < 3 && !["idle", "watch", "away"].includes(r.mode) && r.play?.id !== "tree_shadow" && r.mode !== "event") wrong.push("day " + n + " " + id);
    if (n < 3 && r.mode === "event" && r.play && r.play.id !== "tree_shadow") wrong.push("day " + n + " " + id);
    if (n < 7 && ["hide", "search"].includes(r.mode)) wrong.push("hunt on day " + n);
    if (["hide", "search"].includes(r.mode)) hunts++;
    const h = r.play && find(r.play.id);
    if (h && h.day > n) wrong.push(h.id + " too early on " + n);
    if (n < 3 && r.ask) wrong.push("question on day " + n);
  };
  const walk = async (x, z, ticks) => {
    p.moveToLocation({ x, y: p.location.y, z }, { speed: 1 });
    for (let i = 0; i < ticks; i += 4) { track(); await wait(4); }
  };
  const t0 = Date.now(), s0 = r.now;
  for (let n = from; n <= to; n++) {
    world.setAbsoluteTime(24000 * (100 + n - from) + 500);
    p.teleport({ x: -13.5, y: Y + 1, z: -15.5 });
    p.getComponent("minecraft:health")?.resetToMaxValue();
    await wait(6);
    p.teleport({ x: 0.5, y: Y, z: 0.5 });
    k.stage >= 4 && (m.entered = true);
    r.next = r.now + 2;
    await walk(8, 6, 50);
    const f = p.location;
    p.breakBlock({ x: Math.floor(f.x) + 1, y: Y - 1, z: Math.floor(f.z) + 1 });
    await wait(26);
    p.stopBreakingBlock();
    await walk(-6, 10, 24);
    if (locked(r)) await until(() => (track(), !locked(r)), 60, 4);
    rest(r);
    // Evening: the usual hour of coming home.
    world.setAbsoluteTime(24000 * (100 + n - from) + 13400);
    r.retry = 0;
    p.teleport({ x: 2.5, y: Y, z: -2.5 });
    r.left = r.now - 999;
    r.next = r.now + 14;
    await walk(-6, -6, 26);
    p.teleport({ x: -15.5, y: Y + 1, z: -16.5 });
    p.interactWithBlock({ x: -14, y: Y + 1, z: -15 });
    await wait(6);
    p.interactWithBlock({ x: -18, y: Y + 1, z: -15 });
    let slept = false;
    for (let i = 0; i < 60; i += 4) { track(); slept = slept || p.isSleeping; await wait(4); }
    if (slept) nights++;
    r.ask = 0;
    rest(r);
    const text = journal(m, today(), k);
    if (!text.includes(stages[stage(n)].name) || /undefined|NaN/.test(text)) wrong.push("journal " + n);
    worst = Math.max(worst, packMind(k).length);
    if (m.copy && !r.job) log("  day " + n + " copy stage " + k.stage);
  }
  note("days " + arg + " · " + Object.entries(seen).map(([a, b]) => a + (b > 1 ? "×" + b : "")).join(", "));
  note("states " + JSON.stringify(states) + " trust " + k.trust.toFixed(0) + " anger " + k.anger.toFixed(0) + " envy " + k.envy.toFixed(0) + " portrait " + portrait(k, m));
  note("ticks per second " + (((r.now - s0) * 4) / ((Date.now() - t0) / 1000)).toFixed(1) + ", mind " + worst + " characters, home " + JSON.stringify(m.home) + " stage " + k.stage + " asked " + asked + " hunts " + hunts + " nights " + nights + " spots " + k.spots.map((s) => s.k + ":" + s.n.toFixed(1)).join(","));
  check("the order of days is kept", !wrong.length, [...new Set(wrong)].slice(0, 6));
  check("something happens", Object.keys(seen).length >= 3, seen);
  // A simulated player does not raise the event of touching a chest or a door, only the bed is learned here.
  check("he learns the bed", k.spots.some((s) => s.k === "bed" && s.n > 2), k.spots);
  if (from <= 5 && to >= 7) check("finds the house by himself or waits for a bed", !m.home || inside(m.home, { x: -15.5, y: Y + 1, z: -16.5 }), m.home);
  if (from >= 9) check("knows the roads", Object.keys(m.trails).length > 3);
  // He is still in bed, and a new night scene may begin at any tick: what is asked here is whether the old ones have left something.
  m.quiet = true;
  rest(r);
  await wait(6);
  const a = active();
  check("no leaks", a.plans === 0 && a.slides === 0 && sessions.size === 1 && a.styles <= 2, a);
  check("nobody is left", !over().getEntities({ type: "echo:witness" }).length && !over().getEntities({ tags: ["echo.temporary"] }).length);
  void spots; void set;
}
const locked = (r) => ["hide", "search", "scare", "flash"].includes(r.mode);
