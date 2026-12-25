import { check, cmd, note, over, player, until, wait } from "./lib.js";
import { board, forms, G, zones } from "../tour.js";
import { rest, sessions } from "../run.js";
import { id } from "../motion.js";
import { cut, record, tap } from "./film.js";

// Plays the show map like a person and films it: tests/engine.py --beta --world … --keep folder play:house
const smooth = (k) => k * k * (3 - 2 * k);
export default async function (arg = "") {
  tap();
  const p = player(0.5, G, 7.5), d = over();
  for (const [x, z] of [[0, 0], [50, 0], [-40, 0]]) cmd(`tickingarea add circle ${x} ${G} ${z} 4`);
  await until(() => [[0, -38], [-40, -6], [60, 20], [60, -30], [-40, 20], [30, 15]].every(([x, z]) => { try { return !!d.getBlock({ x, y: G, z }); } catch { return false; } }), 900, 10);
  await until(() => d.getEntities({ type: id }).length > forms.length, 200, 10);
  await wait(30);
  const r = sessions.get(p.id);
  const turn = async (yaw, pitch, ticks) => {
    const a = p.getRotation(), dy = ((((yaw - a.y + 180) % 360) + 360) % 360) - 180;
    for (let i = 1; i <= ticks; i++) { const k = smooth(i / ticks); p.setRotation({ x: a.x + (pitch - a.x) * k, y: a.y + dy * k }); await wait(1); }
  };
  const at = (v, ticks = 8) => { const h = p.getHeadLocation(), x = v.x - h.x, y = v.y - h.y, z = v.z - h.z; return turn((-Math.atan2(x, z) * 180) / Math.PI, (-Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, ticks); };
  const step = async (x, z, ticks) => { const a = { ...p.location }; for (let i = 1; i <= ticks; i++) { const k = i / ticks; p.teleport({ x: a.x + (x - a.x) * k, y: a.y, z: a.z + (z - a.z) * k }, { rotation: p.getRotation() }); await wait(1); } };
  const press = async (title, zone) => {
    const z = zones.find((q) => q.id === zone), all = board(), s = all.filter((q) => q.title === title).find((q) => !z || (z.panel && Math.abs(q.at.z - z.panel.z) < 2 && Math.abs(q.at.x - z.panel.x) < 24) || zone === "hub");
    if (!s) return check("button " + title, false);
    await at({ x: s.at.x + 0.5, y: s.at.y + 0.4, z: s.at.z }, 10);
    await wait(6);
    const v = { x: s.at.x + 0.5, y: s.at.y - 1, z: s.at.z + 2.4 };
    await step(v.x, v.z, Math.max(4, Math.round(Math.hypot(v.x - p.location.x, v.z - p.location.z) * 5)));
    await at({ x: s.at.x + 0.5, y: s.at.y + 0.4, z: s.at.z }, 5);
    p.interactWithBlock(s.at);
    await wait(16);
  };
  await scenario(arg, { p, r, d, turn, at, step, press, wait, until, note });
  cut();
  rest(r);
}
async function scenario(name, c) {
  const { p, r, turn, at, press, step, wait, until } = c;
  const idle = (n) => until(() => r.mode === "idle", n);
  const actor = () => (r.actor?.isValid ? r.actor : undefined);
  record(p, name);
  if (name === "hub") {
    await wait(20); await turn(130, 0, 30); await turn(230, 0, 50); await turn(180, 0, 25);
    await press("Кто он", "hub"); await wait(20);
    await turn(200, 0, 10); await step(-38, 2.5, 60); await turn(160, 0, 12); await step(-15, 2.5, 110);
  } else if (name === "stage") {
    p.teleport(zones.find((z) => z.id === "stage").at, { rotation: { x: -5, y: 180 } });
    await wait(20); await press("Другой облик", "stage"); await wait(20);
    await press("Все подряд", "stage"); await at({ x: 0.5, y: G + 3.4, z: -37 }, 10); await wait(1000);
  } else {
    const [zone, title] = name.split(".");
    p.teleport(zones.find((z) => z.id === zone).at, { rotation: { x: 0, y: 180 } });
    await wait(20);
    await press(title, zone);
    await wait(30);
    for (let i = 0; i < 400 && r.mode !== "idle"; i += 6) { const e = actor(); if (e) await at(e.getHeadLocation?.() ?? e.location, 6); else await wait(6); }
    await idle(100); await wait(40);
  }
}
