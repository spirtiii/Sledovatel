import { check, cmd, log, note, over, player, until, wait } from "./lib.js";
import { board, forms, G, key, zones } from "../tour.js";
import { rest, sessions } from "../run.js";
import { id } from "../motion.js";

const quiet = ["◀ Анимация", "Анимация ▶", "Ещё раз", "Другой облик", "Все подряд", "Он строит копию", "Страница", "Правило", "Сначала", "Написать ему", "Он за спиной", "Дыхание", "Шёпот", "Крик в лицо", "Паралич", "Камешки сверху", "Падение", "Вышиб дверь", "Голова", "Погоня", "Далёкий крик", "Колыбельная"];
// The show map: python3 tests/engine.py --beta --world download/Echo-Map.mcworld tour:0/3 tour:1/3 tour:2/3
export default async function (arg = "0/1") {
  const p = player(0.5, G, 7.5), d = over();
  for (const [x, z] of [[0, 0], [50, 0], [-40, 0]]) cmd(`tickingarea add circle ${x} ${G} ${z} 4`);
  // Friends come to the map too: tour:company
  const near = [[0, -38], [-40, -6], [60, 20], [60, -30], [-40, 20], [30, 15]];
  await until(() => near.every(([x, z]) => { try { return !!d.getBlock({ x, y: G, z }); } catch { return false; } }), 900, 10);
  await until(() => d.getEntities({ type: id }).length > forms.length, 200, 10);
  const r = sessions.get(p.id);
  check("the map is awake", r.m.quiet && r.m.hard === 0, { quiet: r.m.quiet });
  check("everybody is on show", d.getEntities({ type: id }).length >= forms.length, { n: d.getEntities({ type: id }).length });
  if (arg === "dump") return dump(d);
  const [i, n] = arg.split("/").map(Number), list = board().filter((_, j) => j % n === i);
  const names = new Map(board().map((s) => [key(s.at), s.title]));
  const hall = zones.find((z) => z.id === "company");
  // Does he really get to the player on the tower, in the cell and through the lava?
  if (arg.startsWith("blood.")) {
    const z = zones.find((q) => q.id === "blood"), title = { tower: "Лезет на вышку", cell: "Ползёт в дыру", lava: "Упал в лаву", thirst: "Он пьёт", prey: "Он голоден" }[arg.slice(6)], run = z.rows.find((q) => q[0] === title)[1], poses = new Set(), gaits = new Set();
    p.teleport(z.at); await wait(100);
    for (let i = 0; i < 4 && !r.play; i++) { run(p, r); await wait(30); }
    if (!check("«" + title + "» starts", !!r.play)) return;
    let near = 99, hit = false, wet = false;
    await until(() => {
      const e = r.actor?.isValid ? r.actor : d.getEntities({ type: id, location: p.location, maxDistance: 60 }).find((q) => q.getProperty("echo:pose") === "lap");
      if (e) { near = Math.min(near, Math.hypot(e.location.x - p.location.x, e.location.y - p.location.y, e.location.z - p.location.z)); poses.add(e.getProperty("echo:pose")); gaits.add(e.getProperty("echo:gait")); wet ||= e.isInLava ?? false; }
      hit ||= (p.getComponent("minecraft:health")?.currentValue ?? 20) < 20;
      return r.mode === "idle";
    }, 900, 4);
    note(title + " near " + near.toFixed(1) + " hit " + hit + " poses " + [...poses] + " gaits " + [...gaits]);
    if (["tower", "cell", "lava"].includes(arg.slice(6))) check("he gets to the player", near < 2.6, near);
    return;
  }
  if (arg === "company") {
    const l = [p, player(2.5, G, 9.5, undefined, "Boris"), player(-1.5, G, 9.5, undefined, "Vera")];
    await wait(30);
    for (const [title, run] of hall.rows) {
      for (const q of l) { const g = sessions.get(q.id); rest(g); g.hushed = 0; q.stopMoving?.(); }
      await wait(10);
      let ok = false;
      for (let i = 0; i < 6 && !ok; i++) { run(p, r); await wait(24); ok = r.mode !== "idle" || !!r.play; }
      check("«" + title + "» starts for three", ok && r.guests.size > 0, { mode: r.mode, guests: r.guests.size });
      await wait(120);
      rest(r);
      check("   and lets everybody go", l.every((q) => !sessions.get(q.id).with));
    }
    return;
  }
  for (const s of list) {
    rest(r); r.busy = false;
    p.teleport({ x: s.at.x + 0.5, y: s.at.y - 1, z: s.at.z + 1.6 }, { rotation: { x: 0, y: 180 } });
    await until(() => !!d.getBlock(s.at), 100);
    await wait(6);
    const b = d.getBlock(s.at), sign = d.getBlock({ ...s.at, y: s.at.y + 1 });
    if (!check("button «" + s.title + "»", /button/.test(b?.typeId ?? "") && /sign/.test(sign?.typeId ?? ""), { b: b?.typeId, sign: sign?.typeId })) continue;
    const from = { ...p.location };
    p.interactWithBlock(s.at);
    await wait(28);
    const zone = zones.find((z) => z.title === s.title);
    if (zone || s.home) { const z = zone ?? zones[0]; check("  arrives", Math.hypot(p.location.x - z.at.x, p.location.z - z.at.z) < 1.5 && Math.abs(p.location.y - z.at.y) < 1, { at: p.location, from }); }
    else if (r.play || r.mode !== "idle") { note(s.title + " → " + (r.play?.id ?? r.mode)); await until(() => r.mode === "idle", 60); }
    else if (hall.rows.some((x) => x[0] === s.title)) check("«" + s.title + "» asks for friends", r.mode === "idle");
    else if (!quiet.includes(s.title)) check("«" + s.title + "» starts something", false);
    if (!p.isValid) break;
  }
  rest(r);
  void names; void log;
}
async function dump(d) {
  const rows = [];
  for (let y = 36; y <= 80; y++) {
    if (y === 46) y = G - 1;
    for (let x = -62; x <= 72; x++) for (let z = -44; z <= 64; z++) {
      let b; try { b = d.getBlock({ x, y, z }); } catch {}
      if (!b || b.isAir) continue;
      const n = b.typeId.slice(10), s = /bed$|door|stairs|slab|furnace|chest|button|ladder|gate/.test(n) ? b.permutation.getAllStates() : {};
      rows.push(x + "," + y + "," + z + "," + n + Object.entries(s).map(([k, v]) => "|" + k + "=" + JSON.stringify(v)).join(""));
    }
    await wait(1);
    if (rows.length > 60 || y > 78) while (rows.length) console.warn("DUMP " + rows.splice(0, 70).join(";"));
  }
}
