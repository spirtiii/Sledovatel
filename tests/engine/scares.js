import { check, cmd, fill, log, note, over, player, set, until, wait, Y } from "./lib.js";
import { house } from "./replica.js";
import { bounds, block, dist } from "../house.js";
import { find, possible, start } from "../director.js";
import { scene } from "../stagecraft.js";
import { rest, state, today } from "../run.js";
import { gaze } from "../stalking.js";
import { active, posing } from "../motion.js";
import { cell } from "../cells.js";
import { held, seize } from "../cinema.js";
import { scares } from "../scares.js";
import { BlockVolume, ItemStack, system, world, GameMode, InputPermissionCategory as I } from "@minecraft/server";

// Every sudden scene is played by a simulated player who does the right thing, the wrong thing or leaves in the middle.
// argument: name+name:options   options: soft, hard, clean, abort. Without names — all of them; part/parts takes a share.
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const natural = ["air", "grass_block", "dirt", "stone", "oak_leaves", "deepslate", "water", "flowing_water"].map((s) => "minecraft:" + s);
export const film = new Map();
let wrapped = false;
// The camera and the commands of the player are watched from outside.
export function watchCamera(p) {
  const rec = { shots: [], fades: [], heard: [], clears: 0, shakes: 0 };
  film.set(p.id, rec);
  if (wrapped) return;
  const cam = Object.getPrototypeOf(p.camera), me = Object.getPrototypeOf(p);
  const wrap = (o, k, f) => {
    let host = o;
    while (host && !Object.prototype.hasOwnProperty.call(host, k)) host = Object.getPrototypeOf(host);
    if (!host) return false;
    const old = host[k];
    try { host[k] = function (...a) { f(this, a); return old.apply(this, a); }; } catch { return false; }
    return host[k] !== old;
  };
  // In 1.21.111 every look at p.camera gives a new object, so whose it is has to be written down when it is taken.
  const owner = new WeakMap(), slot = Object.getOwnPropertyDescriptor(me, "camera") ?? Object.getOwnPropertyDescriptor(Object.getPrototypeOf(me), "camera");
  if (slot?.get) try { Object.defineProperty(me, "camera", { configurable: true, get() { const c = slot.get.call(this); owner.set(c, this.id); return c; } }); } catch {}
  const who = (c) => { if (owner.has(c)) return film.get(owner.get(c)); for (const q of world.getAllPlayers()) if (q.camera === c) return film.get(q.id); return [...film.values()][0]; };
  const ok = [
    // Looked at right away: a room which was there for one scene is stone again when the scene is over.
    wrap(cam, "setCamera", (c, a) => { const l = a[1]?.location, b = l && cell(over(), l); who(c)?.shots.push({ ...a[1], preset: a[0], in: l && !b?.pass && !/bed/.test(block(over(), l)?.typeId) ? String(block(over(), l)?.typeId) : undefined }); }),
    wrap(cam, "fade", (c, a) => who(c)?.fades.push(a[0].fadeTime.fadeInTime)),
    wrap(cam, "clear", (c) => { const f = who(c); if (f) f.clears++; }),
    wrap(me, "playSound", (q, a) => film.get(q.id)?.heard.push([a[0], system.currentTick])),
    wrap(me, "runCommand", (q, a) => { const f = film.get(q.id); if (f && /camerashake/.test(a[0])) f.shakes++; }),
  ];
  wrapped = ok.every((x) => x);
  p.camera;
  note("camera is watched: " + ok + ", every player has his own: " + (!!slot?.get && Object.getOwnPropertyDescriptor(me, "camera")?.get !== slot.get));
}
const region = (o) => new BlockVolume({ x: o.x - 32, y: Y - 1, z: o.z - 32 }, { x: o.x + 32, y: Y + 12, z: o.z + 32 });
const deep = (o) => new BlockVolume({ x: o.x - 26, y: 28, z: o.z - 12 }, { x: o.x + 26, y: 45, z: o.z + 12 });
// Whether somebody lies in a bed is not a change of the world.
function snap(o) {
  const s = new Map();
  for (const box of [region(o), deep(o)])
    for (const v of over().getBlocks(box, { excludeTypes: natural }, true).getBlockLocationIterator()) {
      const b = over().getBlock(v);
      if (b) s.set(`${v.x - o.x} ${v.y} ${v.z - o.z}`, b.typeId.slice(10) + JSON.stringify({ ...b.permutation.getAllStates(), occupied_bit: 0 }));
    }
  return s;
}
const diff = (a, b) => [...a].filter(([k, v]) => b.get(k) !== v).map(([k, v]) => k + " " + v.split("{")[0] + " → " + (b.get(k) ?? "nothing").split("{")[0]).concat([...b].filter(([k]) => !a.has(k)).map(([k, v]) => k + " + " + v.split("{")[0]));
export async function build(o) {
  cmd(`tickingarea add ${o.x - 36} 0 ${o.z - 36} ${o.x + 36} 0 ${o.z + 36} s${o.x}_${o.z}`);
  const ready = () => { try { return [-34, -18, -2, 14, 34].every((i) => [-34, -18, -2, 14, 34].every((j) => over().getBlock({ x: o.x + i, y: Y, z: o.z + j }))); } catch { return false; } };
  if (!(await until(ready, 1200, 5))) note("the place is not loaded " + o.x);
  for (let x = -34; x < 34; x += 17)
    for (let z = -34; z < 34; z += 17) {
      const f = (a, b, t) => fill(o.x + x, a, o.z + z, o.x + x + 16, b, o.z + z + 16, t);
      f(Y - 9, Y - 5, "stone"); f(Y - 4, Y - 2, "dirt"); f(Y - 1, Y - 1, "grass_block"); f(Y, Y + 26, "air");
    }
  house(o.x - 20, o.z - 20);
  for (const [x, z] of [[4, -14], [12, -6], [14, 8], [-8, 14], [-24, 4], [6, 24], [24, 20]]) {
    fill(o.x + x - 2, Y + 4, o.z + z - 2, o.x + x + 2, Y + 6, o.z + z + 2, "oak_leaves");
    fill(o.x + x, Y, o.z + z, o.x + x, Y + 5, o.z + z, "oak_log");
  }
  // A deep pond under a glass roof, so it does not freeze.
  fill(o.x + 12, Y + 14, o.z + 12, o.x + 26, Y + 14, o.z + 26, "glass");
  fill(o.x + 13, Y - 6, o.z + 13, o.x + 25, Y - 1, o.z + 25, "water");
  set(o.x - 10, Y, o.z - 4, "chest");
  // A hut with an iron door.
  fill(o.x - 20, Y, o.z + 18, o.x - 14, Y + 4, o.z + 24, "stone");
  fill(o.x - 19, Y, o.z + 19, o.x - 15, Y + 3, o.z + 23, "air");
  set(o.x - 17, Y, o.z + 18, "iron_door");
  // Caves: a tunnel and a hall five blocks high.
  fill(o.x - 26, 28, o.z - 12, o.x + 26, 45, o.z + 12, "stone");
  fill(o.x - 24, 32, o.z - 1, o.x + 24, 34, o.z + 1, "air");
  fill(o.x + 2, 32, o.z - 8, o.x + 16, 37, o.z + 8, "air");
  await wait(4);
}
export const places = {
  open: [0.5, Y, 0.5], room: [-15.5, Y + 1, -16.5], door: [-16.5, Y + 1, -17.5], chest: [-9.5, Y, 1.5], iron: [-16.5, Y, 21.5],
  tunnel: [-20.5, 32, 0.5], hall: [9.5, 32, 0.5], face: [-20.5, 32, 1.5], wood: [9.5, Y, -14.5], pond: [19.5, Y - 1, 19.5], closet: [-15.5, Y + 1, -18.5], porch: [-16.5, Y, -23.5], bed: [-16.5, Y + 1, -15.5],
};
export const body = (r) => (r.actor?.isValid ? r.actor : r.extras.find((e) => e.isValid));
export const turn = (p, v, eye) => { const h = eye ?? p.getHeadLocation(), x = v.x - h.x, y = v.y - h.y, z = v.z - h.z; p.setRotation({ x: (-Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, y: (-Math.atan2(x, z) * 180) / Math.PI }); };
export const at = (e, h = 1.4) => ({ x: e.location.x, y: e.location.y + h, z: e.location.z });
export const walk = (p, v, speed = 1) => p.moveToLocation({ x: v.x, y: p.location.y, z: v.z }, { speed });
export const doorAt = (o) => ({ x: o.x - 17, y: Y + 1, z: o.z - 20 });
export const press = (p, o) => p.interactWithBlock(doorAt(o));
export const opened = (o) => !!block(over(), doorAt(o))?.permutation.getState("open_bit");
export const lie = async (p, o) => { p.interactWithBlock({ x: o.x - 18, y: Y + 1, z: o.z - 15 }); await wait(4); return p.isSleeping; };
// s: step, k: memory of the case. A case ends with what must be true afterwards.
export const full = (k) => k.hp === 20, spared = (k) => k.hp >= 4 && k.hp < 20 && !k.died, two = (k) => k.hp <= 5 && k.hp >= 4 && !k.died;
const cases = {
  "paralysis.away": { from: "bed", before: lie, step: (s, p, o, r, k) => { if (held(p)) { k.locked = 1; turn(p, { x: o.x - 13, y: Y + 9, z: o.z - 12 }); } }, want: (k) => full(k) && k.locked },
  "paralysis.stare": { from: "bed", before: lie, step: (s, p, o, r, k) => { const e = body(r); if (e && held(p)) { k.locked = 1; const eye = { x: o.x - 17.5, y: Y + 2.14, z: o.z - 14.2 }, a = e.location, [far, high] = { lean: [0.9, 1.33], mount: [0.62, 0.78] }[posing(e)] ?? [0, 1.5], n = far / Math.max(0.1, flat(a, eye)); turn(p, { x: a.x + (eye.x - a.x) * n, y: a.y + high, z: a.z + (eye.z - a.z) * n }, eye); } }, want: (k, r) => two(k) && k.locked && r.m.rules.includes("bed") },
  "bed_drag.stay": { from: "bed", before: lie, step: (s, p, o, r, k) => { k.far = Math.max(k.far ?? 0, flat(p.location, { x: o.x - 17.5, z: o.z - 14.5 })); if (held(p)) k.locked = 1; }, want: (k) => spared(k) && k.far > 3 && k.locked },
  "bed_drag.up": { from: "bed", before: lie, step: (s, p, o) => { if (s === 5) p.teleport({ x: o.x - 15.5, y: Y + 1, z: o.z - 15.5 }); }, want: full },
  "ceiling_drop.look": { from: "hall", step: (s, p, o, r) => { const e = body(r); if (e && s > 14) turn(p, at(e, 0)); }, want: (k) => k.hp >= 4 && k.bodies },
  "ceiling_drop.under": { from: "hall", step: (s, p, o, r) => { const e = body(r); if (e && s > 6 && e.location.y > 34) { turn(p, { ...at(e), y: p.location.y + 1 }); if (s % 3 === 0) walk(p, e.location); } }, want: (k, r) => spared(k) && r.m.rules.includes("ceiling") },
  "ceiling_drop.leave": { from: "hall", step: (s, p, o, r, k) => { const e = body(r); if (e && e.location.y > 34.5) k.high = 1; if (s === 3) { p.setRotation({ x: 0, y: 90 }); walk(p, { x: o.x - 22, z: o.z + 0.5 }); } }, want: (k) => full(k) && k.high },
  "door_three.open": { from: "door", step: (s, p, o, r, k) => { turn(p, { x: o.x - 16.5, y: Y + 2.3, z: o.z - 19.5 }); if (s === 11) press(p, o); k.items = Math.max(k.items ?? 0, items(o)); }, want: (k) => full(k) && (k.items > 0 || k.bodies || k.opened) },
  "door_three.ignore": { from: "room", step: (s, p, o, r, k) => { k.items = Math.max(k.items ?? 0, items(o)); }, want: (k, r, o) => full(k) && !items(o) && !k.bodies },
  "door_three.iron": { from: "iron", step: () => {}, want: full },
  "door_four.open": { from: "door", step: (s, p, o) => { turn(p, { x: o.x - 16.5, y: Y + 2.3, z: o.z - 19.5 }); if (s === 20) press(p, o); }, want: (k, r) => two(k) && r.m.rules.includes("knock") && k.locked },
  "door_four.again": { from: "door", known: true, step: (s, p, o) => { if (s === 20) press(p, o); }, want: (k, r) => (r.m.hard ? k.died : two(k)) && k.locked && r.m.sins.knock === 1 },
  "door_four.early": { from: "door", step: (s, p, o) => { if (s === 8) press(p, o); }, want: (k) => full(k) && !k.locked },
  "door_four.slam": { from: "door", known: true, step: (s, p, o, r, k) => { if (s === 20) press(p, o); if (s > 20 && opened(o) && !k.shut) { k.shut = 1; press(p, o); } }, want: (k) => full(k) && !k.locked },
  "door_four.ignore": { from: "room", known: true, step: () => {}, want: (k) => full(k) && !k.locked },
  "door_four.iron": { from: "iron", known: true, step: (s, p, o) => { if (s === 24) { const b = over().getBlock({ x: o.x - 17, y: Y, z: o.z + 18 }); b.setPermutation(b.permutation.withState("open_bit", true)); k0.iron = b; } }, after: () => k0.iron && k0.iron.setPermutation(k0.iron.permutation.withState("open_bit", false)), want: (k) => full(k) && !k.locked && !k.bodies },
  "inside_door.look": { from: "door", before: async (p, o) => { press(p, o); await wait(3); }, step: (s, p, o, r) => { if (s === 24) press(p, o); const e = body(r); if (e) turn(p, at(e)); else p.setRotation({ x: 0, y: 180 }); }, want: (k) => full(k) && k.bodies },
  "inside_door.ignore": { from: "door", before: async (p, o) => { press(p, o); await wait(3); }, step: (s, p, o, r) => { if (s === 24) press(p, o); if (!held(p)) p.setRotation({ x: 0, y: 180 }); }, want: (k) => two(k) && k.locked },
  "inside_door.open": { from: "door", before: async (p, o) => { press(p, o); await wait(3); }, step: (s, p) => { p.setRotation({ x: 0, y: 180 }); }, want: (k) => full(k) && !k.bodies },
  "turn_back.turn": { from: "open", step: (s, p, o, r, k) => { if (s === 24) p.setRotation({ x: 0, y: 180 }); const e = body(r); if (e && !k.t) k.t = s; if (k.t && s > k.t + 7) turn(p, at(e ?? p)); }, want: (k) => full(k) && k.bodies },
  "turn_back.ignore": { from: "open", step: () => {}, want: (k) => full(k) && !k.bodies },
  "dont_move.still": { from: "hall", step: () => {}, want: (k) => full(k) && k.bodies && !k.locked },
  "dont_move.move": { from: "hall", step: (s, p, o) => { if (s === 14) walk(p, { x: o.x + 14, z: o.z + 0.5 }); }, want: (k) => two(k) && k.locked },
  "dont_move.again": { from: "hall", known: true, step: (s, p, o) => { if (s === 14) walk(p, { x: o.x + 14, z: o.z + 0.5 }); }, want: (k, r) => (r.m.hard ? k.died : two(k)) },
  "beside.look": { from: "open", step: (s, p, o, r) => { const e = body(r); if (e && s > 15) turn(p, at(e, 1.1)); }, want: (k) => full(k) && k.bodies },
  "beside.walk": { from: "open", step: (s, p, o) => { if (s === 25) walk(p, { x: o.x, z: o.z + 14 }); }, want: (k) => full(k) && k.bodies },
  "chest_breath.near": { from: "chest", sudden: true, step: (s, p, o) => { if (s < 3) turn(p, { x: o.x - 9.5, y: Y + 0.9, z: o.z - 3.5 }); if (s === 4) walk(p, { x: o.x - 9.5, z: o.z - 1.6 }); if (s > 12 && s < 40) turn(p, { x: o.x - 9.5, y: Y + 0.9, z: o.z - 3.5 }); }, want: (k) => spared(k) && k.bodies },
  "chest_breath.open": { from: "chest", sudden: true, step: (s, p, o, r) => { const v = { x: o.x - 9.5, y: Y + 0.9, z: o.z - 3.5 }; if (s === 2) walk(p, { x: o.x - 9.5, z: o.z - 1.6 }); if (s > 12 && s < 18) turn(p, v); if (s === 15) r.used = r.now; if (s === 24) turn(p, { ...v, x: v.x + 1 }); }, want: (k, r) => spared(k) && k.bodies && r.m.rules.includes("chest") },
  "chest_breath.ignore": { from: "chest", step: () => {}, want: (k) => full(k) && !k.bodies },
  "in_stone.dig": { from: "face", sudden: true, before: async (p) => { p.setItem(new ItemStack("minecraft:netherite_pickaxe", 1), 0, true); p.addEffect("haste", 4000, { amplifier: 60, showParticles: false }); await wait(4); }, step: (s, p, o, r, k) => {
    // Digs north to south, two blocks high, and walks into the hole.
    const z = o.z + 2 + (k.n ?? 0);
    if (s < 4 || k.bodies || (k.n ?? 0) > 9) return;
    turn(p, { x: o.x - 20.5, y: 33.4, z: z + 0.5 });
    if (s % 6 === 0) p.breakBlock({ x: o.x - 21, y: 33, z });
    if (s % 6 === 3) p.breakBlock({ x: o.x - 21, y: 32, z });
    if (s % 6 === 5 && !passable({ x: o.x - 21, y: 32, z })) return;
    if (s % 6 === 5) { k.n = (k.n ?? 0) + 1; walk(p, { x: o.x - 20.5, z: z - 0.5 }); }
  }, want: (k) => full(k) && k.bodies },
  "in_stone.ignore": { from: "face", step: () => {}, want: (k) => full(k) && !k.bodies },
  "hand.stay": { from: "open", sudden: true, step: () => {}, want: (k) => spared(k) && k.locked && k.bodies },
  "hand.step": { from: "open", step: (s, p, o) => { if (s === 24) walk(p, { x: o.x + 0.5, z: o.z + 6 }); }, want: (k) => full(k) && !k.locked && k.bodies },
  "hand.fight": { from: "open", sudden: true, step: (s, p, o, r) => { if (held(p) && s % 4 === 0) { const e = body(r); if (e) { turn(p, at(e, 0.9)); p.attackEntity(e); r.hit = r.now + 2; } } }, want: (k) => full(k) && k.locked },
  "wall_face.look": { from: "room", step: (s, p, o, r) => { const e = body(r); if (e) turn(p, at(e)); else p.setRotation({ x: 0, y: 0 }); }, want: (k) => full(k) && k.bodies },
  "wall_face.ignore": { from: "room", step: (s, p) => p.setRotation({ x: 0, y: 0 }), want: (k) => full(k) && k.bodies },
  "reflection.look": { from: "closet", step: (s, p, o, r) => { const e = body(r); if (e) turn(p, at(e)); else p.setRotation({ x: 0, y: 0 }); }, want: (k) => full(k) && k.bodies },
  "reflection.ignore": { from: "closet", step: (s, p) => p.setRotation({ x: 0, y: 0 }), want: full },
  "perch.look": { from: "wood", step: (s, p, o, r) => { const e = body(r); if (e && s > 10) turn(p, at(e, 1)); }, want: (k) => full(k) && k.bodies },
  "corner.look": { from: "door", step: (s, p, o, r) => { const e = body(r); if (e && s > 6) turn(p, at(e)); }, want: (k) => full(k) && k.bodies },
  "corner.ignore": { from: "wood", step: () => {}, want: (k) => full(k) && k.bodies },
  "tree_leap.under": { from: "wood", step: (s, p, o, r) => { const e = body(r); if (e && s > 10 && e.location.y > Y + 2) { if (s % 4 === 0) walk(p, e.location); turn(p, { ...at(e), y: p.location.y - 1.5 }); } }, want: (k) => spared(k) && k.bodies },
  "tree_leap.look": { from: "wood", step: (s, p, o, r) => { const e = body(r); if (e && s > 10) turn(p, at(e, 1.3)); }, want: (k) => full(k) && k.bodies },
  "tunnel.sneak": { from: "tunnel", step: (s, p, o, r) => { p.setRotation({ x: 0, y: -90 }); if (s === 16) p.isSneaking = true; }, want: (k) => full(k) && k.bodies },
  "tunnel.run": { from: "tunnel", step: (s, p, o, r) => { p.setRotation({ x: 0, y: -90 }); if (s > 16 && s % 3 === 0 && r.actor) walk(p, { x: o.x + (s % 2 ? 20 : -20), z: o.z + 0.5 }); }, want: (k) => spared(k) && k.bodies },
  "in_step.look": { from: "open", run: true, step: (s, p, o, r) => { if (s % 20 === 1) walk(p, { x: o.x + (s % 40 < 20 ? 10 : -10), z: o.z + 0.5 }); const e = body(r); if (e && s > 25) turn(p, at(e)); }, want: (k) => full(k) && k.bodies },
  "in_step.ignore": { from: "open", run: true, step: (s, p, o) => { if (s % 30 === 1) walk(p, { x: o.x + (s % 60 < 30 ? 14 : -14), z: o.z + 0.5 }); }, want: (k) => full(k) && k.bodies },
  "head_in_hands.come": { from: "open", step: (s, p, o, r) => { const e = body(r); if (e && s > 10) { turn(p, at(e)); if (s % 5 === 0 && dist(e.location, p.location) > 5) walk(p, e.location); } }, want: (k) => full(k) && k.bodies },
  "head_in_hands.ignore": { from: "open", step: () => {}, want: (k) => full(k) && k.bodies },
  "backs.look": { from: "open", step: (s, p, o, r) => { if (s < 20) p.setRotation({ x: 0, y: ((s * 40) % 360) - 180 }); else { const e = body(r); if (e) turn(p, at(e)); } }, want: (k) => full(k) && k.bodies > 2 },
  "backs.ignore": { from: "open", step: () => {}, want: full },
  "closer.dark": { from: "tunnel", step: (s, p) => p.setRotation({ x: 0, y: -90 }), want: (k) => full(k) && k.bodies },
  "closer.torch": { from: "tunnel", step: (s, p, o) => { p.setRotation({ x: 0, y: -90 }); if (s === 24) set(o.x - 20, 32, o.z - 1, "torch"); }, after: (o) => set(o.x - 20, 32, o.z - 1, "air"), want: (k) => full(k) && k.bodies },
  "under_water.stay": { from: "pond", step: () => {}, want: (k) => k.hp >= 4 && !k.died && k.bodies },
  "under_water.leave": { from: "pond", step: (s, p, o) => { if (s === 14) p.teleport({ x: o.x + 10.5, y: Y, z: o.z + 19.5 }); }, want: (k) => full(k) && k.bodies },
};
const k0 = {};
const passable = (v) => !!cell(over(), v)?.pass;
export const items = (o) => over().getEntities({ type: "minecraft:item", location: { x: o.x - 16.5, y: Y + 1, z: o.z - 21 }, maxDistance: 6 }).length;
function mindset(p, r, o, h, opt, c) {
  const m = r.m, k = r.k, now = today();
  m.quiet = true;
  m.started = now - 12;
  m.soft = opt.includes("soft");
  m.touch = !opt.includes("clean");
  m.hard = opt.includes("hard") ? 1 : 0;
  m.rules = c.known ? ["knock", "bed", "ceiling"] : [];
  m.sins = {};
  m.home = bounds({ x: o.x - 20, y: Y, z: o.z - 20 }, { x: o.x - 12, y: Y, z: o.z - 13 });
  k.seen = c.known ? { [h.id]: now - 9 } : {};
  k.recent = [];
  k.tension = 0;
  k.state = h.moods[0];
  r.tapped = [r.now - 6, r.now - 4, r.now - 2];
  r.running = c.run ? 8 : 0;
  r.stopped = 40;
  r.moment = undefined;
}
export const free = (p) => [I.Camera, I.Movement, I.Jump, I.Sneak].every((x) => p.inputPermissions.isPermissionCategoryEnabled(x));
export async function one(p, o, name, opt, table = cases) {
  const c = table[name], h = find(name.split(".")[0]), r = state(p), d = over(), k = { hp: 20 };
  rest(r);
  for (const e of d.getEntities({ location: { x: o.x, y: Y, z: o.z }, maxDistance: 60 })) if (e.typeId !== "minecraft:player") e.remove();
  for (const e of d.getEntities({ location: { x: o.x, y: 34, z: o.z }, maxDistance: 60 })) if (e.typeId !== "minecraft:player") e.remove();
  if (opened(o)) press(p, o);
  p.stopMoving?.();
  p.isSneaking = false;
  const [x, y, z] = places[c.from];
  p.teleport({ x: o.x + x, y, z: o.z + z }, { rotation: { x: 0, y: 0 } });
  await wait(24);
  // On a busy machine the ground comes late: he is still falling, and the fall would be counted as damage of the scene.
  await until(() => p.isOnGround || p.isInWater, 60);
  p.getComponent("minecraft:health").resetToMaxValue();
  const before = snap(o);
  mindset(p, r, o, h, opt, c);
  if (c.before) await c.before(p, o, r);
  const rec = film.get(p.id);
  Object.assign(rec, { shots: [], fades: [], heard: [], clears: 0, shakes: 0 });
  let ok = possible(scene(p, r), h, false);
  // The only scene which is nothing but flashes of darkness.
  if (h.id === "closer" && opt.includes("soft")) return check(name + " is left out in the soft mode", !ok);
  if (c.never?.(opt)) return check(name + " is left out here", !ok);
  if (!check(name + " can happen here", ok, { cover: scene(p, r).open, deep: scene(p, r).deep, sleeping: p.isSleeping })) return;
  for (let i = 0; i < 9 && !(ok = start(p, r, h)); i++) {
    p.setRotation({ x: 0, y: ((i * 100) % 360) - 180 });
    await wait(6);
    mindset(p, r, o, h, opt, c);
  }
  if (!check(name + " finds a place", ok)) return;
  const ids = new Set(), stop = opt.includes("abort") ? 3 + Math.floor(Math.random() * 90) : 9999, began = r.now;
  let last, s = 0, high = 0;
  const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.id === p.id) k.died = 1; });
  for (; r.mode !== "idle" && s < (c.max ?? 700); s++) {
    if (s === stop) { rest(r); break; }
    if (held(p)) k.locked = 1;
    if (opened(o)) k.opened = 1;
    if (rec.fades.length > (k.fades ?? 0)) { k.fades = rec.fades.length; k.dim = s; }
    for (const e of [r.actor, ...r.extras]) if (e?.isValid && !ids.has(e.id)) {
      ids.add(e.id);
      const eye = { ...e.location, y: e.location.y + 1.2 };
      if (gaze(p, eye) > 0.72 && dist(eye, p.location) < 9 && d.getBlockFromRay(p.getHeadLocation(), { x: eye.x - p.getHeadLocation().x, y: eye.y - p.getHeadLocation().y, z: eye.z - p.getHeadLocation().z }, { maxDistance: dist(eye, p.getHeadLocation()), includePassableBlocks: false }) === undefined && !(s - k.dim < 6)) k.pop = "step " + s + ", " + dist(eye, p.location).toFixed(1) + " blocks";
    }
    k.bodies = ids.size;
    try { await c.step(s, p, o, r, k); } catch (e) { log("  step " + s + " " + e); }
    k.hp = Math.min(k.hp, p.getComponent("minecraft:health")?.currentValue ?? 0);
    last = r.actor?.isValid ? r.actor.location : last;
    if (last) high = Math.max(high, last.y);
    await wait(4);
  }
  await wait(2);
  world.afterEvents.entityDie.unsubscribe(die);
  const steps = r.now - began;
  p.stopMoving?.();
  await wait(12);
  if (k.died) { p.respawn(); await wait(12); }
  c.after?.(o);
  await wait(3);
  const loose = d.getEntities({ type: "echo:witness", location: { x: o.x, y: Y, z: o.z }, maxDistance: 60 }).length + d.getEntities({ type: "echo:witness", location: { x: o.x, y: 34, z: o.z }, maxDistance: 60 }).length;
  if (opened(o)) press(p, o);
  await wait(3);
  const odd = [], changes = diff(before, snap(o));
  if (r.mode !== "idle") odd.push("still " + r.mode);
  if (!free(p)) odd.push("the player is locked");
  if (rec.shots.length && !rec.clears) odd.push("camera is not returned");
  if (loose) odd.push(loose + " left behind");
  if (r.undo.length) odd.push("undo " + r.undo.length);
  if (changes.length) odd.push("blocks: " + changes.slice(0, 3).join("; "));
  for (const f of ["resistance", "night_vision"]) if (!k.died && p.getEffect(f)) odd.push(f + " stays");
  for (const q of rec.shots) if (q.in) odd.push("camera inside " + q.in);
  if (opt.includes("soft") && (rec.shakes || rec.fades.some((t) => t < 0.4))) odd.push("effects in the soft mode: shakes " + rec.shakes + " fades " + rec.fades);
  if (!opt.includes("hard") && k.died && !c.deadly) odd.push("killed on the calm setting");
  if (k.pop && !c.sudden) odd.push("appeared before the eyes at " + k.pop);
  if (stop > 7000 && !c.want(k, r, o)) odd.push("not what was expected " + JSON.stringify(k, (n, v) => (v instanceof Set ? [...v] : n === "road" || n === "to" ? undefined : v)));
  const info = { s: (steps / 5).toFixed(0), hp: k.hp, died: k.died, bodies: k.bodies, locked: k.locked, shots: rec.shots.length, fades: rec.fades.length, shakes: rec.shakes, rules: r.m.rules.join(), ...(k.pop ? { pop: k.pop } : {}), ...(k.far ? { far: +k.far.toFixed(1) } : {}), ...(k.items ? { items: k.items } : {}) };
  check(name + (opt.length ? " " + opt : "") + (s === stop ? " stopped at " + stop : ""), !odd.length, [...new Set(odd)].join(" | ") + " " + JSON.stringify(info));
  if (!odd.length) log("    " + JSON.stringify(info));
  if (changes.length) await build(o);
}
// The picture itself: every way of being caught, in the open, in a cupboard and in a corridor one block wide.
async function grips(p, o, opt) {
  const r = state(p), d = over();
  fill(o.x - 4, Y, o.z - 4, o.x - 2, Y + 3, o.z - 2, "stone");
  fill(o.x - 3, Y, o.z - 3, o.x - 3, Y + 1, o.z - 3, "air");
  fill(o.x - 4, Y, o.z + 6, o.x + 12, Y + 3, o.z + 8, "stone");
  fill(o.x - 3, Y, o.z + 7, o.x + 11, Y + 1, o.z + 7, "air");
  const spots = { open: [0.5, 0.5], cupboard: [-2.5, -2.5], corridor: [2.5, 7.5] };
  for (const kind of ["crush", "neck", "maul", "drag"])
    for (const [where, [x, z]] of Object.entries(spots)) {
      rest(r);
      p.teleport({ x: o.x + x, y: Y, z: o.z + z }, { rotation: { x: 0, y: -90 } });
      p.getComponent("minecraft:health").resetToMaxValue();
      await wait(8);
      Object.assign(r.m, { quiet: true, soft: opt.includes("soft"), hard: opt.includes("hard") ? 1 : 0, touch: true, started: today() - 12 });
      const rec = film.get(p.id), from = p.location;
      Object.assign(rec, { shots: [], fades: [], heard: [], clears: 0, shakes: 0 });
      const kill = opt.includes("hard");
      let died = 0, near = 9, lit = 0, alive;
      const die = world.afterEvents.entityDie.subscribe((ev) => { if (ev.deadEntity.id === p.id) died = 1; });
      const ok = start(p, r, { id: "test_" + kind, heat: 0, *run(c) {
        const { extra: _x, spawn } = globalThis.__run;
        const e = spawn(p, r, 11, { x: from.x + 1.4, y: Y, z: from.z }, "event", 30);
        alive = yield* seize(c, e, kind, { lethal: kill });
      } });
      const began = system.currentTick;
      const turned = [];
      let t = 0, moved = 0, lock = 0;
      for (; r.mode !== "idle" && t < 200; t++) {
        const e = r.actor;
        if (held(p)) lock++;
        if (e?.isValid && t === 6) {
          near = dist(e.location, p.location);
          // Everybody looks where the drawn pair looks: he at the player, or away from him with the ankle in the hand.
          const way = (Math.atan2(-(p.location.x - e.location.x), p.location.z - e.location.z) * 180) / Math.PI,
            off = (a, b) => Math.abs(((a - b + 900) % 360) - 180),
            his = off(e.getRotation().y, way), mine = off(p.getRotation().y, way + 180), pull = posing(e) === "pull", back = posing(e) === "neck";
          if (pull ? his < 140 : his > 40) turned.push("he looks " + his.toFixed(0) + " away");
          if (back ? mine < 140 : mine > 40) turned.push("the player looks " + mine.toFixed(0) + " away");
          // The light of the scene itself is not a wall.
          if (![0.1, 1.1].every((y) => { const v = { ...e.location, y: e.location.y + y }; return cell(d, v)?.pass || /light_block/.test(block(d, v)?.typeId); })) turned.push("he stands in a block");
        }
        moved = Math.max(moved, flat(from, p.location));
        if (block(d, { x: 0, y: 0, z: 0 })) lit++;
        await wait(2);
      }
      await wait(2);
      world.afterEvents.entityDie.unsubscribe(die);
      const hp = p.getComponent("minecraft:health")?.currentValue ?? 0;
      await wait(6);
      if (died) { p.respawn(); await wait(10); }
      const odd = [];
      if (!ok || !lock) odd.push("did not hold");
      if (!free(p)) odd.push("locked");
      if (rec.shots.length && !rec.clears) odd.push("camera");
      if (kill ? !died || alive === true : died || !alive) odd.push("outcome " + died + " " + alive);
      if (!kill && !(kind === "drag" && where !== "cupboard" ? hp >= 4 && hp < 20 : hp <= 5 && hp >= 4)) odd.push("health " + hp);
      // The crunch is heard at the tick of the blow, also when it is the last thing heard.
      const blow = { crush: 44, neck: 30, maul: 32 }[kind];
      if (where === "open" && blow && !rec.heard.some(([, at]) => Math.abs(at - began - blow) <= 2)) odd.push("no blow at " + blow + ": " + rec.heard.map(([n, at]) => at - began + " " + n).join(", "));
      if (kind === "drag" && where !== "cupboard" && moved < 3.5) odd.push("dragged only " + moved.toFixed(1));
      odd.push(...turned);
      if (near > 1.7) odd.push("too far " + near.toFixed(1));
      if (d.getEntities({ type: "echo:witness", location: from, maxDistance: 40 }).length) odd.push("left behind");
      for (const q of rec.shots) if (!cell(d, q.location)?.pass) odd.push("camera inside " + block(d, q.location)?.typeId);
      if (opt.includes("soft") && (rec.shakes || rec.fades.some((x) => x < 0.4) || (kind !== "drag" && rec.shots.length > 1))) odd.push("effects " + rec.shakes + " " + rec.fades + " " + rec.shots.length);
      check("seize " + kind + " " + where + (opt.length ? " " + opt : ""), !odd.length, odd.join(" | "));
      log("    " + JSON.stringify({ ticks: t * 2, hp, near: +near.toFixed(2), shots: rec.shots.length, moved: +moved.toFixed(1), died }));
    }
  // Another world in the middle of it.
  rest(r);
  p.teleport({ x: o.x + 0.5, y: Y, z: o.z + 0.5 });
  await wait(6);
  start(p, r, { id: "test_leave", heat: 0, *run(c) { yield* seize(c, globalThis.__run.spawn(p, r, 11, { x: o.x + 1.6, y: Y, z: o.z + 0.5 }, "event", 30), "crush", { lethal: true }); } });
  await wait(12);
  check("held before leaving", held(p) && !free(p));
  const life = p.getComponent("minecraft:health").currentValue;
  p.teleport({ x: 0.5, y: 100, z: 0.5 }, { dimension: world.getDimension("nether") });
  await wait(16);
  check("free in another dimension", free(p) && !held(p) && r.mode === "idle" && p.getComponent("minecraft:health").currentValue >= Math.min(4, life), [free(p), r.mode]);
  p.teleport({ x: o.x + 0.5, y: Y, z: o.z + 0.5 }, { dimension: over() });
  await wait(10);
  // The scene is thrown away by somebody who has forgotten to clean up.
  start(p, r, { id: "test_lost", heat: 0, *run(c) { yield* seize(c, globalThis.__run.spawn(p, r, 11, { x: o.x + 1.6, y: Y, z: o.z + 0.5 }, "event", 30), "crush", { lethal: true }); } });
  await wait(8);
  r.play = undefined;
  r.undo.length = 0;
  r.mode = "away";
  await wait(14);
  check("the watchdog lets go", free(p) && !held(p));
  rest(r);
  // A mistake inside a scene.
  const warn = console.warn;
  let told = "";
  console.warn = (s) => (/on purpose/.test(s) ? (told = s) : warn(s));
  start(p, r, { id: "test_error", heat: 0, *run(c) { const { hold } = globalThis.__cinema; hold(p, r, true); yield 2; void c; throw new Error("on purpose"); } });
  await wait(20);
  console.warn = warn;
  check("free after an error", told && free(p) && !held(p) && r.mode === "idle", told);
}
export default async function (arg) {
  try { await suite(arg); } catch (e) { check("the suite itself", false, e + " " + e.stack); }
}
async function suite(arg) {
  globalThis.ItemStack = ItemStack;
  globalThis.__run = await import("../run.js");
  globalThis.__cinema = await import("../cinema.js");
  const [names = "", ...opt] = (arg || "").split(":");
  for (const g of ["domobspawning", "doweathercycle", "dodaylightcycle", "mobgriefing", "dofiretick"]) cmd("gamerule " + g + " false");
  cmd("weather clear"); cmd("difficulty easy"); cmd("gamerule naturalregeneration false");
  world.setAbsoluteTime(24000 * 40 + 15500);
  let list = Object.keys(cases);
  if (/^\d+\/\d+$/.test(names)) { const [i, n] = names.split("/").map(Number); list = list.filter((_, j) => j % n === i); }
  else if (names && names !== "grips") list = list.filter((c) => names.split("+").some((n) => c === n || c.startsWith(n + ".")));
  if (names === "grips") list = [];
  // Only one player can sleep the night away, the others would not let him.
  const lots = [{ x: 0, z: 0 }, { x: 96, z: 0 }, { x: 0, z: 96 }].slice(0, names === "grips" ? 1 : Math.min(3, list.length));
  for (const o of lots) await build(o);
  if (names !== "grips") for (const h of scares) if (!Object.keys(cases).some((n) => n.startsWith(h.id + "."))) check(h.id + " has a test", false);
  const queue = list.slice();
  await Promise.all(lots.map(async (o, j) => {
    const p = player(o.x + 0.5, Y, o.z + 0.5, GameMode.Survival, "Tester" + j);
    await wait(16 + j * 3);
    p.setSpawnPoint({ dimension: over(), x: o.x, y: Y, z: o.z });
    state(p).m.quiet = true;
    watchCamera(p);
    if (names === "grips") return grips(p, o, opt);
    while (queue.length) { const n = queue.shift(); try { await one(p, o, n, opt); } catch (e) { check(n, false, String(e) + e.stack); rest(state(p)); } }
  }));
  const a = active();
  check("no plans left", !a.plans && !a.slides, a);
}
