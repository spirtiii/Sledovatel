import { Dimension, Entity, Vector3 as V } from "@minecraft/server";
import { add, block, dist, floor } from "./house.js";
import { cell, sees, standing, footing } from "./cells.js";
import { Finder, Hop } from "./navigation.js";
import { Gait, Pose, gaits, once, poses } from "./poses.js";
export const id = "echo:witness";
// Kept as the common name for "is there a wall between these points".
export const sight = sees;

export function spot(d: Dimension, c: V, min: number, max: number) {
  for (let i = 0; i < 28; i++) {
    const t = Math.random() * 6.28,
      r = min + Math.random() * (max - min);
    const x = Math.floor(c.x + r * Math.sin(t)) + 0.5,
      z = Math.floor(c.z + r * Math.cos(t)) + 0.5;
    for (const off of [0, 1, -1, 2, -2, 3, -3]) {
      const p = { x, y: Math.floor(c.y) + off, z };
      if (footing(d, p)) return p;
    }
  }
}
const yawTo = (a: V, p: V) => (-Math.atan2(p.x - a.x, p.z - a.z) * 180) / Math.PI;
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
export const own = (e: Entity) => e.typeId === id;
export function prop(e: Entity, k: string, v: number) {
  if (e.typeId !== id) return;
  if (e.getProperty("echo:" + k) !== v) e.setProperty("echo:" + k, v);
}
// The body turns after the head, never faster than a person would. quick is for jumps and scares.
export function face(e: Entity, p: V, quick = false) {
  const a = e.location,
    want = yawTo(a, p);
  if (!own(e)) {
    e.setRotation({ x: 0, y: want });
    return;
  }
  const yaw = e.getRotation().y,
    d = wrap(want - yaw),
    step = quick ? d : Math.max(-26, Math.min(26, d));
  if (Math.abs(step) > 0.5) e.setRotation({ x: 0, y: wrap(yaw + step) });
  look(e, p, d - step);
}
function look(e: Entity, p: V, side: number) {
  const a = e.location,
    eye = 1.55,
    down = (Math.atan2(a.y + eye - (p.y + 1.5), Math.max(0.6, Math.hypot(p.x - a.x, p.z - a.z))) * 180) / Math.PI;
  prop(e, "turn", Math.round(90 + Math.max(-85, Math.min(85, side))));
  prop(e, "look", Math.round(60 + Math.max(-50, Math.min(50, down))));
}
// Only the head follows the target, the body goes on with its own business.
export function glance(e: Entity, p: V) {
  if (own(e)) look(e, p, wrap(yawTo(e.location, p) - e.getRotation().y));
}
export function ahead(e: Entity) {
  prop(e, "turn", 90);
  prop(e, "look", 60);
}
export function form(e: Entity, n: number) {
  prop(e, "form", n);
  prop(e, "duck", 0);
  prop(e, "hit", 0);
  ahead(e);
  pose(e, "none");
  gait(e, 0);
}
const posed = new Map<string, { e: Entity; left: number }>();
// Play an animation. One-shot ones return to the neutral pose by themselves.
export function pose(e: Entity | undefined, name: Pose, seconds?: number) {
  if (!e?.isValid || !own(e)) return;
  prop(e, "pose", poses.indexOf(name));
  const t = seconds ?? once[name];
  if (t) posed.set(e.id, { e, left: Math.ceil(t * 20) });
  else posed.delete(e.id);
}
export const posing = (e: Entity) => (own(e) ? poses[Number(e.getProperty("echo:pose") ?? 0)] : "none");
const styles = new Map<string, Gait>();
// How this body prefers to move until told otherwise.
export function style(e: Entity, g?: Gait) {
  if (g) styles.set(e.id, g);
  else styles.delete(e.id);
}
// speed is in blocks per mind step (a fifth of a second).
export function gait(e: Entity, speed: number, forced?: Gait) {
  if (!own(e)) return;
  const pace = Math.min(80, Math.round(speed * 50)),
    s = forced ?? (Number(e.getProperty("echo:form")) === 1 ? "crawl" : styles.get(e.id));
  prop(e, "pace", pace);
  prop(e, "gait", gaits.indexOf(s ?? (pace < 2 ? "idle" : pace > 40 ? "run" : "walk")));
}
// Move in a straight line for a few ticks. For leaning out and for copying steps.
const slides = new Map<string, { e: Entity; to: V; left: number }>();
export function slide(e: Entity, to: V, ticks = 4) {
  plans.delete(e.id);
  slides.set(e.id, { e, to, left: Math.max(1, ticks) });
}
// Real velocity instead of teleports: the client smooths it between ticks.
function shift(e: Entity, a: V, b: V) {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  if (!own(e) && Math.abs(d.y) > 0.04) {
    e.teleport(b);
    return;
  }
  e.clearVelocity();
  if (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) > 0.0005) e.applyImpulse(own(e) ? d : { x: d.x, y: 0, z: d.z });
}

