import { Entity, Player, Vector3 as V } from "@minecraft/server";
import { add, dist } from "./house.js";
import { sight } from "./motion.js";

// He never reads the player's coordinates directly. Everything he acts on is a belief:
// a place, how sure he is, and where the idea came from.
export type Belief = { p?: V; sure: number; at: number; via: "eye" | "ear" | "guess"; dir?: V };
export type NoiseKind =
  | "step"
  | "run"
  | "land"
  | "door"
  | "chest"
  | "break"
  | "place"
  | "use"
  | "hit"
  | "splash"
  | "lure";
export type Noise = { p: V; kind: NoiseKind; at: number };
// How far a sound carries through open air, in blocks.
export const loud: Record<NoiseKind, number> = {
  step: 6,
  run: 17,
  land: 9,
  door: 15,
  chest: 11,
  break: 18,
  place: 13,
  use: 7,
  hit: 15,
  splash: 12,
  lure: 24,
};
export const nobody = (): Belief => ({ sure: 0, at: 0, via: "guess" });

export type Look = { sneak: boolean; still: boolean; sprint: boolean; dark: boolean; torch: boolean; unseen: boolean };
// Share of attention per step, 0 — not visible. Pure numbers, so it can be checked without a world.
export function exposure(range: number, angle: number, open: number, l: Look, keen = 1) {
  if (open <= 0) return 0;
  // angle is the cosine between his face and the player: a cone of about 65° each way, weaker at the edge.
  if (angle < 0.12) return 0;
  const side = angle > 0.5 ? 1 : 0.35;
  let far = 25 * keen;
  if (l.dark && !l.torch) far *= 0.72;
  if (l.sprint) far += 5;
  if (l.sneak) far *= l.still ? 0.36 : 0.52;
  else if (l.still) far *= 0.86;
  if (l.unseen) far = 3;
  if (range > far) return 0;
  return Math.min(1, side * open * (0.1 + 0.62 * (1 - range / far) ** 1.3 + (range < 3 ? 0.4 : 0)));
}
// Which part of the body is not covered, 0..1.
export function uncovered(e: Entity, p: Player) {
  const eye = add(e.location, 0, 1.55),
    d = e.dimension,
    head = p.getHeadLocation(),
    feet = p.location;
  let n = 0;
  if (sight(d, eye, head)) n += 0.5;
  if (sight(d, eye, add(feet, 0, 0.9))) n += 0.35;
  if (sight(d, eye, add(feet, 0, 0.25))) n += 0.15;
  return n;
}
export function facing(e: Entity, v: V) {
  const a = e.location,
    yaw = (e.getRotation().y * Math.PI) / 180,
    r = Math.max(0.01, Math.hypot(v.x - a.x, v.z - a.z));
  return (-(v.x - a.x) * Math.sin(yaw) + (v.z - a.z) * Math.cos(yaw)) / r;
}
export function glimpse(e: Entity, p: Player, l: Look, keen = 1) {
  const range = dist(e.location, p.location);
  if (range > 34 * keen) return 0;
  const angle = facing(e, p.location);
  if (angle < 0.12 && range > 1.3) return 0;
  return exposure(range, range <= 1.3 ? 1 : angle, uncovered(e, p), l, keen);
}
// A noise gives a direction and a rough place. The farther it is, the larger the mistake.
export function listen(from: V, n: Noise, walled: boolean, keen = 1, random = Math.random) {
  const range = dist(from, n.p),
    reach = loud[n.kind] * keen * (walled ? 0.62 : 1);
  if (range > reach) return;
  const blur = Math.min(5, range * (walled ? 0.24 : 0.12));
  return {
    p: add(n.p, (random() - 0.5) * 2 * blur, 0, (random() - 0.5) * 2 * blur),
    sure: Math.max(0.35, 0.86 - (range / reach) * 0.45),
  };
}
export function believe(b: Belief, p: V, sure: number, now: number, via: Belief["via"], dir?: V) {
  if (sure < b.sure * 0.8) return false;
  b.p = p;
  b.sure = sure;
  b.at = now;
  b.via = via;
  b.dir = dir;
  return true;
}
// Five steps a second: after about ten seconds of silence he is no longer sure of anything.
export function doubt(b: Belief, now: number) {
  b.sure *= b.via === "ear" ? 0.975 : 0.985;
  if (b.sure < 0.12 || now - b.at > 160) {
    b.sure = 0;
    b.p = undefined;
    b.dir = undefined;
  }
  return b.sure;
}
// Where somebody running that way would be a moment later.
export function expected(b: Belief, now: number, limit = 7) {
  if (!b.p) return;
  if (!b.dir) return b.p;
  const t = Math.min(limit, (now - b.at) * 0.7);
  return add(b.p, b.dir.x * t, 0, b.dir.z * t);
}
