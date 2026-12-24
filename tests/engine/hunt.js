import { arena, check, clean, fill, note, over, player, set, until, wait, Y } from "./lib.js";
import { house } from "./replica.js";
import { bounds } from "../house.js";
import { hunt } from "../hunt.js";
import { rest, state } from "../run.js";
import { note as remember } from "../memory.js";
import { today } from "../run.js";
import { GameMode, world } from "@minecraft/server";

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export default async function (arg) {
  globalThis.ItemStack = (await import("@minecraft/server")).ItemStack;
  await arena(40);
  world.setTimeOfDay(arg === "day" ? 3000 : 15000);
  house(-20, -20);
  await wait(5);
  const p = player(0.5, Y, 0.5, GameMode.Survival), r = state(p), m = r.m;
  await wait(20);
  m.quiet = true;
  m.home = bounds({ x: -20, y: Y, z: -20 }, { x: -12, y: Y, z: -13 });
  m.started = world.getDay();
  check("not on the first day", !hunt(p, r), r.mode);
  rest(r);
  m.started = world.getDay() - 12;
  check("starts", hunt(p, r) && r.mode === "hide", r.mode);
  const log = [];
  let last = "", far = 0, prev, roof = 0, near = 99, steps = 0;
  const watch = () => {
    const h = r.hunt, e = r.actor;
    const s = r.mode + ":" + (h?.phase ?? "");
    if (s !== last) log.push(r.now + " " + (last = s));
    if (e?.isValid) {
      const a = e.location;
      if (prev && flat(prev, a) > 1.8) far++;
      if (a.y > Y + 3.5) roof++;
      prev = a; steps++;
      near = Math.min(near, Math.hypot(a.x - p.location.x, a.y - p.location.y, a.z - p.location.z));
    } else prev = undefined;
  };
  const places = {
    // The only room of the house he knows.
    home: [-13.5, Y + 1, -18.5],
    // A closed cupboard somewhere aside, he does not know about it.
    cupboard: [14.5, Y, 10.5],
    // Behind a low hill in the open.
    wall: [-9.5, Y, 13.5],
    // A bush of leaves with a hole in the middle.
    bush: [10.5, Y, -14.5],
  };
  if (places[arg]) {
    fill(13, Y, 9, 15, Y + 3, 11, "stone");
    fill(14, Y, 10, 14, Y + 1, 10, "air");
    fill(14, Y, 9, 14, Y + 1, 9, "air");
    set(14, Y, 9, "wooden_door");
    fill(-13, Y, 12, -6, Y + 1, 12, "stone");
    fill(8, Y, -17, 12, Y + 2, -12, "oak_leaves");
    fill(10, Y, -15, 10, Y + 1, -14, "air");
    const [x, y, z] = places[arg];
    p.teleport({ x, y, z });
    p.isSneaking = true;
    await until(() => (watch(), r.mode === "search"), 900);
    check("search begins", r.mode === "search", r.mode);
    let seen = 0;
    await until(() => (watch(), (seen = seen || (r.hunt?.phase === "chase" ? r.now : 0)), r.mode !== "search"), 2200, 2);
    note("ended as " + r.mode + " wins " + m.wins + " caught " + r.k.caught + " nearest " + near.toFixed(1) + " chase at " + seen);
    note(log.join(" | "));
    check("no jumps in the open", far < 3, far);
    check("never on a roof", !roof, roof);
  } else if (arg === "lure") {
    fill(-3, Y, -3, 3, Y + 2, -3, "stone");
    fill(-3, Y, 3, 3, Y + 2, 3, "stone");
    fill(-3, Y, -3, -3, Y + 2, 3, "stone");
    fill(3, Y, -3, 3, Y + 2, 3, "stone");
    fill(-3, Y + 3, -3, 3, Y + 3, 3, "stone");
    p.isSneaking = true;
    await until(() => (watch(), r.mode === "search"), 900);
    await wait(40);
    const e = r.actor, at = { x: e.location.x + (e.location.x > 0 ? 12 : -12), y: Y, z: e.location.z };
    const { noise } = await import("../hunt.js");
    noise(r, "lure", at);
    const d0 = flat(e.location, at);
    await until(() => (watch(), flat(e.location, at) < 4), 220);
    check("goes to the noise", flat(e.location, at) < Math.min(5, d0), { d0, now: flat(e.location, at), phase: r.hunt?.phase });
    note(log.join(" | "));
  } else {
    // Stands in the open: has to be found and caught, or left with two hearts on the soft setting.
    m.hard = 0;
    await until(() => (watch(), r.mode === "search"), 900);
    await until(() => (watch(), r.mode !== "search"), 1900, 2);
    note("ended as " + r.mode + " caught " + r.k.caught + " nearest " + near.toFixed(1));
    note(log.join(" | "));
    check("finds somebody standing in the open", r.k.caught === 1, { caught: r.k.caught, wins: m.wins });
    await wait(60);
    const hp = p.getComponent("minecraft:health").currentValue;
    check("two hearts are left on the soft setting", hp > 0 && hp <= 6, hp);
    check("no jumps", far < 3, far);
    check("remembers the place", r.k.spots.some((s) => s.k === "hide") || !!r.k.lastHide, r.k.spots.length);
  }
  rest(r);
  await wait(6);
  check("nobody is left", !over().getEntities({ type: "echo:witness" }).length);
  check("the world is in order", over().getBlock({ x: -17, y: Y + 1, z: -20 })?.typeId === "minecraft:wooden_door");
  clean();
  void remember; void today; void set;
}
