import { arena, check, fill, log, note, over, player, set, wait, Y } from "./lib.js";
import { rest, state, today } from "../run.js";
import { haunt } from "../actor.js";
import { scenes } from "../events.js";
import { house } from "./replica.js";
import { bounds } from "../house.js";
import { learn } from "../memory.js";
import { active } from "../motion.js";
import { world } from "@minecraft/server";

// All hundred short encounters of 0.4, still with their old numbers.
export default async function (arg = "0/1") {
  globalThis.ItemStack = (await import("@minecraft/server")).ItemStack;
  const [i, n] = arg.split("/").map(Number);
  await arena(40);
  world.setAbsoluteTime(24000 * 40 + 14000);
  house(-20, -20);
  for (const [x, z] of [[4, -14], [12, -6], [14, 8], [-8, 14], [-24, 4], [6, 20]]) {
    fill(x - 2, Y + 4, z - 2, x + 2, Y + 6, z + 2, "oak_leaves");
    fill(x, Y, z, x, Y + 5, z, "oak_log");
  }
  const stages = [0, 1, 2];
  const queue = scenes.map((_, j) => j).filter((j) => j % n === i);
  let started = 0;
  const lost = [], late = [];
  await Promise.all(stages.map(async (s) => {
    const p = player(-14 + s * 14 + 0.5, Y, 2.5, undefined, "T" + s), r = state(p), m = r.m;
    await wait(12 + s * 2);
    m.quiet = true;
    m.started = today() - 20;
    m.home = bounds({ x: -20, y: Y, z: -20 }, { x: -12, y: Y, z: -13 });
    m.words = ["дом мой"];
    for (let x = 0; x < 12; x++) learn(m, { x: x * 5 - 20, y: Y, z: 0 });
    while (queue.length) {
      const j = queue.shift();
      rest(r);
      p.setRotation({ x: 0, y: ((j * 67) % 360) - 180 });
      let ok = haunt(p, r, j);
      for (let t = 0; t < 4 && !ok; t++) { p.setRotation({ x: 0, y: t * 90 - 180 }); await wait(3); ok = haunt(p, r, j); }
      if (!ok) { lost.push(j); continue; }
      started++;
      let steps = 0;
      while (r.mode !== "idle" && steps++ < 26) {
        if (steps % 9 === 4) p.setRotation({ x: 0, y: ((steps * 40) % 360) - 180 });
        await wait(4);
      }
      if (r.mode !== "idle" && steps > 200) late.push(j);
      if (!m.discovered.includes(j)) lost.push("not counted " + j);
    }
    rest(r);
  }));
  await wait(6);
  note(started + " started, without a place " + JSON.stringify(lost));
  check("every scene starts", !lost.length, lost);
  check("nobody is left", !over().getEntities({ type: "echo:witness" }).length && !over().getEntities({ tags: ["echo.temporary"] }).length);
  const a = active();
  check("no plans left", !a.plans && !a.slides, a);
  void log; void set; void late;
}
