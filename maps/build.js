// Builds the show map inside a real server. Runs once from maps.py, never ships with the add-on.
import { BlockPermutation, BlockVolume, system, world } from "@minecraft/server";
import { cell, pit, tower, board, cave, closet, forms, G, house, key, mark, pond, stage, zones } from "../tour.js";

const d = () => world.getDimension("overworld");
const say = (s) => console.warn("MAP: " + s);
const wait = (n) => new Promise((f) => system.runTimeout(f, n));
const cmd = (s) => { try { return d().runCommand(s); } catch (e) { say("✗ " + s + " · " + e); } };
const fill = (x, y, z, i, j, k, t) => cmd(`fill ${x} ${y} ${z} ${i} ${j} ${k} ${t}`);
const set = (x, y, z, t, states) => {
  try { d().getBlock({ x, y, z }).setPermutation(BlockPermutation.resolve("minecraft:" + t, states)); } catch (e) { say(`✗ ${t} ${x} ${y} ${z} · ${e}`); }
};
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) % 10000) / 10000;

function sign(x, y, z, text, color = "") {
  set(x, y, z, "spruce_wall_sign", { facing_direction: 3 });
  const s = d().getBlock({ x, y, z })?.getComponent("minecraft:sign");
  s?.setText(color + wrap(text));
  s?.setWaxed(true);
  if (!s) say("✗ no sign at " + [x, y, z]);
}
function wrap(s) {
  const out = [""];
  for (const w of s.split(" ")) (out[out.length - 1] + " " + w).trim().length > 14 && out[out.length - 1] ? out.push(w) : (out[out.length - 1] = (out[out.length - 1] + " " + w).trim());
  return out.slice(0, 4).join("\n");
}
function tree(x, z, h) {
  for (let y = 0; y < h; y++) set(x, G + y, z, "oak_log");
  for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) for (let y = h - 2; y <= h + 1; y++) {
    const r = y < h ? 2 : 1;
    if (Math.abs(i) > r || Math.abs(k) > r || (Math.abs(i) === r && Math.abs(k) === r && rnd() < 0.6)) continue;
    const b = d().getBlock({ x: x + i, y: G + y, z: z + k });
    if (b?.isAir) b.setPermutation(BlockPermutation.resolve("minecraft:oak_leaves", { persistent_bit: true }));
  }
}
async function build() {
  await wait(20);
  let ready = false;
  cmd(`tickingarea add circle 0 ${G} 0 4 map1`); cmd(`tickingarea add circle 56 ${G} 0 4 map2`); cmd(`tickingarea add circle -40 ${G} 0 3 map3`); cmd(`tickingarea add circle -20 ${G} 56 3 map4`);
  for (let i = 0; i < 200 && !ready; i++) {
    await wait(5);
    try { ready = [[-64, -40], [72, 40], [-60, 40], [72, -40], [0, 0], [-46, 62], [-5, 62]].every(([x, z]) => !!d().getBlock({ x, y: G, z })); } catch {}
  }
  if (!ready) return say("FAILED not loaded");
  say("ground " + d().getBlock({ x: 0, y: G - 1, z: 0 }).typeId + " / " + d().getBlock({ x: 0, y: G, z: 0 }).typeId);
  for (const s of ["domobspawning false", "dodaylightcycle false", "doweathercycle false", "keepinventory true", "doimmediaterespawn true", "mobgriefing false", "showcoordinates false", "falldamage false", "naturalregeneration true", "commandblockoutput false", "sendcommandfeedback false"]) cmd("gamerule " + s);
  cmd("time set 14200"); cmd("weather clear"); cmd(`setworldspawn 0 ${G} 7`);
  // The square: a round floor, lights and a wall with a button for every hall.
  for (let x = -13; x <= 13; x++) for (let z = -4; z <= 13; z++) if (Math.hypot(x, z - 4) < 13) set(x, G - 1, z, rnd() < 0.2 ? "andesite" : rnd() < 0.3 ? "stone_bricks" : "polished_andesite");
  fill(-17, G, -1, 17, G + 3, -1, "deepslate_bricks");
  fill(-17, G + 4, -1, 17, G + 4, -1, "deepslate_brick_slab");
  for (const x of [-18, 18]) { fill(x, G, -1, x, G + 4, -1, "polished_deepslate"); set(x, G + 5, -1, "lantern"); }
  for (const [x, z] of [[-9, 9], [9, 9], [0, 13]]) { fill(x, G, z, x, G + 2, z, "dark_oak_fence"); set(x, G + 3, z, "lantern"); }
  // Roads between the halls.
  const road = (x, z, i, k) => { fill(Math.min(x, i), G - 1, Math.min(z, k), Math.max(x, i), G - 1, Math.max(z, k), "gravel"); };
  road(-2, -26, 2, -5); road(-50, 2, -13, 5); road(13, 2, 60, 5); road(-32, -28, 30, -25); road(29, 5, 33, 37); road(24, 33, 44, 37); road(1, 32, 24, 36); road(1, 39, 24, 43); road(1, 46, 24, 50); road(-16, 46, 1, 50); road(-18, 53, 2, 57); road(-14, 50, -11, 53); road(23, 36, 25, 47); road(-31, 15, -14, 26); road(54, 5, 58, 28); road(-42, 6, -30, 12); road(7, -8, 33, -3); road(24, -5, 28, 2);
  // Exhibits behind bars.
  fill(-58, G - 1, -7, -17, G - 1, 3, "polished_blackstone_bricks"); fill(-58, G, -7, -17, G + 4, -7, "deepslate_bricks"); fill(-58, G + 5, -7, -17, G + 5, -3, "dark_oak_slab");
  forms.forEach((_, i) => {
    const x = -55 + i * 4;
    fill(x - 1, G, -6, x + 1, G, -4, "smooth_stone"); fill(x - 2, G, -6, x - 2, G + 4, -4, "deepslate_bricks");
    fill(x - 1, G + 1, -3, x + 1, G + 3, -3, "iron_bars"); fill(x - 1, G, -3, x + 1, G, -3, "deepslate_bricks"); set(x, G + 4, -5, "soul_lantern", { hanging: true });
    sign(x, G, -2, forms[i][1]);
  });
  fill(-17, G, -7, -17, G + 4, -4, "deepslate_bricks");
  // The stage with a beam for hanging.
  fill(-7, G, -42, 7, G + 1, -34, "dark_oak_planks"); fill(-7, G + 2, -42, 7, G + 9, -42, "black_concrete"); fill(-7, G + 2, -41, -7, G + 9, -34, "black_concrete"); fill(7, G + 2, -41, 7, G + 9, -34, "black_concrete");
  fill(-7, G + 10, -42, 7, G + 10, -34, "black_concrete");
  const s = { x: Math.floor(stage.x), y: stage.y, z: Math.floor(stage.z) };
  fill(s.x - 2, s.y + 5, s.z - 2, s.x + 2, s.y + 5, s.z + 2, "stripped_dark_oak_log");
  for (const x of [-5, 5]) { set(x, G + 9, -35, "lantern", { hanging: true }); set(x, G + 9, -39, "lantern", { hanging: true }); }
  for (const x of [-4, -2, 2, 4]) set(x, G + 1, -34, "sea_lantern");
  // The house: big enough for two rooms and a real way to escape.
  const { a, b } = house;
  // Deep enough for a room which is not there yet.
  fill(a.x - 2, G - 9, a.z - 2, b.x + 2, G - 5, b.z + 2, "stone"); fill(a.x - 2, G - 4, a.z - 2, b.x + 2, G - 2, b.z + 2, "dirt");
  fill(a.x, a.y, a.z, b.x, a.y, b.z, "spruce_planks"); fill(a.x, G, a.z, b.x, G + 3, b.z, "oak_planks"); fill(a.x + 1, G, a.z + 1, b.x - 1, G + 3, b.z - 1, "air"); fill(a.x, G + 4, a.z, b.x, G + 4, b.z, "dark_oak_planks");
  for (const x of [a.x, b.x]) for (const z of [a.z, b.z]) fill(x, G, z, x, G + 4, z, "oak_log");
  fill(a.x, G + 1, 17, a.x, G + 2, 19, "glass_pane"); fill(b.x, G + 1, 17, b.x, G + 2, 19, "glass_pane"); fill(30, G + 1, a.z, 32, G + 2, a.z, "glass_pane");
  set(31, G, b.z, "spruce_door", { "minecraft:cardinal_direction": "north", upper_block_bit: false }); set(31, G + 1, b.z, "spruce_door", { "minecraft:cardinal_direction": "north", upper_block_bit: true });
  for (const [z, head] of [[16, false], [15, true]]) set(28, G, z, "bed", { direction: 2, head_piece_bit: head, occupied_bit: false }); set(35, G, 15, "chest", { "minecraft:cardinal_direction": "south" }); set(34, G, 15, "crafting_table"); set(33, G, 15, "furnace", { "minecraft:cardinal_direction": "south" });
  set(27, G + 2, 21, "torch"); set(35, G + 3, 18, "lantern", { hanging: true }); fill(30, G, 18, 32, G, 19, "red_carpet"); set(27, G, 15, "bookshelf"); set(27, G + 1, 15, "bookshelf");
  // The cave: its ceiling goes up and down.
  const c = cave;
  fill(c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, "stone"); 
  for (let x = c.a.x + 1; x < c.b.x; x++) for (let z = c.a.z + 1; z < c.b.z; z++) {
    const e = Math.min(x - c.a.x, c.b.x - x, z - c.a.z, c.b.z - z), h = Math.max(0, Math.round(Math.min(e + 1.2, 4 + 1.2 * Math.sin(x * 0.55) + Math.cos(z * 0.8))));
    if (z <= 14 && x > -36 && x < -16) continue;
    if (h) fill(x, 38, z, x, 37 + h, z, "air");
    if (rnd() < 0.18) set(x, 37, z, rnd() < 0.5 ? "gravel" : "andesite");
  }
  fill(-22, 38, 15, -15, 41, 21, "air");
  for (const [x, z] of [[-20, 22], [-29, 16], [-40, 20]]) if (d().getBlock({ x, y: 38, z })?.isAir) set(x, 38, z, "soul_lantern", { hanging: false });
  // A closet in the yard: one place, one way in.
  fill(closet.x - 1, G, closet.z - 1, closet.x + 1, G + 2, closet.z + 1, "stripped_dark_oak_log"); fill(closet.x, G, closet.z - 1, closet.x, G + 1, closet.z, "air");
  // The wood.
  for (let i = 0; i < 26; i++) { const x = 44 + Math.floor(rnd() * 26), z = -36 + Math.floor(rnd() * 26); if (Math.abs(x - 56) + Math.abs(z + 7) > 6 && d().getBlock({ x, y: G, z })?.isAir) tree(x, z, 5 + Math.floor(rnd() * 3)); if (i % 6 === 0) await wait(1); }
  // Dead trees, a fence and four graves, so that the night around is not an empty lawn.
  const free = (x, z) => { for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (!/grass_block/.test(d().getBlock({ x: x + i, y: G - 1, z: z + k })?.typeId ?? "") || !d().getBlock({ x: x + i, y: G, z: z + k })?.isAir) return false; return true; };
  for (let i = 0; i < 420; i++) {
    const x = -62 + Math.floor(rnd() * 134), z = -54 + Math.floor(rnd() * 104), ring = x < -46 || x > 71 || z < -46 || z > 34;
    if ((x > 2 && x < 22 && z > 10 && z < 34) || (!ring && rnd() < 0.72)) continue;
    let ok; try { ok = free(x, z); } catch { ok = false; }
    if (!ok) continue;
    if (rnd() < 0.55) tree(x, z, 5 + Math.floor(rnd() * 4));
    else { const h = 4 + Math.floor(rnd() * 4); fill(x, G, z, x, G + h, z, "stripped_dark_oak_log"); for (const [i, k] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rnd() < 0.6) set(x + i, G + h - 1 - Math.floor(rnd() * 2), z + k, "dark_oak_fence"); }
    if (i % 9 === 0) await wait(1);
  }
  ["Смотритель", "Первый", "Второй", "Ты"].forEach((t, i) => { const x = -12 + i * 4; fill(x, G - 1, 19, x, G - 1, 20, i < 3 ? "coarse_dirt" : "air"); set(x, G, 18, "mossy_cobblestone"); sign(x, G, 19, t); });
  fill(0, G - 2, 19, 0, G - 2, 20, "dirt");
  // The track: a pit, a step, a tower to climb and a hall with a ceiling.
  fill(12, G - 1, -18, 41, G - 1, -14, "smooth_stone"); fill(18, G - 3, -18, 19, G - 1, -14, "air"); fill(18, G - 4, -18, 19, G - 4, -14, "red_concrete"); fill(23, G, -18, 23, G, -14, "stone_bricks");
  fill(27, G, -18, 29, G + 5, -14, "stone_bricks"); fill(27, G + 1, -14, 29, G + 4, -14, "cracked_stone_bricks"); fill(34, G + 6, -19, 41, G + 6, -13, "dark_oak_planks"); fill(41, G, -19, 41, G + 5, -14, "stone_bricks"); fill(34, G, -19, 41, G + 5, -19, "stone_bricks");
  fill(12, G, -19, 33, G, -19, "cobblestone_wall"); for (const x of [14, 21, 25, 31]) { set(x, G + 1, -19, "lantern"); } set(37, G + 5, -18, "lantern", { hanging: true }); set(33, G + 1, -19, "lantern");
  // A pond without a bottom one could see.
  for (let y = 0; y < 6; y++) { const R = 10.4 - y * 0.5; for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) if (Math.hypot(x, z) < R) set(pond.x + x, G - 1 - y, pond.z + z, "water"); else if (Math.hypot(x, z) < R + 1.2) set(pond.x + x, G - 1 - y, pond.z + z, y ? "mud" : rnd() < 0.5 ? "gravel" : "coarse_dirt"); await wait(1); }
  // The place where he catches.
  for (let x = 48; x <= 65; x++) for (let z = 8; z <= 27; z++) if (Math.hypot(x - 56.5, z - 17.5) < 9.4) set(x, G - 1, z, rnd() < 0.5 ? "deepslate_bricks" : "cracked_deepslate_bricks");
  for (const [x, z] of [[49, 14], [64, 14], [50, 24], [63, 24]]) { fill(x, G, z, x, G + 2, z, "dark_oak_fence"); set(x, G + 3, z, "soul_lantern"); }
  // A tower to stand on, a cell with a hole one block high, a pit of lava with a wide stone edge.
  fill(tower.x - 1, G, tower.z - 1, tower.x + 1, tower.y - 1, tower.z + 1, "stone_bricks");
  fill(cell.x - 2, G, cell.z - 2, cell.x + 2, G + 3, cell.z + 2, "deepslate_bricks"); fill(cell.x - 1, G, cell.z - 1, cell.x + 1, G + 2, cell.z + 1, "air"); set(cell.x, G, cell.z - 2, "air"); set(cell.x, G + 2, cell.z, "lantern", { hanging: true });
  fill(pit.x - 3, G - 4, pit.z - 3, pit.x + 3, G - 1, pit.z + 3, "stone_bricks"); fill(pit.x - 1, G - 3, pit.z - 1, pit.x + 1, G - 1, pit.z + 1, "lava");
  await wait(5);
  // Panels.
  const spots = board(), seen = new Set();
  for (const t of spots) {
    const { x, y, z } = t.at;
    if (seen.has(key(t.at))) say("✗ two buttons at " + key(t.at));
    seen.add(key(t.at));
    const hub = z === 0 && Math.abs(x) < 18;
    if (!hub) { fill(x, y - 1, z - 1, x, y + 1, z - 1, t.home ? "polished_andesite" : "deepslate_bricks"); }
    set(x, y, z, t.home ? "stone_button" : "polished_blackstone_button", { facing_direction: 3 });
    sign(x, y + 1, z, t.title, t.home ? "§8" : "§f§l");
  }
  zones.slice(1).forEach((z) => { const f = d().getBlock({ x: Math.floor(z.at.x), y: z.at.y - 1, z: Math.floor(z.at.z) }), h = d().getBlock({ x: Math.floor(z.at.x), y: z.at.y, z: Math.floor(z.at.z) }); if (!f || f.isAir || !h?.isAir) say("✗ bad arrival " + z.id + " " + f?.typeId + " " + h?.typeId); });
  sign(0, G + 3, 0, "Следователь он учится", "§6§l");
  for (const n of ["map1", "map2", "map3", "map4"]) cmd("tickingarea remove " + n);
  world.setDynamicProperty(mark, 1);
  await wait(60);
  say("DONE " + spots.length + " buttons");
}
world.afterEvents.worldLoad.subscribe(() => build().catch((e) => say("FAILED " + e + " " + e.stack)));
