import { Entity, Player, Vector3 as V, Dimension } from "@minecraft/server";
import { add, dist, block, floor } from "./house.js";
import { sight, face, id, form, spot, go, halt, relocate, slide } from "./motion.js";
import { footing, passes, standing } from "./cells.js";
export const kinds = [
  "",
  "",
  "",
  "",
  "minecraft:wolf",
  "minecraft:pig",
  "minecraft:chicken",
  "minecraft:cow",
  "minecraft:sheep",
  "minecraft:cat",
  "minecraft:rabbit",
  "",
];
export const animalTag = "echo.temporary";
export function make(p: Player, n: number, v: V) {
  const e = p.dimension.spawnEntity(kinds[n] || id, v);
  e.setDynamicProperty("echo:owner", p.id);
  if (kinds[n]) e.addTag(animalTag);
  else {
    form(e, n);
    face(e, p.location);
  }
  return e;
}
export function replace(p: Player, e: Entity, n: number) {
  halt(e);
  if ((kinds[n] || id) === e.typeId) {
    if (e.typeId === id) form(e, n);
    return e;
  }
  const next = make(p, n, e.location);
  e.remove();
  return next;
}
export function aimed(p: Player, e: Entity) {
  try {
    const hits = p.getEntitiesFromViewDirection({ maxDistance: 48, ignoreBlockCollision: false });
    hits.sort((a, b) => a.distance - b.distance);
    return hits[0]?.entity.id === e.id;
  } catch {
    return false;
  }
}
// Cosine between the crosshair and a point. 1 is straight ahead.
export function gaze(p: Player, v: V) {
  const a = p.getHeadLocation(),
    f = p.getViewDirection();
  return ((v.x - a.x) * f.x + (v.y - a.y) * f.y + (v.z - a.z) * f.z) / Math.max(0.01, dist(a, v));
}
export function behindView(p: Player, v: V) {
  if (gaze(p, add(v, 0, 1.52)) < 0.39) return true;
  const a = p.getHeadLocation();
  return !sight(p.dimension, a, add(v, 0, 1.52)) && !sight(p.dimension, a, add(v, 0, 0.6));
}
export const ground = (d: Dimension, v: V) => footing(d, v) === "land";
const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
// Search the *edge* of a two-block trunk, wall or rock. Never fall back to the middle of a field in the prologue.
export function lookout(p: Player, strict = true, from: V = p.location) {
  const d = p.dimension,
    c = from;
  let wall: V | undefined, edge: V | undefined;
  const offset = Math.random() * 6.28;
  for (let i = 0; i < 64; i++) {
    const t = i * 2.39996 + offset,
      r = strict ? 18 + ((i * 7) % 13) : 14 + ((i * 7) % 13);
    const x = Math.floor(c.x + Math.sin(t) * r) + 0.5,
      z = Math.floor(c.z + Math.cos(t) * r) + 0.5;
    for (const dy of [0, 1, -1, 2, -2, 3, -3]) {
      const v = { x, y: Math.floor(c.y) + dy, z };
      if (!ground(d, v) || !behindView(p, v) || dist(v, p.location) < 12) continue;
      edge ??= v;
      for (const [dx, dz] of directions) {
        const base = block(d, add(v, dx, 0, dz)),
          top = block(d, add(v, dx, 1, dz));
        if (!base || !top || base.isAir || top.isAir || base.isLiquid || top.isLiquid) continue;
        if (/(_log|_wood|_stem|:log2?)$/.test(base.typeId)) return v;
        if (/stone|brick|planks|dirt|deepslate|terracotta/.test(base.typeId)) wall ??= v;
      }
      break;
    }
  }
  return wall ?? (strict ? undefined : edge);
}
export function approachSpot(p: Player, min = 10, max = 19) {
  for (let i = 0; i < 14; i++) {
    const v = spot(p.dimension, p.location, min, max);
    if (v && dist(v, p.location) >= min - 1.5 && behindView(p, v)) return v;
  }
}
// A place with something solid between it and the player's eyes.
export function hiding(p: Player, from: V, min = 5, max = 14) {
  let best: V | undefined,
    score = -Infinity;
  const eye = p.getHeadLocation();
  for (let i = 0; i < 18; i++) {
    const v = spot(p.dimension, from, min, max);
    if (!v || dist(v, p.location) < 9 || sight(p.dimension, eye, add(v, 0, 1.5))) continue;
    const s = dist(v, p.location) - 0.6 * dist(v, from);
    if (s > score) {
      best = v;
      score = s;
    }
  }
  return best;
}
// Lean out from behind a trunk by a third of a block, wait, hide again.
export function peek(e: Entity, home: V, p: Player, out: boolean) {
  const to = p.location,
    r = Math.max(0.1, Math.hypot(to.x - home.x, to.z - home.z)),
    side = { x: (to.z - home.z) / r, z: -(to.x - home.x) / r };
  const want = add(home, side.x * 0.46, 0, side.z * 0.46);
  const v = out && passes(e.dimension, want) && passes(e.dimension, add(want, 0, 1)) ? want : home;
  if (dist(v, e.location) > 0.04) slide(e, v, 9);
  face(e, to);
}
// A point level with the player, twenty blocks aside, where the wood is.
export function flank(p: Player, e: Entity, heading: V) {
  const a = p.location,
    b = e.location,
    r = Math.hypot(heading.x, heading.z) || 1,
    fx = heading.x / r,
    fz = heading.z / r;
  const side = Math.sign((b.x - a.x) * fz - (b.z - a.z) * fx) || 1;
  const want = add(floor(a), fx * 5 + fz * side * 20, 0, fz * 5 - fx * side * 20);
  return spot(p.dimension, want, 0, 4);
}
// How an animal that is not an animal behaves.
export type Quirk = "plain" | "stare" | "follow" | "fade" | "still";
export function beast(e: Entity, p: Player, now: number, quirk: Quirk) {
  const a = e.location,
    b = p.location,
    r = dist(a, b);
  if (quirk === "stare" || quirk === "still") {
    if (r < 32) face(e, b);
    if (quirk === "still") e.clearVelocity();
    return true;
  }
  if (quirk === "follow") {
    const looked = gaze(p, add(a, 0, 0.7)) > 0.93;
    if (looked || r < 4.5) {
      halt(e);
      if (now % 5 === 0) face(e, b);
    } else if (r < 40) go(e, b, 0.62, { near: 4 });
    return true;
  }
  if (quirk === "fade" && r > 6 && now % 5 === 0 && behindView(p, a)) return false;
  if (now % 17 === 0 && r < 30 && sight(e.dimension, add(a, 0, 0.8), p.getHeadLocation())) face(e, b);
  // Leave idle wandering and pathfinding to the actual vanilla animal.
  if (now % 35 === 0 && r > 18 && e.isOnGround) {
    const dx = (b.x - a.x) / r,
      dz = (b.z - a.z) / r;
    if (standing(e.dimension, add(a, dx, 0, dz)) !== undefined)
      e.applyImpulse({ x: 0.11 * dx, y: 0, z: 0.11 * dz });
  }
  return true;
}
// Once an animal is tamed the game no longer tells whose it is, only that it has an owner.
export function tamed(p: Player, e: Entity) {
  if (!e.getComponent("minecraft:is_tamed")) return false;
  const near = p.dimension.getPlayers({ location: e.location, closest: 1 })[0];
  return !near || near.id === p.id;
}
export function locals(p: Player, range = 27) {
  const around = p.dimension.getEntities({ location: p.location, maxDistance: range });
  const villagers = around.filter((e) => /^minecraft:villager(_v2)?$/.test(e.typeId));
  const guards = around.filter((e) => e.typeId === "minecraft:iron_golem");
  const herd = around.filter((e) => kinds.includes(e.typeId) && !e.hasTag(animalTag));
  return { villagers, guards, herd };
}
export function gather(list: Entity[], point: V, blind = false) {
  for (const e of list.slice(0, 9)) {
    if (!e.isValid || dist(e.location, point) < 0.8) continue;
    if (blind || sight(e.dimension, e.getHeadLocation(), add(point, 0, 1))) face(e, point);
  }
}
// Step out of a dead end while nobody watches. Returns false if there is no honest place to continue from.
export function rescue(p: Player, e: Entity, v?: V) {
  if (!behindView(p, e.location)) return false;
  const to = v ?? approachSpot(p, 12, 20);
  if (!to || !behindView(p, to)) return false;
  relocate(e, to);
  return true;
}
