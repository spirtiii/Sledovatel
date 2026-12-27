import { arena, check, clean, cmd, fill, note, over, player, until, wait, Y } from "./lib.js";
import { find, start, chase, pause } from "../director.js";
import { rest, spawn, state, today } from "../run.js";
import { posing, id } from "../motion.js";
import { active } from "../motion.js";
import { BlockPermutation, GameMode, world } from "@minecraft/server";

// 1.0. He runs after the player, looks from behind a tree, walks among cows. pursuit:run+hide or nothing for all.
const at = (p, v, h = 1.5) => p.lookAtLocation({ x: v.x, y: v.y + h, z: v.z });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const hp = (p) => p.getComponent("minecraft:health")?.currentValue ?? 0;
const cows = () => over().getEntities().filter((e) => ["minecraft:cow", "minecraft:sheep", "minecraft:pig"].includes(e.typeId));
function wood() {
  for (let i = 0; i < 26; i++) {
    const t = i * 2.4, r = 9 + (i % 9) * 2.6, x = Math.round(Math.cos(t) * r), z = Math.round(Math.sin(t) * r);
    fill(x, Y, z, x, Y + 4, z, "oak_log");
  }
}
const run = (p, r, name) => { rest(r); p.getComponent("minecraft:health").resetToMaxValue(); return start(p, r, find(name)); };
const tries = async (p, r, name, before) => { for (let i = 0; i < 12; i++) { await before?.(i); if (run(p, r, name)) return true; await wait(5); } return false; };
const place = (p, x, z, yaw = 0) => p.teleport({ x: x + 0.5, y: Y, z: z + 0.5 }, { rotation: { x: 0, y: yaw } });
const seen = (r, log) => { const e = r.actor; if (e?.isValid) { const k = e.typeId === id ? posing(e) : e.typeId.slice(10); if (log[log.length - 1] !== k) log.push(k); } };

