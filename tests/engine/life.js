import { arena, check, clean, cmd, fill, note, over, player, until, wait, Y } from "./lib.js";
import { chase, find, possible, start } from "../director.js";
import { onWay, packRoads, readRoads, fresh } from "../memory.js";
import { fierce, phaseOf, rest, state, today } from "../run.js";
import { posing, id } from "../motion.js";
import { fate, hurt, wound } from "../cinema.js";
import { house } from "./replica.js";
import { scene } from "../stagecraft.js";
import { BlockPermutation, GameMode, world } from "@minecraft/server";

// 1.1. Roads from home, the days of the frightening game, and what he does with what he knows. life:roads+waylay
const hp = (p) => p.getComponent("minecraft:health")?.currentValue ?? 0;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const place = (p, x, z, yaw = 0) => p.teleport({ x: x + 0.5, y: Y, z: z + 0.5 }, { rotation: { x: 0, y: yaw } });
const line = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 5); return Array.from({ length: n + 1 }, (_, i) => ({ x: Math.round(x0 + ((x1 - x0) * i) / n) + 0.5, y: Y, z: Math.round(z0 + ((z1 - z0) * i) / n) + 0.5 })); };
// The step of a person who runs: 5.6 blocks a second.
async function walk(p, to, speed = 1.0, stop) {
  for (let i = 0; i < 400; i++) {
    const a = p.location, k = flat(a, to);
    if (k < 0.6 || stop?.()) return;
    const yaw = (-Math.atan2(to.x - a.x, to.z - a.z) * 180) / Math.PI;
    p.teleport({ x: a.x + ((to.x - a.x) / k) * Math.min(k, speed), y: Y, z: a.z + ((to.z - a.z) / k) * Math.min(k, speed) }, { rotation: { x: 0, y: yaw } });
    await wait(4);
  }
}
const trees = (r = 40) => { for (let i = 0; i < 40; i++) { const t = i * 2.4, q = 7 + (i % 12) * 2.8, x = Math.round(Math.cos(t) * q), z = Math.round(Math.sin(t) * q); if (Math.abs(x) > 2 && q < r) fill(x, Y, z, x, Y + 4, z, "oak_log"); } };
const home = (r) => (r.m.home = { a: { x: -4, y: Y, z: -36 }, b: { x: 4, y: Y + 4, z: -29 } });

