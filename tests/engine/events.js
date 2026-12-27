import { arena, check, cmd, fill, log, note, over, player, set, wait, Y } from "./lib.js";
import { house } from "./replica.js";
import { bounds, dist, add, block } from "../house.js";
import { events, possible, start } from "../director.js";
import { nights } from "../nights.js";
import { parties } from "../party.js";
import { scene } from "../stagecraft.js";
import { rest, state, today } from "../run.js";
import { cameHome, note as remember, learn } from "../memory.js";
import { gaze } from "../stalking.js";
import { sight, active } from "../motion.js";
import { standing } from "../cells.js";
import { BlockVolume, world, GameMode, BlockTypes } from "@minecraft/server";

// Every event is really played: several stages with a player each, all of them on one server.
// argument: part/parts:night|day:react|ignore|approach
const size = 34;
const natural = ["air", "grass_block", "dirt", "stone", "oak_leaves", "deepslate", "water"].map((s) => "minecraft:" + s);
const box = (o) => new BlockVolume({ x: o.x - 32, y: Y - 1, z: o.z - 32 }, { x: o.x + 32, y: Y + 9, z: o.z + 32 });
function snap(o) {
  const s = new Map();
  for (const v of over().getBlocks(box(o), { excludeTypes: natural }, true).getBlockLocationIterator()) {
    const b = over().getBlock(v);
    if (b) s.set(`${v.x - o.x} ${v.y - Y} ${v.z - o.z}`, b.typeId.slice(10) + JSON.stringify(b.permutation.getAllStates()));
  }
  return s;
}
function diff(a, b) {
  const out = [];
  for (const [k, v] of a) if (b.get(k) !== v) out.push(k + ": " + v.split("{")[0] + " → " + (b.get(k) ?? "-").split("{")[0]);
  for (const [k, v] of b) if (!a.has(k)) out.push(k + ": + " + v.split("{")[0]);
  return out;
}
async function build(o) {
  cmd(`tickingarea add circle ${o.x} ${Y} ${o.z} 3 s${o.x}x${o.z}`);
  for (let i = 0; i < 300; i += 2) {
    if ([-1, 1].every((i) => [-1, 1].every((j) => block(over(), { x: o.x + i * size, y: Y, z: o.z + j * size })))) break;
    await wait(2);
  }
  for (let x = -size; x < size; x += 17)
    for (let z = -size; z < size; z += 17) {
      const f = (a, b, t) => fill(o.x + x, a, o.z + z, o.x + x + 16, b, o.z + z + 16, t);
      f(Y - 9, Y - 5, "stone");
      f(Y - 4, Y - 2, "dirt");
      f(Y - 1, Y - 1, "grass_block");
      f(Y, Y + 26, "air");
    }
  house(o.x - 20, o.z - 20);
  fill(o.x - 17, Y + 1, o.z - 12 - 1, o.x - 17, Y + 1, o.z - 13, "oak_planks");
  // Trees in front of the house and further away.
  for (const [x, z] of [[4, -14], [12, -6], [14, 8], [-8, 14], [-24, 4], [6, 20], [24, 20], [-14, 25], [24, -20]]) {
    fill(o.x + x - 2, Y + 4, o.z + z - 2, o.x + x + 2, Y + 6, o.z + z + 2, "oak_leaves");
    fill(o.x + x, Y, o.z + z, o.x + x, Y + 5, o.z + z, "oak_log");
  }
  // Another hut with a door, a pond, a stone heap and lights.
  fill(o.x + 18, Y, o.z - 2, o.x + 24, Y + 4, o.z + 4, "cobblestone");
  fill(o.x + 19, Y, o.z - 1, o.x + 23, Y + 3, o.z + 3, "air");
  set(o.x + 18, Y, o.z + 1, "wooden_door");
  set(o.x + 21, Y, o.z + 4, "spruce_door");
  // It is cold at this height: without a roof the pond freezes.
  fill(o.x - 6, Y + 18, o.z + 18, o.x + 2, Y + 18, o.z + 27, "glass");
  // On a busy computer this corner may be loaded later than the rest.
  for (let i = 0; i < 30; i++) {
    fill(o.x - 4, Y - 2, o.z + 20, o.x, Y - 1, o.z + 25, "water");
    if (/water/.test(block(over(), { x: o.x - 2, y: Y - 1, z: o.z + 22 })?.typeId ?? "")) break;
    await wait(5);
  }
  set(o.x - 2, Y, o.z - 4, "torch");
  set(o.x + 3, Y, o.z + 3, "torch");
  set(o.x + 8, Y, o.z + 1, "bell");
  set(o.x - 10, Y, o.z - 10, "chest");
  set(o.x - 13, Y, o.z + 6, "wooden_door");
}
function dig(o) {
  // A mine far below the meadow.
  fill(o.x - 24, 28, o.z - 8, o.x + 24, 40, o.z + 8, "stone");
  fill(o.x - 22, 32, o.z - 1, o.x + 22, 34, o.z + 1, "air");
  fill(o.x + 10, 32, o.z - 7, o.x + 12, 34, o.z + 7, "air");
  fill(o.x - 14, 32, o.z - 7, o.x - 12, 34, o.z - 2, "air");
  fill(o.x - 14, 32, o.z + 2, o.x - 8, 38, o.z + 7, "air");
  set(o.x + 4, 32, o.z - 1, "torch");
  set(o.x - 6, 32, o.z + 1, "torch");
}
const people = ["villager_v2", "villager_v2", "villager_v2", "iron_golem"],
  herd = ["sheep", "sheep", "sheep", "cow", "cow", "pig"];
