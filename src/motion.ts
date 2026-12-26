import { Dimension, Entity, Vector3 as V, system } from "@minecraft/server";
import { airborne, climbOver, down, vault } from "./acrobat.js";
import { add, block, dist, floor } from "./house.js";
import { lying, ajar, cell, sees, standing, footing } from "./cells.js";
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
export const yawTo = (a: V, p: V) => (-Math.atan2(p.x - a.x, p.z - a.z) * 180) / Math.PI;
export const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
export const own = (e: Entity) => e.typeId === id;
// Nobody else writes these properties, so what was sent last is remembered here: asking the game costs more.
const sent = new Map<string, { e: Entity; v: Record<string, number> }>();
const known = (e: Entity) => {
  let x = sent.get(e.id);
  if (!x) sent.set(e.id, (x = { e, v: {} }));
  return x.v;
};
const trait = (e: Entity, k: string) => (known(e)[k] ??= Number(e.getProperty("echo:" + k) ?? 0));
export function prop(e: Entity, k: string, v: number) {
  if (e.typeId !== id || known(e)[k] === v) return;
  e.setProperty("echo:" + k, v);
  known(e)[k] = v;
}
// Bodies which have left the floor. acrobat.ts moves them, everything that walks waits until they are down.
export type Air = "flight" | "ceiling" | "wall";
export type Aloft = { e: Entity; how: Air; at: V; go?: () => boolean };
export const aloft = new Map<string, Aloft>();
// Where he looks from. Under a ceiling the head hangs below the body.
export const eyes = (e: Entity): V => add(e.location, 0, aloft.get(e.id)?.how === "ceiling" ? 0.3 : own(e) && trait(e, "form") === 15 ? 4.4 : flattened(e) ? 0.45 : 1.55);
// On the belly, in a hole one block high.
export const flattened = (e: Entity) => own(e) && gaits[trait(e, "gait")] === "belly";

