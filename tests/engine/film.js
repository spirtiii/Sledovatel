import { Camera, Dimension, InputPermissionCategory, Player, ScreenDisplay, system, world } from "@minecraft/server";
import { log, over } from "./lib.js";
import { gaits, poses } from "../poses.js";
import { id } from "../motion.js";
import { kinds } from "../gore.js";

// Writes down a real run, twenty frames a second, for `python3 film.py play`: where the eyes are, who stands where
// and in which pose, what is heard and what is written. Nothing is invented: the picture is only drawn elsewhere.
const patch = (C, name, f) => {
  const old = C.prototype[name];
  Object.defineProperty(C.prototype, name, { configurable: true, writable: true, value(...a) { try { f(this, ...a); } catch (e) { log("patch " + e); } return old.apply(this, a); } });
};
const now = { spray: [], cam: undefined, fades: [], text: "", textAt: 0, title: "", titleAt: 0, sound: [], victim: undefined };
let tick = 0, hero, chat = [];
// Among several players only what one of them sees and hears is written down. A camera and a screen do not know whose they are.
const owner = new WeakMap(), dolls = new Map(), bars = { text: "", at: -999 };
const mine = (o) => { const id = o instanceof Player ? o.id : owner.get(o); return !hero || id === undefined || id === hero; };
function whose(k) {
  let host = Player.prototype;
  while (host && !Object.prototype.hasOwnProperty.call(host, k)) host = Object.getPrototypeOf(host);
  const s = host && Object.getOwnPropertyDescriptor(host, k);
  if (s?.get) Object.defineProperty(Player.prototype, k, { configurable: true, get() { const v = s.get.call(this); owner.set(v, this.id); return v; } });
}
export function tap() {
  whose("camera"); whose("onScreenDisplay");
  patch(ScreenDisplay, "setActionBar", (d, s) => { if (typeof s === "string" && mine(d)) { bars.text = s.replace(/§./g, ""); bars.at = tick; } });
  patch(Camera, "setCamera", (me, preset, o) => {
    if (!mine(me)) return;
    const from = now.cam ? view(now.cam) : undefined;
    now.cam = { o, at: tick, from, ease: (o?.easeOptions?.easeTime ?? 0) * 20 };
  });
  patch(Camera, "clear", (me) => mine(me) && (now.cam = undefined));
  patch(Camera, "fade", (me, o) => mine(me) && now.fades.push({ at: tick, i: (o?.fadeTime?.fadeInTime ?? 0.5) * 20, h: (o?.fadeTime?.holdTime ?? 0.5) * 20, o: (o?.fadeTime?.fadeOutTime ?? 0.5) * 20 }));
  patch(Player, "playAnimation", (p, n) => { if (!/victim_/.test(n)) return; const a = { anim: n.split("victim_")[1], at: tick }; if (mine(p)) now.victim = a; else dolls.set(p.id, a); });
  patch(Player, "playSound", (me, n) => mine(me) && now.sound.push(n));
  patch(Player, "spawnParticle", (me, n, v) => mine(me) && /^echo:(blood|drip)$/.test(n) && now.spray.push([q(v.x), q(v.y), q(v.z), n === "echo:blood" ? 1 : 0]));
  patch(Dimension, "playSound", (_, n) => now.sound.push(n));
  patch(Player, "sendMessage", (me, s) => { if (typeof s === "string" && mine(me)) { now.text = s.replace(/§./g, ""); now.textAt = tick; chat.push([tick, now.text]); } });
  patch(ScreenDisplay, "setTitle", (me, s, o) => { if (typeof s === "string" && mine(me)) { now.title = (s + (o?.subtitle ? " · " + o.subtitle : "")).replace(/§./g, ""); now.titleAt = tick; } });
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
  hero = p.id;
  dolls.clear(); chat = [];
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
    if (now.spray.length) f.spray = now.spray.splice(0);
    if (now.sound.length) f.sound = now.sound.splice(0);
    if (now.victim) { const s = (tick - now.victim.at) / 20; if (s < ({ sleep: 40, drag: 14 }[now.victim.anim] ?? 4) && now.cam) f.victim = { anim: now.victim.anim, since: q(s), p: v3(p.location), yaw: q(rot.y) }; else now.victim = undefined; }
    if (bars.text && tick - bars.at < 40) f.bar = bars.text;
    const friends = world.getAllPlayers().filter((q) => q.id !== p.id && Math.hypot(q.location.x - p.location.x, q.location.z - p.location.z) < 48);
    // In company the whole chat matters, not only its last line.
    if (friends.length) { delete f.text; chat = chat.filter((x) => tick - x[0] < 190).slice(-5); if (chat.length) f.chat = chat.map((x) => x[1]); }
    if (friends.length) f.friends = friends.map((q0) => {
      const d = q0.getViewDirection(), a = dolls.get(q0.id), s = a ? (tick - a.at) / 20 : 99, long = { sleep: 40, drag: 14, bound: 240 }[a?.anim] ?? 4,
        // A doll plays only as long as the player may not walk.
        held = a && s < long && !q0.inputPermissions.isPermissionCategoryEnabled(InputPermissionCategory.Movement);
      return { id: q0.id, name: q0.name, p: v3(q0.location), yaw: q((-Math.atan2(d.x, d.z) * 180) / Math.PI), ...(q0.isSneaking ? { sneak: 1 } : {}), ...(held ? { anim: a.anim, since: q(s) } : {}) };
    });
    f.bodies = [];
    for (const e of over().getEntities({ location: p.location, maxDistance: 48, excludeTypes: ["minecraft:player"] })) {
      if (e.typeId === id) { const g = (k) => e.getProperty("echo:" + k); f.bodies.push({ id: e.id, form: g("form"), pose: poses[g("pose")], gait: gaits[g("gait")], pace: g("pace"), look: g("look"), turn: g("turn"), duck: g("duck"), hit: g("hit"), p: v3(e.location), yaw: q(e.getRotation().y), ...(e.nameTag ? { name: e.nameTag.replace(/§./g, "") } : {}) }); }
      else if (e.typeId === "echo:gore") f.bodies.push({ id: e.id, type: "gore", kind: kinds[e.getProperty("echo:kind")], p: v3(e.location), yaw: q(e.getRotation().y) });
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
