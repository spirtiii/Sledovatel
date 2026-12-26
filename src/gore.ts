import { Dimension, Entity, Player, Vector3 as V } from "@minecraft/server";
import { standing } from "./cells.js";
import { add, dist, floor } from "./house.js";
import { sessions } from "./run.js";

// Blood. Everything here belongs to the world and not to one screen, so friends see the same as the player.
// The order is the number of the property echo:kind, see KINDS in gore.py.
export const kinds = ["puddle", "splash", "smear", "pig", "cow", "sheep", "bones"] as const;
export type Gore = (typeof kinds)[number];
export const type = "echo:gore";
const most = 48;

// Whoever has switched it off, or plays without sharp effects, does not see blood, and nobody leaves any near him.
export const squeamish = (p: Player) => {
  const m = sessions.get(p.id)?.m;
  return !!m && (m.soft || !m.gore);
};
export const bloody = (d: Dimension, v: V) => !d.getPlayers({ location: v, maxDistance: 56 }).some(squeamish);

// Drops in the air: big for a tear or a bite, small for what drips.
export function spurt(d: Dimension, v: V, big = true, times = 1) {
  for (const p of d.getPlayers({ location: v, maxDistance: 56 }))
    if (!squeamish(p))
      for (let i = 0; i < times; i++)
        try {
          p.spawnParticle(big ? "echo:blood" : "echo:drip", v);
        } catch {}
}
// Something that stays: a stain on the floor, a carcass, bones. It goes away by itself in twenty minutes.
export function lay(d: Dimension, v: V, kind: Gore, yaw = Math.random() * 360): Entity | undefined {
  if (!bloody(d, v)) return;
  const flat = kind === "puddle" || kind === "splash" || kind === "smear";
  let at = v;
  if (flat) {
    // Only on something: a stain never hangs in the air or on water.
    const q = [0, -1, -2, 1].map((y) => add(floor(v), 0, y)).find((c) => standing(d, c) !== undefined);
    if (!q) return;
    at = { x: v.x, y: q.y + standing(d, q)!, z: v.z };
  }
  try {
    const old = d.getEntities({ type });
    if (old.length >= most) old.sort((a, b) => dist(b.location, v) - dist(a.location, v))[0].remove();
    // Stains lie one over another: a hair of a different height keeps them from flickering.
    const e = d.spawnEntity(type as never, { x: at.x, y: at.y + (flat ? 0.012 + Math.random() * 0.03 : 0.01), z: at.z });
    e.setProperty("echo:kind", kinds.indexOf(kind));
    e.setRotation({ x: 0, y: yaw });
    return e;
  } catch {
    return;
  }
}
// What is left where somebody was torn.
export function slaughter(d: Dimension, v: V, yaw = 0) {
  lay(d, v, "puddle", yaw);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + Math.random();
    lay(d, add(v, Math.cos(a) * (0.9 + Math.random() * 0.8), 0, Math.sin(a) * (0.9 + Math.random() * 0.8)), "splash");
  }
}
