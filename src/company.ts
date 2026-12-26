import { Entity, GameMode, Player, system, Vector3 as V, world } from "@minecraft/server";
import { share } from "./atmosphere.js";
import { hold, release, suffer } from "./cinema.js";
import { add, dist } from "./house.js";
import { rest, Run, save, say, sessions, sound, state } from "./run.js";
import type { Ctx } from "./stagecraft.js";

// Several people in one world. Each still has his own diary, his own days and his own watcher. But who is near a scene
// is in it: he is seen, he hears, he can help. One scene at a time goes on among people who stand together.
export const bond = { range: 56 };
let tick = -1,
  all: Player[] = [];
// Everybody who is really there: in the Overworld and not a spectator.
export function people() {
  if (tick !== system.currentTick) {
    tick = system.currentTick;
    all = world.getAllPlayers().filter((p) => {
      try {
        return p.dimension.id === "minecraft:overworld" && p.getGameMode() !== GameMode.Spectator;
      } catch {
        return false;
      }
    });
  }
  return all;
}
export function others(p: Player, range = bond.range, from: V = p.location) {
  const list = people();
  return list.length < 2 ? [] : list.filter((q) => q.id !== p.id && dist(q.location, from) <= Math.min(range, bond.range));
}
export const everybody = (p: Player, range = bond.range) => [p, ...others(p, range)];
export const alive = (p: Player) => {
  try {
    return p.isValid && p.dimension.id === "minecraft:overworld" && (p.getComponent("minecraft:health")?.currentValue ?? 0) > 0;
  } catch {
    return false;
  }
};
export const hostOf = (r: Run) => people().find((p) => p.id === r.owner);
// Whose figure this is, whoever has touched it.
export function keeper(e: Entity) {
  const id = e.getDynamicProperty("echo:owner"),
    r = typeof id === "string" ? sessions.get(id) : undefined,
    p = r && hostOf(r);
  return r && p ? { p, r } : undefined;
}
// The one among several people he is busy with right now. It changes every few seconds.
export function focus(p: Player, r: Run, at: V, range = 24) {
  const list = everybody(p).filter((q) => dist(q.location, at) < range);
  return list[Math.floor(r.now / 22) % list.length] ?? p;
}

// ─── One scene at a time ──────────────────────────────────────────────────────────────────────────────────

// Somebody else's scene is going on near by: his own figure would only spoil both.
export const taken = (p: Player) => others(p, 48).some((q) => {
  const r = sessions.get(q.id);
  return !!r && (r.mode !== "idle" || !!r.with);
});
// After a scene everybody who was near has a rest from it, otherwise with four players it would never be quiet.
export function breathe(p: Player, steps: number) {
  for (const q of others(p, 48)) {
    const r = sessions.get(q.id);
    if (r) r.next = Math.max(r.next, r.now + Math.round(steps * (0.5 + Math.random() * 0.5)));
  }
}
// A friend becomes a guest of this scene: nothing of his own begins until it is over.
export function invite(r: Run, p: Player) {
  const g = state(p);
  if (g === r || g.with === r) return g;
  rest(g);
  g.with = r;
  g.ask = 0;
  r.guests.add(p.id);
  return g;
}
export function dismiss(r: Run, id: string) {
  r.guests.delete(id);
  const g = sessions.get(id);
  if (g?.with === r) g.with = undefined;
}
// Who may be taken into a scene: nearby, alive, not asleep, not in a window, not in another one.
export function willing(p: Player, r: Run, range = 40, o: { day?: number; today?: (r: Run) => number } = {}) {
  return others(p, range).filter((q) => {
    const g = state(q);
    if (!alive(q) || q.isSleeping || g.with || g.busy || g.ask || g.hushed > g.now) return false;
    // Whoever has switched the events off is not dragged into somebody else's.
    if (g.m.quiet && !r.m.quiet) return false;
    if (o.day && o.today && o.today(g) < o.day) return false;
    return !["event", "hide", "search", "scare", "flash", "knock"].includes(g.mode);
  });
}
// Out of somebody's game: by the button in the diary, by death, by leaving the world.
export function quit(p: Player, g: Run) {
  const r = g.with;
  if (!r) return false;
  dismiss(r, p.id);
  release(p);
  return true;
}

