import { Entity, InputPermissionCategory, Player, Vector3 as V } from "@minecraft/server";
import { add } from "./house.js";
import { face, pose } from "./motion.js";
import { once, Victim, victim } from "./poses.js";
import type { Run } from "./run.js";
import type { Ctx, Script } from "./stagecraft.js";

// Moments when the camera and the body do not belong to the player. Whatever is taken here is returned by rest(r).
export type Kill = "crush" | "neck" | "maul" | "drag";
const locks = [InputPermissionCategory.Movement, InputPermissionCategory.Jump, InputPermissionCategory.Sneak];
// Also called on joining the world: the game keeps permissions even if the world was closed in the middle of a scene.
export function release(p: Player) {
  for (const k of [...locks, InputPermissionCategory.Camera])
    try {
      p.inputPermissions.setPermissionCategory(k, true);
    } catch {}
  try {
    p.camera.clear();
  } catch {}
}
export function hold(p: Player, r: Run, look = false) {
  for (const k of look ? [...locks, InputPermissionCategory.Camera] : locks)
    try {
      p.inputPermissions.setPermissionCategory(k, false);
    } catch {}
  r.undo.push(() => p.isValid && release(p));
}
export function shot(p: Player, from: V, to: V, seconds = 0) {
  try {
    p.camera.setCamera("minecraft:free", { location: from, facingLocation: to, ...(seconds ? { easeOptions: { easeTime: seconds } } : {}) });
    return true;
  } catch {
    return false;
  }
}
export function suffer(p: Player, v: Victim) {
  try {
    p.playAnimation(victim(v), { blendOutTime: 0.3 });
  } catch {}
}
// He has caught the player. The scene decides about life only after the picture: see the setting "Поимка".
export function* seize(c: Ctx, e: Entity, kind: Kill, o: { lethal?: boolean } = {}): Script {
  hold(c.p, c.r, true);
  face(e, c.p.location, true);
  if (kind !== "drag") pose(e, kind);
  suffer(c.p, kind);
  shot(c.p, add(c.p.location, 2, 1.8, 2), add(c.p.location, 0, 1.4, 0));
  yield Math.ceil((kind === "drag" ? 3 : once[kind]!) * 5);
  release(c.p);
  void o;
}