// "go" — on the way, "here" — arrived, "near" — no way in, stands at the closest reachable place,
// "stuck" — several new routes did not help.
export type Status = "go" | "here" | "near" | "stuck";
type Plan = {
  e: Entity;
  goal: V;
  speed: number;
  path: Hop[];
  finder?: Finder;
  complete: boolean;
  known: boolean;
  wait: number;
  still: number;
  trouble: number;
  mark: V;
  tick: number;
  fresh: number;
  avoid?: V[];
  opened?: V;
  vy: number;
};
const plans = new Map<string, Plan>();
export const doors: { at: V; d: Dimension; e: Entity; who: string; keep: boolean; age: number }[] = [];
// Those who must leave everything as it was.
export const tidy = new Set<string>();
// Everything found on this tick by all actors together.
export const budget = { nodes: 60 };

export function halt(e?: Entity) {
  if (!e) return;
  plans.delete(e.id);
  slides.delete(e.id);
  if (!e.isValid) return;
  if (own(e)) e.clearVelocity();
  gait(e, 0);
}
export const moving = (e: Entity) => plans.get(e.id)?.path.length ?? 0;
export function go(e: Entity, goal: V, speed: number, o: { avoid?: V[]; near?: number } = {}): Status {
  const at = e.location;
  let p = plans.get(e.id);
  slides.delete(e.id);
  if (Math.hypot(at.x - goal.x, at.z - goal.z) <= (o.near ?? 0.5) && Math.abs(at.y - goal.y) < 1.6) {
    halt(e);
    return "here";
  }
  if (!p) {
    p = {
      e,
      goal,
      speed,
      path: [],
      complete: false,
      known: false,
      wait: 0,
      still: 0,
      trouble: 0,
      mark: at,
      tick: 0,
      fresh: 0,
      vy: 0,
    };
    plans.set(e.id, p);
  }
  p.speed = speed;
  p.avoid = o.avoid;
  // A moving target is followed without starting the search over at every step.
  const moved = dist(p.goal, goal);
  if (moved > 0.8 && !p.finder && (moved > dist(at, goal) * 0.22 || p.path.length < 3)) {
    p.goal = goal;
    p.known = false;
  }
  if (!p.finder && (!p.known || (p.path.length && p.fresh > 160))) search(p);
  if (p.trouble >= 4) return "stuck";
  if (!p.finder && p.known && !p.path.length) return p.complete ? "here" : "near";
  return "go";
}
function search(p: Plan) {
  // Continue from the next foothold, so a new route does not pull the body back.
  p.finder = new Finder(p.e.dimension, p.e.location, p.goal, p.trouble > 1 ? 1500 : 900, {
    avoid: p.avoid,
    scramble: p.trouble > 1,
  });
}
function again(p: Plan) {
  p.path = [];
  p.known = false;
  p.finder = undefined;
}
export function openDoor(d: Dimension, v: V, open = true) {
  const b = block(d, v);
  if (!b || !/(_door|fence_gate)$/.test(b.typeId) || /iron/.test(b.typeId)) return false;
  if (!!b.permutation.getState("open_bit") === open) return false;
  // Both halves carry the state. The engine keeps them together, but only from the lower one.
  const lower = b.permutation.getState("upper_block_bit") ? block(d, add(floor(v), 0, -1)) : b;
  try {
    lower!.setPermutation(lower!.permutation.withState("open_bit", open));
    const upper = block(d, add(lower!.location, 0, 1));
    if (upper && upper.typeId === lower!.typeId && !!upper.permutation.getState("open_bit") !== open)
      upper.setPermutation(upper.permutation.withState("open_bit", open));
    d.playSound(open ? "random.door_open" : "random.door_close", b.center(), { volume: 0.8 });
    return true;
  } catch {
    return false;
  }
}
// He usually closes the door behind him. Sometimes he does not, and that is worse.
export function closeDoors() {
  for (let i = doors.length - 1; i >= 0; i--) {
    const x = doors[i],
      gone = !x.e.isValid;
    if (!gone && ++x.age < 40 && dist(x.e.location, x.at) < 2.2) continue;
    doors.splice(i, 1);
    if (x.keep && !tidy.has(x.who)) continue;
    openDoor(x.d, x.at, false);
  }
  if (!doors.length && tidy.size > 40) tidy.clear();
}
const turn = (from: number, to: number, max: number) => wrap(from + Math.max(-max, Math.min(max, wrap(to - from))));
function stride(p: Plan) {
  const e = p.e,
    d = e.dimension,
    a = e.location;
  p.fresh++;
  if (p.finder?.done && p.finder.trapped && !p.finder.o.scramble)
    p.finder = new Finder(d, a, p.goal, 900, { ...p.finder.o, scramble: true });
  if (p.finder?.done) {
    p.path = p.finder.path;
    p.complete = p.finder.reached;
    p.known = true;
    p.finder = undefined;
    p.fresh = 0;
    // Drop the first cell if it is behind while the body is between two cells.
    if (p.path.length > 1 && dist(a, p.path[1].p) < dist(p.path[0].p, p.path[1].p)) p.path.shift();
  }
  const stop = () => {
    if (own(e)) e.clearVelocity();
    gait(e, 0);
  };
  if (p.wait > 0) {
    p.wait--;
    return;
  }
  const hop = p.path[0];
  if (!hop) {
    stop();
    return;
  }
  if (++p.tick % 10 === 0) {
    p.still = dist(a, p.mark) < 0.25 ? p.still + 1 : 0;
    if (dist(a, p.mark) > 1.4) p.trouble = Math.max(0, p.trouble - 0.12);
    p.mark = a;
    if (p.still >= 3) {
      p.still = 0;
      p.trouble++;
      again(p);
      stop();
      return;
    }
  }
  const t = hop.p,
    dx = t.x - a.x,
    dz = t.z - a.z,
    flat = Math.hypot(dx, dz),
    pace = (p.speed / 4) * (hop.swim ? 0.55 : hop.climb ? 0.5 : 1);
  // The world could have changed since the route was found.
  if (standing(d, hop.at) === undefined) {
    p.trouble += 0.35;
    again(p);
    stop();
    return;
  }
  if (hop.door)
    for (const y of [0, 1])
      if (cell(d, add(hop.at, 0, y))?.door && openDoor(d, add(hop.at, 0, y))) {
        doors.push({ at: add(hop.at, 0, y), d, e, who: e.id, keep: Math.random() < 0.3, age: 0 });
        p.wait = 5;
        stop();
        pose(e, "place");
        return;
      }
  const k = flat > 0.001 ? Math.min(1, pace / flat) : 1;
  let y = a.y;
  const rise = t.y - a.y;
  if (rise > 0.01) y += Math.min(rise, hop.climb ? pace : Math.max(0.2, (rise * pace) / Math.max(pace, flat - 0.35)));
  else if (rise < -0.01 && (flat < 0.62 || hop.climb)) {
    p.vy = hop.climb ? pace : Math.min(0.62, p.vy + 0.08);
    y -= Math.min(-rise, p.vy);
  } else p.vy = 0;
  // While climbing straight up a wall wait below the ledge.
  const hold = rise > 0.65 && flat > 0.3 ? 0.35 : 1;
  const next = { x: a.x + dx * k * hold, y, z: a.z + dz * k * hold };
  if (flat > 0.04) e.setRotation({ x: 0, y: turn(e.getRotation().y, yawTo(a, t), 24) });
  shift(e, a, next);
  gait(e, hop.climb && Math.abs(rise) > 0.3 ? Math.max(0.3, p.speed) : p.speed, hop.climb ? "climb" : hop.swim ? "swim" : undefined);
  if (flat <= pace + 0.02 && Math.abs(t.y - y) < 0.06) {
    p.path.shift();
    if (!p.path.length) p.wait = 1;
  }
}
function glide(s: { e: Entity; to: V; left: number }) {
  const a = s.e.location,
    k = 1 / s.left--;
  shift(s.e, a, add(a, (s.to.x - a.x) * k, (s.to.y - a.y) * k, (s.to.z - a.z) * k));
}
// Runs every tick. Searches share one budget, bodies move by a quarter of the step chosen by the mind.
let turnOf = 0;
export function advance() {
  let left = budget.nodes;
  const list = [...plans.values()];
  for (let i = 0; i < list.length && left > 0; i++) {
    const p = list[(i + turnOf) % list.length];
    if (!p.finder || !p.e.isValid) continue;
    const before = p.finder.spent;
    try {
      p.finder.run(Math.min(left, 45));
    } catch {
      plans.delete(p.e.id);
      continue;
    }
    left -= p.finder.spent - before;
  }
  turnOf++;
  for (const [key, s] of slides) {
    if (!s.e.isValid || s.left <= 0) {
      slides.delete(key);
      if (s.e.isValid && own(s.e)) s.e.clearVelocity();
    } else glide(s);
  }
  for (const [key, s] of posed) {
    if (!s.e.isValid) posed.delete(key);
    else if (--s.left <= 0) {
      posed.delete(key);
      prop(s.e, "pose", 0);
    }
  }
  for (const [key, p] of plans) {
    if (!p.e.isValid) {
      plans.delete(key);
      styles.delete(key);
      continue;
    }
    try {
      stride(p);
    } catch {
      plans.delete(key);
    }
  }
}
// The last resort, allowed only while nobody looks. The caller checks that.
export function relocate(e: Entity, v: V) {
  halt(e);
  e.teleport(v);
}
export const active = () => ({ plans: plans.size, slides: slides.size, posed: posed.size, styles: styles.size });
export const trouble = (e: Entity) => plans.get(e.id)?.trouble ?? 0;
