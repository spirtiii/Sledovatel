import { check, cmd, fill, log, note, over, player, set, until, wait, Y } from "./lib.js";
import { at, body, build, doorAt, film, flat, free, full, items, lie, one, opened, press, turn, walk, watchCamera } from "./scares.js";
import { block, dist } from "../house.js";
import { rest, state, today } from "../run.js";
import { active, posing } from "../motion.js";
import { cell } from "../cells.js";
import { held, seize } from "../cinema.js";
import { nights } from "../nights.js";
import { wind } from "../places.js";
import { route } from "../navigation.js";
import { lent } from "../loan.js";
import { start } from "../director.js";
import { BlockVolume, ItemStack, system, world, GameMode } from "@minecraft/server";

// The long scenes. argument: name+name:options, as in scares. "grips" tries the ceiling, the water and the bed.
const spared = (k) => k.hp >= 4 && k.hp < 20 && !k.died, two = (k) => k.hp <= 5 && k.hp >= 4 && !k.died;
const spot = (p, v) => p.teleport({ x: v.x, y: v.y, z: v.z });
// Walks as fast as a player does, along a real road.
function stroll(p, to, k, speed = 0.86) {
  if (!k.road?.length || k.to !== to) { k.road = route(over(), p.location, to, 3000); k.to = to; }
  let left = speed, v = p.location;
  while (k.road.length && left > 0) {
    const n = dist(v, k.road[0]);
    if (n <= left) { left -= n; v = k.road.shift(); } else { v = { x: v.x + ((k.road[0].x - v.x) * left) / n, y: k.road[0].y, z: v.z + ((k.road[0].z - v.z) * left) / n }; left = 0; }
  }
  spot(p, v);
  return !k.road.length;
}
const seek = (a, b, types) => [...over().getBlocks(new BlockVolume(a, b), { includeTypes: types }, true).getBlockLocationIterator()];
const skyDoor = (o) => seek({ x: o.x - 26, y: 296, z: o.z - 26 }, { x: o.x - 6, y: 319, z: o.z - 6 }, ["minecraft:dark_oak_door"]).sort((a, b) => a.y - b.y)[0];
const skyEmpty = (o) => { const l = [...over().getBlocks(new BlockVolume({ x: o.x - 26, y: 296, z: o.z - 26 }, { x: o.x - 6, y: 319, z: o.z - 6 }), { excludeTypes: ["minecraft:air"] }, true).getBlockLocationIterator()]; if (l.length) note("in the sky " + l.length + " " + JSON.stringify(l.slice(0, 3)) + block(over(), l[0]).typeId); return !l.length; };
const earthWhole = (o) => !over().containsBlock(new BlockVolume({ x: o.x - 26, y: Y - 8, z: o.z - 26 }, { x: o.x - 6, y: Y - 2, z: o.z - 6 }), { excludeTypes: ["minecraft:dirt", "minecraft:stone"] });
const trapdoor = (o) => seek({ x: o.x - 20, y: Y, z: o.z - 20 }, { x: o.x - 12, y: Y + 1, z: o.z - 13 }, ["minecraft:spruce_trapdoor"])[0];
const inRoom = (o) => ({ x: o.x - 16.5, y: Y + 1, z: o.z - 18.5 });
const k0 = {};
const dreaming = (p) => p.location.y > 280;
const bodyAt = (o) => ({ x: o.x + 0.5, y: Y, z: o.z - 15.5 });
const drop = async (p, o, r) => { const v = bodyAt(o); over().spawnItem(new ItemStack("minecraft:iron_sword", 1), { ...v, y: Y + 0.4 }).clearVelocity(); r.fallen = { p: v, at: r.now }; await wait(6); };
const things = (o) => over().getEntities({ type: "minecraft:item", location: bodyAt(o), maxDistance: 5 }).length;
const board = async (p, o) => { const b = over().spawnEntity("minecraft:boat", { x: o.x + 19.5, y: Y, z: o.z + 19.5 }); await wait(20); for (let i = 0; i < 6 && !riding(p); i++) { b.getComponent("minecraft:rideable").addRider(p); await wait(8); } };
const unglance = () => { for (const q of world.getAllPlayers()) delete q.getRotation; };
const riding = (p) => p.getComponent("minecraft:riding")?.entityRidingOn;
// A simulated player cannot turn in a boat, so the scene is told that he has.
const glance = (p, by) => { const b = riding(p), y = (b?.getRotation().y ?? 0) - 90 + by; p.getRotation = () => ({ x: 0, y: ((((y + 180) % 360) + 360) % 360) - 180 }); };
const torch = (o, t) => set(o.x - 15, Y + 1, o.z - 19, t);
const cases = {
  "bed_guest.leave": { from: "porch", max: 900, step: (s, p, o, r, k) => { const e = body(r); if (e && !k.pose) k.pose = posing(e); if (s === 20) spot(p, inRoom(o)); if (s > 20 && s < 60 && e) turn(p, at(e, 0.4)); if (s === 60) spot(p, { x: o.x - 16.5, y: Y, z: o.z - 27.5 }); if (s > 60) p.setRotation({ x: 0, y: 180 }); }, want: (k) => full(k) && k.pose === "tucked" && !k.locked },
  "bed_guest.come": { from: "porch", max: 900, step: (s, p, o, r, k) => { const e = body(r); if (s === 20) spot(p, { x: o.x - 16.5, y: Y + 1, z: o.z - 16.5 }); if (e && posing(e) === "sit_up") k.sat = 1; if (s > 20 && e) turn(p, at(e, 0.8)); }, want: (k, r) => (r.m.soft ? full(k) : spared(k) && k.hp > 10) && k.sat && !k.locked },
  "bed_guest.back_off": { from: "porch", max: 900, step: (s, p, o, r, k) => { const e = body(r); if (s === 20) spot(p, { x: o.x - 16.5, y: Y + 1, z: o.z - 16.5 }); if (e && posing(e) === "sit_up" && !k.sat) k.sat = s; if (k.sat && s === k.sat + 12) spot(p, { x: o.x - 16.5, y: Y, z: o.z - 26.5 }); if (k.sat) p.setRotation({ x: 0, y: 180 }); }, want: (k) => full(k) && k.sat && !k.locked },
  "bed_guest.again": { from: "porch", known: true, max: 900, step: (s, p, o, r, k) => { const e = body(r); if (s === 20) spot(p, { x: o.x - 16.5, y: Y + 1, z: o.z - 16.5 }); if (e && posing(e) === "under") k.under = 1; if (s > 20 && e && !held(p)) turn(p, at(e, 0.8)); }, want: (k, r) => (r.m.soft ? full(k) : r.m.hard ? k.died : two(k) && k.locked) },
  "your_body.come": { from: "open", max: 900, before: drop, after: (o) => over().getEntities({ type: "minecraft:item", location: bodyAt(o), maxDistance: 9 }).forEach((e) => e.remove()), step: (s, p, o, r, k) => { const e = body(r); if (e && posing(e) === "owl") k.owl = 1; if (e && posing(e) === "collapse") k.fell = 1; if (e && s > 6 && !k.fell) { turn(p, at(e)); if (dist(p.location, e.location) < 4.8) p.stopMoving(); else if (s % 5 === 0) walk(p, e.location); } if (k.fell && !k.t) k.t = s; if (k.t && s > k.t + 6) turn(p, { x: o.x, y: Y, z: o.z + 40 }); k.things = things(o); }, want: (k) => full(k) && k.owl && k.fell && k.things === 1 && !k.locked },
  "your_body.leave": { from: "open", max: 900, before: drop, step: (s, p, o, r, k) => { if (s === 8) spot(p, { x: o.x + 0.5, y: Y, z: o.z + 32 }); if (s === 30) spot(p, { x: o.x + 30, y: Y, z: o.z + 32 }); if (s === 40) spot(p, { x: o.x + 60, y: Y + 3, z: o.z + 32 }); k.things = things(o); }, want: (k) => full(k) && k.things === 1 },
  "passenger.turn": { from: "pond", sudden: true, max: 900, before: board, after: unglance, step: (s, p, o, r, k) => { const e = body(r); if (e && posing(e) === "hunch") k.hunch = 1; if (e) k.off = Math.max(k.off ?? 0, dist(e.location, p.location)); glance(p, s > 30 ? 85 : 20); }, want: (k, r) => full(k) && k.hunch && k.off < 2.5 && r.m.rules.includes("back") },
  "passenger.again": { from: "pond", known: true, max: 900, before: board, after: unglance, step: (s, p, o, r, k) => { const e = body(r); if (e && posing(e) === "drown") k.drown = 1; glance(p, s > 30 ? -85 : 0); }, want: (k, r) => (r.m.soft ? full(k) : (r.m.hard ? k.died : two(k)) && k.drown && k.locked) },
  "passenger.out": { from: "pond", max: 900, before: board, after: unglance, step: (s, p, o, r) => { if (s < 40) glance(p, 0); if (s === 40) { riding(p)?.getComponent("minecraft:rideable")?.ejectRider(p); spot(p, { x: o.x + 10.5, y: Y, z: o.z + 19.5 }); } const e = body(r); if (s > 42 && e) turn(p, at(e)); }, want: (k) => full(k) && k.bodies && !k.locked },
  "passenger.ignore": { from: "pond", max: 900, before: board, after: unglance, step: (s, p) => glance(p, (s % 40) - 20), want: (k) => full(k) && k.bodies && !k.locked },
  "small_one.ignore": { from: "open", max: 900, step: () => {}, want: (k) => full(k) && k.bodies && !k.locked },
  "small_one.follow": { from: "open", max: 900, step: (s, p, o, r, k) => { const e = r.actor; if (e?.isValid && !held(p)) { turn(p, at(e, 0.8)); if (dist(r.extras[0]?.location ?? { x: 0, y: 0, z: 0 }, p.location) < 9) { k.big = 1; } else if (s % 4 === 0 && dist(e.location, p.location) > 6) { k.road = undefined; stroll(p, e.location, k, 3.4); } } }, want: (k, r) => spared(k) && k.big && k.locked && r.m.rules.includes("child") },
  "small_one.run": { from: "open", max: 900, step: (s, p, o, r, k) => { const e = r.actor; if (k.big) { if (s === k.big + 8) spot(p, { x: r.extras[0].location.x > o.x ? o.x - 30 : o.x + 30, y: Y, z: o.z + 0.5 }); return; } if (e?.isValid) { turn(p, at(e, 0.8)); if (dist(r.extras[0]?.location ?? { x: 0, y: 0, z: 0 }, p.location) < 9) k.big = s; else if (s % 4 === 0 && dist(e.location, p.location) > 6) { k.road = undefined; stroll(p, e.location, k, 3.4); } } }, want: (k) => full(k) && k.big && !k.locked },
  "small_one.hit": { from: "open", max: 900, step: (s, p, o, r, k) => { const e = r.actor; if (s === 20 && e?.isValid) { spot(p, { x: e.location.x + 2, y: e.location.y, z: e.location.z }); } if (s >= 20 && s < 23 && e?.isValid) { turn(p, at(e, 0.8)); r.hit = r.now + 2; } if (r.extras.length) k.big = 1; }, want: (k) => spared(k) && k.big && k.locked },
  "hatch.down": { from: "room", max: 1800, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { k.t ??= trapdoor(o); if (!k.t) return; const v = { x: k.t.x + 0.5, y: k.t.y - 5, z: k.t.z + 0.5 }; if (s === 20) spot(p, { ...v, z: v.z + 1 }); if (s === 24) { k.air = !!cell(over(), v)?.pass; k.climb = !!cell(over(), v)?.climb; k.chest = seek({ x: k.t.x - 3, y: k.t.y - 5, z: k.t.z - 1 }, { x: k.t.x + 3, y: k.t.y - 4, z: k.t.z + 5 }, ["minecraft:chest", "minecraft:crafting_table", "minecraft:furnace"]).length; } const e = body(r); if (e && !k.lying) k.lying = posing(e); if (e && !held(p)) turn(p, at(e, 0.8)); else if (s > 20) p.setRotation({ x: 0, y: 180 }); if (s === 130) spot(p, { ...v, x: v.x + 1, z: v.z + 4 }); if (k.hp < 20 && !k.up) k.up = s; if (k.up && s === k.up + 14) spot(p, { x: o.x - 16.5, y: Y + 1, z: o.z - 17.5 }); if (s > (k.up ?? 999) + 14) p.setRotation({ x: 0, y: 180 }); if (s === 300 && !k.up) k.up = s; }, want: (k, r, o) => (r.m.soft ? full(k) : spared(k)) && k.air && k.climb && k.chest >= 3 && k.lying === "tucked" && earthWhole(o) },
  "hatch.peek": { from: "room", max: 1800, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { k.t ??= trapdoor(o); if (!k.t) return; if (s === 20) spot(p, { x: k.t.x + 0.5, y: k.t.y - 5, z: k.t.z + 1.5 }); if (s === 50) spot(p, { x: o.x - 16.5, y: Y, z: o.z - 24.5 }); p.setRotation({ x: 0, y: 180 }); }, want: (k, r, o) => full(k) && k.t && earthWhole(o) },
  "hatch.ignore": { from: "room", max: 1800, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { k.t ??= trapdoor(o); if (s === 100) spot(p, { x: o.x + 30.5, y: Y, z: o.z + 0.5 }); if (s > 100) p.setRotation({ x: 0, y: -90 }); }, want: (k, r, o) => full(k) && k.t && !k.bodies && earthWhole(o) },
  "dream.exit": { from: "bed", max: 1500, never: (opt) => opt.includes("clean"), after: async () => { k0.time = world.getTimeOfDay(); cmd("gamerule dodaylightcycle false"); await noon(); }, before: async (p, o) => { cmd("gamerule dodaylightcycle true"); await lie(p, o); }, step: (s, p, o, r, k) => { if (dreaming(p) && !k.in) { k.in = s; k.door = skyDoor(o); k.day = world.getDay(); } if (k.in && s > k.in + 15 && dreaming(p) && k.door) { const v = { x: k.door.x + 0.5, y: k.door.y, z: k.door.z + 0.5 }; if (stroll(p, v, k)) { k.reached = flat(p.location, v) < 1; for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = { x: v.x + x * 1.2, y: v.y, z: v.z + z * 1.2 }; if (x * (v.x - (o.x - 15.5)) + z * (v.z - (o.z - 16)) > 3 && cell(over(), t)?.pass) spot(p, t); } } } if (k.in && !dreaming(p)) k.out = 1; }, want: (k, r, o) => full(k) && k.in && k.reached && k.out && skyEmpty(o) && k0.time < 2000 },
  "dream.caught": { from: "bed", max: 1500, never: (opt) => opt.includes("clean"), before: lie, step: (s, p, o, r, k) => { if (dreaming(p) && !k.in) k.in = s; const e = r.actor; if (dreaming(p) && e?.isValid && !held(p) && s % 3 === 0) { k.road = undefined; stroll(p, e.location, k, 1.6); turn(p, at(e)); } if (k.in && !dreaming(p)) k.out = 1; if (k.out && e?.isValid) { k.after = 1; turn(p, at(e)); } }, want: (k, r, o) => full(k) && k.in && k.out && k.locked && skyEmpty(o) },
  "dream.stay": { from: "bed", max: 1500, never: (opt) => opt.includes("clean"), before: lie, step: (s, p, o, r, k) => { if (dreaming(p) && !k.in) k.in = s; if (k.in && !dreaming(p) && !k.out) k.out = s; if (s === 1200) rest(r); }, want: (k, r, o) => full(k) && k.in && k.out && skyEmpty(o) },
  "dream.die": { from: "bed", deadly: true, max: 1500, never: (opt) => opt.includes("clean"), before: lie, step: (s, p, o, r, k) => { if (dreaming(p) && !k.in) k.in = s; if (k.in && s === k.in + 30) p.kill(); }, want: (k, r, o) => k.in && k.died && skyEmpty(o) },
  "dream.up": { from: "bed", max: 1500, never: (opt) => opt.includes("clean"), before: lie, step: (s, p, o, r, k) => { if (s === 8) spot(p, { x: o.x - 15.5, y: Y + 1, z: o.z - 15.5 }); if (dreaming(p)) k.in = 1; }, want: (k, r, o) => full(k) && !k.in && skyEmpty(o) },
  // The night is over when the test says so: the clock of the world stands still here. One of these on a server.
  "siege.close": { from: "room", max: 2800, before: noon, step: (s, p, o, r, k) => { watch(p, o, r, k); if (opened(o) && !k.open) { k.open = s; k.times = (k.times ?? 0) + 1; } if (k.open && s === k.open + 25) { press(p, o); k.open = 0; } if (s === 1100) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k, r, o) => full(k) && k.times && k.poses.has("stare") && k.poses.size > 4 && items(o) > 1 && !opened(o), after: noon },
  "siege.open": { from: "room", max: 2800, before: async (p, o) => { await noon(); if (!opened(o)) press(p, o); await wait(4); }, step: (s, p, o, r, k) => { watch(p, o, r, k); if (k.hp < 20 && !k.t) k.t = s; if (k.t && s === k.t + 20) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k) => spared(k) && k.locked && k.within, after: noon },
  "siege.dark": { from: "room", max: 2800, before: noon, step: (s, p, o, r, k) => { watch(p, o, r, k); if (s === 10) torch(o, "air"); if (opened(o)) press(p, o); if (k.hp < 20 && !k.t) k.t = s; if (k.t && s === k.t + 20) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k) => spared(k) && k.locked && k.within, after: async (o) => { torch(o, "torch"); await noon(); } },
  "siege.out": { from: "room", max: 2800, before: noon, step: (s, p, o, r, k) => { watch(p, o, r, k); if (s === 80) spot(p, { x: o.x - 8.5, y: Y, z: o.z - 16.5 }); }, want: (k) => spared(k) && k.locked, after: noon },
  "siege.flee": { from: "room", max: 2800, before: noon, step: (s, p, o, r, k) => { watch(p, o, r, k); if (s === 80) spot(p, { x: o.x + 30.5, y: Y, z: o.z + 30.5 }); if (s === 110) spot(p, { x: o.x + 30.5, y: Y, z: o.z + 60.5 }); }, want: full, after: noon },
  // ─── 0.8 ───
  "escape.run": { from: "open", max: 900, step: (s, p, o, r, k) => { const v = light(o); if (v) { const kind = block(over(), v).typeId.slice(10); (k.lights ??= new Set()).add(kind + v.x + v.z); if (kind === "campfire") k.camp = 1; if (r.actor?.isValid && s > 24 && flat(p.location, v) > 1.6) stroll(p, { x: v.x + 0.5, y: v.y, z: v.z + 0.5 }, k.at === v.x + " " + v.z ? k : Object.assign(k, { at: v.x + " " + v.z, road: undefined }), 1.12); } }, want: (k, r) => (r.m.touch ? full(k) && k.camp && k.lights.size === 3 : k.hp >= 4) && k.bodies && !k.died },
  "escape.stay": { from: "open", max: 900, step: () => {}, want: (k) => spared(k) && k.locked },
  "escape.again": { from: "open", known: true, max: 900, step: () => {}, want: (k, r) => (r.m.hard && !r.m.soft ? k.died : two(k)) && k.locked },
  "escape.home": { from: "open", max: 1200, step: (s, p, o, r, k) => { if (s === 34) { if (opened(o)) press(p, o); spot(p, inRoom(o)); } if (s > 34) { const b = block(over(), doorAt(o)); if (b?.isAir) k.broken = 1; const e = r.actor; if (k.broken && e?.isValid && s > (k.at ??= s) + 4 && !k.out && !held(p)) { k.out = s; spot(p, { x: o.x + 4.5, y: Y, z: o.z + 0.5 }); } } }, want: (k, r) => (r.m.touch ? full(k) && k.broken && k.out && !k.locked : k.hp >= 4 && !k.died) },
  "tall_one.still": { from: "room", max: 900, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); const b = block(over(), pane(o)); if (b?.isAir) k.glass = 1; p.setRotation({ x: 0, y: 0 }); }, want: (k) => full(k) && k.poses.has("grope") && k.glass && !k.locked },
  "tall_one.move": { from: "room", max: 900, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); if (k.poses.has("grope") && !held(p) && !k.locked) { const x = o.x - 17.5 + (s % 8 < 4 ? s % 4 : 4 - (s % 4)) * 0.8; spot(p, { x, y: Y + 1, z: o.z - 17.2 }); } }, want: (k, r) => spared(k) && k.locked && k.poses.has("hark") && k.poses.has("snatch") },
  "tall_one.twitch": { from: "room", max: 900, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); const q = r.actor?.isValid && posing(r.actor); if (q === "grope" && s % 60 < 5 && !held(p)) spot(p, { ...p.location, x: o.x - 15.5 + (s % 2 ? 0.8 : 0) }); }, want: (k) => full(k) && !k.locked },
  "tall_one.out": { from: "room", max: 900, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); if (k.poses.has("grope") && !k.out) { k.out = 1; spot(p, { x: o.x - 16.5, y: Y, z: o.z - 25.5 }); } }, want: (k) => full(k) },
  "survivor.first": { from: "room", max: 2800, before: lodging(0), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 34) press(p, o); if (s === 110) r.ear?.("кто ты такой"); if (s === 150) r.ear?.("ты любишь хлеб"); if (s === 700) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k, r, o) => full(k) && k.poses.has("warm") && k.poses.has("shush") && r.m.lodger === 1 && (!r.m.touch || inside(o) > 1 || note("things " + inside(o))) && r.m.rules.includes("knock") && !r.ear },
  "survivor.no": { from: "room", max: 2800, before: lodging(0), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 40) r.ear?.("нет, уходи"); }, want: (k, r) => full(k) && !k.poses.has("warm") && r.m.lodger === 0 && r.m.lodged > 0 && !r.ear },
  "survivor.four": { from: "room", max: 2800, before: lodging(1), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 34) r.ear?.("да заходи"); if (k.poses.has("warm") && k.poses.has("shush") && !k.t) { k.t = s; press(p, o); } if (k.t && s === k.t + 400) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k, r) => full(k) && k.t && k.poses.has("scream") && r.m.lodger === 2 && !r.ear },
  "survivor.third": { from: "room", max: 2800, before: lodging(2), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 48) press(p, o); if (k.poses.has("owl") && !k.t) k.t = s; if (k.t && s === k.t + 12) press(p, o); }, want: (k, r) => full(k) && k.poses.has("owl") && k.bodies >= 2 && r.m.lodger === 3 && !k.locked },
  "survivor.shut": { from: "room", max: 2800, before: lodging(2), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 48) press(p, o); }, want: (k, r) => spared(k) && k.poses.has("owl") && k.locked && r.m.lodger === 3 },
  "survivor.count": { from: "room", max: 2800, before: lodging(2), after: noon, step: (s, p, o, r, k) => { see(r, k); if (s === 420) world.setAbsoluteTime(24000 * 41 + 23100); }, want: (k, r) => full(k) && r.m.lodger === 3 && !k.locked && r.m.rules.includes("knock") },
  "tenant.quiet": { from: "open", max: 2400, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { visitor(s, p, o, r, k); if (k.down && s === k.down + 90) { k.top = s; spot(p, { ...k.under, y: k.under.y + 5 }); } if (k.top && s === k.top + 6) spot(p, k.door); if (k.top && s === k.top + 14) spot(p, { x: k.door.x + k.to.x * 3, y: Y, z: k.door.z + k.to.z * 3 }); if (k.top && s > k.top + 14) turn(p, { x: k.door.x + k.to.x * 30, y: Y, z: k.door.z + k.to.z * 30 }); if (k.top && s === k.top + 60) spot(p, { x: o.x + 0.5, y: Y, z: o.z + 0.5 }); }, want: (k, r) => full(k) && k.down && k.poses.has("corner") && !k.poses.has("owl") && k.signs >= 4 },
  "tenant.wake": { from: "open", max: 2400, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { visitor(s, p, o, r, k); const e = body(r); if (k.down && e && s > k.down + 40 && !held(p) && k.hp === 20 && posing(e) === "corner") spot(p, { x: e.location.x * 0.5 + k.under.x * 0.5, y: k.under.y, z: e.location.z * 0.5 + k.under.z * 0.5 }); if (k.hp < 20 && !k.top) { k.top = s; } if (k.top && s === k.top + 10) spot(p, { x: o.x + 0.5, y: Y, z: o.z + 0.5 }); if (k.down && s > k.down + 500 && !k.top) { k.top = s; note("he did not catch"); } }, want: (k) => spared(k) && k.locked && k.poses.has("owl") },
  "tenant.ignore": { from: "open", max: 1200, never: (opt) => opt.includes("clean"), step: (s, p, o) => { if (s === 60) spot(p, { x: o.x + 0.5, y: Y + 80, z: o.z + 0.5 }); }, after: (o) => {}, want: (k) => !k.died && !k.bodies },
  "mine_bedroom.quiet": { from: "tunnel", max: 1600, never: (opt) => opt.includes("clean"), before: tunnelWall, after: heal, step: (s, p, o, r, k) => { miner(s, p, o, r, k); if (k.in && s === k.in + 40) spot(p, k.away); if (k.in && s > k.in + 40) p.setRotation({ x: 0, y: 90 }); }, want: (k) => full(k) && k.in && k.poses.has("asleep") && !k.poses.has("sit_up") && k.bed },
  "mine_bedroom.wake": { from: "tunnel", max: 1600, never: (opt) => opt.includes("clean"), before: tunnelWall, after: heal, step: (s, p, o, r, k) => { miner(s, p, o, r, k); const e = body(r); if (k.in && s > k.in + 10 && e && !held(p) && !k.poses.has("sit_up")) spot(p, k.way(5)); if (k.hp < 20) { k.t ??= s; if (s === k.t + 8) spot(p, k.away); if (s > k.t + 8) p.setRotation({ x: 0, y: 90 }); } }, want: (k) => spared(k) && k.locked && k.poses.has("sit_up") },
  "mine_bedroom.ignore": { from: "tunnel", max: 1600, never: (opt) => opt.includes("clean"), before: tunnelWall, step: (s, p, o, r, k) => { if (s === 50) spot(p, { x: p.location.x > o.x ? o.x - 22 : o.x + 22, y: 32, z: o.z + 0.5 }); }, want: (k) => full(k) },
  "stairs.up": { from: "tunnel", max: 700, never: (opt) => opt.includes("clean"), before: descend, after: unstair, step: (s, p, o, r, k) => { flight(s, p, o, r, k); if (k.in && s < k.in + 60) pace(p, k, 0.55); else if (k.in && !k.out) pace(p, k, -0.7); }, want: (k, r, o) => full(k) && k.in && k.out && k.loops > 2 && k.near && voidAbove(o) },
  "stairs.stay": { from: "tunnel", max: 700, never: (opt) => opt.includes("clean"), before: descend, after: unstair, step: flight, want: (k, r, o) => k.hp === 16 && k.in && k.out && k.near && voidAbove(o) },
  // Steps dug by hand: there is nothing to copy them from.
  "stairs.dug": { from: "tunnel", max: 700, never: (opt) => opt.includes("clean"), before: async (p, o, r) => { await descend(p, o, r); for (let i = 0; i < 8; i++) fill(o.x - 20 + i, 39 - i, o.z + 4, o.x - 20 + i, 39 - i, o.z + 6, "stone"); }, after: unstair, step: (s, p, o, r, k) => { flight(s, p, o, r, k); if (k.in && s > k.in + 25 && !k.out) pace(p, k, -0.7); }, want: (k, r, o) => full(k) && k.in && k.out && voidAbove(o) },
  "stairs.again": { from: "tunnel", known: true, max: 700, never: (opt) => opt.includes("clean"), before: descend, after: unstair, step: flight, want: (k, r, o) => (r.m.soft ? k.hp === 16 : k.hp < 16 && k.locked && !k.died) && k.in && k.out && voidAbove(o) },
  "music.wind": { from: "room", max: 1400, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); const v = jukebox(o); if (v) { k.box = 1; const q = block(over(), v).getComponent("minecraft:record_player"); if (q?.isPlaying?.()) k.plays = 1; const e = r.actor; if (e?.isValid && k.poses.has("sway") && posing(e) === "none" && s % 5 === 0) { k.wound = (k.wound ?? 0) + 1; wind(v); } } }, want: (k) => full(k) && k.box && k.plays && k.wound >= 3 && k.poses.has("bow") && !k.locked },
  "music.leave": { from: "room", max: 1400, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); if (k.poses.has("sway") && s === 60) { spot(p, { x: o.x - 16.5, y: Y, z: o.z - 27.5 }); p.setRotation({ x: 0, y: 180 }); } }, want: (k) => full(k) && !k.locked },
  "music.stay": { from: "room", max: 1400, never: (opt) => opt.includes("clean"), step: (s, p, o, r, k) => { see(r, k); const e = r.actor; if (e?.isValid && !held(p) && k.hp === 20) turn(p, at(e)); }, want: (k) => spared(k) && k.locked && k.poses.has("sway") },
  "taken_place.back": { from: "open", max: 1200, before: cupboard, after: uncupboard, step: (s, p, o, r, k) => { see(r, k); const e = body(r); if (s === 20) spot(p, { x: o.x + 8.5, y: Y, z: o.z - 3 }); if (s === 60) spot(p, { x: o.x + 8.5, y: Y, z: o.z + 3 }); if (s < 60 && e) turn(p, at(e, 0.8)); if (s > 90) turn(p, { x: o.x + 8, y: Y, z: o.z + 30 }); }, want: (k) => full(k) && k.poses.has("wedged") && k.bodies },
  "taken_place.open": { from: "open", max: 1200, before: cupboard, after: uncupboard, step: (s, p, o, r, k) => { see(r, k); const e = body(r); if (s === 20) spot(p, { x: o.x + 8.5, y: Y, z: o.z - 3 }); if (s === 50) spot(p, { x: o.x + 8.5, y: Y, z: o.z - 6 }); if (e) turn(p, at(e, 0.8)); }, want: (k, r) => (r.m.soft ? full(k) : k.hp === 16) && k.poses.has("wedged") },
  "taken_place.again": { from: "open", known: true, max: 1200, before: cupboard, after: uncupboard, step: (s, p, o, r, k) => { see(r, k); const e = body(r); if (s === 20) spot(p, { x: o.x + 8.5, y: Y, z: o.z - 3 }); if (s === 50) spot(p, { x: o.x + 8.5, y: Y, z: o.z - 6 }); if (e && !held(p)) turn(p, at(e, 0.8)); }, want: (k, r) => (r.m.soft ? full(k) : r.m.hard ? k.died : two(k) && k.locked) },
};
const see = (r, k) => { k.poses ??= new Set(); for (const e of [r.actor, ...r.extras]) if (e?.isValid) k.poses.add(posing(e)); };
const light = (o) => seek({ x: o.x - 34, y: Y - 1, z: o.z - 34 }, { x: o.x + 34, y: Y + 3, z: o.z + 34 }, ["minecraft:campfire", "minecraft:lantern"])[0];
const pane = (o) => ({ x: o.x - 15, y: Y + 2, z: o.z - 20 });
const inside = (o) => over().getEntities({ type: "minecraft:item", location: { x: o.x - 15.5, y: Y + 1, z: o.z - 16 }, maxDistance: 6 }).length;
function lodging(n) { return async (p, o, r) => { r.m.lodger = n; r.m.lodged = 0; await noon(); }; }
// Finds the door of the strange house, walks in and goes down.
function visitor(s, p, o, r, k) {
  see(r, k);
  if (s === 30) {
    const lid = seek({ x: o.x - 34, y: Y - 2, z: o.z - 34 }, { x: o.x + 34, y: Y + 1, z: o.z + 34 }, ["minecraft:spruce_trapdoor"])[0], d = seek({ x: o.x - 34, y: Y - 1, z: o.z - 34 }, { x: o.x + 34, y: Y + 3, z: o.z + 34 }, ["minecraft:spruce_door"]).sort((a, b) => a.y - b.y)[0];
    k.signs = seek({ x: o.x - 34, y: Y - 9, z: o.z - 34 }, { x: o.x + 34, y: Y + 4, z: o.z + 34 }, ["minecraft:spruce_wall_sign"]).length;
    if (!lid || !d) return note("no house " + JSON.stringify([lid, d]));
    k.door = { x: d.x + 0.5, y: d.y, z: d.z + 0.5 }; k.lid = lid;
    const dx = Math.sign(k.door.x - lid.x - 0.5), dz = Math.sign(k.door.z - lid.z - 0.5);
    const ax = Math.abs(k.door.x - lid.x - 0.5), az = Math.abs(k.door.z - lid.z - 0.5); k.to = ax > az ? { x: dx, z: 0 } : { x: 0, z: dz };
    k.under = { x: lid.x + 0.5 + dx * 0.9, y: lid.y - 4, z: lid.z + 0.5 + dz * 0.9 };
  }
  if (!k.door) return;
  if (s === 34) spot(p, k.door);
  if (s === 60) { spot(p, k.under); k.down = s; const c = cell(over(), { x: k.lid.x + 0.5, y: k.lid.y - 2, z: k.lid.z + 0.5 }); if (!c?.climb) note("no ladder " + JSON.stringify(c)); }
}
async function tunnelWall(p, o) { p.teleport({ x: o.x + 0.5 - 15, y: 32, z: o.z + 0.5 }, { rotation: { x: 0, y: 0 } }); await wait(6); }
// Digs two blocks where the warm air comes from.
function miner(s, p, o, r, k) {
  see(r, k);
  if (s === 12) {
    const b = seek({ x: o.x - 26, y: 30, z: o.z - 12 }, { x: o.x + 26, y: 36, z: o.z + 12 }, ["minecraft:bed"]), l = world.getDynamicProperty("echo:loans"), back = JSON.parse(l)[0].back, box = JSON.parse(l)[0].box;
    k.bed = b.length === 2;
    const m = { x: (box.a.x + box.b.x + 1) / 2, z: (box.a.z + box.b.z + 1) / 2 }, dx = m.x - back.x, dz = m.z - back.z, [x, z] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    k.way = (n) => ({ x: back.x + x * n, y: 32, z: back.z + z * n });
    k0.dug = k.way(1);
    k.away = { x: Math.max(o.x - 23, back.x - 8), y: 32, z: o.z + 0.5 };
  }
  if (s === 24) for (const y of [32, 33]) set(Math.floor(k0.dug.x), y, Math.floor(k0.dug.z), "air");
  if (s === 30) spot(p, k.way(2.6)), (k.in = s);
  if (s >= 24 && s < 34) turn(p, k.way(6));
}
function heal(o) { if (k0.dug) for (const y of [32, 33]) set(Math.floor(k0.dug.x), y, Math.floor(k0.dug.z), "stone"); k0.dug = undefined; }
// A real flight of stairs in the rock, and three seconds of walking down it.
const shaft = (o) => [o.x - 24, 32, o.z + 4, o.x - 10, 45, o.z + 6];
async function descend(p, o, r) {
  fill(o.x - 24, 40, o.z + 4, o.x - 21, 43, o.z + 6, "air");
  for (let i = 0; i < 8; i++) { fill(o.x - 20 + i, 39 - i, o.z + 4, o.x - 20 + i, 43 - i, o.z + 6, "air"); fill(o.x - 20 + i, 39 - i, o.z + 4, o.x - 20 + i, 39 - i, o.z + 6, "stone_brick_stairs"); }
  fill(o.x - 12, 32, o.z + 4, o.x - 10, 35, o.z + 6, "air");
  for (let i = 0; i < 17; i++) { p.teleport({ x: o.x - 21.5 + i * 0.42, y: 40 - Math.max(0, Math.floor(i * 0.42 - 0.5)), z: o.z + 5.5 }, { rotation: { x: 0, y: -90 } }); await wait(4); }
}
function unstair(o) { fill(...shaft(o), "stone"); }
function flight(s, p, o, r, k) {
  const up = p.location.y > 250, e = r.actor;
  if (up && !k.in) k.in = s;
  if (k.in && !up && !k.out) { k.out = s; if (!cell(over(), p.location)?.pass) note("came back into a wall " + JSON.stringify(p.location)); }
  if (up && k.last && p.location.y > k.last + 4) k.loops = (k.loops ?? 0) + 1;
  k.last = p.location.y;
  if (e?.isValid && up) k.near = Math.min(k.near ?? 99, Math.round(dist(e.location, p.location)));
}
// Along the steps in the sky, always on the stairs.
function pace(p, k, by) {
  const v = p.location, x = v.x + by;
  spot(p, { x, y: Math.floor(v.y + 0.2) - (Math.floor(x) - Math.floor(v.x)), z: v.z });
  p.setRotation({ x: 0, y: by > 0 ? -90 : 90 });
}
const voidAbove = (o) => { const l = [...over().getBlocks(new BlockVolume({ x: o.x - 40, y: 270, z: o.z - 4 }, { x: o.x + 32, y: 316, z: o.z + 14 }), { excludeTypes: ["minecraft:air"] }, true).getBlockLocationIterator()]; if (l.length) note("in the sky " + l.length); return !l.length; };
const jukebox = (o) => seek({ x: o.x - 19, y: Y + 1, z: o.z - 19 }, { x: o.x - 13, y: Y + 3, z: o.z - 14 }, ["minecraft:jukebox"])[0];
async function cupboard(p, o, r) {
  fill(o.x + 7, Y, o.z - 9, o.x + 9, Y + 2, o.z - 7, "oak_planks"); fill(o.x + 8, Y, o.z - 8, o.x + 8, Y + 1, o.z - 7, "air");
  r.k.spots = [{ k: "hide", p: { x: o.x + 8.5, y: Y, z: o.z - 7.5 }, n: 5 }];
  await wait(3);
}
function uncupboard(o) { fill(o.x + 7, Y, o.z - 9, o.x + 9, Y + 2, o.z - 7, "air"); }
async function noon() { world.setAbsoluteTime(24000 * 40 + 15500); await wait(2); }
function watch(p, o, r, k) {
  const e = r.actor;
  k.poses ??= new Set();
  if (!e?.isValid) return;
  k.poses.add(posing(e));
  const v = e.location;
  if (v.x > o.x - 19 && v.x < o.x - 12 && v.z > o.z - 19 && v.z < o.z - 13 && v.y < Y + 4) k.within = 1;
}
// The ceiling, the water and the bed: he is where the drawn pair is, and the player comes back to where he was.
async function grips(p, o, opt) {
  const r = state(p), d = over(), kill = opt.includes("hard"), soft = opt.includes("soft");
  // A corridor with a ceiling and a wide hall.
  fill(o.x - 4, Y, o.z + 6, o.x + 12, Y + 5, o.z + 8, "stone");
  fill(o.x - 3, Y, o.z + 7, o.x + 11, Y + 1, o.z + 7, "air");
  fill(o.x - 4, Y + 4, o.z - 4, o.x + 5, Y + 4, o.z + 4, "stone");
  // A second bed with its side to the room, a wall at the foot.
  const spots = [
    ["hoist", "hall", [0.5, Y, 0.5], "hoist"], ["hoist", "corridor", [2.5, Y, 7.5], "hoist"], ["hoist", "open", [0.5, Y, -24.5], "crush"],
    ["drown", "pond", [19.5, Y - 1, 19.5], "drown"], ["drown", "deep", [16.5, Y - 4, 16.5], "drown"], ["drown", "land", [6.5, Y, -14.5], "crush"],
    ["under", "bed", [-16.5, Y + 1, -16.5], "under"], ["under", "corridor", [2.5, Y, 7.5], "crush"],
  ];
  const peak = { hoist: 58, drown: 61, under: 60 };
  for (const [kind, where, [x, y, z], real] of spots) {
    rest(r);
    p.teleport({ x: o.x + x, y, z: o.z + z }, { rotation: { x: 0, y: 0 } });
    p.getComponent("minecraft:health").resetToMaxValue();
    await wait(8);
    Object.assign(r.m, { quiet: true, soft, hard: kill ? 1 : 0, touch: true, started: today() - 12 });
    const rec = film.get(p.id), from = p.location, odd = [];
    Object.assign(rec, { shots: [], fades: [], heard: [], clears: 0, shakes: 0 });
    let died = 0, alive, seen, high = -99, low = 999, gap = 0, wall = 0, t = 0, lock = 0;
    const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.id === p.id) died = 1; });
    const ok = start(p, r, { id: "test_" + kind, heat: 0, *run(c) {
      alive = yield* seize(c, globalThis.__run.spawn(p, r, 11, { x: from.x + 1.2, y: from.y, z: from.z }, "event", 30), kind, { lethal: kill });
    } });
    const began = system.currentTick;
    for (; r.mode !== "idle" && t < 200; t++) {
      const e = r.actor;
      if (held(p)) lock++;
      if (e?.isValid && lock) {
        const q = posing(e);
        if (q !== "none") seen = q;
        if (q === real && !died) {
          high = Math.max(high, p.location.y); low = Math.min(low, p.location.y);
          gap = Math.max(gap, Math.abs(flat(e.location, p.location) - { hoist: 0, drown: 0, under: 1.25 }[real]));
          if (real === "hoist" && !cell(d, { ...p.location, y: p.location.y + 0.1 })?.pass) wall++;
        }
      }
      await wait(2);
    }
    await wait(2);
    world.afterEvents.entityDie.unsubscribe(die);
    const hp = p.getComponent("minecraft:health")?.currentValue ?? 0;
    await wait(6);
    const back = dist(p.location, from);
    if (died) { p.respawn(); await wait(10); }
    if (!ok || !lock) odd.push("did not hold");
    if (seen !== real) odd.push("was " + seen);
    if (!free(p)) odd.push("locked");
    if (rec.shots.length && !rec.clears) odd.push("camera");
    if (!rec.shots.length && real === kind) odd.push("no camera at all");
    if (kill ? !died || alive === true : died || !alive) odd.push("outcome " + died + " " + alive);
    if (!kill && (hp > 5 || hp < 4)) odd.push("health " + hp);
    if (!kill && back > 3) odd.push("came back " + back.toFixed(1) + " away");
    if (gap > 0.35) odd.push("pair apart " + gap.toFixed(2));
    if (wall) odd.push("feet in a wall");
    if (real === "hoist" && where === "hall" && high - from.y < 1) odd.push("not lifted: " + (high - from.y).toFixed(2));
    if (real === "drown" && from.y - low < (where === "deep" ? 0.8 : 1.5)) odd.push("not sunk: " + (from.y - low).toFixed(2));
    if (peak[real] && !soft && !rec.heard.some(([, q]) => Math.abs(q - began - peak[real] - 4) <= 4)) odd.push("no blow: " + rec.heard.map(([n, q]) => q - began + " " + n).join(", "));
    if (d.getEntities({ type: "echo:witness", location: from, maxDistance: 40 }).length) odd.push("left behind");
    for (const q of rec.shots) { const b = cell(d, q.location); if (!b?.pass) odd.push("camera inside " + block(d, q.location)?.typeId); if (real === "drown" && !b?.water) odd.push("camera above the water"); }
    if (soft && (rec.shakes || rec.fades.some((q) => q < 0.4))) odd.push("effects " + rec.shakes + " " + rec.fades);
    check("seize " + kind + " " + where + (opt.length ? " " + opt : ""), !odd.length, [...new Set(odd)].join(" | "));
    log("    " + JSON.stringify({ ticks: t * 2, hp, up: +(high - from.y).toFixed(2), down: +(from.y - low).toFixed(2), gap: +gap.toFixed(2), shots: rec.shots.length, back: +back.toFixed(1), died }));
  }
}
export default async function (arg) {
  try { await suite(arg); } catch (e) { check("the suite itself", false, e + " " + e.stack); }
}
async function suite(arg) {
  globalThis.ItemStack = ItemStack;
  globalThis.__run = await import("../run.js");
  const [names = "", ...opt] = (arg || "").split(":");
  for (const g of ["domobspawning", "doweathercycle", "dodaylightcycle", "mobgriefing", "dofiretick"]) cmd("gamerule " + g + " false");
  cmd("weather clear"); cmd("difficulty easy"); cmd("gamerule naturalregeneration false");
  await noon();
  let list = Object.keys(cases);
  if (/^\d+\/\d+$/.test(names)) { const [i, n] = names.split("/").map(Number); list = list.filter((c) => !c.startsWith("siege")).filter((_, j) => j % n === i); }
  else if (names === "grips") list = [];
  else if (names) list = list.filter((c) => names.split("+").some((n) => c === n || c.startsWith(n + ".")));
  const lots = [{ x: 0, z: 0 }, { x: 96, z: 0 }, { x: 0, z: 96 }].slice(0, names === "grips" ? 1 : list.some((n) => /^(siege|hatch|dream|tenant|mine_bedroom|stairs|survivor|escape)/.test(n)) ? 1 : Math.min(3, list.length));
  for (const o of lots) await build(o);
  for (const h of nights) if (!Object.keys(cases).some((n) => n.startsWith(h.id + "."))) check(h.id + " has a test", false);
  const queue = list.slice();
  await Promise.all(lots.map(async (o, j) => {
    const p = player(o.x + 0.5, Y, o.z + 0.5, GameMode.Survival, "Tester" + j);
    await wait(16 + j * 3);
    p.setSpawnPoint({ dimension: over(), x: o.x, y: Y, z: o.z });
    state(p).m.quiet = true;
    watchCamera(p);
    if (names === "grips") return grips(p, o, opt);
    while (queue.length) { const n = queue.shift(); try { await one(p, o, n, opt, cases); } catch (e) { check(n, false, String(e) + e.stack); rest(state(p)); } }
  }));
  await until(() => !lent(), 200);
  check("nothing is lent any more", !lent() && !world.getDynamicProperty("echo:loans") && !world.structureManager.getWorldStructureIds().some((s) => s.startsWith("echo:")), [lent(), String(world.getDynamicProperty("echo:loans")).slice(0, 100)]);
  const a = active();
  check("no plans left", !a.plans && !a.slides, a);
}
