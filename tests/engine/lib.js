import { GameMode, system, world } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { state } from "../run.js";

export const log = (s) => console.warn("TEST: " + s);
export const wait = (n) => new Promise((done) => system.runTimeout(done, n));
export const over = () => world.getDimension("overworld");
let bad = 0,
  good = 0;
export function check(name, ok, info = "") {
  if (ok) {
    good++;
    log("✓ " + name);
  } else {
    bad++;
    log("✗ " + name + " " + (typeof info === "string" ? info : JSON.stringify(info)));
  }
  return !!ok;
}
export const note = (s) => log("note " + s);
export async function until(test, ticks, step = 2) {
  for (let i = 0; i < ticks; i += step) {
    if (test()) return i + 1;
    await wait(step);
  }
  return 0;
}
export const cmd = (s) => over().runCommand(s);
// A flat meadow high above the natural terrain.
export const Y = 181;
export async function arena(half = 40, floor = "grass_block") {
  cmd("tickingarea add circle 0 " + Y + " 0 4 test");
  await until(() => {
    try {
      // Every chunk: a fill into a missing one does nothing.
      const at = [];
      for (let i = -half; i < half; i += 10) at.push(i);
      at.push(half);
      return at.every((x) => at.every((z) => over().getBlock({ x, y: Y, z })));
    } catch {
      return false;
    }
  }, 400);
  for (let x = -half; x < half; x += 20)
    for (let z = -half; z < half; z += 20) {
      const box = `${x} %a ${z} ${x + 19} %b ${z + 19}`;
      const fill = (a, b, t) => cmd("fill " + box.replace("%a", a).replace("%b", b) + " " + t);
      fill(Y - 12, Y - 5, "stone");
      fill(Y - 4, Y - 2, "dirt");
      fill(Y - 1, Y - 1, floor);
      fill(Y, Y + 20, "air");
      fill(Y + 21, Y + 40, "air");
    }
  cmd("gamerule domobspawning false");
  cmd("gamerule doweathercycle false");
  cmd("gamerule dodaylightcycle false");
  cmd("weather clear");
  await wait(5);
}
export const set = (x, y, z, t) => cmd(`setblock ${x} ${y} ${z} ${t}`);
export const fill = (x, y, z, i, j, k, t) => cmd(`fill ${x} ${y} ${z} ${i} ${j} ${k} ${t}`);
export function player(x = 0.5, y = Y, z = 0.5, mode = GameMode.Survival, name = "Tester") {
  const p = spawnSimulatedPlayer({ x, y, z, dimension: over() }, name, mode);
  // In 1.21.111 the object of a simulated player always calls itself invalid, although it works.
  if (!p.isValid) Object.defineProperty(p, "isValid", { get: () => world.getAllPlayers().some((q) => q.id === p.id) });
  // Most suites look at one scene by itself. The game in which everything may end with a chase has a suite of its own.
  state(p).m.wild = !!globalThis.WILD;
  return p;
}
export function clean(keep = []) {
  for (const e of over().getEntities()) if (e.typeId !== "minecraft:player" && !keep.includes(e.id)) e.remove();
}
export function begin(name, suite, arg, seconds) {
  let finished = false;
  const done = (why) => {
    if (finished) return;
    finished = true;
    log((bad || why ? "FAILED " : "DONE ") + name + " " + good + " ok, " + bad + " bad" + (why ? ", " + why : ""));
  };
  system.runTimeout(() => done("timeout"), seconds * 20);
  world.afterEvents.worldLoad.subscribe(() =>
    system.runTimeout(async () => {
      try {
        const again = await suite(arg);
        if (again === "restart") log("RESTART");
        else done();
      } catch (e) {
        done(String(e) + " " + (e?.stack ?? ""));
      }
    }, 20),
  );
}