// First the head, then the body, never faster than a person would. quick is for jumps and scares.
const aims = new Map<string, { e: Entity; p: V; left: number; v: number }>();
export function face(e: Entity, p: V, quick = false) {
  const want = yawTo(e.location, p);
  if (!own(e)) {
    e.setRotation({ x: 0, y: want });
    return;
  }
  if (quick) {
    aims.delete(e.id);
    e.setRotation({ x: 0, y: want });
    look(e, p, 0);
    return;
  }
  const old = aims.get(e.id);
  aims.set(e.id, { e, p, left: 50, v: old?.v ?? 0 });
  look(e, p, wrap(want - e.getRotation().y));
}
// The turn itself, once a tick. A small one is left to the neck alone.
function swivel(x: { e: Entity; p: V; left: number; v: number }) {
  const yaw = x.e.getRotation().y,
    d = wrap(yawTo(x.e.location, x.p) - yaw),
    far = Math.abs(d);
  if (--x.left <= 0 || far < 1.5) return true;
  x.v = far < 10 && x.v < 1 ? 0 : Math.min(9, x.v + 1.1, 1 + far * 0.16);
  if (!x.v) return false;
  const step = Math.sign(d) * Math.min(far, x.v);
  x.e.setRotation({ x: 0, y: wrap(yaw + step) });
  look(x.e, x.p, d - step);
  return false;
}
function look(e: Entity, p: V, side: number) {
  const a = e.location,
    // The head turns in the frame of its own body: under a ceiling left is right and down is up.
    k = aloft.get(e.id)?.how === "ceiling" ? -1 : 1,
    low = (Math.atan2(eyes(e).y - (p.y + 1.5), Math.max(0.6, Math.hypot(p.x - a.x, p.z - a.z))) * 180) / Math.PI;
  prop(e, "turn", Math.round(90 + k * Math.max(-85, Math.min(85, side))));
  prop(e, "look", Math.round(60 + k * Math.max(-50, Math.min(50, low))));
}
// Only the head follows the target, the body goes on with its own business.
const glances = new Map<string, number>();
export function glance(e: Entity, p: V) {
  if (!own(e)) return;
  glances.set(e.id, clock + 9);
  look(e, p, wrap(yawTo(e.location, p) - e.getRotation().y));
}
export function ahead(e: Entity) {
  aims.delete(e.id);
  prop(e, "turn", 90);
  prop(e, "look", 60);
}
// He stands with his back to somebody: the head comes round at once, the body a third of a second later. Face to face
// there is nothing to turn, so the neck only jerks.
export function whip(e: Entity, to: V) {
  const yaw = yawTo(e.location, to);
  if (Math.abs(((yaw - e.getRotation().y + 540) % 360) - 180) < 75) {
    glance(e, to);
    pose(e, "snap", 0.9);
    return;
  }
  ahead(e);
  e.setRotation({ x: 0, y: yaw + 180 });
  pose(e, "whip");
  system.runTimeout(() => e.isValid && posing(e) === "whip" && face(e, to, true), 7);
}
export function form(e: Entity, n: number) {
  prop(e, "form", n);
  prop(e, "duck", 0);
  prop(e, "hit", 0);
  ahead(e);
  pose(e, "none");
  gait(e, 0);
}
// Upside down with the whole body. They replace the gait of the ceiling instead of being added to it.
const upside: readonly Pose[] = ["cling", "cling_stare"];
const posed = new Map<string, { e: Entity; left: number }>();
// Play an animation. One-shot ones return to the neutral pose by themselves.
export function pose(e: Entity | undefined, name: Pose, seconds?: number) {
  if (!e?.isValid || !own(e)) return;
  prop(e, "pose", poses.indexOf(name));
  if (aloft.get(e.id)?.how === "ceiling") gait(e, 0);
  const t = seconds ?? once[name];
  if (t) posed.set(e.id, { e, left: Math.ceil(t * 20) });
  else posed.delete(e.id);
}
export const posing = (e: Entity) => (own(e) ? poses[trait(e, "pose")] : "none");
const styles = new Map<string, { e: Entity; g: Gait }>();
// How this body prefers to move until told otherwise.
export function style(e: Entity, g?: Gait) {
  if (g) styles.set(e.id, { e, g });
  else styles.delete(e.id);
}
// Those who are not built like a person go up a wall like an insect.
export const wild = (e: Entity) => own(e) && ![2, 3, 13, 15, 16].includes(trait(e, "form"));
// speed is in blocks per mind step (a fifth of a second).
export function gait(e: Entity, speed: number, forced?: Gait) {
  if (!own(e)) return;
  // In steps of a tenth: a smooth start does not send a new number on every tick.
  const pace = speed < 0.03 ? 0 : Math.max(3, Math.min(80, 5 * Math.round(speed * 10))),
    up = aloft.get(e.id)?.how;
  let s = forced;
  if (up === "ceiling") s = upside.includes(posing(e)) ? "idle" : "ceiling";
  else if (up === "wall") s = "wall";
  else s ??= trait(e, "form") === 1 ? "crawl" : (styles.get(e.id)?.g ?? (trait(e, "form") === 15 && pace < 42 && pace > 2 ? "heron" : undefined));
  // Running styles are only for running: at a walk he looks like everybody else.
  if (s === "rush" && !forced && pace < 38) s = undefined;
  prop(e, "pace", pace);
  prop(e, "gait", gaits.indexOf(s ?? (pace < 2 ? "idle" : pace > 46 ? "rush" : pace > 40 ? "run" : "walk")));
}
// Move in a straight line for a few ticks. For leaning out and for copying steps.
const slides = new Map<string, { e: Entity; to: V; left: number }>();
export function slide(e: Entity, to: V, ticks = 4) {
  plans.delete(e.id);
  if (airborne(e)) return;
  aloft.delete(e.id);
  slides.set(e.id, { e, to, left: Math.max(1, ticks) });
}
// Real velocity instead of teleports: the client smooths it between ticks.
export function shift(e: Entity, a: V, b: V) {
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
  vy: number;
  // Speed right now, in blocks per tick. Nobody starts or stops in one moment.
  v: number;
  facing?: V;
  climb?: number;
  squeeze?: boolean;
  barred?: boolean;
  // The way over the walls has been looked for already.
  tried?: boolean;
  // Whether the last cell was one block high, and whether he hangs on a wall.
  low?: boolean;
  hung?: boolean;
  back?: number;
};
const plans = new Map<string, Plan>();
export const doors: { at: V; d: Dimension; e: Entity; who: string; keep: boolean; age: number }[] = [];
// Those who must leave everything as it was.
export const tidy = new Set<string>();
// Everything found on this tick by all actors together.
export const budget = { nodes: 60 };

