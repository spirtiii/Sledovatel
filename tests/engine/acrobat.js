import { arena, check, clean, cmd, fill, log, note, over, player, set, until, wait, Y } from "./lib.js";
import { airborne, ceiling, climbOver, cling, clinging, creep, drop, fly, grounded, hop, leap, mount, scale } from "../acrobat.js";
import { active, advance, face, form, go, halt, pose, posing } from "../motion.js";
import { gaits } from "../poses.js";
import { rest, spawn, state, today } from "../run.js";
import { hunt, overhead } from "../hunt.js";
import { closest, dash, looks, overdue, prowl, shadow, startle, trail } from "../stalking.js";
import { GameMode, world } from "@minecraft/server";

// argument: nothing — jumps, walls, ceilings; follow — step for step; look — what a look does to him;
// early — a watch on the first day; cave — hide-and-seek under a low ceiling; pillar — the player out of reach

const W = (x, z, y = Y) => ({ x: x + 0.5, y, z: z + 0.5 });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const gaitOf = (e) => gaits[e.getProperty("echo:gait")];
const solid = (v) => {
  const b = over().getBlock({ x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) });
  return !!b && !b.isAir && !b.isLiquid;
};
const body = (at, n = 3) => {
  const e = over().spawnEntity("echo:witness", at);
  form(e, n);
  return e;
};
// Follows a body tick by tick: how far it goes in one tick, whether it is ever inside a block.
async function film(e, frame, ticks, each) {
  const o = { far: 0, inside: 0, n: 0, gaits: new Set(), track: [] };
  let last = e.location;
  for (; o.n < ticks && e.isValid; o.n++) {
    const a = e.location;
    o.far = Math.max(o.far, gap(a, last));
    last = a;
    if (solid({ x: a.x, y: a.y + 0.5, z: a.z })) o.inside++;
    o.gaits.add(gaitOf(e));
    o.track.push(a);
    each?.(a, o.n);
    if (o.n % 4 === 0 && frame(o.n)) break;
    await wait(1);
  }
  o.at = e.isValid ? e.location : undefined;
  return o;
}
async function cave() {
  // A hall 26 × 9 under a rough ceiling: steps of one and two blocks, a pillar and a hole up to the sky.
  fill(-14, Y - 1, -14, 14, Y - 1, -4, "stone");
  fill(-14, Y, -14, 14, Y + 10, -4, "stone");
  fill(-13, Y, -13, 13, Y + 4, -5, "air");
  fill(-8, Y + 4, -13, -6, Y + 4, -5, "stone");
  fill(-3, Y + 5, -13, 0, Y + 5, -5, "air");
  fill(1, Y + 5, -13, 2, Y + 6, -5, "air");
  fill(5, Y, -13, 6, Y + 4, -8, "stone");
  fill(8, Y + 4, -13, 8, Y + 4, -5, "oak_leaves");
  fill(8, Y + 4, -6, 8, Y + 4, -5, "stone");
  await wait(3);
  const from = ceiling(over(), W(-12, -9)), to = ceiling(over(), W(11, -11));
  check("a point under the ceiling", from?.y === Y + 4 && to?.y === Y + 4, { from, to });
  check("no hold on leaves", !ceiling(over(), W(8, -10)), ceiling(over(), W(8, -10)));
  const e = body(from, 1);
  cling(e, from);
  await wait(3);
  check("clings", clinging(e) && posing(e) === "cling" && gap(e.location, from) < 0.05);
  let status = "go", off = 0, most = 0;
  const o = await film(e, () => (status = creep(e, to, 0.7)) !== "go", 600, (a) => {
    let up = 0;
    while (up < 5 && !solid({ x: a.x, y: a.y + 0.5 + up, z: a.z })) up++;
    const top = Math.floor(a.y + 0.5 + up);
    // Exactly one block under the ceiling, lower only for a moment beside a step of it.
    const d = top - a.y - 1;
    most = Math.max(most, Math.abs(d));
    if (Math.abs(d) > 0.03) off++;
  });
  check("crawls to the other side", status === "here" && gap(e.location, to) < 0.5, { status, at: e.location, to });
  check("never inside a block", !o.inside, o.inside);
  check("one block below the ceiling", off < o.n * 0.3 && most < 2.1, { off, of: o.n, most });
  check("crawls smoothly", o.far < 0.3, o.far);
  check("the gait of the ceiling", o.gaits.has("ceiling") && !o.gaits.has("walk"), [...o.gaits]);
  let way = 0;
  for (let i = 1; i < o.track.length; i++) way += gap(o.track[i], o.track[i - 1]);
  note("ceiling " + way.toFixed(1) + " blocks in " + o.n + " ticks, off the ceiling " + off + ", longest step " + o.far.toFixed(2));
  check("more than twelve blocks", way > 12, way);
  // The ceiling ends: he comes as near as he can and says so.
  fill(-12, Y + 5, -5, -12, Y + 5, -5, "stone");
  // Falls on somebody.
  const t = drop(e, W(10, -11));
  check("says how long he falls", t > 5 && t < 20 && airborne(e), t);
  const fall = await film(e, () => false, t + 1);
  check("falls to the floor", Math.abs(e.location.y - Y) < 0.02 && grounded(e), e.location);
  check("falls faster and faster", fall.far > 0.5 && fall.far < 1 && gap(fall.track[1], fall.track[0]) < 0.25, [fall.far, gap(fall.track[1], fall.track[0])]);
  check("lands", posing(e) === "land", posing(e));
  // go() after the fall and back: from the floor up the wall to the ceiling.
  const g = mount(e);
  let up;
  const climb = await film(e, () => (up = g.next()).done, 400);
  check("from the floor to the ceiling", up.value === true && clinging(e), { up, at: e.location, n: climb.n });
  check("by the wall", climb.gaits.has("wall") && climb.far < 0.35 && !climb.inside, { far: climb.far, inside: climb.inside, g: [...climb.gaits] });
  await wait(8);
  // go() lets go of the ceiling by itself.
  const walk = await film(e, () => go(e, W(-10, -9), 0.8) !== "go", 400);
  check("walks away from the ceiling", Math.abs(e.location.y - Y) < 0.1 && flat(e.location, W(-10, -9)) < 1 && walk.far < 1, { at: e.location, far: walk.far });
  // The block he holds on to is broken.
  const at = ceiling(over(), W(-11, -9));
  cling(e, { ...at, y: at.y });
  await until(() => gap(e.location, at) < 0.1, 20);
  set(-11, Y + 5, -9, "air");
  await until(() => Math.abs(e.location.y - Y) < 0.05, 40);
  check("falls when the ceiling is broken", Math.abs(e.location.y - Y) < 0.05, e.location);
  e.remove();
}
async function jumps() {
  const e = body(W(-20, 10));
  let t = leap(e, W(-14, 12), 1.4), top = 0;
  const o = await film(e, () => false, t + 2, (a) => (top = Math.max(top, a.y - Y)));
  check("a leap goes in an arc", top > 1.2 && top < 1.6 && gap(e.location, W(-14, 12)) < 0.1, { top, at: e.location, t });
  check("a leap is not a teleport", o.far < 0.95, o.far);
  // A wall in between, three blocks high: comes down in front of it.
  fill(-16, Y, 14, -16, Y + 3, 20, "stone");
  halt(e); e.teleport(W(-20, 17));
  await wait(2);
  t = leap(e, W(-12, 17), 1.2);
  const w = await film(e, () => false, t + 2);
  check("no jump through a wall", !w.inside && e.location.x < -16 && Math.abs(e.location.y - Y) < 0.05, { at: e.location, inside: w.inside });
  // Over one block.
  set(-22, Y, 24, "stone");
  halt(e); e.teleport(W(-23, 24)); await wait(2);
  t = hop(e, W(-21, 24));
  const h = await film(e, () => false, t + 1);
  check("a hop over a block", gap(e.location, W(-21, 24)) < 0.1 && !h.inside && h.gaits.has("jump"), { at: e.location, inside: h.inside, g: [...h.gaits] });
  // halt() in the air does not hang him there.
  leap(e, W(-17, 24), 1);
  await wait(4); halt(e); face(e, W(0, 0)); go(e, W(-24, 26), 0.6); halt(e);
  await wait(16);
  check("a jump ends on the floor", Math.abs(e.location.y - Y) < 0.05 && grounded(e), e.location);
  // Caught in the middle of a jump: whoever asks for it at once gets a body which stays where it was put.
  leap(e, W(-14, 26), 1.2);
  await wait(4); halt(e, true);
  const put = { x: e.location.x + 0.5, y: Y, z: e.location.z };
  e.teleport(put);
  await wait(6);
  check("a jump can be taken away", gap(e.location, put) < 0.05 && grounded(e), { at: e.location, put });
  // The same without asking: he notices that he has been moved.
  halt(e); e.teleport(W(-22, 27)); await wait(2);
  leap(e, W(-16, 27), 1.2);
  await wait(5); halt(e);
  const moved = { x: e.location.x + 0.8, y: Y, z: e.location.z };
  e.teleport(moved);
  await wait(6);
  check("a moved body does not fly on", gap(e.location, moved) < 0.05 && grounded(e), { at: e.location, moved });
  // Out of the crown of a tree, and never through the trunk beside it.
  fill(-24, Y + 4, 30, -20, Y + 6, 34, "oak_leaves");
  fill(-22, Y, 32, -22, Y + 5, 32, "oak_log");
  halt(e, true); e.teleport(W(-21, 32, Y + 4)); await wait(2);
  t = leap(e, W(-14, 32), 1);
  const l = await film(e, () => false, t + 2);
  check("leaps out of the leaves", t > 5 && gap(e.location, W(-14, 32)) < 0.1 && l.far < 1.15, { t, at: e.location, far: l.far });
  halt(e, true); e.teleport(W(-21, 32, Y + 4)); await wait(2);
  t = drop(e, W(-18, 32));
  const q = await film(e, () => false, t + 2);
  check("drops out of the leaves", airborne(e) === false && Math.abs(e.location.y - Y) < 0.05 && q.track.length > 5, { t, at: e.location });
  halt(e, true); e.teleport(W(-21, 32, Y + 4)); await wait(2);
  t = leap(e, W(-27, 32), 0.3);
  await wait(t + 2);
  check("not through the trunk", e.location.x > -22, e.location);
  e.remove();
}
async function runs() {
  // Ditches without a bottom, one and two blocks wide, from edge to edge.
  fill(20, Y - 12, 4, 38, Y - 1, 4, "air");
  fill(20, Y - 12, 9, 38, Y - 1, 10, "air");
  fill(20, Y, 14, 38, Y, 20, "stone");
  fill(20, Y + 1, 16, 38, Y + 1, 20, "stone");
  fill(19, Y, -2, 19, Y + 4, 22, "stone"); fill(39, Y, -2, 39, Y + 4, 22, "stone");
  await wait(3);
  const e = body(W(29, 0));
  let s = "go", air = 0;
  const o = await film(e, () => (s = go(e, W(29, 19, Y + 2), 1.05)) !== "go", 400, () => (air += airborne(e)));
  check("runs over the gaps and up the steps", s === "here" && !o.inside && o.far < 0.9, { s, at: e.location, inside: o.inside, far: o.far });
  check("with a jump", air > 15 && o.gaits.has("jump") && o.gaits.has("rush"), { air, g: [...o.gaits] });
  note("20 blocks with two gaps and two steps: " + o.n + " ticks, in the air " + air);
  // Smoothness on the open: speed changes a little from tick to tick, the body does not turn at once.
  halt(e); e.teleport(W(24, 21, Y + 1)); e.teleport(W(-30, -30));
  await wait(3);
  let jerk = 0, spin = 0, yaw = e.getRotation().y, slow = 0;
  const p = await film(e, (n) => go(e, n < 32 ? W(-30, -18) : W(-20, -26), 0.9) !== "go", 200, () => {
    const y = e.getRotation().y;
    spin = Math.max(spin, Math.abs(((((y - yaw + 180) % 360) + 360) % 360) - 180));
    yaw = y;
  });
  for (let i = 3; i < p.track.length - 4; i++) {
    const a = gap(p.track[i], p.track[i - 1]), b = gap(p.track[i - 1], p.track[i - 2]);
    jerk = Math.max(jerk, Math.abs(a - b));
    if (i > 20 && a < 0.03) slow++;
  }
  check("no jerks", jerk < 0.11 && slow < 8, { jerk, slow });
  check("turns like a body", spin > 3 && spin <= 24.5, spin);
  note("largest change of speed " + jerk.toFixed(3) + " blocks a tick, largest turn " + spin.toFixed(0) + "°");
  e.remove();
}
async function walls() {
  fill(-36, Y, 28, -30, Y + 7, 34, "stone");
  const e = body(W(-33, 26), 11);
  let s = "go";
  await until(() => go(e, W(-33, 27), 0.6, { near: 0.3 }) !== "go", 60, 4);
  const top = W(-33, 27, Y + 7);
  const o = await film(e, () => (s = scale(e, top, 0.9)) !== "go", 300);
  check("eight blocks up the wall", s === "here" && Math.abs(e.location.y - Y - 7) < 0.1 && !o.inside, { s, at: e.location, inside: o.inside });
  check("with the face to the wall", Math.abs(((e.getRotation().y + 540) % 360) - 180) < 8, e.getRotation().y);
  check("the gait of the wall", o.gaits.has("wall") && o.far < 0.35, { far: o.far, g: [...o.gaits] });
  const t = climbOver(e, W(-33, 28, Y + 8));
  const c = await film(e, () => false, t + 1);
  check("over the edge", gap(e.location, W(-33, 28, Y + 8)) < 0.1 && !c.inside && c.far < 0.4 && grounded(e), { at: e.location, inside: c.inside, far: c.far, t });
  // And down the same way.
  s = "go";
  e.teleport(W(-33, 27, Y + 7)); await wait(2);
  const d = await film(e, () => (s = scale(e, W(-33, 27), 0.9)) !== "go", 300);
  check("down the wall", s === "here" && Math.abs(e.location.y - Y) < 0.1 && d.far < 0.35, { s, at: e.location });
  // A wall too high for a walk: the road itself goes over it.
  fill(-40, Y, 24, -26, Y + 3, 24, "stone"); fill(-26, Y, 24, -26, Y + 3, 36, "stone"); fill(-40, Y, 36, -26, Y + 3, 36, "stone"); fill(-40, Y, 24, -40, Y + 3, 36, "stone");
  e.teleport(W(-33, 25)); await wait(2);
  s = "go";
  const k = await film(e, () => (s = go(e, W(-28, 20), 0.9, { climb: 6 })) !== "go", 700);
  check("climbs out on a chase", s === "here" && k.gaits.has("wall") && k.inside < 3, { s, at: e.location, inside: k.inside, g: [...k.gaits] });
  e.remove();
}
async function cost() {
  // The price of one tick with six bodies on the move. Several calls inside one tick, the clock of the script is coarse.
  const list = [];
  for (let i = 0; i < 6; i++) list.push(body(W(-10 + i * 4, 34)));
  let ms = 0, calls = 0;
  for (let n = 0; n < 60; n++) {
    if (n % 4 === 0) list.forEach((e, i) => go(e, W(10 - i * 4, 22), 0.8));
    const t = Date.now();
    for (let i = 0; i < 5; i++) { advance(); fly(); }
    ms += Date.now() - t; calls += 5;
    await wait(1);
  }
  note("a tick with six walking bodies costs " + (ms / calls).toFixed(3) + " ms");
  check("a tick is cheap", ms / calls < 1.5, ms / calls);
  list.forEach((e) => { halt(e); e.remove(); });
}

