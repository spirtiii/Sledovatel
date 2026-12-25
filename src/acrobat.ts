import { Dimension, Entity, Vector3 as V } from "@minecraft/server";
import { cell } from "./cells.js";
import { add, dist, floor } from "./house.js";
import { gait, halt, pose, slide, Status } from "./motion.js";

// Everything he does away from the floor: jumps, walls, ceilings. Walking is in motion.ts.
// A body on the ceiling stands exactly one block below it: the client animations count on that.
export function ceiling(d: Dimension, v: V, min = 3, max = 9): V | undefined {
  const a = floor(v);
  for (let y = 1; y <= max; y++) {
    const c = cell(d, add(a, 0, y));
    if (!c) return;
    if (!c.pass) return y >= min && !c.leaf ? { x: a.x + 0.5, y: a.y + y - 1, z: a.z + 0.5 } : undefined;
  }
}
export function cling(e: Entity, at: V, stare = false) {
  halt(e);
  e.teleport(at);
  pose(e, stare ? "cling_stare" : "cling");
}
// Along the ceiling. "stuck" means that the ceiling ends there.
export function creep(e: Entity, to: V, speed: number): Status {
  if (dist(e.location, to) < 0.5) {
    gait(e, 0, "ceiling");
    return "here";
  }
  const k = Math.min(1, speed / dist(e.location, to));
  slide(e, add(e.location, (to.x - e.location.x) * k, (to.y - e.location.y) * k, (to.z - e.location.z) * k), 4);
  gait(e, speed, "ceiling");
  return "go";
}
// Both return the number of ticks until the body is down.
export function drop(e: Entity, to: V) {
  const t = Math.max(4, Math.round(Math.sqrt(Math.max(0.5, e.location.y - to.y)) * 6));
  pose(e, "drop");
  slide(e, to, t);
  return t;
}
export function leap(e: Entity, to: V, height = 1.2) {
  const t = Math.max(6, Math.round(dist(e.location, to) * 2.4));
  pose(e, "leap");
  slide(e, to, t);
  void height;
  return t;
}
// Straight up or down a wall. The point is beside the wall, not inside it.
export function scale(e: Entity, to: V, speed: number): Status {
  const s = creep(e, to, speed);
  gait(e, s === "go" ? speed : 0, "wall");
  return s;
}
// Runs every tick next to advance().
export function fly() {}
