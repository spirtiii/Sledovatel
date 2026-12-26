import { arena, clean, cmd, fill, note, over, player, until, wait, Y } from "./lib.js";
import { find, start } from "../director.js";
import { rest, spawn, state, today } from "../run.js";
import { go, posing } from "../motion.js";
import { bathe } from "../lava.js";
import { pursue } from "../pursuit.js";
import { seize } from "../cinema.js";
import { scene } from "../stagecraft.js";
import { cut, record, tap } from "./film.js";
import { GameMode, world } from "@minecraft/server";

// Films of the scenes which are not on the map yet: tests/engine.py --keep folder reel:prey, then film.py log.
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const smooth = (k) => k * k * (3 - 2 * k);
const w = (x, z, y = Y) => ({ x: x + 0.5, y, z: z + 0.5 });
const stage = {
  climb: { title: "Лестница, лианы, голая стена", form: 0, eye: w(-4, 0), from: w(-8, 1), to: [w(-7, 9, Y + 6), w(-7, 3), w(0, 9, Y + 6), w(0, 3), w(7, 9, Y + 6)], build(put) { for (const x of [-8, -1, 6]) put(x, Y, 6, x + 2, Y + 5, 10, "stone"); put(-7, Y, 5, -7, Y + 5, 5, 'ladder ["facing_direction"=2]'); put(0, Y, 5, 0, Y + 5, 5, 'vine ["vine_direction_bits"=1]'); } },
  hole: { title: "Дыра в один блок", form: 1, eye: w(3, 10), from: w(0, -2), to: [w(0, 9)], build(put) { put(-6, Y, 3, 6, Y + 3, 5, "stone"); put(0, Y, 3, 0, Y, 5, "air"); } },
  swim: { title: "Плывёт", form: 0, eye: w(4, 1), from: w(0, 17), to: [w(0, 1)], build(put) { put(-26, Y - 2, 4, 26, Y - 1, 14, "water"); } },
  lava: { title: "Лава его не берёт", form: 0, eye: w(1, -1), from: w(0, 9), to: [], build(put) { put(-3, Y - 3, 3, 3, Y - 1, 8, "stone"); put(-2, Y - 2, 4, 2, Y - 1, 7, "lava"); } },
};
export default async function (arg = "prey") {
  tap(); globalThis.WILD = true;
  await arena(40); world.setAbsoluteTime(24000 * 50 + 13200);
  const p = player(0.5, Y, 0.5, GameMode.Survival, "Дима"), r = state(p), out = [];
  const put = (x, y, z, i, j, k, t) => { fill(x, y, z, i, j, k, t); for (let a = Math.min(x, i); a <= Math.max(x, i); a++) for (let b = Math.min(y, j); b <= Math.max(y, j); b++) for (let c = Math.min(z, k); c <= Math.max(z, k); c++) out.push([a, b, c, t.replace(/ \["(.*)"=(.*)\]/, "|$1=$2")].join(",")); };
  for (let x = -30; x <= 30; x++) for (let z = -30; z <= 30; z++) out.push([x, Y - 1, z, "grass_block"].join(","));
  for (let i = 0; i < (stage[arg] ? 0 : 17); i++) { const t = i * 2.4, a = 9 + (i % 6) * 3, x = Math.round(Math.cos(t) * a), z = Math.round(Math.sin(t) * a); if (arg === "thirst" && x > -9 && x < 9 && z > 3 && z < 18) continue; put(x, Y, z, x, Y + 4, z, "oak_log"); put(x - 1, Y + 4, z - 1, x + 1, Y + 5, z + 1, "oak_leaves"); }
  if (arg === "thirst") { fill(-6, Y - 1, 7, 6, Y - 1, 16, "water"); for (let i = out.length - 1; i >= 0; i--) { const [x, y, z] = out[i].split(",").map(Number); if (y === Y - 1 && x >= -6 && x <= 6 && z >= 7 && z <= 16) out[i] = [x, y, z, "water"].join(","); } }
  if (!stage[arg]) for (let i = 0; i < out.length; i += 300) console.warn("DUMP " + out.slice(i, i + 300).join(";"));
  await wait(10); r.m.quiet = true; r.m.started = today() - 9; r.m.fled = true; r.m.touch = true;
  const see = async (v, ticks) => { const h = p.getHeadLocation(), g = p.getViewDirection(), n = Math.hypot(v.x - h.x, v.y - h.y, v.z - h.z), t = { x: (v.x - h.x) / n, y: (v.y - h.y) / n, z: (v.z - h.z) / n }; for (let i = 1; i <= ticks; i++) { const k = smooth(i / ticks); p.lookAtLocation({ x: h.x + (g.x + (t.x - g.x) * k) * 9, y: h.y + (g.y + (t.y - g.y) * k) * 9, z: h.z + (g.z + (t.z - g.z) * k) * 9 }); await wait(1); } };
  if (arg === "rip" || arg === "behead") {
    // Seen by a friend who stands aside.
    const q = player(5.2, Y, -1.4, GameMode.Survival, "Саша"); state(q).m.quiet = true; await wait(10);
    p.teleport({ x: 0.5, y: Y, z: 0.5 }, { rotation: { x: 0, y: 0 } });
    q.teleport({ x: 4.4, y: Y, z: -0.6 }); await wait(4); q.lookAtLocation({ x: 0.5, y: Y + 1.1, z: 1.2 }); await wait(230);
    const e = spawn(p, r, arg === "rip" ? 11 : 2, { x: 0.5, y: Y, z: 5.5 }, "event", 60);
    record(q, arg === "rip" ? "Разорвал • видит друг" : "Оторвал голову • видит друг");
    r.play = { id: "test", g: seize(scene(p, r), e, arg, { lethal: true }), wake: 0, end: r.now + 500 };
    for (let n = 0; n < 230; n++) { if (n === 145) p.respawn(); if (r.mode === "idle" && n > 160) break; await wait(1); }
    cut(); return;
  }
  if (stage[arg]) {
    const o = stage[arg]; o.build(put); for (let i = 0; i < out.length; i += 300) console.warn("DUMP " + out.slice(i, i + 300).join(";")); await wait(8);
    p.teleport(o.eye, { rotation: { x: 0, y: 0 } }); await wait(6);
    const e = spawn(p, r, o.form, o.from, "event", 200), c = scene(p, r);
    r.play = { id: "test", wake: 0, end: r.now + 600, g: arg === "lava" ? (function* () { yield 6; yield* bathe(c, e, p, { x: 0, y: Y - 1, z: 6 }); yield* pursue(c, e); })() : (function* () { yield 4; for (const to of o.to) for (let i = 0; i < 200 && go(e, to, 0.6, { climb: 20, squeeze: true }) === "go"; i++) yield 1; yield 8; })() };
    await see({ x: e.location.x, y: e.location.y + 1.2, z: e.location.z }, 6);
    record(p, o.title); let hurt = 0;
    for (let n = 0; n < 130 && r.mode !== "idle" && e.isValid; n++) { const v = e.location; if (arg === "climb") { const x = p.location.x, to = v.x + 3; p.teleport({ x: x + Math.max(-0.5, Math.min(0.5, to - x)), y: Y, z: 0.5 }); } await see({ x: v.x, y: v.y + 0.9, z: v.z }, 5); if (p.getComponent("minecraft:health").currentValue < 20 && ++hurt > 5) break; }
    cut(); return;
  }
  if (arg === "prey") for (let i = 0; i < 4; i++) over().spawnEntity("minecraft:pig", { x: -2 + i * 1.5, y: Y, z: 7 + (i % 2) * 2 });
  await wait(20); r.m.water = 90; r.m.food = arg === "thirst" ? 5 : 90;
  let ok = false;
  for (let i = 0; i < 14 && !ok; i++) { rest(r); ok = start(p, r, find(arg)); await wait(3); }
  note("reel " + arg + " " + ok); if (!ok) return;
  record(p, { prey: "Он голоден", thirst: "Он пьёт", remains: "Кости у тропы" }[arg]);
  let late = 0;
  for (let n = 0; n < 230 && r.mode !== "idle"; n++) {
    const e = r.actor, b = arg === "remains" && !e?.isValid ? over().getEntities({ type: "echo:gore" }).sort((x, y) => flat(y.location, p.location) - flat(x.location, p.location))[0] : e;
    if (b?.isValid) {
      const v = b.location, k = b.typeId === "echo:witness" ? posing(b) : "";
      await see({ x: v.x, y: v.y + (b === e ? 0.9 : 0.1), z: v.z }, 5);
      const far = flat(p.location, v), want = arg === "remains" ? (e?.isValid ? 99 : 1.5) : /^gorge/.test(k) ? 6.6 : k === "pull" ? 7.5 : arg === "thirst" ? (++late > 45 ? 6.5 : 10) : 8.5;
      if (far > want) { const a = p.location; for (let i = 0; i < 5; i++) { const s = 0.13 * (i + 1) / far; p.teleport({ x: a.x + (v.x - a.x) * s, y: Y, z: a.z + (v.z - a.z) * s }); await wait(1); } }
    } else await wait(5);
  }
  cut(); rest(r); clean(); void [until, cmd];
}