// ─── Behaviour ────────────────────────────────────────────────────────────────────────────────────────────

const look = (p, v) => {
  const a = p.getHeadLocation(), x = v.x - a.x, y = v.y - a.y, z = v.z - a.z;
  p.setRotation({ x: (-Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, y: (-Math.atan2(x, z) * 180) / Math.PI });
};
const tree = (x, z) => {
  fill(x - 1, Y + 5, z - 1, x + 1, Y + 6, z + 1, "oak_leaves");
  fill(x, Y, z, x, Y + 5, z, "oak_log");
};
const wood = [[4, -14], [12, -6], [14, 8], [-8, 14], [-24, 4], [6, 20], [24, 20], [-14, 25], [24, -20], [-20, -16], [-9, -24], [30, 4], [18, 30], [-30, 18], [8, -30], [-32, -6], [0, 32], [20, -8], [-16, 10], [10, 14]];
async function somebody(day, x = 0.5, z = 0.5) {
  const p = player(x, Y, z, GameMode.Survival), r = state(p);
  await wait(16);
  r.m.quiet = true;
  r.m.started = today() - day + 1;
  return { p, r };
}
async function follow() {
  const { p, r } = await somebody(10, 0.5, -30.5);
  p.setRotation({ x: 0, y: 0 });
  await wait(8);
  let e = spawn(p, r, 3, W(0, -38), "shadow", 200);
  const s = { both: 0, walk: 0, stop: 0, frozen: 0, near: 99, far: 0, names: {} };
  let last = e.location, was = p.location, stopped = 0;
  const step = () => {
    const n = trail(p, r, e), a = e.isValid ? e.location : last, b = p.location;
    s.names[n] = (s.names[n] ?? 0) + 1;
    const he = flat(a, last), me = flat(b, was);
    last = a; was = b;
    s.near = Math.min(s.near, gap(a, b)); s.far = Math.max(s.far, he);
    return { he, me, n };
  };
  for (let k = 0; k < 3; k++) {
    p.moveToLocation({ x: 0.5, y: Y, z: -14.5 + k * 16 }, { speed: 1 });
    for (let i = 0; i < 26; i++) {
      await wait(4);
      const { he, me } = step();
      if (me > 0.2 && i > 7) { s.walk++; if (he > 0.12) s.both++; }
    }
    // He has a few steps to notice that the player stands.
    p.stopMoving();
    for (let i = 0; i < 12; i++) { await wait(4); const { he, me } = step(); if (me < 0.02) stopped++; if (i > 6 && me < 0.02) { s.stop++; if (he < 0.03) s.frozen++; } }
  }
  note("step for step: together " + s.both + " of " + s.walk + ", froze " + s.frozen + " of " + s.stop + ", nearest " + s.near.toFixed(1) + " " + JSON.stringify(s.names));
  check("goes when the player goes", s.walk > 15 && s.both / s.walk > 0.75, s);
  check("stops when the player stops", s.stop > 6 && s.frozen / s.stop > 0.6, s);
  check("no jumps while following", s.far < 1.45, s.far);
  // Nobody looks: closer and closer. Somebody looks: a statue.
  const before = gap(e.location, p.location);
  await until(() => gap(e.location, p.location) < closest(10) + 0.6 || (step(), false), 600, 4);
  const after = gap(e.location, p.location);
  check("comes closer behind the back", after < closest(10) + 0.7 || after < before - 4, { before, after });
  check("but not too close", s.near > closest(10) - 1.2, [s.near, closest(10)]);
  if (e.isValid) {
    const v = e.location;
    let moved = 0, kinds = new Set(), from = 0, closer = 0, rush = false;
    for (let i = 0; i < 40 && e.isValid; i++) {
      look(p, { x: e.location.x, y: e.location.y + 1.4, z: e.location.z });
      const q = trail(p, r, e);
      kinds.add(q);
      await wait(4);
      if (i < 5) from = e.location; else if (i < 9 && e.isValid) {
        moved = Math.max(moved, flat(e.location, from));
        closer = Math.max(closer, gap(from, p.location) - gap(e.location, p.location));
      }
      if (e.isValid && e.getProperty("echo:gait") === 7) rush = true;
    }
    // He freezes, backs away or runs at the player. He does not go on sneaking up.
    check("a look stops him", (moved < 2.6 || closer < 0.6 || rush) && kinds.has("seen"), { moved, closer, rush, kinds: [...kinds], v });
  }
  rest(r);
}
async function gazes() {
  for (const [x, z] of wood) tree(x, z);
  const { p, r } = await somebody(10);
  const first = {}, ends = {}, bad = [];
  let near = 99, far = 0;
  const run = async (day, i) => {
    const at = [W(3, 13), W(-10, 10), W(13, -2), W(-12, -9), W(1, -16), W(17, 11)][i % 6];
    p.teleport({ x: 0.5, y: Y, z: 0.5 });
    look(p, { x: -at.x, y: Y + 1.5, z: -at.z });
    await wait(4);
    const e = spawn(p, r, 3, at, "shadow", 200);
    face(e, i % 2 ? W(at.x * 2, at.z * 2) : p.location, true);
    await wait(4);
    let kind, last = e.location, n = 0, end = "timeout", away = i % 3 === 2, was, trace = [];
    for (; n < (i % 4 === 1 ? 110 : 16); n++) {
      if (!away || n < 14) look(p, { x: e.location.x, y: e.location.y + 1.4, z: e.location.z });
      else look(p, { x: -at.x, y: Y + 1.5, z: -at.z });
      const s = startle(p, e, day);
      kind ??= s;
      if (s !== was) trace.push(n + " " + (was = s ?? "-") + " " + gap(e.location, p.location).toFixed(0));
      if (s === "charge") first["charge" + (day < 3 ? "!" : "")] = 1;
      if (s === "gone") { end = "gone"; if (flat(e.location, p.location) < 2) bad.push("gone too near"); break; }
      if (away && n > 14 && !s) { end = "free"; break; }
      await wait(4);
      if (!e.isValid) { end = "removed"; break; }
      const f = flat(e.location, last);
      far = Math.max(far, f); last = e.location;
      near = Math.min(near, gap(e.location, p.location));
    }
    if (end === "timeout" && n > 100) log("  timeout: " + trace.join(" | "));
    if (kind) first[kind] = (first[kind] ?? 0) + 1;
    ends[end] = (ends[end] ?? 0) + 1;
    rest(r);
  };
  const t0 = Date.now();
  for (let i = 0; i < 60 && Date.now() - t0 < 34000; i++) await run(i % 5 === 4 ? 2 : 10, i);
  note("reactions " + JSON.stringify(first) + " ends " + JSON.stringify(ends) + " nearest " + near.toFixed(1) + " longest step " + far.toFixed(2));
  check("different reactions", Object.keys(first).filter((k) => !/!/.test(k)).length >= 3, first);
  check("does not run at the player on the first days", !first["charge!"], first);
  check("leaves by himself", (ends.gone ?? 0) >= 1, ends);
  check("never touches the player", near > 2.4 && !bad.length, { near, bad });
  check("no teleport in view", far < 1.9, far);
}
async function early() {
  for (const [x, z] of wood) tree(x, z);
  const { p, r } = await somebody(1);
  let near = 99, seen = 0, lost = 0, starts = 0, runs = 0, last, far = 0, visible = 0, n = 0;
  const kinds = {};
  const t0 = Date.now();
  const spots = [[10, 4], [-6, 8], [-4, -8], [9, -9], [2, 10]];
  while (Date.now() - t0 < 42000) {
    if (r.mode === "idle") { if (!prowl(p, r)) { await wait(10); lost++; continue; } r.mode = "shadow"; starts++; last = undefined; }
    const e = r.actor;
    if (n % 40 === 0) { const [x, z] = spots[(n / 40) % spots.length]; p.moveToLocation({ x, y: Y, z }, { speed: 0.8 }); }
    // From time to time looks round, more often to where something has moved.
    if (n % 40 > 26) { if (n % 40 === 27) p.setRotation({ x: 0, y: Math.random() * 360 - 180 }); }
    const s = shadow(p, r, e);
    kinds[s] = (kinds[s] ?? 0) + 1;
    if (s === "gone") { rest(r); continue; }
    await wait(4);
    n++;
    if (!e.isValid || r.actor !== e) continue;
    const a = e.location;
    near = Math.min(near, gap(a, p.location));
    if (last && flat(a, last) < 9) far = Math.max(far, flat(a, last));
    if (gaitOf(e) === "rush") runs++;
    last = a;
    if (s === "seen") seen++;
  }
  note("first day, 40 seconds: watches " + starts + ", no place " + lost + ", " + JSON.stringify(kinds) + ", at a run " + runs + ", nearest " + near.toFixed(1));
  check("finds a place on the first day", starts >= 1 && lost < 5, { starts, lost });
  check("keeps far on the first day", near > 11, near);
  check("does different things", Object.keys(kinds).length >= 2, kinds);
  check("no jumps", far < 1.9, far);
  r.m.quiet = false;
  r.next = r.now + 99999;
  rest(r);
  // The clock of attention: silent at first, then once, then not immediately again.
  check("not overdue at once", !overdue(p, r));
  r.now += 1500;
  check("overdue in five minutes", overdue(p, r) && !overdue(p, r));
  void dash; void visible;
}
async function under() {
  // A cave 30 × 13 with a low ceiling, a player in a niche.
  fill(-18, Y - 1, -9, 18, Y - 1, 9, "stone");
  fill(-18, Y, -9, 18, Y + 7, 9, "stone");
  fill(-16, Y, -6, 16, Y + 3, 6, "air");
  fill(-3, Y + 4, -6, 2, Y + 4, 6, "air");
  fill(6, Y, -6, 7, Y + 3, 2, "stone");
  world.setTimeOfDay(15000);
  const { p, r } = await somebody(12, 12.5, 4.5);
  r.m.hard = 0;
  p.isSneaking = true;
  if (!check("starts in a cave", hunt(p, r), r.mode)) return;
  const h = r.hunt;
  r.actor.teleport(W(-12, 0));
  h.base = W(-12, 0);
  h.since = r.now - 149;
  await until(() => r.mode === "search", 60);
  const e = r.actor;
  h.b = { sure: 0, at: 0, via: "guess" };
  h.todo = [];
  h.at = { p: W(9, -3), why: "nook", w: 1 };
  check("goes up", overhead(p, r, h, e, W(9, -3)) && h.phase === "above");
  let high = 0, seen = "", last = e.location, far = 0, inside = 0, chased = false;
  const trace = [];
  await until(() => {
    if (!e.isValid || r.mode !== "search") return true;
    const a = e.location;
    if (clinging(e)) high++;
    far = Math.max(far, gap(a, last)); last = a;
    if (solid({ x: a.x, y: a.y + 0.5, z: a.z })) inside++;
    if (h.phase !== seen) trace.push(r.now + " " + (seen = h.phase));
    chased ||= h.phase === "chase";
    return h.phase !== "above";
  }, 500, 1);
  note("in the cave: " + trace.join(" | ") + ", ticks on the ceiling " + high + ", longest step " + far.toFixed(2));
  check("crawls over the ceiling", high > 25, high);
  check("honest movement", far < 1 && !inside, { far, inside });
  await until(() => grounded(e) || !e.isValid, 60);
  check("back on the floor", !e.isValid || r.mode !== "search" || e.location.y < Y + 1.2, e.isValid && e.location);
  rest(r);
}
async function pillar() {
  // Three blocks up in the open: he cannot reach the player and does not stand like a post.
  world.setTimeOfDay(15000);
  for (const [x, z] of wood.slice(0, 9)) tree(x, z);
  fill(0, Y, 0, 0, Y + 3, 0, "stone");
  const { p, r } = await somebody(12, 0.5, 0.5);
  p.teleport({ x: 0.5, y: Y + 4, z: 0.5 });
  r.m.hard = 0;
  await wait(6);
  if (!check("starts", hunt(p, r), r.mode)) return;
  const h = r.hunt;
  h.since = r.now - 149;
  await until(() => r.mode === "search", 60);
  const trace = [];
  let seen = "", moved = 0, last = r.actor.location, n = 0, still = 0, worst = 0, roof = 0;
  await until(() => {
    const e = r.actor;
    if (r.mode !== "search" || !e?.isValid) return true;
    if (h.phase !== seen) trace.push(r.now + " " + (seen = h.phase));
    const a = e.location, d = gap(a, last);
    last = a; n++; moved += d;
    still = d < 0.02 ? still + 1 : 0; worst = Math.max(worst, still);
    if (a.y > Y + 4.5) roof++;
    return false;
  }, 760, 4);
  note("a player on a pillar: " + trace.join(" | ") + " → " + r.mode + ", walked " + moved.toFixed(0) + ", stood at most " + (worst * 0.2).toFixed(1) + " s, caught " + r.k.caught);
  check("does not stand like a post", worst < 75 && trace.length > 2, { worst, trace });
  rest(r);
}
// The real loop of the first day without its pauses: does an ordinary player notice anything?
async function minutes() {
  for (const [x, z] of wood) tree(x, z);
  const { p, r } = await somebody(1);
  r.m.quiet = false;
  r.k.today = today();
  let watches = 0, noticed = 0, eyes = 0, on = false, n = 0, yaw = 0;
  const t0 = Date.now(), spots = [[10, 4], [-6, 8], [-4, -8], [9, -9], [2, 10], [16, 2], [-14, -2]];
  while (Date.now() - t0 < 46000) {
    const busy = r.mode !== "idle";
    if (busy && !on) { watches++; eyes = 0; }
    if (!busy) r.next = Math.min(r.next, r.now + 5);
    on = busy;
    // Walks somewhere, stops, looks to one side and to the other: like somebody who chops wood.
    if (n % 45 === 0) { const [x, z] = spots[Math.floor(Math.random() * spots.length)]; p.moveToLocation({ x, y: Y, z }, { speed: 0.9 }); }
    if (n % 45 >= 25 && n % 5 === 0) { yaw += (Math.random() - 0.4) * 110; p.setRotation({ x: 4, y: ((yaw + 540) % 360) - 180 }); }
    if (busy && r.actor?.isValid && looks(p, r.actor) && ++eyes === 2) noticed++;
    await wait(4);
    n++;
  }
  note("first day: " + watches + " watches, noticed " + noticed);
  rest(r);
}
const parts = { minutes, follow, look: gazes, early, cave: under, pillar };
export default async function (arg) {
  await arena(40);
  world.setTimeOfDay(6000);
  if (parts[arg]) {
    await parts[arg]();
    await wait(45);
  } else {
    await Promise.all([cave(), jumps(), runs(), walls()]);
    await cost();
    await wait(45);
  }
  const left = active();
  check("nothing is left in the lists", !left.plans && !left.slides && !left.air, left);
  clean();
  void cmd; void log; void pose;
}