const cases = {
  // Walks from home to a mine and back twice, and to a field once.
  async roads(p, r) {
    home(r); r.m.quiet = false; r.m.auto = false; r.next = 1e9; r.m.started = today();
    place(p, 0, -32); await wait(30);
    for (const to of [{ x: 20.5, z: 10.5 }, { x: 20.5, z: 10.5 }, { x: -25.5, z: 5.5 }]) {
      await walk(p, { x: 0.5, z: -20 }); await walk(p, to); await wait(30); await walk(p, { x: 0.5, z: -20 }); await walk(p, { x: 0.5, z: -32 }); await wait(30);
    }
    const t = r.m.trips.map((x) => [Math.round(x.to.x), Math.round(x.to.z), x.n, x.path.length].join(" "));
    note("trips " + JSON.stringify(t) + " roads " + Object.keys(r.m.trails).length + " manner " + JSON.stringify(r.k.manner));
    check("two ways from home, one is usual", r.m.trips.length === 2 && r.m.trips[0].n === 2 && flat(r.m.trips[0].to, { x: 20, z: 10 }) < 6, t);
    check("he watches how the player moves", r.k.manner.n > 20, r.k.manner);
    const x = fresh(); readRoads(x, packRoads(r.m));
    check("roads are read back", x.trips.length === 2 && Object.keys(x.trails).length === Object.keys(r.m.trails).length, x.trips);
    check("and are kept in their own place", typeof p.getDynamicProperty("echo:roads0") === "string");
    r.m.quiet = true;
  },
  // Three days without a single blow.
  async mild(p, r) {
    for (const n of [1, 3]) {
      r.m.started = today() - n + 1; p.getComponent("minecraft:health").resetToMaxValue();
      check("day " + n + " only frightens", !fierce(r) && phaseOf(r) === "scare" && !chase(p, r) && !possible(scene(p, r), find("pursuit"), false));
      wound(p, 0.5); hurt(p, 6); fate(p, r, true); await wait(4);
      check("   and nobody is hurt", hp(p) === 20, hp(p));
      await wait(30);
      r.m.quiet = true;
    }
    trees(); let shown = 0;
    for (let i = 0; i < 6 && !shown; i++) { rest(r); place(p, 0, 0, i * 60); if (start(p, r, find("wrong_beast"))) shown = 1; await wait(4); }
    if (check("a beast is allowed", shown)) {
      let up = 0;
      await until(() => { const e = r.actor; if (e?.isValid) { p.lookAtLocation({ x: e.location.x, y: Y + 1, z: e.location.z }); if (e.typeId === id && !up) up = 1; if (r.now % 40 < 20) p.lookAtLocation({ x: 2 * p.location.x - e.location.x, y: Y + 1.6, z: 2 * p.location.z - e.location.z }); } return r.mode === "idle"; }, 3200, 4);
      check("it gets up and leaves", up && hp(p) === 20 && r.chase < 0, { up, hp: hp(p), chase: r.chase });
    }
    r.m.started = today() - 3;
    check("the fourth day he runs", fierce(r) && phaseOf(r) === "chase" && possible(scene(p, r), find("pursuit"), false));
  },
  // Goes home by the usual way: he is already there.
  async waylay(p, r) {
    home(r); trees(); r.m.started = today() - 4;
    r.m.trips = [{ n: 4, d: today(), to: { x: 0.5, y: Y, z: 34.5 }, path: line(0, -26, 0, 34) }];
    let ok = false;
    for (let i = 0; i < 6 && !ok; i++) { rest(r); place(p, 0, 34, 180); await walk(p, { x: 0.5, z: 28 }); ok = start(p, r, find("waylay")); }
    if (!ok) note("why " + JSON.stringify({ trail: r.trail.slice(-7).map((t) => [t.p.x.toFixed(1), t.p.z.toFixed(1)]), way: onWay(r.m, p.location, { x: 0, y: 0, z: -1 })?.path.slice(0, 5), open: possible(scene(p, r), find("waylay"), false), at: p.location }));
    if (!check("waylay starts", ok)) return;
    const at = { ...r.actor.location }; let far = flat(at, p.location);
    check("in front, not in sight", at.z < p.location.z - 6 && far > 10, { at, far });
    await walk(p, { x: 0.5, z: -26 }, 0.86, () => r.chase > 0 && r.now - r.chase < 60);
    check("he comes out", r.chase > 0, { mode: r.mode, z: p.location.z });
    // And the other way: turns round in time.
    r.chase = -9999; r.m.fled = true;
    ok = false; for (let i = 0; i < 6 && !ok; i++) { rest(r); place(p, 0, 34, 180); await walk(p, { x: 0.5, z: 28 }); ok = start(p, r, find("waylay")); }
    if (!check("waylay starts again", ok)) return;
    p.setRotation({ x: 0, y: 0 }); await walk(p, { x: 0.5, z: 47 }); await walk(p, { x: 30, z: 47 }); await until(() => r.mode === "idle", 800, 4);
    check("whoever has gone round is safe", r.chase < 0, r.chase);
  },
  async day(p, r) {
    home(r); trees(); r.m.started = today() - 9; r.k.copying = today();
    r.k.manner = { n: 400, run: 0.6, duck: 0.2, jump: 0.3, back: 0.2 };
    r.m.trips = [{ n: 4, d: today(), to: { x: 20.5, y: Y, z: 30.5 }, path: line(0, -26, 20, 30) }];
    check("the day of copying", phaseOf(r) === "copy", phaseOf(r));
    let ok = false; for (let i = 0; i < 8 && !ok; i++) { rest(r); place(p, 14, 0, 180 + i * 45); ok = start(p, r, find("your_day")); }
    if (!check("your_day starts", ok)) return;
    const e = r.actor, from = { ...e.location }, poses = new Set(); let high = 0, gone = 0;
    for (let i = 0; i < 200 && e.isValid && gone < 18; i++) { gone = Math.max(gone, flat(e.location, from)); high = Math.max(high, e.location.y - Y); poses.add(posing(e)); p.lookAtLocation({ x: 2 * p.location.x - e.location.x, y: Y + 1.6, z: 2 * p.location.z - e.location.z }); await wait(4); }
    check("he walks the road of the player", gone >= 15 && Number(e.isValid && e.getProperty("echo:form")) === 3, { gone, high });
    note("day: gone " + gone.toFixed(1) + " high " + high.toFixed(1) + " " + [...poses]);
    for (let i = 0; i < 60 && e.isValid; i++) { p.lookAtLocation({ x: e.location.x, y: e.location.y + 1.4, z: e.location.z }); await wait(4); }
    await until(() => r.mode === "idle", 400, 4);
    check("no chase while he only copies", r.chase < 0 && hp(p) === 20);
    r.k.copying = today() - 8;
    check("then he wants to be the only one", phaseOf(r) === "kill", phaseOf(r));
    ok = false; for (let i = 0; i < 8 && !ok; i++) { rest(r); place(p, 14, 0, 180 + i * 45); ok = start(p, r, find("your_day")); }
    if (check("your_day starts again", ok)) { await until(() => { const q = r.actor; if (q?.isValid) p.lookAtLocation({ x: q.location.x, y: q.location.y + 1.4, z: q.location.z }); return r.chase > 0; }, 900, 4); check("and runs after him", r.chase > 0); }
  },
  // Finds the house by the bed, learns enough, builds one part a day and then wants to be the only one.
  async house(p, r) {
    globalThis.ItemStack = (await import("@minecraft/server")).ItemStack; house(-20, -20); r.m.auto = true; r.m.quiet = false; r.next = 1e9;
    world.setAbsoluteTime(24000 * 81 + 1000); r.m.started = today() - 1;
    const indoors = { x: -15.5, y: Y + 1, z: -16.5 };
    p.teleport(indoors); r.k.spots.push({ k: "bed", p: { x: -16, y: Y + 1, z: -17 }, n: 4, d: today() });
    await until(() => ((r.next = 1e9), !!r.m.home), 600, 5);
    if (!check("finds the house on the second day", !!r.m.home, r.m.home)) return;
    for (let i = 0; i < 60; i++) r.m.trails["9/" + i + "/9"] = { p: { x: 45.5, y: i * 5, z: 45.5 }, n: 2 };
    r.m.trips = [{ n: 2, d: today(), to: { x: 0.5, y: Y, z: 20.5 }, path: line(0, 0, 0, 20) }]; r.k.manner.n = 400;
    const log = []; let early = false;
    for (let n = 7; n < 18 && phaseOf(r) !== "kill"; n++) {
      world.setAbsoluteTime(24000 * (79 + n) + 1000);
      p.teleport({ x: -2.5, y: Y, z: -2.5 }, { rotation: { x: 0, y: 0 } });
      r.retry = 0; const was = r.k.stage;
      await until(() => ((r.next = 1e9), r.k.copying !== undefined && (r.k.stage > was || r.k.stage >= 5)), n === 7 ? 1300 : n === 8 ? 1900 : 700, 5);
      if (n === 7 && r.k.copying !== undefined) early = true;
      log.push(n + ":" + phaseOf(r) + r.k.stage);
    }
    note("house " + log.join(" ") + " copy " + JSON.stringify(r.m.copy));
    check("begins only after the seventh day", !early && log[1]?.startsWith("8:copy"), log);
    check("the copy stands, and he wants to be alone", !!r.m.copy && r.k.stage >= 5 && phaseOf(r) === "kill", log);
  },
  // The door holds, but this time he only pretends to leave.
  async door(p, r) {
    r.m.started = today() - 5; r.k.escapes.door = 9; let lurked = 0, caught = 0, tries = 0;
    fill(-3, Y, -3, 3, Y + 3, 3, "stone"); fill(-2, Y, -2, 2, Y + 2, 2, "air");
    const leaf = (open) => { over().setBlockPermutation({ x: 0, y: Y, z: 3 }, BlockPermutation.resolve("minecraft:wooden_door", { upper_block_bit: false, open_bit: open })); over().setBlockPermutation({ x: 0, y: Y + 1, z: 3 }, BlockPermutation.resolve("minecraft:wooden_door", { upper_block_bit: true })); };
    for (; tries < 5 && !lurked; tries++) {
      rest(r); leaf(false); place(p, 0, -1); r.chase = -9999; if (!start(p, r, find("pursuit"))) continue;
      let was = 0; await until(() => { const e = r.actor; if (e?.isValid) { const s = posing(e); if (s === "pound") was = 1; if (was && s === "squat") lurked = 1; } return lurked || r.mode === "idle"; }, 1400, 4);
    }
    if (!check("he pretends to leave", lurked, { tries })) return;
    check("behind the shut door nobody is hurt", hp(p) === 20, hp(p));
    await wait(40); leaf(true); await until(() => (caught = hp(p) < 20) || r.mode === "idle", 700, 4);
    check("an open door brings him back", caught, hp(p));
  },
  // A place where the player has already sat out a chase is looked at.
  async place(p, r) {
    r.m.started = today() - 5; let found = 0;
    fill(-6, Y, 9, 6, Y + 5, 9, "stone");
    r.k.spots.push({ k: "hide", p: { x: 0, y: Y, z: 14 }, n: 5, d: today() });
    for (let i = 0; i < 3; i++) {
      rest(r); p.getComponent("minecraft:health").resetToMaxValue(); place(p, 9, -28); let ok = false; for (let j = 0; j < 6 && !ok; j++) ok = start(p, r, find("pursuit"));
      if (!ok) continue;
      await until(() => r.now - r.chase < 30, 300);
      for (const v of [[9, 12], [0, 14]]) await walk(p, { x: v[0] + 0.5, z: v[1] + 0.5 }, 1.12);
      p.isSneaking = true; let near = 99;
      await until(() => { const e = r.actor; if (e?.isValid) near = Math.min(near, flat(e.location, p.location)); return hp(p) < 20 || r.mode === "idle"; }, 800, 4);
      p.isSneaking = false; if (hp(p) < 20) found++; note("place " + i + " near " + near.toFixed(1) + " hp " + hp(p));
    }
    check("the old hiding place does not help every time", found >= 1, found);
  },
};
export default async function (arg = "") {
  globalThis.WILD = true;
  await arena(56);
  world.setAbsoluteTime(24000 * 50 + 15000);
  cmd("gamerule naturalregeneration false"); cmd("gamerule keepinventory true"); cmd("gamerule doimmediaterespawn true"); cmd("gamerule doinsomnia false"); cmd("gamerule dodaylightcycle false");
  const p = player(0.5, Y, 0.5, GameMode.Survival), r = state(p);
  await wait(10);
  for (const n of arg ? arg.split("+") : Object.keys(cases)) {
    Object.assign(r.m, { quiet: true, hard: 1, wild: true, home: undefined, trips: [], trails: {}, fled: true }); r.m.auto = true; r.chase = -9999; r.k.copying = undefined; r.k.spots = []; r.k.escapes.door = 0;
    p.getComponent("minecraft:health").resetToMaxValue();
    try { await cases[n](p, r); } catch (e) { check(n, false, String(e) + e.stack); }
    rest(r); r.m.quiet = true; clean(); fill(-45, Y, -45, 45, Y + 5, 0, "air"); fill(-45, Y, 1, 45, Y + 5, 45, "air"); await wait(8);
  }
}