const cases = {
  // Runs all the time: nobody catches him.
  async run(p, r) {
    place(p, 0, -30);
    if (!check("run starts", await tries(p, r, "pursuit"))) return;
    let n = 0, near = 99, a = 0;
    for (; n < 420 && r.mode !== "idle"; n++) {
      a += 0.035;
      const c = { x: Math.sin(a) * 30, z: -Math.cos(a) * 30 };
      const k = Math.max(0.1, flat(p.location, c)), v = { x: p.location.x + ((c.x - p.location.x) / k) * Math.min(k, 1.12), y: Y, z: p.location.z + ((c.z - p.location.z) / k) * Math.min(k, 1.12) };
      p.teleport(v); if (r.actor?.isValid && r.now - r.chase < 400) near = Math.min(near, flat(v, r.actor.location));
      await wait(4);
    }
    check("whoever runs is not caught", hp(p) >= 20, { hp: hp(p), near, n });
    note("run " + n + " nearest " + near.toFixed(1));
  },
  // Stands: a wound, and then the end.
  async stand(p, r) {
    place(p, 0, 0);
    if (!check("stand starts", await tries(p, r, "pursuit"))) return;
    let first = 0, dead = 0, low = 20, since = 0;
    for (let n = 0; n < 900 && !dead; n++) { since ||= r.chase > 0 && r.actor?.isValid ? n : 0; const h = hp(p); if (h <= 0) dead = n; else { if (h < 20 && !first) first = n; low = Math.min(low, h); } await wait(2); }
    check("the first blow takes a half and does not kill", first && low <= 10 && low > 0, { first, low });
    check("the second one is the end", dead && dead - first > 15, { first, dead });
    note("stand: started " + since + " wounded " + first / 10 + " dead " + dead / 10);
    await wait(20); p.respawn(); await wait(20);
  },
  // Round the corner and down.
  async hide(p, r) {
    fill(-6, Y, 9, 6, Y + 5, 9, "stone"); fill(-6, Y, 9, -6, Y + 5, 15, "stone"); fill(6, Y, 9, 6, Y + 5, 15, "stone");
    place(p, 9, -28);
    if (!check("hide starts", await tries(p, r, "pursuit"))) return;
    await until(() => r.chase === r.now || r.m.fled, 300);
    for (const v of [[9, 6], [9, 12], [7, 17], [3, 17], [0, 14]]) for (let i = 0; i < 60 && flat(p.location, { x: v[0] + 0.5, z: v[1] + 0.5 }) > 0.7; i++) { const b = p.location, k = flat(b, { x: v[0] + 0.5, z: v[1] + 0.5 }); p.teleport({ x: b.x + ((v[0] + 0.5 - b.x) / k) * Math.min(k, 1.12), y: Y, z: b.z + ((v[1] + 0.5 - b.z) / k) * Math.min(k, 1.12) }); await wait(4); }
    p.isSneaking = true;
    const way = [];
    const n = await until(() => { const e = r.actor; if (e?.isValid) way.push([Math.round(e.location.x), Math.round(e.location.z), hp(p)].join(" ")); return r.mode === "idle"; }, 1700, 20);
    note("hide: way " + JSON.stringify(way.slice(-40))); note("hide: ended " + n + " hp " + hp(p));
    check("a hidden one lives or is wounded at most", hp(p) > 0, hp(p));
    p.isSneaking = false;
  },
  // A hut with a shut door which nobody has called his home.
  async door(p, r) {
    fill(-3, Y, -3, 3, Y + 3, 3, "stone"); fill(-2, Y, -2, 2, Y + 2, 2, "air"); over().setBlockPermutation({ x: 0, y: Y, z: 3 }, BlockPermutation.resolve("minecraft:oak_door".replace("oak", "wooden"), { upper_block_bit: false })); over().setBlockPermutation({ x: 0, y: Y + 1, z: 3 }, BlockPermutation.resolve("minecraft:wooden_door", { upper_block_bit: true }));
    for (let i = 0; i < 2; i++) {
      place(p, 0, -1);
      if (!check("door starts", await tries(p, r, "pursuit"))) return;
      const log = [], n = await until(() => (seen(r, log), r.mode === "idle"), 1300, 4);
      note("door: ended " + n + " hp " + hp(p) + " " + log.join(" ")); check("a shut door holds him", hp(p) >= 20 && log.includes("pound"), { hp: hp(p), log });
    }
    const b = over().getBlock({ x: 0, y: Y, z: 3 }); b.setPermutation(b.permutation.withState("open_bit", true));
    if (!check("open door starts", await tries(p, r, "pursuit"))) return;
    await until(() => hp(p) < 20 || r.mode === "idle", 1300, 4); check("an open one does not", hp(p) < 20, hp(p));
  },
  // Fights back.
  async hit(p, r) {
    place(p, 0, 0);
    if (!check("hit starts", await tries(p, r, "pursuit"))) return;
    let hits = 0, poses = [];
    for (let n = 0; n < 700 && r.mode !== "idle" && hits < 3; n++) { const e = r.actor; if (e?.isValid && r.m.fled) { at(p, e.location, 1); seen(r, poses); if (flat(p.location, e.location) < 3.4 && posing(e) !== "recoil" && p.attackEntity(e)) hits++; } await wait(2); }
    check("a blow throws him back", hits && poses.includes("recoil"), { hits, poses });
  },
  async peek(p, r) {
    place(p, 0, 0);
    wood(); await wait(6);
    if (!check("peek starts", await tries(p, r, "tree_peek", (i) => place(p, 0, 0, i * 70)))) return;
    const log = [], way = [];
    let looks = 0, wait_ = 0;
    for (let n = 0; n < 1100 && r.mode !== "idle"; n++) {
      seen(r, log);
      const e = r.actor;
      if (e?.isValid && r.play?.id === "tree_peek") {
        const s = posing(e);
        if (/^peek/.test(s)) { if (++wait_ === 14) { at(p, e.location, 1.4); looks++; way.push(+flat(p.location, e.location).toFixed(0)); } }
        else { if (wait_ && s === "none") { const v = p.getViewDirection(); p.lookAtLocation({ x: p.location.x - v.x * 9, y: Y + 1.6, z: p.location.z - v.z * 9 }); wait_ = 0; } }
      }
      if (r.chase > 0 && r.now - r.chase < 5) log.push("CHASE");
      await wait(2);
    }
    check("looks out and hides slowly", log.some((s) => /^peek/.test(s)) && log.some((s) => /^hide_/.test(s)), log);
    note("peek looks " + looks + " at " + way + " " + [...new Set(log)].join(" "));
  },
  async cow(p, r, herd) {
    place(p, 0, 0);
    if (herd) for (let i = 0; i < 4; i++) over().spawnEntity("minecraft:cow", { x: 11 + (i % 2) * 2, y: Y, z: -2 + i * 2 });
    await wait(10);
    if (!check("cow starts", await tries(p, r, "wrong_beast", (i) => place(p, 0, 0, i * 60)))) return;
    const log = [], range = [], miss = []; let best = -1;
    let faced = 0, turned = 0, hid = 0, beast = r.actor;
    for (let n = 0; n < 1300 && r.mode !== "idle"; n++) {
      seen(r, log);
      const e = r.actor, own = e?.isValid && e.typeId === id;
      if (e?.isValid && !own) {
        const cycle = n % 90;
        if (cycle < 45) { if (cycle % 5 === 0) at(p, e.location, 0.9); if (cycle === 0) best = -1; if (cycle < 26) { const v = e.getViewDirection(), k = flat(e.location, p.location) || 1; best = Math.max(best, (v.x * (p.location.x - e.location.x) + v.z * (p.location.z - e.location.z)) / k); } if (cycle === 26) { faced++; if (best > 0.7) turned++; else miss.push(best.toFixed(2)); } if (cycle === 44 && cows().some((q) => q.id !== e.id && flat(q.location, p.location) < flat(e.location, p.location) && flat(q.location, e.location) < 4)) hid++; }
        else if (cycle === 45) { p.lookAtLocation({ x: 2 * p.location.x - e.location.x, y: Y + 1.6, z: 2 * p.location.z - e.location.z }); range.push(+flat(p.location, e.location).toFixed(1)); }
      }
      await wait(2);
    }
    void beast;
    check("it looks at the player", faced && turned >= faced * 0.6, { faced, turned, miss });
    check("it gets up in the end", log.includes("unfold"), log);
    note("cow " + (herd ? "in a herd" : "alone") + " range " + range + " hid " + hid + " " + log.join(" "));
  },
  async herd(p, r) { await cases.cow(p, r, true); },
  // The show map and the usual game: what happens after an ordinary scare.
  async after(p, r) {
    wood(); place(p, 0, 0); r.show = true;
    let done = 0, chased = 0;
    for (let i = 0; i < 3; i++) {
      const was = r.chase; r.m.hard = 0;
      if (!(await tries(p, r, ["row", "two", "crouch_reply", "faceless", "porter"][i % 5]))) continue;
      done++; let ids = ""; await until(() => { if (r.play && !ids.endsWith(r.play.id)) ids += " " + r.play.id; return false || r.mode === "idle" || r.chase !== was; }, 1400, 4);
      if (r.chase !== was) chased++; else note("not after " + i + " " + r.mode + ids);
      rest(r); await wait(5);
    }
    note("after " + chased + "/" + done);
    check("a fright goes on as a chase", done >= 2 && chased >= 1, { done, chased });
  },
  // Five minutes of the first day and the fourth night, nothing is started by hand.
  async day1(p, r) {
    wood(); place(p, 0, 0); r.m.hard = 0; r.m.started = today(); r.m.quiet = false;
    const from = r.now, log = [], until_ = async (steps, label) => { const s = r.now; let was = "idle"; for (; r.now - s < steps; ) { const m = r.mode === "event" ? r.play?.id : r.mode; if (m !== was && r.mode !== "idle") log.push(label + Math.round((r.now - s) / 5) + "s:" + m); was = m; if (hp(p) < 8) p.getComponent("minecraft:health").resetToMaxValue(); if (r.now % 9 === 0) p.setRotation({ x: 0, y: (r.now * 7) % 360 - 180 }); await wait(4); } };
    world.setAbsoluteTime(24000 * 60 + 1000); r.m.started = today();
    await until_(1500, "day ");
    note("first day " + log.join(", "));
    check("the first event is within five minutes", log.length && +log[0].match(/(\d+)s/)[1] <= 300, log);
    check("something every minute or two", log.length >= 2, log); void from;
    check("the first day nobody runs", !log.some((x) => /:pursuit|:hide/.test(x)) && hp(p) === 20, log);
  },
  async night1(p, r) {
    wood(); place(p, 0, 0); r.m.hard = 0; r.m.started = today(); r.m.quiet = false;
    const from = r.now, log = [], until_ = async (steps, label) => { const s = r.now; let was = "idle"; for (; r.now - s < steps; ) { const m = r.mode === "event" ? r.play?.id : r.mode; if (m !== was && r.mode !== "idle") log.push(label + Math.round((r.now - s) / 5) + "s:" + m); was = m; if (hp(p) < 8) p.getComponent("minecraft:health").resetToMaxValue(); if (r.now % 9 === 0) p.setRotation({ x: 0, y: (r.now * 7) % 360 - 180 }); await wait(4); } };
    world.setAbsoluteTime(24000 * 60 + 12600); r.m.started = today() - 3;
    await until_(1300, "night ");
    note("fourth night " + log.join(", "));
    check("he runs after the player the fourth night", r.m.chased === today(), { chased: r.m.chased, today: today(), log }); void from;
  },
};
export default async function (arg = "") {
  globalThis.WILD = true;
  await arena(50);
  world.setAbsoluteTime(24000 * 50 + 15000);
  cmd("gamerule naturalregeneration false"); cmd("gamerule keepinventory true"); cmd("gamerule doimmediaterespawn true"); cmd("gamerule doinsomnia false");
  const p = player(0.5, Y, 0.5, GameMode.Survival), r = state(p);
  p.setSpawnPoint({ dimension: over(), x: 0, y: Y, z: 0 });
  await wait(10);
  r.m.quiet = true; r.m.started = today() - 9;
  const list = arg ? arg.split("+") : Object.keys(cases);
  for (const n of list) {
    if (!cases[n]) { check("no case " + n, false); continue; }
    r.m.hard = 1; r.m.quiet = true; r.m.fled = false; r.show = false;
    try { await cases[n](p, r); } catch (e) { check(n, false, String(e) + e.stack); }
    rest(r); r.m.quiet = true; clean(); fill(-34, Y, -34, 34, Y + 5, 0, "air"); fill(-34, Y, 1, 34, Y + 5, 34, "air"); await wait(8);
  }
  const a = active();
  check("no plans left", !a.plans && !a.slides, a);
  void [spawn, chase, pause];
}
