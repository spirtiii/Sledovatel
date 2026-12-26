import { Player } from "@minecraft/server";
import { check, note, player, until, wait } from "./lib.js";
import { G, zones } from "../tour.js";
import { quit } from "../company.js";
import { held } from "../cinema.js";
import { route } from "../navigation.js";
import { rest, sessions } from "../run.js";
import { id } from "../motion.js";
import { cut, record } from "./film.js";

// Three friends play the hall "С друзьями", one of them films: play:company.Перекличка
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export async function together(title, c) {
  const { p, r, d, press, at } = c, hall = zones.find((z) => z.id === "company");
  const l = [p, player(9.5, G, 49.5, undefined, "Саша"), player(13.5, G, 49.5, undefined, "Лена")], [, sasha, lena] = l;
  await wait(20);
  p.teleport(hall.at, { rotation: { x: 0, y: 180 } });
  sasha.teleport({ x: 8.5, y: G, z: 48.5 }, { rotation: { x: 0, y: 180 } }); lena.teleport({ x: 14.5, y: G, z: 48.5 }, { rotation: { x: 0, y: 180 } });
  await wait(20);
  const body = () => (r.actor?.isValid ? r.actor : r.extras.find((e) => e.isValid && e.typeId === id));
  const look = (q, v, h = 1.5) => q.lookAtLocation({ x: v.x, y: v.y + h, z: v.z });
  // Along a real road, at the speed of a person: blocks per tick.
  const trek = async (q, to, pace = 0.2, stop = () => false, eyes) => {
    const way = route(d, q.location, to, 1500);
    for (const v of way.length ? way : [to]) {
      for (;;) {
        const a = q.location, n = flat(a, v);
        if (stop()) return;
        if (n < pace) break;
        const k = pace / n, next = { x: a.x + (v.x - a.x) * k, y: Math.abs(v.y - a.y) > 0.3 && n < 0.9 ? v.y : a.y, z: a.z + (v.z - a.z) * k };
        q.teleport(next, { rotation: q.getRotation() });
        look(q, eyes?.() ?? { x: v.x + (v.x - a.x) * 3, y: a.y, z: v.z + (v.z - a.z) * 3 });
        await wait(1);
      }
    }
  };
  let his;
  if (title === "Один из вас мой") {
    const old = Player.prototype.sendMessage;
    Player.prototype.sendMessage = function (s) { if (/Сегодня ты мой/.test(String(s))) his = this.id; return old.call(this, s); };
  }
  record(p, title);
  await press(title, "company");
  let ok = false;
  for (let i = 0; i < 7 && !ok; i++) {
    await wait(i ? 24 : 4);
    ok = r.mode !== "idle";
    if (ok && title === "Один из вас мой") {
      // The one who films has to be the honest one.
      await until(() => his, 60);
      if (his === p.id) { rest(r); his = undefined; ok = false; await wait(30); }
    }
    if (!ok) { record(p, title); hall.rows.find(([t]) => t === title)[1](p, r); }
  }
  if (!check(title + " starts", ok, r.mode)) return;
  const k = {}, on = () => r.mode !== "idle", all = (f) => l.forEach((q) => q !== p && !held(q) && f(q));
  // The eyes of the one who films move smoothly.
  const eyes = async (v, t = 6) => { if (held(p)) await wait(t); else await at(v, t); };
  const head = (e) => e.getHeadLocation?.() ?? { ...e.location, y: e.location.y + 1.6 };
  if (title === "Перекличка") {
    look(sasha, p.location); look(lena, p.location);
    for (let i = 0; i < 7; i++) { await eyes(head(i % 2 ? sasha : lena), 8); await wait(7); if (body()) break; }
    await until(() => !!body(), 200); await wait(26);
    for (let i = 0; i < 40 && on(); i++) { const e = body(); if (e) { await eyes(head(e), i ? 6 : 16); if (i > 1 && e.isValid) all((q) => look(q, e.location)); } else await wait(6); }
  } else if (title === "Чужой голос") {
    const e = await until(() => !!body(), 100) && body();
    await wait(20);
    if (e) { await eyes(head(e), 22); await wait(30); await trek(p, e.location, 0.16, () => !on() || !body() || flat(p.location, e.location) < 2.6, () => ({ ...e.location, y: e.location.y })); }
    for (let i = 0; i < 40 && on(); i++) { const q = body(); if (q) await eyes(head(q)); else await wait(6); }
  } else if (title === "Не сводите глаз") {
    // All of them look, and after half a minute the friends get tired.
    for (let n = 0; n < 1500 && on(); n += 5) {
      const e = body(), v = l.find(held);
      // The one who films steps back, so that he is not the nearest.
      if (e && !k.back) { k.back = 1; await eyes(head(e), 14); const a = p.location, m = Math.max(1, flat(a, e.location)); await trek(p, { x: a.x + ((a.x - e.location.x) / m) * 4, y: a.y, z: a.z + ((a.z - e.location.z) / m) * 4 }, 0.16, () => !on() || !e.isValid, () => e.location); continue; }
      if (!e) { await wait(5); continue; }
      if (v && v !== p) {
        // He has Sasha or Lena: run up and hit him.
        if (flat(p.location, e.location) > 2.8) await trek(p, e.location, 0.3, () => !on() || !e.isValid || flat(p.location, e.location) < 2.7, () => ({ ...e.location, y: e.location.y }));
        if (e.isValid) { await eyes(head(e), 3); p.attackEntity(e); }
        continue;
      }
      if (n < 460) all((q) => look(q, e.location));
      else all((q) => look(q, { x: 2 * q.location.x - e.location.x, y: q.location.y, z: 2 * q.location.z - e.location.z }));
      if (n > 460 && Math.floor(n / 45) % 2) await eyes({ x: 2 * p.location.x - e.location.x, y: p.location.y + 1.6, z: 2 * p.location.z - e.location.z }, 8);
      else await eyes(head(e), 5);
    }
  } else if (title === "Метка") {
    for (let n = 0; n < 700 && on(); n += 4) {
      const e = body();
      if (e) {
        // They run in a circle away from him and touch each other from time to time.
        const turnTo = Math.floor(n / 110) % 3, x = l[turnTo], y = l[(turnTo + 1) % 3];
        if (n % 110 > 70 && y !== p && !held(y)) await trek(y, x.location, 0.3, () => flat(x.location, y.location) < 1.3);
        else if (n % 110 > 70 && !held(p)) await trek(p, x.location, 0.28, () => flat(x.location, p.location) < 1.3, () => head(x));
      }
      const friend = l[1 + (Math.floor(n / 60) % 2)];
      await eyes(e && Math.floor(n / 60) % 3 === 2 ? head(e) : head(friend), 8);
    }
  } else if (title === "Один из вас мой") {
    const x = l.find((q) => q.id === his), y = l.find((q) => q !== p && q !== x);
    note("his " + x.name);
    for (let i = 0; i < 6; i++) await eyes(head(i % 2 ? x : y), 12);
    // The third one goes home, and the two of them stay together.
    trek(y, { x: 9.5, y: G, z: 49.5 }, 0.26);
    await wait(30); await eyes(head(x), 10);
    for (let n = 0; n < 60 && on() && !body(); n++) { look(x, p.location); await eyes(n % 6 > 3 ? head(y) : head(x), 8); }
    for (let i = 0; i < 40 && on(); i++) { const e = body(); if (e) { x.lookAtEntity(e); await eyes(head(e), 5); } else await wait(5); }
  } else if (title === "Его забрали") {
    await until(() => l.some(held), 160);
    const x = l.find(held);
    note("taken " + x?.name);
    if (x && x !== p) {
      await wait(50);
      const guard = () => body(), dist = () => flat(p.location, x.location);
      await trek(p, x.location, 0.2, () => !on() || dist() < 11);
      for (let i = 0; i < 9 && guard(); i++) await eyes(head(guard()), 7);
      x.isSneaking = true; await wait(6); x.isSneaking = false;
      // He bends over the prisoner: now, and from behind.
      await wait(24);
      const e = guard(), a = x.location, n = e ? Math.max(0.5, flat(a, e.location)) : 1, to = e ? { x: a.x + ((a.x - e.location.x) / n) * 1.5, y: a.y, z: a.z + ((a.z - e.location.z) / n) * 1.5 } : a;
      p.isSneaking = true;
      await trek(p, to, 0.13, () => !on() || dist() < 1.7, () => ({ ...x.location, y: x.location.y - 0.4 }));
      for (let i = 0; i < 12 && held(x); i++) await eyes(guard() && i % 4 > 1 ? head(guard()) : head(x), 7);
      p.isSneaking = false;
      const away = { x: 2 * p.location.x - (guard()?.location.x ?? 0), y: p.location.y, z: 2 * p.location.z - (guard()?.location.z ?? 0) };
      if (guard()) await eyes(head(guard()), 8);
      await wait(14);
      void away;
    }
    for (let i = 0; i < 60 && on(); i++) { const e = body(); if (e) await eyes(head(e)); else await wait(6); }
  } else if (title === "Прятки вместе") {
    // Lena does not hide at all. Sasha and the one who films stand behind the closet and watch.
    await wait(60);
    const spot = { x: -15.5, y: G, z: 36.5 };
    trek(sasha, { x: -11.5, y: G, z: 32.5 }, 0.24).then(() => (sasha.isSneaking = true));
    await trek(p, spot, 0.24); p.isSneaking = true;
    // Nothing happens while he counts.
    cut(); await until(() => r.hunt?.phase !== "count", 700); record(p, title);
    const caught = () => r.hunt?.crew?.find((x) => x.held);
    for (let n = 0; n < 1500 && on() && !caught(); n += 8) { const e = body(); await eyes(e ? head(e) : head(lena), 8); }
    const x = caught()?.p;
    note("caught " + x?.name);
    if (x && x !== p) {
      await wait(30); p.isSneaking = false;
      await trek(p, x.location, 0.2, () => !on() || flat(p.location, x.location) < 1.7, () => x.location);
      p.isSneaking = true;
      for (let i = 0; i < 9 && caught(); i++) await eyes(head(x), 7);
      p.isSneaking = false;
      const e = body(); if (e) await eyes(head(e), 10);
      await wait(60);
    }
  }
  await wait(30);
  l.forEach((q) => { const g = sessions.get(q.id); if (g?.with) quit(q, g); });
}
export default async function () {}
