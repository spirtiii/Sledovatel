import { arena, check, clean, cmd, fill, note, over, player, until, wait, Y } from "./lib.js";
import { find, possible, start } from "../director.js";
import { rest, spawn, state, today } from "../run.js";
import { id, posing } from "../motion.js";
import { kinds } from "../gore.js";
import { manner, seize } from "../cinema.js";
import { scene } from "../stagecraft.js";
import { GameMode, world } from "@minecraft/server";

// 1.0. Blood, hunger, thirst. feast:pig+rip or nothing for all.
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const place = (p, x, z, yaw = 0) => p.teleport({ x: x + 0.5, y: Y, z: z + 0.5 }, { rotation: { x: 0, y: yaw } });
const gore = () => { const n = {}; for (const e of over().getEntities({ type: "echo:gore" })) { const k = kinds[e.getProperty("echo:kind")]; n[k] = (n[k] ?? 0) + 1; } return n; };
const beasts = (t = "minecraft:pig") => over().getEntities({ type: t });
const items = () => over().getEntities({ type: "minecraft:item" }).filter((e) => e.getComponent("minecraft:item").itemStack.typeId === "minecraft:bone");
const trees = () => { for (let i = 0; i < 14; i++) { const t = i * 2.4, a = 13 + (i % 5) * 3; fill(Math.round(Math.cos(t) * a), Y, Math.round(Math.sin(t) * a), Math.round(Math.cos(t) * a), Y + 4, Math.round(Math.sin(t) * a), "oak_log"); } };
const tries = async (p, r, name) => { for (let i = 0; i < 12; i++) { rest(r); if (start(p, r, find(name))) return true; place(p, 0, 0, i * 50); await wait(5); } return false; };
const watch = async (r, max, f) => { const log = []; for (let n = 0; n < max && r.mode !== "idle"; n++) { const e = r.actor; if (e?.isValid && e.typeId === id) { const k = posing(e); if (log[log.length - 1] !== k) log.push(k); f?.(e, k, n); } await wait(2); } return log; };
async function eat(p, r, herd) {
  place(p, 0, 0); trees();
  if (herd) for (let i = 0; i < herd; i++) over().spawnEntity("minecraft:pig", { x: 9 + (i % 2) * 2, y: Y, z: -3 + i * 2 });
  await wait(10);
  r.m.food = 90;
  if (!check("prey starts", await tries(p, r, "prey"))) return;
  let far = 0, away;
  const log = await watch(r, 1500, (e, k) => { if (k === "maul") away ??= e.location; if (k === "pull" && away) far = Math.max(far, flat(away, e.location)); });
  const g = gore();
  note("eat herd " + (herd ?? 0) + " " + log.join(" ") + " dragged " + far.toFixed(1) + " " + JSON.stringify(g) + " bones " + items().length);
  check("jumps, tears, drags, eats", ["leap", "maul", "pull", "gorge"].every((k) => log.includes(k)), log);
  check("bones and blood stay", g.bones === 1 && g.puddle >= 1 && !g.pig && !g.cow, g);
  check("real bones to pick up", items().length > 0);
  check("he is not hungry any more", r.m.food < 20, r.m.food);
  if (herd) check("one pig of the herd is gone", beasts().length === herd - 1, beasts().length);
}
const cases = {
  async pig(p, r) { await eat(p, r, 4); },
  async own(p, r) { await eat(p, r, 0); check("his own animal does not stay", !beasts().length && !beasts("minecraft:cow").length); },
  // Two pigs, a named one, a calf and nobody else: the player's own farm is not touched.
  async farm(p, r) {
    place(p, 0, 0); trees();
    const l = [0, 1, 2, 3].map((i) => over().spawnEntity("minecraft:pig", { x: 8 + i, y: Y, z: 3 }));
    l[0].nameTag = "Хрюша"; l[1].nameTag = "Пятачок"; l[2].nameTag = "Нюша"; l[3].nameTag = "Борька";
    for (let i = 0; i < 2; i++) over().spawnEntity("minecraft:cow", { x: 8 + i * 2, y: Y, z: -4 });
    await wait(10); r.m.food = 90;
    if (await tries(p, r, "prey")) await watch(r, 1500);
    rest(r); await wait(4);
    check("named and the last two are safe", beasts().length === 4 && beasts("minecraft:cow").length === 2, { pigs: beasts().length, cows: beasts("minecraft:cow").length });
  },
  // Goes up to him while he eats.
  async guard(p, r) {
    place(p, 0, 0); trees(); await wait(5);
    if (!check("guard starts", await tries(p, r, "prey"))) return;
    let looked = 0, dead = false;
    const log = await watch(r, 1700, (e, k) => {
      if (k === "gorge_look") looked = 1;
      if (/^gorge/.test(k)) { const a = p.location, b = e.location, n = flat(a, b); if (n > 1.6) p.teleport({ x: a.x + ((b.x - a.x) / n) * 0.35, y: Y, z: a.z + ((b.z - a.z) / n) * 0.35 }); }
      if (p.getComponent("minecraft:health").currentValue <= 0) dead = true;
    });
    dead ||= p.getComponent("minecraft:health").currentValue <= 0;
    note("guard " + log.join(" ") + " dead " + dead);
    check("he warns and then takes whoever has come", looked && dead, log);
    await wait(10); p.respawn(); await wait(10);
  },
  async trail(p, r) {
    place(p, 0, 0); trees(); await wait(5);
    if (!check("remains starts", await tries(p, r, "remains"))) return;
    await wait(30);
    const g = gore(), b = over().getEntities({ type: "echo:gore" }).find((e) => kinds[e.getProperty("echo:kind")] === "bones");
    check("a trail to the bones", g.smear >= 1 && g.bones === 1 && g.puddle >= 1, g);
    check("not in front of the eyes", b && flat(b.location, p.location) > 6, b && flat(b.location, p.location));
    if (b) p.teleport({ x: b.location.x + 1, y: Y, z: b.location.z + 1 });
    const log = await watch(r, 500);
    check("he looks at whoever has found it", log.includes("stare"), log);
  },
  async drink(p, r) {
    place(p, 0, 0); trees(); fill(-14, Y - 1, 8, -4, Y - 1, 16, "water"); await wait(10);
    r.m.water = 90; r.m.food = 10;
    check("knows the water", possible(scene(p, r), find("thirst")));
    if (!check("thirst starts", await tries(p, r, "thirst"))) return;
    let edge = 9;
    const log = await watch(r, 1200, (e, k) => { if (k === "lap") { const v = e.location; edge = Math.min(edge, Math.max(-14 - v.x, v.x + 3, 8 - v.z, v.z - 17, 0)); } });
    note("drink " + log.join(" ") + " edge " + edge.toFixed(2) + " water " + r.m.water);
    check("drinks at the edge and is satisfied", log.includes("lap") && edge < 1.6 && r.m.water < 60, { log, edge });
    fill(-14, Y - 1, 8, -4, Y - 1, 16, "grass_block");
  },
  // Not hungry: does not come by himself. Hungry: may.
  async need(p, r) {
    place(p, 0, 0); r.m.food = 10; const c = scene(p, r);
    check("not when he is full", !possible(c, find("prey")) && possible(c, find("prey"), false));
    r.m.food = 80; check("when he is hungry", possible(scene(p, r), find("prey")));
    r.k.seen.prey = today(); r.k.recent = ["prey"]; check("and again the same day", possible(scene(p, r), find("prey")));
    r.m.gore = false; check("not for those who do not want blood", !possible(scene(p, r), find("prey"))); r.m.gore = true;
    r.m.soft = true; check("not without sharp effects", !possible(scene(p, r), find("prey"))); r.m.soft = false;
  },
};
// What the victim, the friend beside him and the world get.
async function tear(p, r, kind, o = {}) {
  place(p, 0, 0); const q = player(4.5, Y, 3.5, GameMode.Survival, "Друг"); state(q).m.quiet = true; await wait(10);
  r.m.gore = o.gore ?? true; r.m.soft = !!o.soft; r.m.hard = o.hard ?? 1;
  const e = spawn(p, r, o.form ?? 2, { x: 0.5, y: Y, z: 4.5 }, "event", 60);
  const c = scene(p, r), g = seize(c, e, kind, { lethal: o.lethal ?? true });
  r.play = { id: "test", g, wake: 0, end: r.now + 500 };
  let seen = "", dead = 0, n = 0, s;
  const poses = new Set();
  while (n < 90 && !dead) { if (e.isValid) poses.add(posing(e)); if (p.getComponent("minecraft:health").currentValue <= 0) dead = n; n++; await wait(4); }
  s = gore();
  note(kind + " " + JSON.stringify(o) + " " + [...poses].join(" ") + " dead " + dead + " " + JSON.stringify(s));
  if (dead) { await wait(10); p.respawn(); await wait(10); }
  check(kind + ": the friend is alive", q.getComponent("minecraft:health").currentValue === 20);
  const out = { poses, dead, s, free: p.inputPermissions.isPermissionCategoryEnabled(5) };
  q.disconnect?.(); r.m.gore = true; r.m.soft = false; r.m.hard = 1; void seen; await wait(5);
  return out;
}
for (const k of ["rip", "behead"]) {
  cases[k] = async (p, r) => { const t = await tear(p, r, k); check(k + " kills and leaves blood", t.poses.has(k) && t.dead && t.s.puddle && t.s.splash >= 2, t.s); };
  cases[k + "_off"] = async (p, r) => { const t = await tear(p, r, k, { gore: false }); check(k + " is replaced without blood", !t.poses.has(k) && !t.s.puddle && !t.s.splash, t.s); };
  cases[k + "_mild"] = async (p, r) => { const t = await tear(p, r, k, { hard: 0 }); check(k + " does not happen when a catch does not kill", !t.poses.has(k) && !t.dead); };
}
cases.beasts = async (p, r) => { for (const form of [0, 1, 11, 12]) for (const k of ["rip", "behead"]) { const t = await tear(p, r, k, { form }); check(k + " by " + form, t.poses.has(k) && t.dead); r.m.quiet = true; cmd("kill @e[type=echo:gore]"); } };
export default async function (arg = "") {
  globalThis.WILD = true;
  await arena(40);
  world.setAbsoluteTime(24000 * 50 + 15000);
  for (const s of ["naturalregeneration false", "keepinventory true", "doimmediaterespawn true", "domobspawning false"]) cmd("gamerule " + s);
  const p = player(0.5, Y, 0.5, GameMode.Survival), r = state(p);
  p.setSpawnPoint({ dimension: over(), x: 0, y: Y, z: 0 });
  await wait(10);
  const list = arg ? arg.split("+") : Object.keys(cases);
  for (const n of list) {
    if (!cases[n]) { check("no case " + n, false); continue; }
    r.m.quiet = true; r.m.started = today() - 9; r.m.hard = 1; r.m.fled = true; p.getComponent("minecraft:health").resetToMaxValue();
    try { await cases[n](p, r); } catch (e) { check(n, false, String(e) + e.stack); }
    rest(r); clean(); for (const e of over().getEntities()) if (e.typeId !== "minecraft:player") try { e.remove(); } catch {}
    fill(-30, Y, -30, 30, Y + 5, 0, "air"); fill(-30, Y, 1, 30, Y + 5, 30, "air"); await wait(8);
  }
  void [manner, until];
}