function stock(p, o, h) {
  const d = over(),
    put = (t, x, z, y = Y) => d.spawnEntity("minecraft:" + t, { x: o.x + x + 0.5, y, z: o.z + z + 0.5 });
  if (h.id.startsWith("v_")) people.forEach((t, i) => put(t, 6 + i * 2, 5));
  herd.forEach((t, i) => put(t, -6 + (i % 3) * 3, 8 + i));
  if (h.id === "dog") { const c = put("wolf", 2, 2).getComponent("minecraft:tameable"); log("  tamed " + c?.tame(p) + " " + (c?.tamedToPlayerId === p.id)); }
  if (["monsters", "warned"].includes(h.id)) put("zombie", -4, -7);
  if (h.id === "armour") put("armor_stand", 5, 3);
}
function mindset(p, r, o, h) {
  const m = r.m, k = r.k, at = today();
  m.quiet = true;
  m.touch = touch;
  m.wild = ["pursuit", "waylay"].includes(h.id) || !!globalThis.WILD;
  m.started = at - Math.max(h.day, h.till ? Math.min(h.till, h.day) : 0, 1) + 1;
  if (!h.till && h.day < 12) m.started = at - 12;
  m.home = bounds({ x: o.x - 20, y: Y, z: o.z - 20 }, { x: o.x - 12, y: Y, z: o.z - 13 });
  m.copy = bounds({ x: o.x + 18, y: Y, z: o.z - 2 }, { x: o.x + 24, y: Y, z: o.z + 4 });
  m.words = ["День 3 • дом мой", "День 4 • я боюсь темноты", "День 5 • уходи"];
  m.pets = undefined;
  k.said = [{ d: at - 1, t: "я боюсь темноты", i: "fear" }, { d: at - 2, t: "дом мой" }, { d: at - 1, me: true, t: "Я запомню." }];
  m.fear = "темнота";
  k.stage = 5; k.trust = h.id === "warned" ? 80 : 50; k.brave = 0.6; k.away = h.id === "returned" ? -1 : 0;
  k.revenge = h.id === "revenge" ? at : 0;
  k.state = h.moods[0]; k.tension = 0; k.calm = 0;
  k.past = [{ d: at - 1, p: { x: o.x + 14, y: Y, z: o.z - 4 } }, { x: o.x + 14, y: Y, z: o.z - 4 }, { x: o.x - 8, y: Y, z: o.z + 9 }, { x: o.x + 9, y: Y, z: o.z - 8 }].slice(1);
  k.steps = k.past.slice();
  k.spots = [];
  remember(k, "chest", { x: o.x - 10, y: Y, z: o.z - 10 }, at, 3);
  remember(k, "work", { x: o.x - 6, y: Y, z: o.z + 15 }, at, 3);
  remember(k, "work", { x: o.x + 14, y: Y, z: o.z + 14 }, at, 3);
  remember(k, "bed", { x: o.x - 18, y: Y + 1, z: o.z - 15 }, at, 3);
  remember(k, "door", { x: o.x - 17, y: Y + 1, z: o.z - 20 }, at, 3);
  remember(k, "hide", { x: o.x + 21, y: Y, z: o.z + 1 }, at, 2);
  for (let i = 0; i < 12; i++) learn(m, { x: o.x - 12 + i * 2, y: Y, z: o.z });
  // A way from home which he has learned, and the player is walking along it.
  const path = Array.from({ length: 9 }, (_, i) => ({ x: o.x + 0.5, y: Y, z: o.z - 14 + i * 5 }));
  m.trips = [{ n: 4, d: at, to: path[8], path }];
  if (h.id === "waylay") r.trail = [5, 4, 3, 2, 1].map((i) => ({ ...r.trail[0], p: { x: p.location.x, y: p.location.y, z: p.location.z - i } }));
  for (let i = 0; i < 4; i++) cameHome(k, 12000);
  if (h.id === "window_knock") m.home = bounds({ x: o.x - 20, y: Y - 3, z: o.z - 20 }, { x: o.x - 12, y: Y + 5, z: o.z - 13 });
  r.rain = h.id === "rain";
  r.cameLate = h.id === "late" ? r.now : -9999;
  r.tapped = [r.now - 6, r.now - 4, r.now - 2];
  r.running = ["extra_step", "bridge_run", "in_step"].includes(h.id) ? 8 : 0;
  if (h.id === "beside") r.stopped = 40;
  if (["bedside", "sleep_talk"].includes(h.id)) r.moment = { place: "wake", until: r.now + 68 };
}
let touch = true;
// These need a sleeping player or deep water. The suite "scares" lies down and dives for them, "nights" plays the long ones, "party" brings friends.
const elsewhere = ["paralysis", "bed_drag", "under_water", ...nights.map((h) => h.id), ...parties.map((h) => h.id)];
// Nobody can look round a corner in the middle of a meadow.
const first = { corner: "door", inside_door: "inside" };
// They hold on to a wall, a ceiling, a trunk or the water on purpose.
const hangs = ["ceiling", "ceiling_drop", "wall_face", "hand", "tree_climb", "tree_leap", "water_head", "bedside", "last_light", "face_window"];
// A leap or a fall is fast, and "closer" moves him only while the screen is black.
const leaps = ["ceiling", "perch", "tree_leap", "ceiling_drop", "closer"];
const spotsOf = (o) => ({
  open: { x: o.x + 0.5, y: Y, z: o.z + 0.5 },
  inside: { x: o.x - 15.5, y: Y + 1, z: o.z - 16.5 },
  door: { x: o.x - 16.5, y: Y + 1, z: o.z - 18.5 },
  edge: { x: o.x + 2.5, y: Y, z: o.z - 12.5 },
  mine: { x: o.x + 0.5, y: 32, z: o.z + 0.5 },
  attic: { x: o.x - 15.5, y: Y + 6, z: o.z - 16.5 },
  hall: { x: o.x + 20.5, y: Y, z: o.z + 0.5 },
});
async function play(p, o, h, how) {
  const d = over(), r = state(p), spots = spotsOf(o), t0 = Date.now();
  rest(r);
  for (const e of d.getEntities({ location: { x: o.x, y: Y, z: o.z }, maxDistance: 60 })) if (e.typeId !== "minecraft:player") e.remove();
  for (const e of d.getEntities({ location: { x: o.x, y: 34, z: o.z }, maxDistance: 40 })) if (e.typeId !== "minecraft:player") e.remove();
  stock(p, o, h);
  p.getComponent("minecraft:health")?.resetToMaxValue();
  let c;
  const doors = [[-17, Y + 1, -20], [18, Y, 1], [21, Y, 4], [-13, Y, 6]];
  if (["door_behind", "inside_door"].includes(h.id)) {
    const b = d.getBlock({ x: o.x - 17, y: Y + 1, z: o.z - 20 });
    b.setPermutation(b.permutation.withState("open_bit", true));
  }
  await wait(4);
  const before = snap(o);
  for (const at of [first[h.id], "open", "inside", "door", "edge", "mine", "attic", "hall"].filter(Boolean)) {
    p.teleport(spots[at], { rotation: { x: 0, y: at === "inside" ? 180 : 0 } });
    p.isSneaking = false;
    await wait(26);
    mindset(p, r, o, h);
    c = scene(p, r);
    if (possible(c, h, false)) break;
    c = undefined;
  }
  if (!c && !touch && /m\.touch/.test(String(h.when))) {
    log("  " + h.id + " is off because blocks must not be changed");
    return;
  }
  if (!c) {
    if (h.id === "water_head") log("  pond " + [-2, -1, 0].map((y) => [21, 23].map((z) => block(d, { x: o.x - 2, y: Y + y, z: o.z + z })?.typeId)).join() + " open " + scene(p, r).open);
    check(h.id + " can be started", false, "no place");
    return;
  }
  const seenIds = new Set(), odd = [];
  let steps = 0, last = new Map(), body = 0;
  if (!start(p, r, h)) {
    log("  " + h.id + " found no corner");
    for (let i = 0; i < 15 && r.mode === "idle"; i++) { p.setRotation({ x: 0, y: i * 60 - 180 }); await wait(6); mindset(p, r, o, h); start(p, r, h); }
    check(h.id + " starts after turning around", r.mode !== "idle");
  }
  const began = r.now;
  let closed = 0;
  const look = () => {
    const list = [r.actor, ...r.extras].filter((e) => e?.isValid);
    for (const e of list) {
      const a = e.location, range = dist(a, p.location), eye = add(a, 0, 1.2);
      const inView = gaze(p, eye) > 0.72 && sight(d, p.getHeadLocation(), eye);
      if (!seenIds.has(e.id)) {
        seenIds.add(e.id);
        body++;
        if (inView && range < 9) odd.push("appears in view at " + range.toFixed(1));
        if (e.typeId === "echo:witness" && standing(d, a) === undefined && standing(d, add(a, 0, -1)) === undefined && !hangs.includes(h.id)) odd.push("stands nowhere at " + (a.x - o.x).toFixed(1) + " " + (a.y - Y).toFixed(1) + " " + (a.z - o.z).toFixed(1));
      } else {
        const l = last.get(e.id);
        if (l && inView && dist(l, a) > 2.2 && !leaps.includes(h.id)) odd.push("jumps " + dist(l, a).toFixed(1));
      }
      last.set(e.id, a);
      if (a.y > Y + 7 && r.actor?.id === e.id && !["ceiling", "tree_climb", "perch"].includes(h.id)) odd.push("high " + (a.y - Y).toFixed(1));
    }
  };
  while (r.mode !== "idle" && steps < 700) {
    look();
    const e = r.actor?.isValid ? r.actor : r.extras.find((x) => x.isValid);
    if (e && how !== "ignore" && steps % 5 === 0 && r.now - began > 30) {
      p.lookAtEntity(e);
      if (how === "approach" && dist(e.location, p.location) > 2) p.moveToLocation({ x: e.location.x, y: p.location.y, z: e.location.z }, { speed: 0.6 });
    } else if (steps % 30 === 15) p.setRotation({ x: 0, y: ((steps * 47) % 360) - 180 });
    steps++;
    await wait(4);
    if (["hide", "search"].includes(r.mode) || r.ask) {
      log("  " + h.id + " turned into " + r.mode);
      closed = 1;
      break;
    }
  }
  const mode = r.mode;
  p.stopMoving?.();
  if (closed) rest(r);
  await wait(14);
  const left = [...d.getEntities({ type: "echo:witness", location: { x: o.x, y: Y, z: o.z }, maxDistance: 60 })].length + d.getEntities({ tags: ["echo.temporary"], location: { x: o.x, y: Y, z: o.z }, maxDistance: 60 }).length;
  // Villagers open doors without asking anybody.
  const now = snap(o), changes = diff(before, now).filter((s) => !h.id.startsWith("v_") || !/_door →/.test(s));
  const ok = (mode === "idle" || closed) && !left && !odd.some((s) => !s.startsWith("appears")) && !r.undo.length && (touch || !changes.length);
  check(h.id + " " + how, ok, { mode, left, undo: r.undo.length, odd: [...new Set(odd)].slice(0, 4), changes: changes.slice(0, 5) });
  log("  " + h.id + " " + ((r.now - began) / 5).toFixed(0) + " s, bodies " + body + (odd.length ? " · " + [...new Set(odd)].slice(0, 3).join("; ") : "") + (changes.length ? " · changed " + changes.length + ": " + changes.slice(0, 3).join("; ") : ""));
  // Put the stage back for the next event.
  if (changes.length) {
    for (const s of changes) {
      const [x, y, z] = s.split(":")[0].split(" ").map(Number);
      if (/\+ /.test(s)) set(x + o.x, y + Y, z + o.z, y < 0 ? "grass_block" : "air");
    }
    if (changes.some((s) => /→/.test(s))) await build(o);
  }
  void doors; void t0;
}
export default async function (arg) {
  globalThis.ItemStack = (await import("@minecraft/server")).ItemStack;
  const [part, time, how, hands] = (arg || "0/1:night:react:touch").split(":");
  touch = hands !== "clean";
  cmd("gamerule domobspawning false"); cmd("gamerule doweathercycle false"); cmd("gamerule dodaylightcycle false"); cmd("gamerule mobgriefing false"); cmd("gamerule dofiretick false"); cmd("weather clear"); cmd("difficulty peaceful"); cmd("difficulty easy");
  world.setAbsoluteTime(24000 * 40 + (time === "day" ? 5000 : 15500));
  const [i, n] = part.includes("/") ? part.split("/").map(Number) : [0, 1];
  const daylight = ["far_self", "hotbar", "v_hide"];
  let list = part.includes("/") ? events.filter((h) => (time === "day") === daylight.includes(h.id) || (time === "day" && !["dark"].some(() => /c\.dark/.test(String(h.when))))) : events.filter((h) => part.split("+").includes(h.id));
  list = list.filter((h) => !["join", ...elsewhere].includes(h.id) || !part.includes("/")).filter((_, j) => j % n === i);
  const stages = [{ x: 0, z: 0 }, { x: 96, z: 0 }, { x: 0, z: 96 }, { x: 96, z: 96 }].slice(0, Math.min(4, list.length));
  for (const o of stages) await build(o);
  cmd("tickingarea add circle 0 40 0 1 mine");
  for (const o of stages) dig(o);
  note(list.length + " events");
  const queue = list.slice();
  await Promise.all(stages.map(async (o, j) => {
    const p = player(o.x + 0.5, Y, o.z + 0.5, GameMode.Survival, "Tester" + j);
    await wait(15 + j * 3);
    state(p).m.quiet = true;
    while (queue.length) {
      const h = queue.shift();
      try { await play(p, o, h, how); } catch (e) { check(h.id, false, String(e) + e.stack); rest(state(p)); }
    }
  }));
  const a = active();
  check("no plans left", !a.plans && !a.slides, a);
  void BlockTypes;
}
