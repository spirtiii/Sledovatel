import { Block, BlockTypes, Dimension, Vector3 as V } from "@minecraft/server";
import { add, block, dist, floor } from "./house.js";

// What one block means for somebody 1.8 blocks tall.
// hold is the height of the surface inside the cell: 0 — nothing to stand on, 0.5 — slab, 1 — full block.
export type Cell = {
  pass: boolean;
  hold: number;
  door?: boolean;
  water?: boolean;
  bad?: boolean;
  climb?: boolean;
  tall?: boolean;
  leaf?: boolean;
};
const air: Cell = { pass: true, hold: 0 };
const solid: Cell = { pass: false, hold: 1 };
const bad: Cell = { pass: false, hold: 0, bad: true };
const water: Cell = { pass: true, hold: 0, water: true };
const climb: Cell = { pass: true, hold: 0, climb: true };
const tall: Cell = { pass: false, hold: 1.5, tall: true };
const leaf: Cell = { pass: false, hold: 1, leaf: true };
const shut: Cell = { pass: true, hold: 0, door: true };
const low = (hold: number): Cell => ({ pass: true, hold });
// Shapes the rules below do not name are measured once with a ray and remembered by block type.
const measured = new Map<string, Cell>();
function measure(d: Dimension, v: V, id: string) {
  let c = measured.get(id);
  if (c) return c;
  try {
    // The ray has to start in free space: one that starts inside a block notices neither it nor the next one.
    const o = { x: Math.floor(v.x), y: Math.floor(v.y), z: Math.floor(v.z) },
      cast = (x: number, y: number, z: number) =>
        d.getBlockFromRay(
          { x: o.x + 0.5 + x, y: o.y + 0.5 + y, z: o.z + 0.5 + z },
          { x: -Math.sign(x), y: -Math.sign(y), z: -Math.sign(z) },
          { maxDistance: 1, includePassableBlocks: false, includeLiquidBlocks: false },
        );
    if (!block(d, add(o, 0, 1))?.isAir) {
      // Covered from above. Look from an open side, and do not remember a guess.
      for (const [x, z] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ])
        if (block(d, add(o, x, 0, z))?.isAir) return cast(x * 0.51, 0, z * 0.51) ? solid : air;
      return solid;
    }
    const hit = cast(0, 0.51, 0),
      own = !!hit && hit.block.location.y === o.y,
      high = own ? hit.faceLocation.y || 1 : 0;
    c = !own ? air : high > 0.7 ? solid : low(high);
  } catch {
    return solid;
  }
  if (measured.size > 900) measured.clear();
  measured.set(id, c);
  return c;
}
// In 1.21.111 the upper half of a door does not know that it is open. The lower one always does.
export function ajar(d: Dimension, b: Block) {
  const lower = b.permutation.getState("upper_block_bit") ? block(d, add(b.location, 0, -1)) : b;
  return !!(lower?.typeId === b.typeId ? lower : b).permutation.getState("open_bit");
}
export function cell(d: Dimension, v: V): Cell | undefined {
  const b = block(d, v);
  if (!b) return;
  if (b.isAir) return air;
  const id = b.typeId;
  if (b.isLiquid) return /lava/.test(id) ? bad : water;
  if (/(fire$|cactus|magma|campfire|sweet_berry|wither_rose|powder_snow|web$|end_portal|^minecraft:portal)/.test(id))
    return bad;
  if (/(_door|fence_gate)$/.test(id)) {
    if (ajar(d, b)) return air;
    return /iron_door/.test(id) ? solid : shut;
  }
  if (/trapdoor$/.test(id)) {
    if (b.permutation.getState("open_bit")) return /iron/.test(id) ? air : climb;
    return b.permutation.getState("upside_down_bit") ? solid : low(0.19);
  }
  if (/(ladder|vine|vines|scaffolding|vines_body_with_berries|vines_head_with_berries)$/.test(id)) return climb;
  if (/(_fence|_wall|glass_pane|iron_bars|_bars)$/.test(id)) return tall;
  if (/slab/.test(id) && !/double/.test(id))
    return b.permutation.getState("minecraft:vertical_half") === "top" ? solid : low(0.5);
  if (/stairs$/.test(id)) return b.permutation.getState("upside_down_bit") ? solid : low(0.5);
  if (id === "minecraft:snow_layer") {
    const h = (Number(b.permutation.getState("height") ?? 0) + 1) / 8;
    return h > 0.6 ? solid : low(h);
  }
  if (/carpet$/.test(id)) return low(0.06);
  if (/_bed$|:bed$/.test(id)) return low(0.56);
  if (/leaves/.test(id)) return leaf;
  if (/(bamboo|composter|cauldron|hopper|lightning_rod|end_rod|chain|pointed_dripstone|bell|lectern|brewing_stand|_head|_skull)$/.test(id))
    return solid;
  if (/(torch|light_block|sign|banner|button|pressure_plate|lever|rail|redstone_wire|tripwire|trip_wire)/.test(id)) return air;
  return measure(d, v, id);
}
export const passes = (d: Dimension, v: V) => {
  const c = cell(d, v);
  return !!c && c.pass && !c.water && !(c.hold > 0.6);
};
// The lower side of this block is flat, whole and strong enough for somebody who hangs under it.
export function holds(d: Dimension, v: V) {
  const c = cell(d, v);
  if (!c || c.pass || c.bad || c.leaf || c.tall || c.hold !== 1) return false;
  const id = block(d, v)!.typeId;
  return (
    !/(slab|stairs|door|chain|dripstone$|_rod$|hopper|bell|lectern|cauldron|composter|brewing|_head$|_skull$|chest|bamboo|cluster|_bud$|lantern|snow_layer|anvil|grindstone|egg)/.test(id) ||
    /(double_.*slab|sea_lantern|dripstone_block|bamboo_(block|planks|mosaic)$)/.test(id)
  );
}
// Height at which feet rest inside the cell, or undefined if nobody can stand here.
export function surface(at: (v: V) => Cell | undefined, v: V) {
  const foot = at(v);
  if (!foot?.pass) return;
  const head = at(add(v, 0, 1));
  if (!head?.pass || head.water || (head.hold > 0.2 && !head.climb)) return;
  if (foot.water || foot.climb) return 0;
  if (foot.hold > 0) return foot.hold;
  const under = at(add(v, 0, -1));
  if (!under || under.bad || under.tall) return;
  // A closed trapdoor or a slab one cell lower is a step down, not a floor for this cell.
  return !under.pass && under.hold >= 0.8 ? 0 : undefined;
}
// The same for somebody who lies on his belly: one free block is enough, whatever is above it.
export function flatly(at: (v: V) => Cell | undefined, v: V) {
  const foot = at(v);
  if (!foot?.pass || foot.water || foot.door || foot.climb || foot.hold > 0.12) return;
  const under = at(add(v, 0, -1));
  return under && !under.bad && !under.tall && !under.pass && under.hold >= 0.8 ? foot.hold : undefined;
}
export const lying = (d: Dimension, v: V) => flatly((p) => cell(d, p), v);
export const standing = (d: Dimension, v: V) => surface((p) => cell(d, p), v);