// now is for whoever is going to put the body somewhere else himself: it ends a jump in the middle and lets go of a wall.
export function halt(e?: Entity, now = false) {
  if (!e) return;
  plans.delete(e.id);
  slides.delete(e.id);
  if (now) aloft.delete(e.id);
  if (!e.isValid) return;
  const up = aloft.get(e.id);
  // A jump ends on the ground, whoever asks to stop.
  if (up?.how === "flight") return;
  if (up) {
    up.go = undefined;
    up.at = e.location;
  }
  if (own(e)) e.clearVelocity();
  gait(e, 0);
}
export const moving = (e: Entity) => plans.get(e.id)?.path.length ?? 0;
export type Way = {
  avoid?: V[];
  near?: number;
  // Walk backwards or sideways with the face to this point.
  facing?: V;
  // Climb walls up to this height if there is no other way.
  climb?: number;
  // Crawl through holes one block high.
  squeeze?: boolean;
  // Closed doors stop him.
  barred?: boolean;
};
export function go(e: Entity, goal: V, speed: number, o: Way = {}): Status {
  const at = e.location,
    up = aloft.get(e.id);
  let p = plans.get(e.id);
  if (up) {
    // Let go of the ceiling first. The road is looked for from the floor.
    if (up.how !== "flight") down(e);
    if (p) p.speed = speed;
    return "go";
  }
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
      v: 0,
    };
    plans.set(e.id, p);
  }
  p.speed = speed;
  p.avoid = o.avoid;
  p.facing = o.facing;
  p.climb = o.climb;
  p.barred = o.barred;
  p.squeeze = o.squeeze && own(e) && trait(e, "form") !== 15;
  // A moving target is followed without starting the search over at every step.
  const moved = dist(p.goal, goal);
  if (moved > 0.8 && !p.finder && (moved > dist(at, goal) * 0.22 || p.path.length < 3)) {
    p.goal = goal;
    p.known = false;
  }
  if (!p.finder && (!p.known || (p.path.length && p.fresh > 160))) search(p);
  // The foot of the wall is not the end for somebody who climbs.
  if (!p.finder && p.known && !p.path.length && !p.complete && p.climb && !p.tried) search(p);
  if (p.trouble >= 4) return "stuck";
  if (!p.finder && p.known && !p.path.length) return p.complete ? "here" : "near";
  return "go";
}
function search(p: Plan) {
  // Continue from the next foothold, so a new route does not pull the body back.
  const desperate = p.trouble > 1 || (p.hung && (p.climb ?? 0) > 8) || (!!p.climb && p.known && !p.complete);
  p.tried = desperate;
  p.finder = new Finder(p.e.dimension, p.e.location, p.goal, desperate ? 1500 : 900, {
    avoid: p.avoid,
    scramble: desperate,
    climb: p.climb,
    squeeze: p.squeeze,
    barred: p.barred,
    jump: own(p.e) ? (p.speed > 0.7 ? "hurry" : "yes") : undefined,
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
  if (ajar(d, b) === open) return false;
  // Only the lower half is touched. A newer game moves the upper one along, an older one never looks at it.
  const lower = b.permutation.getState("upper_block_bit") ? block(d, add(floor(v), 0, -1)) : b;
  try {
    lower!.setPermutation(lower!.permutation.withState("open_bit", open));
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
export const turn = (from: number, to: number, max: number) => wrap(from + Math.max(-max, Math.min(max, wrap(to - from))));
const plain = (h: Hop) => !h.door && !h.climb && !h.swim && !h.leap && !h.low;
// Is the floor level and free between two points, for the whole width of the body?
function straight(d: Dimension, a: V, b: V, memo: Map<string, boolean>) {
  const r = Math.hypot(b.x - a.x, b.z - a.z),
    sx = ((b.z - a.z) / r) * 0.3,
    sz = (-(b.x - a.x) / r) * 0.3,
    y = Math.floor(a.y + 0.05);
  for (let i = 0.4; i < r; i += 0.45)
    for (const k of [1, -1]) {
      const v = { x: Math.floor(a.x + ((b.x - a.x) * i) / r + sx * k), y, z: Math.floor(a.z + ((b.z - a.z) * i) / r + sz * k) },
        key = v.x + " " + v.z;
      let ok = memo.get(key);
      if (ok === undefined) {
        const h = standing(d, v),
          c = cell(d, v);
        memo.set(key, (ok = h !== undefined && Math.abs(v.y + h - a.y) < 0.1 && !c?.water && !c?.door && !c?.climb));
      }
      if (!ok) return false;
    }
  return true;
}
// People do not walk from the middle of one block to the middle of the next one.
function cut(p: Plan) {
  if (p.path.length < 3 || p.avoid?.length || !own(p.e) || !plain(p.path[0])) return;
  const a = p.e.location,
    memo = new Map<string, boolean>();
  let best = 0;
  for (let i = 1; i < Math.min(7, p.path.length); i++) {
    const h = p.path[i];
    if (!plain(h) || Math.abs(h.p.y - a.y) > 0.1 || !straight(p.e.dimension, a, h.p, memo)) break;
    best = i;
  }
  if (best) p.path.splice(0, best);
}
function stride(p: Plan) {
  const e = p.e,
    d = e.dimension,
    a = e.location;
  p.fresh++;
  if (p.finder?.done && p.finder.trapped && !p.finder.o.scramble)
    p.finder = new Finder(d, a, p.goal, 900, { ...p.finder.o, scramble: true });
  // In the air. The road goes on from where he comes down.
  if (aloft.has(e.id)) return;
  if (p.finder?.done) {
    p.path = p.finder.path;
    p.complete = p.finder.reached;
    p.known = true;
    p.finder = undefined;
    p.fresh = 0;
    // Drop the first cell if it is behind while the body is between two cells.
    if (p.path.length > 1 && !p.path[1].leap && dist(a, p.path[1].p) < dist(p.path[0].p, p.path[1].p)) p.path.shift();
    cut(p);
  }
  const stop = () => {
    p.v = 0;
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
    rise = t.y - a.y,
    yaw = e.getRotation().y,
    want = p.facing ? yawTo(a, p.facing) : yawTo(a, t),
    off = flat > 0.3 && !p.facing ? Math.abs(wrap(want - yaw)) : 0,
    quick = p.speed > 0.7;
  // The world could have changed since the route was found: under the next cell and right in front of the feet.
  const front = flat > 1.6 && plain(hop) ? floor(add(a, (dx / flat) * 0.9, 0.05, (dz / flat) * 0.9)) : undefined;
  if (p.tick & 1 && standing(d, front ?? hop.at) === undefined && !(hop.low && lying(d, hop.at) !== undefined)) {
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
  if (own(e)) {
    // Over a gap, up a block at a run, over the edge of a wall: all of this is done in the air.
    const step = !hop.climb && !hop.swim && !hop.low && quick && rise > 0.6 && rise < 1.3 && flat < 1.5;
    if (hop.leap || step) {
      const n = hop.leap ? vault(e, t, 0.45 + 0.2 * hop.leap, 0.36) : vault(e, t, 0.22, Math.max(0.17, Math.min(0.3, p.v)));
      if (n) {
        p.path.shift();
        p.v = Math.max(p.v, 0.16);
        return;
      }
      if (hop.leap) {
        p.trouble += 0.5;
        again(p);
        stop();
        return;
      }
    }
    if (hop.climb && flat > 0.3 && rise > 0.65 && rise < 1.15 && climbOver(e, t, 13)) {
      p.path.shift();
      return;
    }
  }
  // Slows down in sharp turns and before the end of the road, except on a chase.
  const base = (p.speed / 4) * (hop.swim ? 0.55 : hop.climb ? 0.5 : hop.low || p.low ? 0.5 : 1) * (off > 100 ? 0.3 : off > 50 ? 0.65 : 1),
    left = p.path.length < 3 && p.speed < 0.9 ? flat + (p.path[1] ? dist(t, p.path[1].p) : 0) : 9,
    top = own(e) ? Math.min(base, 0.05 + 0.3 * left) : base;
  p.v = own(e) ? p.v + Math.max(-0.07, Math.min(quick ? 0.045 : 0.03, top - p.v)) : top;
  const pace = Math.max(0.02, p.v);
  let k = flat > 0.001 ? Math.min(1, pace / flat) : 1,
    y = a.y;
  const hanging = hop.climb && flat > 0.3 && rise > 1.1,
    outside = hop.climb && rise < -0.5 && flat > 0.35;
  if (hanging) {
    // Close to the wall, but not into it, until the edge is within reach.
    k = Math.max(-0.05, Math.min(pace, flat - 0.72)) / flat;
    if (flat < 0.95) y += Math.min(rise - 0.9, pace);
  } else if (rise > 0.01) y += Math.min(rise, hop.climb ? pace : Math.max(0.2, (rise * pace) / Math.max(pace, flat - 0.35)));
  else if (rise < -0.01 && !outside && (flat < 0.62 || hop.climb)) {
    p.vy = hop.climb ? pace : Math.min(0.62, p.vy + 0.08);
    y -= Math.min(-rise, p.vy);
  } else p.vy = 0;
  // Out over the edge, then down with the face to the wall.
  if (outside) p.back = wrap(yaw + 180);
  const next = { x: a.x + dx * k, y, z: a.z + dz * k },
    arrived = flat <= pace + 0.02 && Math.abs(t.y - y) < 0.06;
  // What is left of this step goes into the next one, otherwise he would stumble on every block.
  if (arrived && p.path.length > 1 && plain(p.path[1]) && Math.abs(p.path[1].p.y - y) < 0.1 && pace - flat > 0.01) {
    const n = p.path[1].p,
      f = Math.hypot(n.x - next.x, n.z - next.z) || 1;
    next.x += ((n.x - next.x) / f) * Math.min(f, pace - flat);
    next.z += ((n.z - next.z) / f) * Math.min(f, pace - flat);
  }
  // On a ladder and on a vine the face is to what they hang on.
  const rung = hop.climb && flat < 0.3 && Math.abs(rise) > 0.2 ? [[0, 1], [1, 0], [0, -1], [-1, 0]].find(([x, z]) => cell(d, add(floor(a), x, 0, z))?.pass === false) : undefined;
  const aim = rung ? yawTo(a, add(a, rung[0], 0, rung[1])) : hop.climb && rise < -0.5 && !outside && p.back !== undefined ? p.back : flat > 0.04 || p.facing ? want : yaw,
    gap = Math.abs(wrap(aim - yaw));
  if (gap > 0.5) e.setRotation({ x: 0, y: turn(yaw, aim, own(e) ? Math.min(quick ? 24 : 15, 3 + gap * 0.3) : 24) });
  aims.delete(e.id);
  // The head already looks round the corner.
  if (own(e) && (glances.get(e.id) ?? 0) < clock) {
    const lead = flat < 1.6 && p.path[1] ? p.path[1].p : t,
      side = Math.hypot(lead.x - a.x, lead.z - a.z) > 0.4 && !p.facing ? wrap(yawTo(a, lead) - yaw) : 0;
    prop(e, "turn", 90 + 5 * Math.round(Math.max(-70, Math.min(70, side)) / 5));
    prop(e, "look", 60);
  }
  shift(e, a, next);
  const up = hop.climb && Math.abs(rise) > 0.3;
  p.hung = hanging;
  gait(
    e,
    up ? Math.max(0.3, pace * 4) : own(e) ? pace * 4 : p.speed,
    hop.climb ? (wild(e) ? "wall" : "climb") : hop.swim ? "swim" : hop.low || p.low ? "belly" : p.vy > 0.34 ? "jump" : undefined,
  );
  if (arrived) {
    p.low = hop.low;
    p.path.shift();
    if (p.path.length) cut(p);
    else p.wait = 1;
  }
}
function glide(s: { e: Entity; to: V; left: number }) {
  const a = s.e.location,
    k = 1 / s.left--;
  shift(s.e, a, add(a, (s.to.x - a.x) * k, (s.to.y - a.y) * k, (s.to.z - a.z) * k));
}
// Runs every tick. Searches share one budget, bodies move by a quarter of the step chosen by the mind.
let turnOf = 0,
  clock = 0;
export function advance() {
  clock++;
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
  for (const [key, x] of aims) if (!x.e.isValid || airborne(x.e) || swivel(x)) aims.delete(key);
  if (clock % 100 === 0) {
    for (const [key, x] of styles) if (!x.e.isValid) styles.delete(key);
    for (const [key, x] of sent) if (!x.e.isValid) sent.delete(key);
    for (const [key, t] of glances) if (t < clock) glances.delete(key);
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
  halt(e, true);
  e.clearVelocity();
  e.teleport(v);
}
export const active = () => ({ plans: plans.size, slides: slides.size, posed: posed.size, styles: styles.size, air: aloft.size });
export const trouble = (e: Entity) => plans.get(e.id)?.trouble ?? 0;
