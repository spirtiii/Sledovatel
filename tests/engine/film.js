import { Camera, Dimension, Player, ScreenDisplay, system, world } from "@minecraft/server";
import { log, over } from "./lib.js";
import { gaits, poses } from "../poses.js";
import { id } from "../motion.js";

// Writes down a real run, twenty frames a second, for `python3 film.py play`: where the eyes are, who stands where
// and in which pose, what is heard and what is written. Nothing is invented: the picture is only drawn elsewhere.
const patch = (C, name, f) => {
  const old = C.prototype[name];
  Object.defineProperty(C.prototype, name, { configurable: true, writable: true, value(...a) { try { f(this, ...a); } catch (e) { log("patch " + e); } return old.apply(this, a); } });
};
const now = { cam: undefined, fades: [], text: "", textAt: 0, title: "", titleAt: 0, sound: [], victim: undefined };
let tick = 0;
export function tap() {
  patch(Camera, "setCamera", (_, preset, o) => {
    const from = now.cam ? view(now.cam) : undefined;
    now.cam = { o, at: tick, from, ease: (o?.easeOptions?.easeTime ?? 0) * 20 };
  });
  patch(Camera, "clear", () => (now.cam = undefined));
  patch(Camera, "fade", (_, o) => now.fades.push({ at: tick, i: (o?.fadeTime?.fadeInTime ?? 0.5) * 20, h: (o?.fadeTime?.holdTime ?? 0.5) * 20, o: (o?.fadeTime?.fadeOutTime ?? 0.5) * 20 }));
  patch(Player, "playAnimation", (p, n) => /victim_/.test(n) && (now.victim = { anim: n.split("victim_")[1], at: tick }));
  patch(Player, "playSound", (_, n) => now.sound.push(n));
  patch(Dimension, "playSound", (_, n) => now.sound.push(n));
  patch(Player, "sendMessage", (_, s) => { if (typeof s === "string") { now.text = s.replace(/§./g, ""); now.textAt = tick; } });
  patch(ScreenDisplay, "setTitle", (_, s, o) => { if (typeof s === "string") { now.title = (s + (o?.subtitle ? " · " + o.subtitle : "")).replace(/§./g, ""); now.titleAt = tick; } });
}
const q = (n) => Math.round(n * 1000) / 1000;
const v3 = (v) => [q(v.x), q(v.y), q(v.z)];
const ahead = (v, r) => { const a = (r.y * Math.PI) / 180, b = (r.x * Math.PI) / 180; return { x: v.x - Math.sin(a) * Math.cos(b) * 9, y: v.y - Math.sin(b) * 9, z: v.z + Math.cos(a) * Math.cos(b) * 9 }; };
function view(c) {
  const k = c.ease && c.from ? Math.min(1, (tick - c.at) / c.ease) : 1, to = c.o.location, turned = c.o.rotation;
  // A camera given by angles looks at a point nine blocks ahead.
  const f = c.o.facingLocation ?? c.o.facingEntity?.getHeadLocation?.() ?? (turned && ahead(to, turned));
  const p = { x: 0, y: 0, z: 0 }, t = { x: 0, y: 0, z: 0 };
  for (const a of ["x", "y", "z"]) { p[a] = c.from ? c.from.p[a] + (to[a] - c.from.p[a]) * k : to[a]; t[a] = f ? (c.from?.t ? c.from.t[a] + (f[a] - c.from.t[a]) * k : f[a]) : to[a]; }
  return { p, t };
}
function dark() {
  let n = 0;
  for (const f of now.fades) { const t = tick - f.at; n = Math.max(n, t < f.i ? t / Math.max(1, f.i) : t < f.i + f.h ? 1 : 1 - (t - f.i - f.h) / Math.max(1, f.o)); }
  now.fades = now.fades.filter((f) => tick - f.at < f.i + f.h + f.o);
  return Math.max(0, Math.min(1, n));
}
let on = 0;
const watched = new Map();
// Blocks around the player which may change: doors, torches, chests.
function changes(p) {
  const d = over(), a = p.location, out = [];
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) for (let y = -1; y <= 3; y++) {
    const v = { x: Math.floor(a.x) + x, y: Math.floor(a.y) + y, z: Math.floor(a.z) + z }, b = d.getBlock(v);
    if (!b) continue;
    const k = v.x + "," + v.y + "," + v.z, door = /door|gate/.test(b.typeId), s = door ? b.permutation.getAllStates() : undefined, t = b.typeId.slice(10) + (s?.open_bit ? "+open" : "");
    const was = watched.get(k);
    if (was !== t) { watched.set(k, t); if (was !== undefined) out.push([v.x, v.y, v.z, b.typeId.slice(10), ...(s ? [s] : [])]); }
  }
  return out;
}
export function record(p, label = "") {
  if (on) system.clearRun(on);
  now.cam = undefined; now.victim = undefined; now.text = ""; now.title = ""; now.sound = [];
  console.warn("FILM " + JSON.stringify({ start: label }));
  on = system.runInterval(() => {
    tick++;
    if (!p.isValid) return;
    const h = p.getHeadLocation(), d = p.getViewDirection(), rot = { x: (-Math.asin(d.y) * 180) / Math.PI, y: (-Math.atan2(d.x, d.z) * 180) / Math.PI }, f = {};
    if (now.cam) { const c = view(now.cam); f.cam = { p: v3(c.p), to: v3(c.t) }; } else f.cam = { p: v3(h), yaw: q(rot.y), pitch: q(rot.x) };
    f.me = { p: v3(p.location), yaw: q(rot.y) };
    const n = dark(); if (n) f.fade = q(n);
    if (now.text && tick - now.textAt < 90) f.text = now.text;
    if (now.title && tick - now.titleAt < 60) f.title = now.title;
    if (now.sound.length) f.sound = now.sound.splice(0);
    if (now.victim) { const s = (tick - now.victim.at) / 20; if (s < ({ sleep: 40, drag: 14 }[now.victim.anim] ?? 4) && now.cam) f.victim = { anim: now.victim.anim, since: q(s), p: v3(p.location), yaw: q(rot.y) }; else now.victim = undefined; }
    f.bodies = [];
    for (const e of over().getEntities({ location: p.location, maxDistance: 48, excludeTypes: ["minecraft:player"] })) {
      if (e.typeId === id) { const g = (k) => e.getProperty("echo:" + k); f.bodies.push({ id: e.id, form: g("form"), pose: poses[g("pose")], gait: gaits[g("gait")], pace: g("pace"), look: g("look"), turn: g("turn"), duck: g("duck"), hit: g("hit"), p: v3(e.location), yaw: q(e.getRotation().y), ...(e.nameTag ? { name: e.nameTag.replace(/§./g, "") } : {}) }); }
      else f.bodies.push({ id: e.id, type: e.typeId.slice(10), ...(e.typeId === "minecraft:item" ? { item: e.getComponent("minecraft:item")?.itemStack.typeId.slice(10) } : {}), p: v3(e.location), yaw: q(e.getRotation().y) });
    }
    if (tick % 3 === 0) { const s = changes(p); if (s.length) f.set = s; }
    console.warn("FILM " + JSON.stringify(f));
  }, 1);
}
// Where the picture is seen from while the scene holds the camera.
export const eye = () => (now.cam ? view(now.cam).p : undefined);
export function cut() { if (on) system.clearRun(on); on = 0; console.warn('FILM {"end":1}'); }
export default async function () {}
void world;
