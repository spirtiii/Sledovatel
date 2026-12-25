import { check, cmd, fill, log, note, over, player, set, until, wait, Y } from "./lib.js";
import { at, body, build, doorAt, film, flat, free, full, items, lie, one, opened, press, turn, walk, watchCamera } from "./scares.js";
import { block, dist } from "../house.js";
import { rest, state, today } from "../run.js";
import { active, posing } from "../motion.js";
import { cell } from "../cells.js";
import { held, seize } from "../cinema.js";
import { nights } from "../nights.js";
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
const board = async (p, o) => { const b = over().spawnEntity("minecraft:boat", { x: o.x + 19.5, y: Y, z: o.z + 19.5 }); await wait(20); b.getComponent("minecraft:rideable").addRider(p); await wait(8); };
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
};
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
  const lots = [{ x: 0, z: 0 }, { x: 96, z: 0 }, { x: 0, z: 96 }].slice(0, names === "grips" ? 1 : list.some((n) => /^(siege|hatch|dream)/.test(n)) ? 1 : Math.min(3, list.length));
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
