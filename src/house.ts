import { Dimension, Vector3 as V, BlockPermutation, Block } from "@minecraft/server";
export type Box = { a: V; b: V };
export const floor = (p: V): V => ({ x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) });
export const add = (p: V, x = 0, y = 0, z = 0): V => ({ x: p.x + x, y: p.y + y, z: p.z + z });
export const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const pos = (p: V) => [p.x, p.y, p.z].map(Math.floor).join(" ");
export function block(d: Dimension, v: V) {
  try {
    return d.getBlock(floor(v));
  } catch {
    return undefined;
  }
}
export const mid = ({ a, b }: Box) => ({ x: (a.x + b.x + 1) / 2, y: a.y + 1, z: (a.z + b.z + 1) / 2 });
export const inside = ({ a, b }: Box, p: V, n = 0) =>
  p.x >= a.x + n && p.z >= a.z + n && p.x < b.x + 1 - n && p.z < b.z + 1 - n && p.y >= a.y && p.y < b.y + 1;
export function bounds(u: V, v: V): Box | undefined {
  const a = { x: Math.min(u.x, v.x), y: Math.min(u.y, v.y), z: Math.min(u.z, v.z) };
  const b = { x: Math.max(u.x, v.x), y: Math.max(u.y, v.y), z: Math.max(u.z, v.z) };
  if (b.y === a.y) b.y += 8;
  if (b.x - a.x > 20 || b.z - a.z > 20 || b.y - a.y > 15 || b.x - a.x < 4 || b.z - a.z < 4 || b.y - a.y < 3) return;
  return { a, b };
}
const ground =
  /^minecraft:(grass_block|dirt|stone|sand|podzol|coarse_dirt|gravel|snow|dirt_with_roots|grass_path)$/;
export function free(d: Dimension, p: V) {
  const b = block(d, p);
  return (
    !!b &&
    (b.isAir ||
      /^minecraft:(short_grass|tallgrass|snow_layer|fern|yellow_flower|red_flower|poppy|dandelion)$/.test(b.typeId))
  );
}
export function stand(d: Dimension, p: V) {
  const b = block(d, add(p, 0, -1));
  return b && !b.isAir && !b.isLiquid && free(d, p) && free(d, add(p, 0, 1));
}
export function fits(d: Dimension, a: V, w: number, h: number, l: number, ornate: boolean) {
  const m = ornate ? 1 : 0;
  for (let x = -m; x <= w + m; x++)
    for (let z = -m; z <= l + m; z++) {
      const p = add(a, x, 0, z);
      if (!free(d, p)) return false;
      for (let dy = 1; dy <= 3; dy++) {
        const g = block(d, add(p, 0, -dy));
        if (g && ground.test(g.typeId)) break;
        if (dy === 3 || !free(d, add(p, 0, -dy))) return false;
      }
    }
  for (let y = 1; y <= h; y++)
    for (let x = -m; x <= w + m; x++)
      for (let z = -m; z <= l + m; z++) if (!block(d, add(a, x, y, z))?.isAir) return false;
  return !d.getPlayers().some((p) => inside({ a: add(a, -m, -2, -m), b: add(a, w + m, h, l + m) }, p.location));
}
export function safe(b: Block) {
  const id = b.typeId;
  // Don't multiply stored items or active mechanisms. Copy only block states.
  if (
    !id.startsWith("minecraft:") ||
    b.isLiquid ||
    /(_ore|diamond|gold|iron_block|emerald|copper_block|netherite|ancient_debris|lapis|amethyst|redstone|piston|hopper|command|structure|tnt|fire$|portal|lava|water$|sculk|spawner|vault|shulker|observer|repeater|comparator|beacon|conduit|dragon_egg|respawn_anchor|end_gateway|moving_block|bedrock|barrier|light_block|allow$|deny$|invisible|trial_|jigsaw|dispenser|dropper|tripwire|campfire|crafter|sponge|slime|honey|end_crystal|lectern|daylight_detector|powder_snow|coral|budding|candle|cactus|magma|suspicious|decorated_pot|beehive|bee_nest|bookshelf|bamboo_sapling|frame$)/.test(
      id,
    )
  )
    return BlockPermutation.resolve("minecraft:dark_oak_planks");
  return b.permutation;
}
