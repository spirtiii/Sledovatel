import { ItemStack, system } from "@minecraft/server";
import { leap } from "./acrobat.js";
import { cell, standing } from "./cells.js";
import { held, manner, seize } from "./cinema.js";
import { alive, as, others } from "./company.js";
import { lay, bloody, spurt } from "./gore.js";
import { add, dist, floor, inside } from "./house.js";
import { eyes, face, go, halt, pose, sight, spot, style, yawTo } from "./motion.js";
import { hint, pick, rnd, save, say, sound } from "./run.js";
import { away, flat, hit } from "./scares.js";
import { also, center, enter, foothold, leave, locate, under, until, watched } from "./stagecraft.js";
import { behindView, hiding, locals } from "./stalking.js";
// He is alive, and what is alive eats and drinks. Hunger and thirst are never shown: the player only finds a trail
// of blood, bones where a pig used to be, or somebody bent over the lake. See `food` and `water` in the diary.
export const feasts = [];
const meat = { "minecraft:pig": "pig", "minecraft:cow": "cow", "minecraft:sheep": "sheep" };
const cries = { pig: ["mob.pig.say", "mob.pig.death"], cow: ["mob.cow.hurt", "mob.cow.hurt"], sheep: ["mob.sheep.say", "mob.sheep.say"] };
const cry = (c, k, v, last = false) => {
    for (const q of c.d.getPlayers({ location: v, maxDistance: 40 }))
        try {
            const a = q.location, n = dist(a, v), s = n > 13 ? 13 / n : 1;
            q.playSound(cries[k][last ? 1 : 0], { location: add(a, (v.x - a.x) * s, (v.y - a.y) * s, (v.z - a.z) * s), volume: 1, pitch: last ? 0.85 : 1.25 });
        }
        catch { }
};
// Never the player's own: no names, no leads, no young ones, nobody from the house, and two of each kind always stay.
export function game(c, range = 27) {
    if (!c.r.m.touch)
        return [];
    const herd = locals(c.p, range).herd.filter((e) => meat[e.typeId]);
    return herd.filter((e) => {
        try {
            if (e.nameTag || e.getComponent("minecraft:is_baby") || e.getComponent("minecraft:is_saddled") || e.getComponent("minecraft:leashable")?.isLeashed)
                return false;
            if (c.r.m.home && inside(c.r.m.home, e.location))
                return false;
            return herd.filter((q) => q.typeId === e.typeId).length > 2;
        }
        catch {
            return false;
        }
    });
}
const nearest = (c, v) => [c.p, ...others(c.p, 48)].filter((q) => alive(q) && !held(q)).sort((a, b) => dist(a.location, v) - dist(b.location, v))[0];
// The carcass follows his hand every tick, a stain is left behind it every block and a half.
function tow(c, e, prey) {
    let last = prey.location;
    const id = system.runInterval(() => {
        if (!e.isValid || !prey.isValid)
            return stop();
        const a = e.location, yaw = (e.getRotation().y * Math.PI) / 180, v = add(a, Math.sin(yaw) * 1.3, 0.01, -Math.cos(yaw) * 1.3), f = floor(add(v, 0, 0.3)), h = [0, -1, 1].map((y) => add(f, 0, y)).find((q) => standing(c.d, q) !== undefined);
        try {
            prey.teleport({ x: v.x, y: h ? h.y + standing(c.d, h) + 0.01 : a.y, z: v.z }, { rotation: { x: 0, y: e.getRotation().y + 180 } });
        }
        catch { }
        if (flat(prey.location, last) > 1.3) {
            lay(c.d, prey.location, "smear", yawTo(last, prey.location) + rnd(20) - 10);
            last = prey.location;
        }
    }, 1);
    const stop = () => system.clearRun(id);
    c.r.undo.push(stop);
    return stop;
}
const bones = (c, v, n = 2) => {
    if (!c.r.m.touch)
        return;
    try {
        c.d.spawnItem(new ItemStack("minecraft:bone", n), add(v, 0, 0.4));
    }
    catch { }
};
// Whoever comes too close to somebody who is eating. Growls first: seven blocks are a warning, three are a decision.
function* guard(c, e, prey, o) {
    const q = nearest(c, e.location);
    if (!q)
        return;
    const n = dist(q.location, e.location), seen = sight(c.d, eyes(e), add(q.location, 0, 1.4));
    if (!seen || n > 11 || (q.isSneaking && n > 5.5))
        return;
    halt(e, true);
    pose(e, "gorge_look");
    sound(q, "flesh", e.location, 0.7, 0.5);
    yield 6;
    if (!e.isValid)
        return;
    if (o.n++ === 0) {
        hit(c, "look", e.location);
        say(q, "§cОн ест. Не подходи.");
    }
    for (let i = 0; i < 26; i++) {
        if (!e.isValid || !q.isValid)
            return;
        const a = dist(q.location, e.location);
        face(e, q.location);
        if (i === 8)
            sound(q, "snarl", e.location, 0.7, 1);
        if (a < 3.2 && alive(q))
            return "bite";
        if (a > 12 || (i > 16 && a > n + 2))
            break;
        spurt(c.d, add(e.location, 0, 1), false);
        yield 1;
    }
    if (prey)
        face(e, prey.location, true);
    return o.n > 2 ? "leave" : undefined;
}
// Jumps, holds and tears. Used both by the event and by the map.
function* strike(c, e, q) {
    const { d, r } = c, k = meat[q.typeId];
    halt(e, true);
    face(e, q.location, true);
    style(e);
    sound(c.p, "snarl", e.location, 0.7, 1);
    const a = e.location, b = q.location, n = Math.max(0.6, flat(a, b)), land = foothold(d, add(b, ((a.x - b.x) / n) * 1, 0, ((a.z - b.z) / n) * 1), 0.4, true) ?? a;
    leap(e, land, 1.3);
    cry(c, k, b);
    yield* until(() => !e.isValid || flat(e.location, land) < 0.7, 8);
    if (!e.isValid || !q.isValid)
        return;
    halt(e, true);
    const v = q.location;
    if (flat(e.location, v) > 0.6 && flat(e.location, v) < 2.4)
        face(e, v, true);
    // Everything after this moment is his: the animal is gone, and what lies here is not alive.
    pose(e, "maul", 2.6);
    hit(c, "feast", v);
    yield 2;
    if (!e.isValid)
        return;
    const at = add(e.location, -Math.sin((yawTo(e.location, v) * Math.PI) / 180), 0, Math.cos((yawTo(e.location, v) * Math.PI) / 180)), ok = standing(d, floor(add(at, 0, 0.2))) !== undefined ? at : v;
    if (q.isValid) {
        cry(c, k, v, true);
        r.extras = r.extras.filter((x) => x.id !== q.id);
        q.remove();
    }
    const prey = lay(d, { ...ok, y: v.y }, k, yawTo(e.location, v) + 90);
    lay(d, ok, "puddle");
    for (let i = 0; i < 5; i++) {
        if (!e.isValid)
            return prey;
        spurt(d, add(ok, 0, 0.6));
        if (i % 2)
            lay(d, add(ok, Math.random() * 2.4 - 1.2, 0, Math.random() * 2.4 - 1.2), "splash");
        yield 2;
    }
    return prey;
}
function* dine(c, e, prey, long, o) {
    const { r, d } = c;
    halt(e, true);
    style(e);
    face(e, prey.location, true);
    pose(e, "gorge");
    for (let t = 0; t < long; t++) {
        if (!e.isValid || !prey.isValid)
            return true;
        if (t % 15 === 1) {
            sound(c.p, "flesh", prey.location, 0.85 + Math.random() * 0.3, 0.9);
            spurt(d, add(prey.location, 0, 0.6), false, 2);
        }
        if (t % 15 === 8)
            sound(c.p, "eat", prey.location, 0.6 + Math.random() * 0.2, 0.8);
        if (t % 30 === 20)
            sound(c.p, "bone", prey.location, 0.9, 0.6);
        // A blow from behind: he forgets about the meal.
        if (r.struck !== undefined) {
            r.struck = undefined;
            pose(e, "recoil");
            yield 7;
            return true;
        }
        if (t % 4 === 0) {
            const w = yield* guard(c, e, prey, o);
            if (!e.isValid)
                return true;
            if (w === "bite") {
                const q = nearest(c, e.location);
                if (q && dist(q.location, e.location) < 4.5) {
                    halt(e, true);
                    face(e, q.location, true);
                    sound(q, "crack", e.location);
                    pose(e, "scream", 1.2);
                    // The last chance: one second to jump away.
                    yield 5;
                    if (!e.isValid || !q.isValid)
                        return true;
                    if (dist(q.location, e.location) < 3.4 && alive(q)) {
                        yield* seize(as(c, q), e, manner(as(c, q), e), { lethal: q.id === c.p.id });
                        return true;
                    }
                }
                return true;
            }
            if (w === "leave")
                return true;
            pose(e, "gorge");
        }
        yield 1;
    }
    return false;
}
// Bones instead of the meat. Here the hunger ends for a while.
function sated(c, prey, whole = true) {
    c.r.m.food = whole ? 0 : 35;
    c.r.m.water = Math.min(100, c.r.m.water + 25);
    save(c.p, c.r);
    if (!whole || !prey?.isValid)
        return;
    const v = prey.location, y = prey.getRotation().y;
    prey.remove();
    lay(c.d, v, "bones", y);
    bones(c, v, 2 + rnd(2));
}
feasts.push({
    id: "prey",
    title: "Он голоден",
    rare: 1,
    day: 3,
    early: 1,
    rest: 0,
    heat: 9,
    long: 900,
    need: "food",
    moods: ["hunt", "aggressive", "shadow", "observe", "irritated", "study"],
    when: (c) => c.open && !c.deep && bloody(c.d, c.p.location),
    *run(c) {
        const { p, r, d } = c, real = game(c).filter((q) => dist(q.location, p.location) > 5 && standing(d, floor(add(q.location, 0, 0.2))) !== undefined);
        let q = real.length ? pick(real) : undefined;
        // Nobody grazes here: the animal comes from behind the trees, as he does.
        const place = q?.location ?? away(c, 10, 17);
        if (!place)
            return;
        const from = [1, 2, 3, 4, 5].map(() => spot(d, place, 6, 11)).find((v) => v && behindView(p, v) && dist(v, p.location) > 6) ?? hiding(p, place, 5, 12);
        if (!from)
            return;
        const e = enter(c, pick([0, 1, 1, 2, 11]), from, "stalk");
        q ?? (q = also(c, pick([7, 8]), place));
        if (!meat[q.typeId])
            return;
        const kind = meat[q.typeId];
        // On all fours, and the animal already knows.
        for (let t = 0; t < 130; t++) {
            if (!e.isValid || !q.isValid)
                return;
            if (t % 20 === 0)
                q.addEffect("slowness", 40, { amplifier: 5, showParticles: false });
            if (t % 26 === 10)
                cry(c, kind, q.location);
            const n = dist(e.location, q.location);
            if (n < 4.4 && sight(d, eyes(e), add(q.location, 0, 0.6)))
                break;
            if (go(e, q.location, n > 9 ? 0.75 : 0.45, { near: 2 }) === "stuck")
                return;
            yield 1;
        }
        if (dist(e.location, q.location) > 6.5)
            return void (yield* leave(c, e, 1, 40));
        const prey = yield* strike(c, e, q);
        if (!e.isValid)
            return;
        if (!prey)
            return void (yield* leave(c, e, 1, 40));
        const o = { n: 0 };
        // Away from whoever is looking. The trail stays.
        const b = nearest(c, e.location)?.location ?? p.location, a = e.location, k = Math.max(1, flat(a, b)), goal = hiding(p, a, 6, 13) ?? foothold(d, add(a, ((a.x - b.x) / k) * 9, 0, ((a.z - b.z) / k) * 9), 3);
        if (goal && flat(goal, a) > 3) {
            pose(e, "pull");
            const stop = tow(c, e, prey);
            style(e, "stalk");
            for (let t = 0; t < 110; t++) {
                if (!e.isValid || !prey.isValid)
                    break;
                if (r.struck !== undefined)
                    break;
                if (go(e, goal, 0.42, { near: 1 }) !== "go")
                    break;
                if (t % 7 === 0)
                    sound(p, under(c, prey.location), prey.location, 0.6, 0.8);
                yield 1;
            }
            stop();
            if (!e.isValid)
                return;
            halt(e, true);
        }
        if (prey.isValid) {
            // The meal lies one block ahead of him, wherever he has stopped.
            const v = e.location, y = (yawTo(v, prey.location) * Math.PI) / 180, t = add(v, -Math.sin(y) * 1.05, 0, Math.cos(y) * 1.05);
            if (standing(d, floor(add(t, 0, 0.2))) !== undefined)
                prey.teleport({ x: t.x, y: v.y + 0.01, z: t.z });
            lay(d, prey.location, "puddle");
        }
        const broken = yield* dine(c, e, prey, 130, o);
        if (r.play?.id !== "prey")
            return;
        sated(c, prey, !broken);
        if (!e.isValid)
            return;
        pose(e, "none");
        if (broken) {
            hint(p, "Он бросил добычу. Он запомнит, кто ему помешал.");
            r.k.anger = Math.min(100, r.k.anger + 6);
        }
        yield* leave(c, e, broken ? 1.3 : 0.7, 50);
    },
});
// Nobody has seen it. A scream far away, and then a trail that leads to bones.
feasts.push({
    id: "remains",
    title: "Кости у тропы",
    rare: 1,
    day: 3,
    early: 1,
    rest: 1,
    heat: 7,
    long: 700,
    need: "food",
    moods: ["shadow", "observe", "retreat", "study", "hunt"],
    when: (c) => c.open && !c.deep && bloody(c.d, c.p.location),
    *run(c) {
        const { p, d } = c, q = game(c, 40).find((e) => dist(e.location, p.location) > 11 && behindView(p, e.location)), at = q?.location ?? away(c, 13, 20);
        if (!at)
            return;
        const kind = q ? meat[q.typeId] : pick(["pig", "sheep"]), end = Array.from({ length: 12 }, () => spot(d, at, 4, 9)).find((v) => v && behindView(p, v) && dist(v, p.location) > 8);
        // Without a place to drag it to there is no trail, and nobody would find it.
        if (!end)
            return;
        cry(c, kind, at);
        yield 5;
        cry(c, kind, at, true);
        hit(c, "feast", at);
        if (q?.isValid)
            q.remove();
        lay(d, at, "puddle");
        lay(d, add(at, 0.9, 0, 0.4), "splash");
        const n = Math.max(1, Math.round(flat(at, end) / 1.3));
        for (let i = 1; i < n; i++)
            lay(d, add(at, ((end.x - at.x) * i) / n, 0, ((end.z - at.z) * i) / n), "smear", yawTo(at, end) + rnd(24) - 12);
        lay(d, end, "puddle");
        const left = lay(d, end, "bones");
        if (!left)
            return;
        bones(c, end, 2 + rnd(2));
        c.r.m.food = 0;
        c.r.m.water = Math.min(100, c.r.m.water + 25);
        say(p, "Кто-то кричал. Уже не кричит.");
        // Whoever comes to look is looked at.
        const near = yield* until(() => !left.isValid || dist(p.location, end) < 4.5, 520);
        if (!near || !left.isValid)
            return;
        sound(p, "breath", add(p.location, 0, 1), 0.8, 1);
        say(p, "Мясо ещё тёплое.");
        const v = away(c, 9, 16);
        if (!v)
            return;
        const e = enter(c, pick([0, 1, 2]), v);
        face(e, p.location, true);
        pose(e, "stare");
        yield* until(() => watched(p, e), 45);
        if (e.isValid && watched(p, e))
            hit(c, "look", e.location);
        yield 8;
        if (e.isValid)
            yield* leave(c, e, 1.1, 50);
    },
});
feasts.push({
    id: "thirst",
    title: "Он пьёт",
    rare: 1,
    day: 3,
    early: 1,
    rest: 0,
    heat: 7,
    long: 600,
    need: "water",
    moods: ["observe", "shadow", "retreat", "curious", "study"],
    when: (c) => !c.inHome && bank(c, 26).length > 0,
    *run(c) {
        const { p, r, d } = c, list = bank(c, 26).filter((b) => dist(b.at, p.location) > 5 && dist(b.at, p.location) < 25);
        if (!list.length)
            return;
        const b = pick(list.slice(0, 12)), from = [1, 2, 3, 4].map(() => spot(d, b.at, 4, 9)).find((v) => v && behindView(p, v)) ?? (behindView(p, b.at) ? b.at : undefined);
        if (!from)
            return;
        const e = enter(c, pick([0, 1, 2, 11]), from, "stalk");
        for (let t = 0; t < 110; t++) {
            if (!e.isValid)
                return;
            if (go(e, b.at, 0.5, { near: 0.5 }) !== "go")
                break;
            yield 1;
        }
        if (dist(e.location, b.at) > 1.6)
            return void (yield* leave(c, e, 1, 40));
        halt(e, true);
        style(e);
        face(e, b.water, true);
        pose(e, "lap");
        const fed = r.m.food < 30 && bloody(d, b.at);
        let done = 0;
        for (let t = 0; t < 150; t++) {
            if (!e.isValid)
                return;
            if (t % 12 === 2)
                for (const q of [p, ...others(p, 24)])
                    sound(q, "drink", e.location, 0.7 + Math.random() * 0.15, 1);
            if (t % 12 === 7)
                sound(p, "splash", b.water, 1.3, 0.35);
            // What was on the hands goes into the lake.
            if (fed && t % 6 === 0)
                spurt(d, add(b.water, 0.5, 0.95, 0.5), false, 2);
            done = t;
            const q = nearest(c, e.location), n = q ? dist(q.location, e.location) : 99;
            if (r.struck !== undefined)
                break;
            if (q && n < (q.isSneaking ? 4.5 : 9) && sight(d, eyes(e), add(q.location, 0, 1.4)) && t > 8) {
                // The gulps stop. The water runs down the chin.
                halt(e, true);
                pose(e, "none");
                face(e, q.location, true);
                pose(e, "stare");
                hit(c, "look", e.location);
                yield 9;
                if (e.isValid && dist(q.location, e.location) < 3) {
                    pose(e, "scream", 1.2);
                    sound(q, "crack", e.location);
                    yield 5;
                    if (e.isValid && q.isValid && alive(q) && dist(q.location, e.location) < 3.2) {
                        yield* seize(as(c, q), e, manner(as(c, q), e), { lethal: q.id === p.id });
                        return;
                    }
                }
                break;
            }
            yield 1;
        }
        r.struck = undefined;
        r.m.water = done > 60 ? 0 : 40;
        save(p, r);
        if (!e.isValid)
            return;
        pose(e, "none");
        yield* leave(c, e, done > 100 ? 0.7 : 1.2, 50);
    },
});
// Dry ground at the edge of open water.
function bank(c, wide) {
    const out = [];
    for (const w of locate(c.d, "water", c.p.location, Math.min(wide, 20), 2)) {
        if (!cell(c.d, add(w, 0, 1))?.pass || cell(c.d, add(w, 0, 1))?.water)
            continue;
        for (const [x, z] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
        ]) {
            const v = add(w, x, 1, z);
            if (standing(c.d, v) === undefined || cell(c.d, v)?.water || standing(c.d, v) > 0.2)
                continue;
            out.push({ at: center(v), water: w });
            break;
        }
        if (out.length > 30)
            break;
    }
    return out;
}
