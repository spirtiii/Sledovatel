import { check, cmd, note, over, player, until, wait } from "./lib.js";
import { board, forms, G, zones } from "../tour.js";
import { rest, sessions } from "../run.js";
import { openDoor } from "../motion.js";
import { poses } from "../poses.js";
import { id } from "../motion.js";
import { cut, eye, record, tap } from "./film.js";
import { together } from "./play3.js";

// Plays the show map like a person and films it: tests/engine.py --beta --world … --keep folder play:house
const smooth = (k) => k * k * (3 - 2 * k);
export default async function (arg = "") {
  tap();
  const p = player(0.5, G, 7.5, undefined, "Дима"), d = over();
  for (const [x, z] of [[0, 0], [50, 0], [-40, 0]]) cmd(`tickingarea add circle ${x} ${G} ${z} 4`);
  await until(() => [[0, -38], [-40, -6], [60, 20], [60, -30], [-40, 20], [30, 15]].every(([x, z]) => { try { return !!d.getBlock({ x, y: G, z }); } catch { return false; } }), 900, 10);
  await until(() => d.getEntities({ type: id }).length > forms.length, 200, 10);
  await wait(30);
  const r = sessions.get(p.id);
  // Only lookAtLocation keeps the head of an imitated player raised or lowered, setRotation lets it slide back.
  const gaze = () => { const v = p.getViewDirection(); return { x: (-Math.asin(v.y) * 180) / Math.PI, y: (-Math.atan2(v.x, v.z) * 180) / Math.PI }; };
  const watch = (pitch, yaw) => { const h = p.getHeadLocation(), a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180; p.lookAtLocation({ x: h.x - Math.sin(a) * Math.cos(b) * 9, y: h.y - Math.sin(b) * 9, z: h.z + Math.cos(a) * Math.cos(b) * 9 }); };
  const turn = async (yaw, pitch, ticks) => {
    const a = gaze(), dy = ((((yaw - a.y + 180) % 360) + 360) % 360) - 180;
    for (let i = 1; i <= ticks; i++) { const k = smooth(i / ticks); watch(a.x + (pitch - a.x) * k, a.y + dy * k); await wait(1); }
  };
  const at = (v, ticks = 8) => { const h = eye() ?? p.getHeadLocation(), x = v.x - h.x, y = v.y - h.y, z = v.z - h.z; return turn((-Math.atan2(x, z) * 180) / Math.PI, (-Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI, ticks); };
  const step = async (x, z, ticks) => { const a = { ...p.location }, g = gaze(); for (let i = 1; i <= ticks; i++) { const k = i / ticks; p.teleport({ x: a.x + (x - a.x) * k, y: a.y, z: a.z + (z - a.z) * k }, { rotation: g }); watch(g.x, g.y); await wait(1); } };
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
  if (arg.startsWith("company.")) await together(arg.slice(8), { p, r, d, turn, at, step, press });
  else await scenario(arg, { p, r, d, turn, at, step, press, wait, until, note });
  cut();
  rest(r);
}
async function scenario(name, c) {
  const { p, r, turn, at, press, step, wait, until } = c;
  const idle = (n) => until(() => r.mode === "idle", n);
  // Where his face is: bent over the bed or sitting on the chest it is far from his feet.
  const face = (e) => { const a = e.location, c = eye(), s = poses[e.getProperty("echo:pose")], k = s === "lean" ? 0.9 : s === "mount" ? 0.62 : 0; if (!c || !k) return e.getHeadLocation?.() ?? a; const n = Math.max(0.1, Math.hypot(c.x - a.x, c.z - a.z)); return { x: a.x + ((c.x - a.x) / n) * k, y: a.y + (s === "lean" ? 1.33 : 0.78), z: a.z + ((c.z - a.z) / n) * k }; };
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
    if (/удара/.test(title)) {
      // Counts the knocks, walks up to the door and opens it.
      const door = { x: 31, y: G, z: 22 };
      await wait(20); await at({ x: 31.5, y: G + 1.4, z: 22.5 }, 12);
      await wait(title === "Три удара" ? 62 : 84); await step(31.5, 19.6, 22); await wait(10);
      openDoor(p.dimension, door, true); await wait(16);
      if (title === "Три удара") { await at({ x: 31.5, y: G, z: 23.6 }, 12); await wait(24); await step(31.5, 22.4, 24); await wait(40); }
    } else await wait(30);
    const one = () => actor() ?? r.extras.find((e) => e.isValid && e.typeId === id);
    if (title === "Все спиной") for (let i = 0; i < 14 && r.mode !== "idle"; i++) { await turn(180 + i * 60, 0, 22); await wait(4); }
    if (title === "Повернись обратно") { await wait(40); await turn(0, 0, 9); await wait(34); await turn(180, 0, 12); }
    if (["С дерева", "Голова в руках"].includes(title)) {
      // Looks for him and comes close, as a curious person would.
      await turn(120, 0, 24); await turn(240, -6, 36);
      const e = one();
      if (e) { await at(e.location, 16); const a = p.location, b = e.location, n = Math.hypot(b.x - a.x, b.z - a.z), k = Math.max(0, 1 - (title === "С дерева" ? 1.5 : 6.5) / n); await step(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, Math.round(n * k * 4.5)); }
    }
    for (let i = 0; i < 900 && r.mode !== "idle"; i += 6) { const e = actor(); if (e) await at(face(e), 6); else await wait(6); }
    await idle(100); await wait(40);
  }
}
