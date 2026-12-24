import { arena, check, cmd, fill, log, note, over, set, until, wait, Y } from "./lib.js";
import { BlockVolume, system } from "@minecraft/server";
import { construct, site, survey } from "../replica.js";
import { cell } from "../cells.js";
import { bounds } from "../house.js";

const states = (b) => JSON.stringify(b.permutation.getAllStates());
export function house(x, z, y = Y) {
  const f = (a, b, c, i, j, k, t) => fill(x + a, y + b, z + c, x + i, y + j, z + k, t);
  f(0, 0, 0, 8, 0, 7, "oak_planks");
  f(0, 1, 0, 8, 4, 7, "oak_planks");
  f(1, 1, 1, 7, 3, 6, "air");
  f(0, 5, 0, 8, 5, 7, "cobblestone");
  f(3, 1, 0, 3, 2, 0, "air");
  set(x + 3, y + 1, z, "wooden_door");
  f(5, 2, 0, 6, 2, 0, "glass_pane");
  f(0, 2, 3, 0, 2, 4, "glass");
  set(x + 6, y + 1, z + 5, "chest");
  set(x + 1, y + 1, z + 5, "crafting_table");
  set(x + 1, y + 1, z + 6, "furnace");
  set(x + 2, y + 1, z + 5, 'bed ["direction"=0]');
  set(x + 4, y + 1, z + 3, "standing_sign");
  set(x + 5, y + 1, z + 1, "torch");
  over().getBlock({ x: x + 4, y: y + 1, z: z + 3 }).getComponent("minecraft:sign").setText("Мой дом");
  over().getBlock({ x: x + 6, y: y + 1, z: z + 5 }).getComponent("minecraft:inventory").container.addItem(new (globalThis.ItemStack ?? class {})("minecraft:diamond"));
}
const build = (home, to, ornate, from, till, limit = Infinity) =>
  new Promise((done) => {
    const t0 = Date.now();
    (construct(over(), home, to, ornate, from, till, limit, { seed: 77, words: ["День 3 • дом мой", "День 4 • уходи"], name: "Tester" }, (out) => done({ ...out, ms: Date.now() - t0 })));
  });
const snap = (a, b) => {
  const s = new Map();
  for (const v of new BlockVolume(a, b).getBlockLocationIterator()) {
    const q = over().getBlock(v);
    s.set(`${v.x} ${v.y} ${v.z}`, q.typeId + states(q));
  }
  return s;
};
export default async function () {
  globalThis.ItemStack = (await import("@minecraft/server")).ItemStack;
  await arena(40);
  house(-20, -20);
  await wait(10);
  const home = bounds({ x: -20, y: Y, z: -20 }, { x: -12, y: Y, z: -13 });
  check("bounds", !!home, home);
  // Finds the walls around the bed.
  let found;
  const bed = { x: -17.5, y: Y + 1.5, z: -14.5 };
  await new Promise((r) => system.runJob(survey(over(), bed, (b) => (found = b, r()))));
  check("survey by the bed", found && found.a.x === -20 && found.b.x === -12 && found.a.z === -20 && found.b.z === -13, found);
  note("survey " + JSON.stringify(found));
  const to = site(over(), home, false);
  check("a site is found", typeof to === "object", to);
  note("site " + JSON.stringify(to));
  const box = home;
  const before = snap(box.a, box.b);
  const natural = snap({ x: to.x - 8, y: Y - 9, z: to.z - 8 }, { x: to.x + 18, y: Y + 9, z: to.z + 17 });
  for (let i = 0; i < 5; i++) {
    const out = await build(home, to, false, i, i);
    check("stage " + i, out.box, out);
    note("stage " + i + " " + out.ms + " ms changed " + out.changed + " " + (out.why ?? "") + " basement " + JSON.stringify(out.basement ?? null));
    await wait(3);
  }
  check("the original is untouched", JSON.stringify([...before]) === JSON.stringify([...snap(box.a, box.b)]));
  const kinds = {};
  let same = 0, all = 0;
  for (const v of new BlockVolume(box.a, box.b).getBlockLocationIterator()) {
    const x = v.x - box.a.x, y = v.y - box.a.y, z = v.z - box.a.z;
    const a = over().getBlock(v), b = over().getBlock({ x: to.x + x, y: to.y + y, z: to.z + z });
    kinds[b.typeId] = (kinds[b.typeId] ?? 0) + 1;
    const outer = x === 0 || z === 0 || x === 8 || z === 7 || y === 5;
    if (outer && y > 0) { all++; if (a.typeId === b.typeId) same++; }
  }
  note("outside alike " + same + "/" + all);
  check("outside is nearly the same", same / all > 0.86 && same < all, same + "/" + all);
  note("kinds " + JSON.stringify(kinds));
  let chests = 0, full = 0, signs = [];
  for (const v of new BlockVolume({ x: to.x - 4, y: to.y - 7, z: to.z - 4 }, { x: to.x + 14, y: to.y + 9, z: to.z + 13 }).getBlockLocationIterator()) {
    const b = over().getBlock(v), c = b.getComponent("minecraft:inventory")?.container, s = b.getComponent("minecraft:sign");
    if (c) { chests++; if (c.emptySlotsCount < c.size) full++; }
    if (s?.getText()) signs.push(s.getText());
  }
  note("signs " + JSON.stringify(signs));
  check("chests are empty", chests > 0 && !full, { chests, full });
  check("signs are different", signs.length > 0 && !signs.includes("Мой дом"), signs);
  const doors = [];
  for (const v of new BlockVolume({ x: to.x, y: to.y, z: to.z }, { x: to.x + 8, y: to.y + 5, z: to.z + 7 }).getBlockLocationIterator())
    if (/door$/.test(over().getBlock(v).typeId)) doors.push(over().getBlock(v).typeId);
  check("a door is there", doors.length >= 2, doors);
  // Repeats a change, but not more than allowed at once.
  set(-20 + 2, Y + 2, -13, "glowstone");
  const fix = await build(home, to, false, 0, 4, 60);
  check("a change is repeated", fix.box && fix.changed >= 1 && fix.changed <= 60, fix);
  note("mend changed " + fix.changed + " in " + fix.ms + " ms");
  const again = await build(home, to, false, 0, 4, 60);
  check("nothing changes twice", again.changed <= 2, again);
  // A site with somebody's block in the way is refused.
  set(17, Y + 1, 17, "diamond_block");
  check("an occupied site is refused", typeof site(over(), home, false, { x: 14, y: Y, z: 14 }) === "string");
  // Half of the site is not loaded: whatever has been laid is taken back.
  let edge = 40;
  while (over().getBlock({ x: edge, y: Y, z: 0 }) && edge < 400) edge++;
  const far = { x: edge - 5, y: Y, z: 0 },
    old = snap({ x: edge - 9, y: Y - 9, z: -4 }, { x: edge - 1, y: Y + 8, z: 12 });
  const no = await build(home, far, false, 0, 4);
  check("an interrupted building fails", !no.box && !!no.why, no);
  await wait(3);
  const now = snap({ x: edge - 9, y: Y - 9, z: -4 }, { x: edge - 1, y: Y + 8, z: 12 });
  let diff = 0;
  for (const [k, v] of old) if (now.get(k) !== v) diff++;
  check("and leaves the place as it was", !diff, diff);
  void natural;
}
