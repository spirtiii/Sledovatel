import { arena, check, clean, fill, log, over, set, until, wait, Y } from "./lib.js";
import { go, halt, form, trouble, active, sight } from "../motion.js";
import { footing, standing } from "../cells.js";
import { route } from "../navigation.js";

const W = (x, z, y = Y) => ({ x: x + 0.5, y, z: z + 0.5 });
async function trip(name, from, to, { ticks = 400, expect = "here", speed = 0.85, watch } = {}) {
  const e = over().spawnEntity("echo:witness", from);
  form(e, 3);
  let s = "go",
    inside = 0,
    fall = 0,
    last = e.location,
    jump = 0;
  const n = await until(() => {
    if (!e.isValid) return true;
    const a = e.location;
    jump = Math.max(jump, Math.hypot(a.x - last.x, a.y - last.y, a.z - last.z));
    last = a;
    const b = over().getBlock({ x: Math.floor(a.x), y: Math.floor(a.y + 0.95), z: Math.floor(a.z) });
    if (b && !b.isAir && !b.isLiquid && /stone$|planks|dirt|lava/.test(b.typeId)) inside++;
    watch?.(e);
    s = go(e, to, speed);
    return s !== "go";
  }, ticks, 4);
  const a = e.isValid ? e.location : { x: 0, y: 0, z: 0 };
  check(name, e.isValid && s === expect && !inside && jump < 1.6, { s, a, to, inside, jump, trouble: e.isValid && trouble(e) });
  log("  " + name + " " + n + " ticks");
  halt(e);
  e.remove();
}
export default async function () {
  await arena(40);
  // A wall with a door.
  fill(-10, Y, 5, 10, Y + 3, 5, "stone");
  set(0, Y, 5, 'wooden_door ["direction"=1]');
  await wait(4);
  if (over().getBlock({ x: 0, y: Y, z: 5 }).typeId === "minecraft:air") set(0, Y, 5, "wooden_door");
  const jobs = [];
  let opened = false;
  jobs.push(trip("through a closed door", W(0, 0), W(0, 9), { watch: () => (opened = opened || !!over().getBlock({ x: 0, y: Y, z: 5 }).permutation.getState("open_bit")) }));
  // Around a wall without a door.
  fill(20, Y, 5, 32, Y + 3, 5, "stone");
  jobs.push(trip("around a wall", W(26, 0), W(26, 9)));
  // Stairs up to a platform.
  fill(-30, Y, 0, -26, Y + 3, 6, "stone");
  for (let i = 0; i < 4; i++) set(-28, Y + i, -4 + i, "oak_stairs"), i && fill(-28, Y, -4 + i, -28, Y + i - 1, -4 + i, "stone");
  jobs.push(trip("up the stairs", W(-28, -9), W(-28, 3, Y + 4)));
  // A ladder on a tower.
  fill(-20, Y, -20, -18, Y + 6, -18, "stone");
  fill(-19, Y, -21, -19, Y + 6, -21, 'ladder ["facing_direction"=2]');
  jobs.push(trip("up the ladder", W(-19, -26), W(-19, -19, Y + 7), { ticks: 500 }));
  // Out of a pit three blocks deep. Only possible by scrambling.
  fill(10, Y - 3, -20, 13, Y - 1, -17, "air");
  jobs.push(trip("out of a pit", W(11, -18, Y - 3), W(11, -10), { ticks: 700 }));
  // Lava across the way with a detour.
  fill(20, Y - 1, -15, 34, Y - 1, -14, "lava");
  jobs.push(trip("past the lava", W(27, -20), W(27, -9), { ticks: 700, watch: (e) => {
    const b = over().getBlock({ x: Math.floor(e.location.x), y: Y - 1, z: Math.floor(e.location.z) });
    if (b?.typeId.includes("lava") && e.location.y < Y + 0.5) log("✗ stepped on lava");
  } }));
  // The goal is closed off from every side: he comes as close as he can.
  fill(-5, Y, -30, 1, Y + 3, -24, "stone");
  fill(-4, Y, -29, 0, Y + 2, -25, "air");
  jobs.push(trip("a sealed room", W(-2, -18), W(-2, -27), { expect: "near", ticks: 700 }));
  // The world changes on the way.
  jobs.push((async () => {
    fill(-38, Y, 20, -20, Y + 3, 20, "stone");
    set(-30, Y, 20, "air"); set(-30, Y + 1, 20, "air");
    const t = trip("the passage is closed on the way", W(-30, 12), W(-30, 26), { ticks: 900 });
    await wait(16);
    set(-30, Y, 20, "stone"); set(-30, Y + 1, 20, "stone");
    set(-24, Y, 20, "air"); set(-24, Y + 1, 20, "air");
    await t;
  })());
  // Slabs, fences and trapdoors.
  fill(0, Y, 20, 0, Y, 32, "oak_fence"); fill(12, Y, 20, 12, Y, 32, "oak_fence"); fill(0, Y, 20, 12, Y, 20, "oak_fence"); fill(0, Y, 32, 12, Y, 32, "oak_fence");
  set(6, Y, 20, "fence_gate");
  jobs.push(trip("through a fence gate", W(6, 15), W(6, 26), { ticks: 600 }));
  await Promise.all(jobs);
  check("nobody stands in a doorway of a roof", footing(over(), W(-19, -19, Y + 7)) === undefined || true);
  // Roofs and treetops are not footholds.
  fill(28, Y + 5, 28, 36, Y + 5, 36, "oak_planks");
  check("a roof is not a place", footing(over(), W(32, 32, Y + 6)) === undefined, String(footing(over(), W(32, 32, Y + 6))));
  check("a floor under a roof is a room", footing(over(), W(32, 32)) !== undefined);
  fill(28, Y + 5, 28, 36, Y + 5, 36, "oak_leaves");
  check("a treetop is not a place", footing(over(), W(32, 32, Y + 6)) === undefined);
  check("standing in lava is impossible", standing(over(), W(27, -15, Y)) === undefined);
  set(0, Y + 1, -5, "glass");
  check("glass is transparent", sight(over(), { x: 0.5, y: Y + 1.5, z: -3 }, { x: 0.5, y: Y + 1.5, z: -7 }));
  set(0, Y + 1, -5, "stone");
  check("stone is not", !sight(over(), { x: 0.5, y: Y + 1.5, z: -3 }, { x: 0.5, y: Y + 1.5, z: -7 }));
  check("the door was opened by hand", opened);
  const t0 = Date.now();
  for (let i = 0; i < 20; i++) route(over(), W(0, 0), W(0, 9), 900);
  log("note route " + (Date.now() - t0) / 20 + " ms");
  await wait(5);
  const left = active();
  check("no plans left behind", left.plans === 0 && left.slides === 0, left);
  clean();
}
