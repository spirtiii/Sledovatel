import { Player, Entity, Vector3 as V, world } from "@minecraft/server";
import { Scene, Place } from "./events.js";
import { Diary, predict, roads } from "./memory.js";
import { add, dist, floor, stand, mid } from "./house.js";
import { face, sight, go, halt, spot, prop, pose, posing, relocate, style } from "./motion.js";
import type { Gait, Pose } from "./poses.js";
import { behindView } from "./stalking.js";
import { whip } from "./cinema.js";

// The hundred short scenes of 0.4. Their order is saved in worlds, the acting is new.
export type Moment = { place: Place; until: number };
export type Act = { card: Scene; origin: V; where: V; at: number; switched: boolean; seen: boolean };
export function nearby(p: Player, m: Diary, now: number, moment?: Moment) {
  const v = p.location,
    hour = world.getTimeOfDay(),
    list: Place[] = ["any"];
  if (hour >= 13000 && hour < 23500) list.push("night");
  if (v.y < 45) list.push("mine");
  if (m.words.length) list.push("talk");
  if (m.home && dist(mid(m.home), v) < 16) list.push("home");
  if (m.copy && dist(mid(m.copy), v) < 17) list.push("copy");
  if (m.prev && (m.trails[m.prev]?.n ?? 0) > 1) list.push("road");
  if (moment && moment.until > now) list.push(moment.place);
  return list;
}
export function sidePoint(p: Player, side: Scene["side"], range: number) {
  const a = p.location,
    t =
      (p.getRotation().y * Math.PI) / 180 +
      (side === "left" ? -Math.PI / 2 : side === "right" ? Math.PI / 2 : side === "back" ? Math.PI : 0);
  if (side === "above" || side === "below") return add(a, 0, side === "above" ? 4 : -3);
  return add(a, -Math.sin(t) * range, 0, Math.cos(t) * range);
}
export function anchor(p: Player, m: Diary, s: Scene) {
  const a = p.location,
    d = p.dimension;
  if (s.side === "path") {
    const next = predict(m);
    if (next && dist(a, next) > 3 && stand(d, next)) return next;
    const road = roads(m, a).find((t) => stand(d, t.p) && dist(t.p, a) < 20);
    if (road) return road.p;
  }
  if (s.side === "door") {
    const c = [m.home, m.copy]
      .filter((box) => box && dist(mid(box), a) < 18)
      .map((b) => mid(b!))
      .sort((x, y) => dist(x, a) - dist(y, a))[0];
    if (c) {
      const v = spot(d, c, 4, 8);
      if (v && dist(v, a) > 2) return v;
    }
  }
  const target = sidePoint(p, s.side, s.trick === "sound" ? 3 : 7);
  if (s.trick === "sound") return target;
  for (const dy of [0, 1, -1, 2, -2]) {
    const v = add(floor(target), 0.5, dy, 0.5);
    if (stand(d, v)) return v;
  }
  return spot(d, target, 1, 3) ?? spot(d, a, 4, 10);
}
// What the body does while it waits, by the kind of scene.
const idle: Partial<Record<Scene["trick"], Pose[]>> = {
  freeze: ["stiff", "reach", "broken", "twitch"],
  blink: ["tilt", "stare", "flicker", "smile"],
  approach: ["beckon", "reach", "sway"],
  vanish: ["shush", "wave", "stare", "smile"],
  stare: ["stare", "tilt", "owl", "smile"],
  swap: ["spasm", "wring", "rock", "twitch"],
  behind: ["look_down", "reach", "smile"],
  still: ["stiff", "jaw", "corner", "sway"],
  drift: ["listen", "scan"],
};
// How the body moves, by the kind of scene. Everything not named here simply walks.
const manner: Partial<Record<Scene["trick"], Gait>> = { rush: "rush", flee: "rush", freeze: "stalk", behind: "stalk", orbit: "stalk" };
// Result strings leave health, chat, and end-of-scene cleanup to the caller.
export function perform(p: Player, e: Entity | undefined, act: Act, now: number) {
  const s = act.card,
    n = now - act.at,
    k = s.trick;
  if (k === "sound") return n === 8 || n === 16 ? "echo" : n >= 22 ? "end" : "wait";
  if (!e?.isValid) return "end";
  const a = e.location,
    b = p.location,
    d = dist(a, b);
  if (d > 45 || n > 85) return "end";
  const v = p.getViewDirection(),
    eye = p.getHeadLocation(),
    target = add(a, 0, s.mask >= 4 && s.mask < 11 ? 0.8 : 1.55);
  const dot =
    ((target.x - eye.x) * v.x + (target.y - eye.y) * v.y + (target.z - eye.z) * v.z) /
    Math.max(0.01, dist(eye, target));
  const looked = dot > 0.76 && sight(p.dimension, eye, target);
  const first = looked && !act.seen;
  act.seen = act.seen || looked;
  if (n === 1 && manner[k]) style(e, manner[k]);
  // He turns to every glance. The head comes round before the body does.
  if (first && !["echo", "flee", "still", "freeze"].includes(k)) whip(e, p.location);
  let dest: V | undefined,
    speed = 0.48;
  if (k === "freeze" && !looked) {
    dest = b;
    speed = 0.82;
  }
  if (k === "rush" && n > 8) {
    dest = b;
    speed = 1.04;
  }
  if (k === "approach") dest = b;
  if (k === "flee" || k === "drift") {
    if (n % 12 === 1 || dist(a, act.where) < 1) {
      const goal =
        k === "drift"
          ? sidePoint(p, s.side === "left" ? "right" : "left", 6)
          : add(a, (a.x - b.x) * 0.6, 0, (a.z - b.z) * 0.6);
      act.where = spot(p.dimension, goal, 0, 3) ?? a;
    }
    dest = act.where;
  }
  if (k === "orbit") {
    if (n % 6 === 1) {
      const loc = add(b, 5 * Math.cos(n * 0.102), 0, 5 * Math.sin(n * 0.102));
      act.where = spot(p.dimension, loc, 0, 1.8) ?? loc;
    }
    dest = act.where;
    speed = 0.72;
  }
  if (posing(e) === "whip") halt(e);
  else if (k === "echo") {
    const r = p.getRotation();
    e.setRotation({ x: 0, y: r.y });
    prop(e, "duck", +p.isSneaking);
    prop(e, "look", Math.max(0, Math.min(120, Math.round(r.x + 60))));
    prop(e, "hit", +p.isJumping);
  } else if (dest && dist(dest, a) > 0.8) go(e, dest, speed, { near: 0.8 });
  else {
    halt(e);
    face(e, b);
    const set = idle[k];
    if (set && n % 20 === 4 && posing(e) === "none") pose(e, set[Math.floor(Math.random() * set.length)], 3);
  }
  if (k === "vanish" && ((looked && n >= 3) || n > 36)) return "end";
  if (k === "still" && dist(act.origin, b) > 1.5) return "end";
  if (k === "behind" && n === 10) {
    const rear = spot(p.dimension, sidePoint(p, "back", 3), 0, 1.2);
    if (rear && !looked && behindView(p, rear)) relocate(e, rear);
    return "echo";
  }
  if (
    ((k === "rush" || k === "freeze") && d < 2.1) ||
    (k === "still" && n >= 25) ||
    (k === "behind" && n > 10 && looked && d < 5)
  )
    return "shock";
  if (
    !act.switched &&
    ((k === "blink" && first) ||
      (k === "stare" && looked && n >= 9) ||
      (k === "approach" && d < 2.5) ||
      (n === 30 && k !== "freeze" && k !== "rush"))
  ) {
    act.switched = true;
    return "swap";
  }
  if (act.switched && n > 49) return "end";
  return "wait";
}