// ─── What everybody hears ─────────────────────────────────────────────────────────────────────────────────

// A sound made by a body is heard by everybody near it. A sound without a body stays what it always was: for one player.
share.to = (p, at) => {
  const list = people();
  if (list.length < 2) return [];
  const g = sessions.get(p.id),
    r = g?.with ?? g;
  if (!r) return [];
  const game = !!r.hunt?.crew;
  if (!game && ![r.actor, ...r.extras].some((e) => e?.isValid && dist(e.location, at) < 5)) return [];
  return list
    .filter((q) => q.id !== p.id && (game ? q.id === r.owner || r.guests.has(q.id) : dist(q.location, at) < 26))
    .map((q) => ({ p: q, soft: !!sessions.get(q.id)?.m.soft }));
};
export const soft = (p: Player) => !!sessions.get(p.id)?.m.soft;
export const as = (c: Ctx, p: Player): Ctx => ({ ...c, p });

// Which way to turn, for a screen where the light is behind a hill.
export function arrow(p: Player, v: V) {
  const f = p.getViewDirection(),
    a = Math.atan2(v.z - p.location.z, v.x - p.location.x) - Math.atan2(f.z, f.x),
    t = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(t) < 0.4 ? "↑" : Math.abs(t) > 2.4 ? "↓" : t > 0 ? (t < 1.1 ? "↗" : "→") : t > -1.1 ? "↖" : "←";
}
export const bar = (n: number, full: number) => {
  const k = Math.max(0, Math.min(5, Math.round((n / full) * 5)));
  return "§e" + "▮".repeat(k) + "§8" + "▯".repeat(5 - k) + "§f";
};

// ─── A prisoner ───────────────────────────────────────────────────────────────────────────────────────────

// Kneels where he was left and may only look round and crouch. Crouching is a cry: he is heard, and the one who guards
// comes to him. Two seconds of a friend crouching beside set him free.
export type Captive = { p: Player; at: V; since: number; help: number; down: boolean; cried: number };
export const effort = 10;
export function jail(r: Run, p: Player, at: V): Captive {
  release(p);
  p.teleport(at);
  hold(p, r, false, { crouch: true, ticks: 4800 });
  suffer(p, "bound", 240);
  // Nothing is stuck to a crouching which began before the capture.
  return { p, at, since: r.now, help: 0, down: p.isSneaking, cried: -99 };
}
export function unlock(x: Captive) {
  if (x.p.isValid) release(x.p);
}
// One step of a prisoner. "free" — a friend has made it, "cry" — he has called.
export function serve(r: Run, x: Captive, friends: Player[]): { free?: Player; cry?: boolean } {
  const { p, at } = x,
    v = p.location,
    helper = friends.find((q) => q.isSneaking && Math.hypot(q.location.x - v.x, q.location.z - v.z) < 2.3 && Math.abs(q.location.y - v.y) < 1.6);
  // Water, sand and other people push.
  if (Math.hypot(v.x - at.x, v.z - at.z) > 0.4) p.teleport({ x: at.x, y: v.y, z: at.z });
  if (helper) {
    x.help++;
    const text = "Освобождение " + bar(x.help, effort);
    say(helper, text + " не вставай");
    say(p, text);
    if (x.help % 3 === 1) sound(p, "scrape", v, 1.3, 0.5);
    if (x.help >= effort) {
      unlock(x);
      const h = sessions.get(helper.id);
      if (h) {
        h.m.saves++;
        save(helper, h);
      }
      return { free: helper };
    }
  } else x.help = Math.max(0, x.help - 0.5);
  const down = p.isSneaking,
    cry = down && !x.down && r.now - x.cried > 25 && !helper;
  x.down = down;
  if (!cry) return {};
  x.cried = r.now;
  return { cry: true };
}
// A free place beside a point where a person can kneel and be reached.
export const beside = (v: V, i: number) => add(v, [0, 1.6, -1.6, 0, 0, 1.6, -1.6][i % 7], 0, [0, 0, 0, 1.6, -1.6, 1.6, -1.6][i % 7]);