// Clear glass, bars and fences do not hide anybody.
let clear: string[] | undefined;
function transparent() {
  if (!clear) {
    const all = BlockTypes.getAll().map((t) => t.id);
    clear = all.filter((id) => /(glass|_pane|iron_bars|_fence$|barrier|chain$)/.test(id) && !/tinted|terracotta/.test(id));
  }
  return clear;
}
export function sees(d: Dimension, a: V, b: V) {
  const r = dist(a, b);
  if (r < 0.1) return true;
  const way = { x: (b.x - a.x) / r, y: (b.y - a.y) / r, z: (b.z - a.z) / r };
  try {
    // maxDistance is spent on every crossed border of a block, not on metres: with the plain distance a slanted ray
    // ends half way and everybody sees through walls.
    const hit = d.getBlockFromRay(a, way, {
      maxDistance: Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + Math.abs(b.z - a.z) + 2,
      includePassableBlocks: false,
      includeLiquidBlocks: false,
      excludeTypes: transparent(),
    });
    if (!hit) return true;
    const q = hit.block.location,
      t = floor(b);
    if (q.x === t.x && q.y === t.y && q.z === t.z) return true;
    // Where the ray enters that block. Behind the target it does not matter.
    let enter = 0;
    for (const k of ["x", "y", "z"] as const)
      if (Math.abs(way[k]) > 1e-6) enter = Math.max(enter, Math.min((q[k] - a[k]) / way[k], (q[k] + 1 - a[k]) / way[k]));
    return enter > r - 0.02;
  } catch {
    return false;
  }
}

const natural =
  /^minecraft:(grass_block|dirt|stone|sand|red_sand|gravel|podzol|coarse_dirt|grass_path|dirt_path|farmland|mycelium|snow|moss_block|pale_moss_block|deepslate|tuff|granite|diorite|andesite|clay|mud|rooted_dirt|dirt_with_roots|packed_mud|terracotta|hardened_clay|.*_terracotta|stained_hardened_clay|calcite|dripstone_block|sandstone|red_sandstone|ice|packed_ice)$/;
export const earth = (id: string) => natural.test(id);
// "land" is open ground, "room" is a floor with a ceiling above it. Roofs, treetops and beams are neither.
export function footing(d: Dimension, v: V): "land" | "room" | undefined {
  if (standing(d, v) === undefined) return;
  const foot = cell(d, v);
  if (foot?.water || foot?.climb) return;
  const own = foot && foot.hold > 0.2 ? block(d, v) : block(d, add(v, 0, -1));
  if (!own || /(leaves|_log$|_wood$|_stem$|mushroom_block|_bed$|chest|door|table|furnace)/.test(own.typeId)) return;
  if (natural.test(own.typeId)) {
    const below = block(d, add(v, 0, -2));
    if (below && !below.isAir && !below.isLiquid) return "land";
  }
  for (let h = 2; h <= 6; h++) {
    const c = cell(d, add(v, 0, h));
    if (!c) return;
    if (!c.pass) return c.leaf ? undefined : "room";
  }
}
