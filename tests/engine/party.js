import { arena, check, clean, cmd, fill, log, note, over, player, until, wait, Y } from "./lib.js";
import { find, possible, start } from "../director.js";
import { scene } from "../stagecraft.js";
import { rest, spawn, state, today } from "../run.js";
import { held, release, seize } from "../cinema.js";
import { posing } from "../motion.js";
import { hunt } from "../hunt.js";
import { others, quit, taken } from "../company.js";
import { looks } from "../stalking.js";
import { InputPermissionCategory as I, system, world } from "@minecraft/server";

// Three friends in one world: every scene for a company, the games, being caught, being freed, leaving in the middle.
// argument: name+name:options   options: soft, hard, abort. Without names — all of them; part/parts takes a share.
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const turn = (p, v, h = 1.3) => { const a = p.getHeadLocation(), x = v.x - a.x, y = v.y + h - a.y, z = v.z - a.z; p.setRotation({ x: (-Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, y: (-Math.atan2(x, z) * 180) / Math.PI }); };
const walk = (p, v, speed = 1) => p.moveToLocation({ x: v.x, y: p.location.y, z: v.z }, { speed });
const free = (p) => [I.Camera, I.Movement, I.Jump, I.Sneak].every((x) => p.inputPermissions.isPermissionCategoryEnabled(x));
const hp = (p) => p.getComponent("minecraft:health")?.currentValue ?? 0;
const body = (r) => (r.actor?.isValid ? r.actor : r.extras.find((e) => e.isValid));
// Everything they are told: in the chat and above the hotbar.
const told = new Map();
const heard = (p, re) => (told.get(p.id) ?? []).some((s) => re.test(s));
function listen(p) {
  const me = Object.getPrototypeOf(p), find = (o, k) => { while (o && !Object.prototype.hasOwnProperty.call(o, k)) o = Object.getPrototypeOf(o); return o; };
  const host = find(me, "sendMessage"), old = host.sendMessage;
  host.sendMessage = function (s) { told.get(this.id)?.push(String(s)); return old.call(this, s); };
  const bar = find(Object.getPrototypeOf(p.onScreenDisplay), "setActionBar"), was = bar.setActionBar, slot = Object.getOwnPropertyDescriptor(find(me, "onScreenDisplay"), "onScreenDisplay"), who = new WeakMap();
  Object.defineProperty(find(me, "onScreenDisplay"), "onScreenDisplay", { configurable: true, get() { const d = slot.get.call(this); who.set(d, this.id); return d; } });
  bar.setActionBar = function (s) { told.get(who.get(this))?.push("| " + s); return was.call(this, s); };
}
// l: the friends, r: whose scene it is, k: memory of the case.
const cases = {
  "gossip.hear": { at: [[0, 0], [5, 3], [-4, 6]], step() {}, want: (k, l) => l.every((p) => heard(p, /Следователь/)) && k.low === 20 },
  "rollcall.look": { at: [[0, 0], [4, 2], [-2, 4]], step(s, l, r) { const e = body(r); if (e) l.forEach((p) => turn(p, e.location)); }, want: (k, l) => k.bodies && k.low === 20 && l.every((p) => heard(p, /четыре/i)) },
  "rollcall.again": { at: [[0, 0], [4, 2], [-2, 4]], known: true, step(s, l, r) { const e = body(r); if (e) l.forEach((p) => turn(p, e.location)); }, want: (k) => k.bodies && k.low >= 4 },
  "rollcall.ignore": { at: [[0, 0], [2, 0]], step(s, l, r) { l.forEach((p) => p.setRotation({ x: 0, y: 0 })); }, want: (k) => k.bodies && k.low === 20 },
  "false_friend.come": { at: [[0, 0], [24, 20]], step(s, l, r) { const e = body(r); if (e) { k0.name ||= e.nameTag; turn(l[0], e.location); if (s % 5 === 0) walk(l[0], e.location); } }, want: (k, l) => k.bodies && k.low === 20 && heard(l[0], /<Boris>/) && !heard(l[1], /<Boris>/) && k0.name === "Boris" },
  "false_friend.again": { at: [[0, 0], [24, 20]], known: true, step(s, l, r) { const e = body(r); if (e) { turn(l[0], e.location); if (s % 5 === 0 && !held(l[0])) walk(l[0], e.location); } }, want: (k) => k.bodies && k.low >= 4 && k.low < 20 },
  "false_friend.ignore": { at: [[0, 0], [24, 20]], step() {}, want: (k, l) => k.bodies && k.low === 20 && heard(l[0], /ничего тебе не писал/) },
  "false_friend.both": { at: [[0, 0], [24, 20]], step(s, l) { if (s > 20 && s % 5 === 0) walk(l[1], l[0].location); }, want: (k, l) => k.bodies && k.low === 20 && k.steps < 200 },
  "red_light.hold": { at: [[0, 0], [3, 0], [0, 3]], step(s, l, r) { const e = body(r); if (e) l.forEach((p) => turn(p, e.location)); }, want: (k, l) => k.low === 20 && k.steps > 290 },
  "red_light.away": { at: [[0, 0], [3, 0]], step(s, l, r) { const e = body(r); if (e && !l.some(held)) l.forEach((p) => turn(p, { x: 2 * p.location.x - e.location.x, y: e.location.y, z: 2 * p.location.z - e.location.z })); }, want: (k) => k.low >= 4 && k.low < 20 && k.locked },
  "red_light.save": { at: [[0, 0], [3, 0]], step(s, l, r) { const e = body(r), v = l.find(held), q = v && l.find((p) => p !== v); if (e && !v) l.forEach((p) => turn(p, { x: 2 * p.location.x - e.location.x, y: e.location.y, z: 2 * p.location.z - e.location.z })); if (q && e) { if (flat(q.location, e.location) > 2.6) q.teleport({ x: e.location.x + 1.6, y: Y, z: e.location.z + 1.2 }); else { turn(q, e.location, 1); if (s % 3 === 0) q.attackEntity(e); } } }, want: (k, l) => k.low === 20 && k.locked && l.some((p) => heard(p, /отбил/)) },
  "hot_mark.pass": { at: [[0, 0], [6, 0]], step(s, l, r) { if (s % 40 === 10) l[1].teleport({ ...l[0].location, x: l[0].location.x + 1 }); if (s % 40 === 14) l[1].teleport({ x: l[0].location.x + 7, y: Y, z: l[0].location.z }); }, want: (k, l) => heard(l[0], /Метка на тебе/) && heard(l[1], /Метка на тебе/) && k.low >= 4 },
  "hot_mark.stay": { at: [[0, 0], [9, 0], [0, 9]], step() {}, want: (k) => k.low >= 4 && k.low < 20 && k.locked },
  "taken_friend.free": { at: [[0, 0], [10, 0], [2, 3]], step(s, l, r, k) {
    const x = l.find(held); if (!x) { l.forEach((p) => { p.isSneaking = false; }); return; }
    // Behind his back, step by step.
    const e = body(r), q = l.find((p) => p !== x); if (!e) return;
    k.taken = x.name; k.far = Math.max(k.far ?? 0, dist(x.location, q.location));
    if (s > 40 && flat(q.location, x.location) > 1.9) { const a = x.location, n = Math.hypot(a.x - e.location.x, a.z - e.location.z) || 1; q.teleport({ x: a.x + ((a.x - e.location.x) / n) * 1.3, y: a.y, z: a.z + ((a.z - e.location.z) / n) * 1.3 }); }
    if (flat(q.location, x.location) < 2.2) q.isSneaking = true;
  }, want: (k, l) => k.taken && k.far > 12 && l.some((p) => heard(p, /возвращает/)) },
  "taken_friend.cry": { at: [[0, 0], [10, 0]], step(s, l, r, k) { const x = l.find(held), e = body(r); if (!x || !e || s < 60) return; x.isSneaking = s % 40 < 4; if (s % 40 === 12) { k.n = (k.n ?? 0) + 1; if (flat(e.location, x.location) < 3) k.came = (k.came ?? 0) + 1; } if (k.n > 4) rest(r); }, want: (k) => k.came >= 3 },
  "taken_friend.nobody": { at: [[0, 0], [10, 0]], step() {}, want: (k, l) => k.low === 20 && k.locked && l.some((p) => heard(p, /возвращается один/)) },
  "changeling.vote": { at: [[0, 0], [2.4, 0], [0, 2.4]], step(s, l, r, k) { k.his ||= l.find((p) => heard(p, /Сегодня ты мой/)); if (!k.his || s < 30) return; for (const p of l) if (p !== k.his) { p.isSneaking = true; turn(p, k.his.location); } }, want: (k, l) => l.every((p) => heard(p, /Нашли/)) && k.low === 20 && l.filter((p) => heard(p, /Сегодня ты мой/)).length === 1 },
  "changeling.wrong": { at: [[0, 0], [2.4, 0], [0, 2.4]], step(s, l, r, k) { k.his ||= l.find((p) => heard(p, /Сегодня ты мой/)); if (!k.his || s < 30) return; const a = l.filter((p) => p !== k.his); k.his.isSneaking = true; turn(k.his, a[0].location); a[1].isSneaking = true; turn(a[1], a[0].location); if (heard(a[0], /честным/)) { a[1].isSneaking = false; rest(r); } }, want: (k, l) => l.every((p) => heard(p, /был честным/)) && k.low === 20 },
  "changeling.betray": { at: [[0, 0], [2.4, 0], [0, 2.4]], step(s, l, r, k) { k.his ||= l.find((p) => heard(p, /Сегодня ты мой/)); if (!k.his || s !== 30) return; const a = l.filter((p) => p !== k.his); a[0].teleport({ x: 20.5, y: Y, z: 20.5 }); k.his.teleport({ x: 22.5, y: Y, z: 20.5 }); a[1].teleport({ x: -8.5, y: Y, z: -8.5 }); }, want: (k, l) => k.low >= 4 && k.low < 20 && l.every((p) => heard(p, /Он привёл/)) },
};
const k0 = {};
function ready(l, opt, known) {
  for (const p of l) {
    const r = state(p);
    rest(r);
    if (r.with) quit(p, r);
    release(p);
    p.stopMoving?.();
    p.isSneaking = false;
    p.getComponent("minecraft:health").resetToMaxValue();
    Object.assign(r.m, { quiet: true, started: today() - 12, soft: opt.includes("soft"), hard: opt.includes("hard") ? 1 : 0, touch: true, pardon: false, saves: 0 });
    r.k.seen = known ?? {};
    r.k.tension = 0;
    r.hushed = 0;
    told.set(p.id, []);
  }
}
// What must be true after everything, whatever has happened.
async function calm(l, name, k, opt) {
  await wait(10);
  for (const p of l) if (hp(p) <= 0) { p.respawn(); await wait(8); }
  const odd = [];
  for (const p of l) {
    const r = state(p);
    if (r.mode !== "idle") odd.push(p.name + " is still " + r.mode);
    if (!free(p)) odd.push(p.name + " is locked");
    if (r.with || r.guests.size || r.grip) odd.push(p.name + " is still in a scene");
    if (r.undo.length) odd.push("undo " + r.undo.length);
  }
  const loose = over().getEntities({ type: "echo:witness" }).length;
  if (loose) odd.push(loose + " left behind");
  if (k.pop) odd.push("appeared before the eyes: " + k.pop);
  if (k.died && !k.deadly) odd.push("somebody died");
  return odd;
}
async function one(l, name, opt) {
  const c = cases[name], h = find(name.split(".")[0]), mine = l.slice(0, c.at.length), k = { low: 20 }, r = state(l[0]);
  delete k0.name;
  ready(l, opt, c.known ? { [h.id]: today() - 9 } : {});
  // Whoever does not play stands behind the edge of the group.
  l.forEach((p, i) => p.teleport({ x: (c.at[i]?.[0] ?? 36) + 0.5, y: Y, z: (c.at[i]?.[1] ?? -36) + 0.5 }, { rotation: { x: 0, y: 0 } }));
  l.slice(c.at.length).forEach((p) => (state(p).hushed = 1e9));
  await wait(24);
  if (!check(name + " can happen", possible(scene(l[0], r), h, false), { near: others(l[0]).length })) return;
  let ok = false;
  for (let i = 0; i < 9 && !(ok = start(l[0], r, h)); i++) {
    mine.forEach((p) => p.setRotation({ x: 0, y: ((i * 100) % 360) - 180 }));
    await wait(6);
  }
  if (!check(name + " finds a place", ok)) return;
  const stop = opt.includes("abort") ? 3 + Math.floor(Math.random() * 160) : 9999, ids = new Set(), began = r.now;
  const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.typeId === "minecraft:player") k.died = 1; });
  let s = 0;
  for (; (r.mode !== "idle" || r.guests.size) && s < 1200; s++) {
    if (s === stop) {
      // One of three ways to leave: the owner's button, a guest's button, somebody dies.
      const how = Math.floor(Math.random() * 3);
      k.how = ["rest", "quit", "death"][how];
      if (how === 1 && mine[1]) quit(mine[1], state(mine[1]));
      if (how === 2) { k.deadly = 1; mine[Math.floor(Math.random() * mine.length)].kill(); }
      await wait(16);
      rest(r);
      break;
    }
    if (mine.some(held)) k.locked = 1;
    for (const e of [r.actor, ...r.extras]) if (e?.isValid && !ids.has(e.id)) ids.add(e.id);
    k.bodies = ids.size;
    try { c.step(s, mine, r, k); } catch (e) { log("  step " + s + " " + e); }
    k.low = Math.min(k.low, ...mine.map(hp));
    await wait(4);
  }
  k.steps = r.now - began;
  mine.forEach((p) => { p.stopMoving?.(); p.isSneaking = false; });
  const odd = await calm(l, name, k, opt);
  world.afterEvents.entityDie.unsubscribe(die);
  if (s < 9999 && stop > 5000 && !c.want(k, mine)) odd.push("not what was expected");
  check(name + (opt.length ? " " + opt : "") + (k.how ? " stopped at " + stop + " by " + k.how : ""), !odd.length, odd.join(" | ") + " " + JSON.stringify({ ...k, his: k.his?.name }) + (odd.length ? " " + JSON.stringify(mine.map((p) => told.get(p.id).filter((t, i, a) => t !== a[i - 1]).slice(-9))) : ""));
  if (!odd.length) log("    " + JSON.stringify({ ...k, his: k.his?.name }));
  clean();
}
// He holds one, and another hits him.
async function grip(l, opt, hit) {
  ready(l, opt);
  const [a, b] = l, r = state(a);
  a.teleport({ x: 0.5, y: Y, z: 0.5 }); b.teleport({ x: 4.5, y: Y, z: 0.5 }); l[2].teleport({ x: 36.5, y: Y, z: -36.5 });
  await wait(12);
  let end, low = 20, died = 0, seen = 0;
  const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.id === a.id) died = 1; });
  start(a, r, { id: "test_grip", heat: 0, *run(c) { const e = spawn(a, r, 0, { x: 2, y: Y, z: 0.5 }, "event", 30); end = yield* seize(c, e, "crush", { lethal: opt.includes("hard") }); } });
  for (let s = 0; r.mode !== "idle" && s < 260; s++) {
    if (r.grip && held(a)) seen++;
    const e = r.actor;
    if (hit && s >= 5 && r.grip && !r.grip.by && e?.isValid) { b.teleport({ x: e.location.x + 1.5, y: Y, z: e.location.z + 1 }); turn(b, e.location, 1); b.attackEntity(e); }
    low = Math.min(low, hp(a)); await wait(4);
  }
  world.afterEvents.entityDie.unsubscribe(die);
  const odd = await calm(l, "grip", { died, deadly: opt.includes("hard") && !hit }, opt);
  check("grip " + (hit ? "a friend hits" : "nobody helps") + " " + opt, !odd.length && seen > 5 && (hit ? end === "saved" && low === 20 && state(b).m.saves === 1 : opt.includes("hard") ? died : low >= 4 && low <= 5 && end === true), { end, low, died, seen, saves: state(b).m.saves, odd });
  clean();
}
// The small things: a figure of one player answers another one.
async function small(l) {
  ready(l, []);
  const [a, b, c] = l, r = state(a);
  a.teleport({ x: 0.5, y: Y, z: 0.5 }, { rotation: { x: 0, y: 180 } }); b.teleport({ x: 5.5, y: Y, z: 0.5 }, { rotation: { x: 0, y: 180 } }); c.teleport({ x: -5.5, y: Y, z: 0.5 }, { rotation: { x: 0, y: 180 } });
  await wait(12);
  const e = spawn(a, r, 0, { x: 0.5, y: Y, z: 14.5 }, "watch", 200);
  await wait(8);
  check("nobody looks at him", !looks(a, e));
  check("one scene for all of them", taken(b) && taken(c) && !taken(a));
  turn(c, e.location); await wait(3);
  check("a friend's look counts", looks(a, e));
  await wait(40);
  check("he answers the friend's look", !e.isValid || posing(e) !== "none" || flat(e.location, { x: 0.5, z: 14.5 }) > 1, e.isValid && posing(e));
  rest(r);
  const f = spawn(a, r, 0, { x: 0.5, y: Y, z: 4.5 }, "watch", 200);
  await wait(4);
  const anger = state(b).k.anger;
  b.teleport({ x: 0.5, y: Y, z: 6.3 }); await wait(4); turn(b, f.location, 1); b.attackEntity(f);
  await wait(8);
  check("a friend's blow is remembered as his own", state(b).k.anger > anger, [anger, state(b).k.anger]);
  rest(r);
  await wait(4);
  const odd = await calm(l, "small", {}, []);
  check("small things leave nothing", !odd.length, odd);
}
// Hide-and-seek for three. how: free, all, away, last
async function game(l, how, opt) {
  ready(l, opt);
  fill(24, Y, 24, 26, Y + 3, 26, "stone"); fill(25, Y, 25, 25, Y + 1, 25, "air"); fill(25, Y, 24, 25, Y + 1, 24, "air");
  const r = state(l[0]), spot = [[0, 0], [5, 3], [-4, 5]], k = { low: 20 };
  l.forEach((p, i) => p.teleport({ x: spot[i][0] + 0.5, y: Y, z: spot[i][1] + 0.5 }));
  await wait(24);
  const wins = l.map((p) => state(p).m.wins);
  if (!check("game " + how + " starts", hunt(l[0], r) && r.hunt?.crew?.length === 3, r.hunt?.crew?.length)) return;
  const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.typeId === "minecraft:player") { k.died = (k.died ?? 0) + 1; } });
  let s = 0, last = "", trace = [];
  // The last one hides in a stone cupboard far away, the first two are easy to find. He may be lucky and find all three.
  l[2].teleport({ x: 25.5, y: Y, z: 25.5 }); l[2].isSneaking = true;
  for (; r.hunt?.crew && s < 1500; s++) {
    const h = r.hunt, crew = h.crew, now = h.phase + "/" + (h.prey?.p.name ?? "") + "/" + crew.filter((x) => x.held).map((x) => x.p.name);
    if (now !== last) trace.push(r.now - h.since + " " + (last = now));
    k.held = Math.max(k.held ?? 0, crew.filter((x) => x.held).length);
    k.low = Math.min(k.low, ...l.map(hp));
    const caught = crew.filter((x) => x.held);
    if (how === "free" && caught.length && !k.freed) {
      const x = caught[0];
      if (h.phase !== "take" && !k.sat) { k.sat = s; l[2].isSneaking = false; l[2].teleport({ x: x.p.location.x + 1.2, y: Y, z: x.p.location.z }); await wait(2); l[2].isSneaking = true; }
      if (l.some((p) => heard(p, /освобождает/))) { k.freed = 1; l.forEach((p) => { p.isSneaking = false; }); }
    }
    if (how === "all" && s % 20 === 0) crew.forEach((x) => !x.held && !held(x.p) && r.actor?.isValid && h.phase !== "count" && h.phase !== "take" && x.p.teleport({ x: r.actor.location.x + 5, y: Y, z: r.actor.location.z }));
    if (how === "away" && s === 60) quit(l[1], state(l[1]));
    if (how === "away" && s === 120) l[0].kill();
    await wait(4);
  }
  note("game " + how + " " + trace.join(" | ").slice(0, 900));
  k.steps = s;
  await until(() => r.mode === "idle", 400);
  world.afterEvents.entityDie.unsubscribe(die);
  l.forEach((p) => { p.isSneaking = false; });
  k.won = l.map((p, i) => state(p).m.wins - wins[i]);
  k.deadly = opt.includes("hard") || how === "away";
  const odd = await calm(l, "game", k, opt), sum = k.won.reduce((a, b) => a + b, 0);
  const want = { free: () => k.freed && !k.died, all: () => k.held >= 1 && !sum && (opt.includes("hard") ? k.died === 1 : !k.died), away: () => !sum, last: () => k.held >= 1 && (sum ? sum <= 3 - k.held : l.every((p) => heard(p, /нашёл всех|попались по одному/))) && !k.died }[how];
  check("game " + how + " " + opt, !odd.length && want(), JSON.stringify(k) + " " + odd.join(" | ") + " " + JSON.stringify(l.map((p) => told.get(p.id).slice(-4))));
  if (!odd.length) log("    " + JSON.stringify(k));
  clean();
  fill(24, Y, 24, 26, Y + 3, 26, "air");
}
export default async function (arg) {
  await arena(40);
  cmd("gamerule keepinventory true");
  world.setTimeOfDay(17000);
  // Something to hide behind.
  for (const [x, z] of [[14, -12], [-14, 10], [18, 6], [-10, -18], [-22, -4], [6, 20], [24, -22], [-20, 24]]) { fill(x - 2, Y + 3, z - 2, x + 2, Y + 6, z + 2, "oak_leaves"); fill(x, Y, z, x, Y + 5, z, "oak_log"); fill(x - 1, Y, z + 2, x + 1, Y + 1, z + 2, "oak_leaves"); }
  const l = [player(0.5, Y, 0.5, undefined, "Anna"), player(4.5, Y, 0.5, undefined, "Boris"), player(0.5, Y, 4.5, undefined, "Vera")];
  await wait(30);
  listen(l[0]);
  const all = ["small", "grip.save", "grip.none", "game.free", "game.all", "game.last", "game.away", ...Object.keys(cases)],
    [names = "", ...opt] = (arg || "").split(":"), part = names.match(/^(\d+)\/(\d+)$/),
    list = part ? all.filter((_, i) => i % +part[2] === +part[1]) : names ? names.split("+") : all;
  for (const n of list) {
    if (n === "small") await small(l);
    else if (n.startsWith("grip.")) await grip(l, opt, n === "grip.save");
    else if (n.startsWith("game.")) await game(l, n.slice(5), opt);
    else await one(l, n, opt);
  }
}
