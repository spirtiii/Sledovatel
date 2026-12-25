import { sting } from "./atmosphere.js";
import { footing } from "./cells.js";
import { whip } from "./cinema.js";
import { add, dist } from "./house.js";
import { face, go, halt, openDoor, pose, spot, style } from "./motion.js";
import { pick, rnd, sound, tell } from "./run.js";
import { act, back, center, doorOpen, enter, foothold, leave, locate, until, walkTo, watched } from "./stagecraft.js";
import { approachSpot, beast, behindView, gather, kinds, locals, lookout } from "./stalking.js";
// The bit is the place in the old village mask of 0.4, so the counter in the diary keeps its value.
const list = [];
const event = (h) => list.push(h);
export const populated = (c) => {
    const { villagers, guards } = locals(c.p, 30);
    return villagers.length >= 2 || (villagers.length > 0 && guards.length > 0);
};
// With "change nothing" in the settings only the sounds of doors are left.
const swing = (c, v, open) => c.r.m.touch && openDoor(c.d, v, open);
const people = (c) => locals(c.p, 30).villagers.filter((e) => e.isValid);
const heart = (c) => locate(c.d, "bell", c.p.location, 30, 8)[0] ?? people(c)[0]?.location ?? c.p.location;
const aside = (c, near, min = 3, max = 9) => {
    for (let i = 0; i < 22; i++) {
        const v = spot(c.d, near, min, max + i * 0.3);
        if (v && dist(v, c.p.location) > 6 && behindView(c.p, v))
            return v;
    }
};
// The head turns to a glance before anything else does.
function noticed(c, e) {
    whip(e, c.p.location);
    sting(c.p, c.r.m.soft, "look", e.location);
}
const hold = (all, at) => {
    for (const e of all)
        if (e.isValid) {
            e.clearVelocity();
            face(e, at);
        }
};
event({
    id: "v_bell",
    title: "Колокол ночью",
    rare: 1,
    day: 4,
    rest: 4,
    heat: 10,
    moods: ["curious", "observe", "irritated"],
    when: (c) => populated(c) && c.dark,
    *run(c) {
        const bell = heart(c);
        for (let i = 0; i < 3; i++) {
            sound(c.p, "bell", bell, 0.8 - i * 0.07, 1);
            yield 11 + i * 6;
        }
        gather(people(c), c.p.location, true);
        yield 12;
        sound(c.p, "refusal", people(c)[0]?.location, 0.8);
        tell(c.p, "Они спрашивают, кто звонил. Я показал на тебя.");
    },
});
event({
    id: "v_point",
    title: "Все смотрят в одну точку",
    rare: 1,
    day: 4,
    rest: 3,
    heat: 9,
    moods: ["observe", "shadow", "disguise"],
    when: populated,
    *run(c) {
        const all = [...people(c), ...locals(c.p, 30).guards].slice(0, 9), v = lookout(c.p, false) ?? back(c.p, 12);
        // Nobody is standing there. Not until the player looks as well and then looks back at them.
        for (let i = 0; i < 40; i++) {
            hold(all, v);
            yield 1;
        }
        if (!behindView(c.p, v))
            yield* until(() => behindView(c.p, v), 80);
        const foot = foothold(c.d, v, 2);
        if (!foot || !behindView(c.p, foot))
            return;
        const e = enter(c, 0, foot);
        act(c, e, "stiff", 40);
        for (let i = 0; i < 60 && !watched(c.p, e, 0.95); i++) {
            hold(all, foot);
            yield 1;
        }
        noticed(c, e);
        yield 5;
        style(e, "rush");
        yield* leave(c, e, 1.3);
    },
});
event({
    id: "v_golem",
    title: "Голем и пустое место",
    rare: 1,
    day: 5,
    rest: 4,
    heat: 8,
    moods: ["shadow", "study", "retreat"],
    when: (c) => locals(c.p, 30).guards.length > 0,
    *run(c) {
        const g = locals(c.p, 30).guards[0], v = aside(c, g.location, 4, 9) ?? back(c.p, 9);
        let t = Math.atan2(v.x - g.location.x, v.z - g.location.z);
        // The golem slowly turns after something that walks round it. The steps can be heard.
        for (let i = 0; i < 30 && g.isValid; i++) {
            t += 0.12;
            const a = add(g.location, Math.sin(t) * 5, 0.5, Math.cos(t) * 5);
            g.clearVelocity();
            face(g, a);
            if (i % 3 === 0)
                sound(c.p, "grass", a, 0.75, 0.6);
            if (i % 10 === 9)
                sound(c.p, "iron", g.location, 0.7, 1);
            yield 2;
        }
        if (g.isValid)
            face(g, c.p.location);
        sound(c.p, "iron", g.isValid ? g.location : v, 0.6, 1);
    },
});
event({
    id: "v_sheep",
    title: "Лишняя овца",
    rare: 1,
    day: 4,
    rest: 3,
    heat: 7,
    moods: ["disguise", "deceive", "curious"],
    when: (c) => populated(c) && locals(c.p, 30).herd.length >= 2,
    *run(c) {
        const herd = locals(c.p, 30).herd, kind = kinds.indexOf(herd[0].typeId), v = aside(c, herd[0].location, 2, 5);
        if (!v)
            return;
        const e = enter(c, kind >= 5 ? kind : 8, v);
        c.r.impostor = e.id;
        for (let i = 0; i < 170 && e.isValid && c.r.impostor; i++) {
            beast(e, c.p, c.r.now, "still");
            if (i % 30 === 10)
                gather(herd, e.location, true);
            yield 2;
        }
        if (e.isValid && c.r.impostor)
            yield* leave(c, e, 0.5);
    },
});
event({
    id: "v_hide",
    title: "Жители прячутся",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 13,
    moods: ["hunt", "aggressive", "shadow"],
    when: (c) => populated(c) && !c.dark && locate(c.d, "door", heart(c), 24, 6).length > 1,
    *run(c) {
        const all = people(c).slice(0, 8), doors = locate(c.d, "door", heart(c), 24, 6);
        sound(c.p, "bell", heart(c), 1, 1);
        const goals = all.map((e) => {
            const d = doors.slice().sort((a, b) => dist(a, e.location) - dist(b, e.location))[0];
            return spot(c.d, center(d), 1, 4) ?? center(d);
        });
        for (let i = 0; i < 60; i++) {
            all.forEach((e, j) => e.isValid && go(e, goals[j], 0.78, { near: 1.2 }));
            yield 1;
        }
        for (const d of doors.slice(0, 8))
            if (doorOpen(c.d, d))
                swing(c, d, false);
        all.forEach((e) => halt(e));
        // The street is empty. One has not left.
        const v = aside(c, heart(c), 2, 9);
        if (!v)
            return;
        const e = enter(c, 13, v);
        act(c, e, "stiff", 40);
        if (yield* until(() => watched(c.p, e, 0.95), 100)) {
            noticed(c, e);
            yield 6;
            pose(e, "beckon");
            yield 14;
        }
        yield* leave(c, e, 0.9);
    },
});
event({
    id: "v_among",
    title: "Один из жителей",
    rare: 2,
    day: 7,
    rest: 5,
    heat: 11,
    moods: ["disguise", "mimic", "deceive"],
    when: (c) => populated(c) && people(c).length >= 3,
    *run(c) {
        const all = people(c), v = aside(c, all[0].location, 2, 6);
        if (!v)
            return;
        const e = enter(c, 13, v);
        pose(e, "corner");
        // Villagers keep their distance and do not trade next to it.
        for (let i = 0; i < 90 && e.isValid; i++) {
            for (const x of all)
                if (x.isValid && dist(x.location, e.location) < 5) {
                    const a = x.location, b = e.location, r = Math.max(0.5, dist(a, b));
                    if (i % 6 === 0 && x.isOnGround)
                        x.applyImpulse({ x: ((a.x - b.x) / r) * 0.18, y: 0, z: ((a.z - b.z) / r) * 0.18 });
                    face(x, b);
                }
            if (i % 24 === 8)
                sound(c.p, "mumble", e.location, 0.5, 1);
            if (watched(c.p, e, 0.96) && dist(e.location, c.p.location) < 9)
                break;
            yield 1;
        }
        pose(e, "owl");
        sound(c.p, "haggle", e.location, 0.45, 1);
        yield 15;
        yield* leave(c, e, 1);
    },
});
event({
    id: "v_abandoned",
    title: "В пустом доме",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 13,
    moods: ["mimic", "study", "observe"],
    when: (c) => populated(c) && locate(c.d, "door", heart(c), 26, 6).length > 0,
    *run(c) {
        for (const d of locate(c.d, "door", c.p.location, 24, 6)) {
            if (dist(center(d), c.p.location) < 8)
                continue;
            const v = [2, 3, 4].map((r) => spot(c.d, center(d), r - 1, r)).find((x) => x && footing(c.d, x) === "room" && behindView(c.p, x));
            // Empty means there is nobody inside at the moment.
            if (!v || people(c).some((e) => dist(e.location, v) < 4))
                continue;
            const e = enter(c, 3, v);
            pose(e, "rock");
            swing(c, d, true);
            sound(c.p, "hinge", center(d), 0.7);
            if (yield* until(() => watched(c.p, e, 0.93) || dist(c.p.location, v) < 5, 200)) {
                noticed(c, e);
                yield 6;
                act(c, e, rnd(2) ? "stare" : "smile", 4);
                yield 10;
                swing(c, d, false);
                yield 3;
                if (behindView(c.p, e.location)) {
                    e.remove();
                    return;
                }
            }
            yield* leave(c, e, 0.7);
            return;
        }
    },
});
event({
    id: "v_doors",
    title: "Все двери сразу",
    rare: 2,
    day: 5,
    rest: 5,
    heat: 10,
    moods: ["irritated", "curious", "aggressive"],
    when: (c) => populated(c) && locate(c.d, "door", c.p.location, 24, 6).length > 2,
    *run(c) {
        const doors = locate(c.d, "door", c.p.location, 24, 6).slice(0, 14);
        // First they all open without a sound, one by one. Then shut together.
        for (const d of doors) {
            if (behindView(c.p, center(d)))
                swing(c, d, true);
            yield 1;
        }
        yield* until(() => c.r.running === 0, 30);
        yield 8;
        for (const d of doors)
            if (!swing(c, d, false))
                sound(c.p, "shut", center(d), 0.8);
        yield 10;
        sound(c.p, "hollow", heart(c), 0.8);
    },
});
event({
    id: "v_well",
    title: "Фигура у колодца",
    rare: 1,
    day: 4,
    rest: 4,
    heat: 12,
    moods: ["observe", "retreat", "shadow", "mimic"],
    when: (c) => populated(c) && c.dark,
    *run(c) {
        const v = aside(c, heart(c), 2, 6);
        if (!v)
            return;
        const e = enter(c, pick([0, 13, 12]), v);
        face(e, heart(c), true);
        pose(e, "look_down", 60);
        // Does not react to anything until the player is close enough to touch it.
        if (yield* until(() => dist(c.p.location, e.location) < 6.5, 320)) {
            sound(c.p, "splash", heart(c), 0.5, 0.8);
            yield 5;
            act(c, e, "owl");
            yield 13;
        }
        yield* leave(c, e, 0.8);
    },
});
event({
    id: "v_refuse",
    title: "С тобой не торгуют",
    rare: 2,
    day: 6,
    rest: 5,
    heat: 7,
    moods: ["deceive", "irritated", "mimic"],
    when: populated,
    *run(c) {
        const all = people(c).slice(0, 7);
        // They turn their backs when he comes closer: somebody with this face has already been here.
        for (let i = 0; i < 70; i++) {
            for (const e of all) {
                if (!e.isValid || dist(e.location, c.p.location) > 7)
                    continue;
                const a = e.location, b = c.p.location;
                e.clearVelocity();
                face(e, add(a, a.x - b.x, 0, a.z - b.z));
                if (rnd(26) === 0)
                    sound(c.p, "refusal", a, 0.85, 1);
            }
            yield 1;
        }
        tell(c.p, "Я сегодня уже торговался. Твоим лицом. Не платил.");
    },
});
event({
    id: "v_crowd",
    title: "Очередь",
    rare: 3,
    day: 8,
    rest: 7,
    heat: 14,
    moods: ["mimic", "disguise", "aggressive"],
    when: (c) => populated(c) && people(c).length >= 3,
    *run(c) {
        const all = people(c)
            .sort((a, b) => dist(a.location, c.p.location) - dist(b.location, c.p.location))
            .slice(0, 5);
        // They follow in single file and stop the moment they are seen.
        for (let i = 0; i < 150; i++) {
            all.forEach((e, j) => {
                if (!e.isValid)
                    return;
                if (!behindView(c.p, e.location)) {
                    halt(e);
                    face(e, c.p.location);
                }
                else
                    go(e, back(c.p, 3.5 + j * 1.4), 0.7, { near: 1 });
            });
            yield 1;
        }
        all.forEach((e) => halt(e));
        sound(c.p, "mumble", all[0]?.isValid ? all[0].location : undefined, 0.6, 1);
    },
});
event({
    id: "v_round",
    title: "Обход",
    rare: 2,
    day: 7,
    rest: 6,
    heat: 12,
    moods: ["search", "hunt", "study"],
    when: (c) => populated(c) && c.dark && locate(c.d, "door", c.p.location, 26, 6).length > 1,
    *run(c) {
        const doors = locate(c.d, "door", c.p.location, 26, 6).filter((d) => dist(d, c.p.location) > 7), from = approachSpot(c.p, 14, 22);
        if (!from || !doors.length)
            return;
        const e = enter(c, 3, from);
        // Goes from door to door, knocks, listens and moves on. The last door is wherever the player is.
        for (const d of doors.slice(0, 4)) {
            const v = spot(c.d, center(d), 0.8, 2);
            if (!v || !e.isValid)
                continue;
            yield* walkTo(e, v, 0.55, 80, 0.8);
            if (!e.isValid)
                return;
            face(e, center(d), true);
            pose(e, "knock", 2);
            for (let i = 0; i < 3; i++) {
                sound(c.p, "tap", center(d), 0.8, 1);
                yield 3;
            }
            pose(e, "listen", 2);
            yield 9;
            if (dist(e.location, c.p.location) < 7)
                break;
        }
        noticed(c, e);
        yield 5;
        act(c, e, pick(["point", "tilt"]));
        yield 9;
        yield* leave(c, e, 0.7);
    },
});
export const villages = list;
